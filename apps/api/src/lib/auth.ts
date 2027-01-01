import type { Database } from '@analog/db';
import {
    OTP_LENGTH,
    PASSWORD_MAX_LENGTH,
    PASSWORD_MIN_LENGTH,
    ResetPasswordSchema,
    SESSION_FIELDS,
    SignUpSchema,
    Stage,
    UpdateProfileSchema,
    USER_FIELDS,
    USERNAME_MAX_LENGTH,
    USERNAME_MIN_LENGTH,
} from '@analog/types';

import type { Config } from './config.js';
import { isUnusableText } from './db.js';
import { createEmailSender } from './email.js';
import { type Limits, SIGN_UPS_PER_IP } from './limits.js';
import type { Logger } from './logger.js';
import {
    checkPasskeyRequest,
    FIRST_PASSKEY_MAX_AGE,
    finishPasskeyRequest,
    USE_PASSKEY_PATH,
} from './passkeys.js';
import { VISITOR_IP_HEADERS } from './visitor-ip.js';
import { passkey } from '@better-auth/passkey';
// TypeScript can't name the type of `auth` without this.
import type {} from '@simplewebauthn/server';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware, isAPIError } from 'better-auth/api';
import {
    captcha,
    type EmailOTPOptions,
    emailOTP,
    twoFactor,
    username,
} from 'better-auth/plugins';
import type { ZodType } from 'zod';

const SESSION_EXPIRES_IN = 60 * 60 * 24 * 7; // 7 days
const SESSION_UPDATE_AGE = 60 * 60 * 24; // extend expiry at most once a day
const SESSION_COOKIE_CACHE_MAX_AGE = 60 * 5; // 5 minutes
const OTP_EXPIRES_IN_MINUTES = 10;
const TRUST_DEVICE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

type OtpEmailType = Exclude<
    Parameters<EmailOTPOptions['sendVerificationOTP']>[0]['type'],
    'change-email'
>;

const OTP_EMAIL_SUBJECTS: Record<OtpEmailType, string> = {
    'sign-in': 'Your Analog sign-in code',
    'email-verification': 'Verify your Analog email',
    'forget-password': 'Reset your Analog password',
};

// Only the password + code flows are exposed. Passwordless email-OTP sign-in,
// email change, and self-service TOTP/backup codes would each skip or weaken
// the emailed second factor. Usernames are for finding people, not signing in.
const DISABLED_PATHS = [
    '/sign-in/username',
    '/is-username-available',
    '/sign-in/email-otp',
    '/email-otp/request-email-change',
    '/email-otp/change-email',
    // Other ways to send a code, with no captcha.
    '/forget-password/email-otp',
    '/send-verification-email',
    '/two-factor/enable',
    '/two-factor/disable',
    '/two-factor/get-totp-uri',
    '/two-factor/verify-totp',
    '/two-factor/generate-backup-codes',
    '/two-factor/verify-backup-code',
];

/**
 * These send a code to any address. Not sign-in, so people can still sign in
 * when Turnstile is down.
 */
export const CAPTCHA_PATHS = [
    '/sign-up/email',
    '/email-otp/send-verification-otp',
    '/email-otp/request-password-reset',
];

const BODY_SCHEMAS: Record<string, ZodType> = {
    '/sign-up/email': SignUpSchema.strict(),
    '/email-otp/reset-password': ResetPasswordSchema,
    '/update-user': UpdateProfileSchema.strict(),
};

export type Auth = ReturnType<typeof CreateAuthInstance>;

export function CreateAuthInstance(
    config: Config,
    logger: Logger,
    db: Database,
    limits: Limits,
    alert: (message: string) => void
) {
    const sendEmail = createEmailSender(config, logger);

    function sendOtpEmail(email: string, otp: string, type: OtpEmailType) {
        void limits.addToday('emails');
        sendEmail({
            to: email,
            subject: OTP_EMAIL_SUBJECTS[type],
            text: [
                `Your code is ${otp}`,
                '',
                `It expires in ${OTP_EXPIRES_IN_MINUTES} minutes. If you didn't request it, you can ignore this email.`,
            ].join('\n'),
        });
    }

    /** Counts one code for an address, and says why when it can't have one. */
    async function codeRefusal(email: string): Promise<string | null> {
        if (await limits.isUsedUpToday('codes')) {
            return "We can't send any more codes today. Try again tomorrow.";
        }
        return limits.refusal('codes', email.toLowerCase());
    }

    // The library hides errors thrown while sending a code, so a refused
    // sign-in code is noted here and turned into an error afterward.
    const refusedSignInCodes = new WeakMap<Request, string>();

    const auth = betterAuth({
        database: drizzleAdapter(db, {
            provider: 'pg',
        }),
        secret: config.auth.secret,
        baseURL: config.appUrl,
        trustedOrigins: config.cors.origins,
        disabledPaths: DISABLED_PATHS,
        advanced: {
            database: { generateId: 'uuid' },
            ipAddress: { ipAddressHeaders: VISITOR_IP_HEADERS },
        },
        logger: {
            level: config.stage === Stage.Local ? 'debug' : 'warn',
            // Better Auth logs things like a wrong password as errors. The ones
            // that need fixing go through onAPIError or come with an Error.
            log: (level, message, ...args) => {
                const err = args.find((arg) => arg instanceof Error);
                logger[level === 'error' && !err ? 'warn' : level](
                    { err, args },
                    message
                );
            },
        },
        onAPIError: {
            onError: (error) => {
                const isOurs = !isAPIError(error) || error.statusCode >= 500;
                if (isOurs && !isUnusableText(error)) {
                    logger.error({ err: error }, 'Auth error');
                }
            },
        },
        session: {
            expiresIn: SESSION_EXPIRES_IN,
            updateAge: SESSION_UPDATE_AGE,
            freshAge: FIRST_PASSKEY_MAX_AGE,
            cookieCache: {
                enabled: true,
                maxAge: SESSION_COOKIE_CACHE_MAX_AGE,
            },
            additionalFields: SESSION_FIELDS,
        },
        rateLimit: {
            // Off in dev by default. On, so it can be tested locally.
            enabled: true,
            customRules: { '/sign-up/email': SIGN_UPS_PER_IP },
            customStorage: {
                consume: async (key, { window, max }) => {
                    const used = await limits.count(`auth:${key}`, window);
                    return {
                        allowed: !used || used.total <= max,
                        retryAfter: used?.resetsIn ?? null,
                    };
                },
            },
        },
        user: { additionalFields: USER_FIELDS },
        emailAndPassword: {
            enabled: true,
            minPasswordLength: PASSWORD_MIN_LENGTH,
            maxPasswordLength: PASSWORD_MAX_LENGTH,
            requireEmailVerification: true,
            revokeSessionsOnPasswordReset: true,
        },
        emailVerification: {
            sendOnSignUp: true,
            sendOnSignIn: true,
            autoSignInAfterVerification: true,
        },
        databaseHooks: {
            user: {
                create: {
                    before: async (user) => ({
                        data: { ...user, twoFactorEnabled: true },
                    }),
                },
            },
            session: {
                create: {
                    before: async (session, ctx) =>
                        ctx?.path === USE_PASSKEY_PATH
                            ? {
                                  data: {
                                      ...session,
                                      passkeyUsedAt: new Date(),
                                  },
                              }
                            : undefined,
                },
            },
        },
        plugins: [
            captcha({
                provider: 'cloudflare-turnstile',
                secretKey: config.turnstile.secretKey,
                endpoints: CAPTCHA_PATHS,
            }),
            username({
                displayUsername: false,
                minUsernameLength: USERNAME_MIN_LENGTH,
                maxUsernameLength: USERNAME_MAX_LENGTH,
            }),
            emailOTP({
                otpLength: OTP_LENGTH,
                expiresIn: OTP_EXPIRES_IN_MINUTES * 60,
                storeOTP: 'hashed',
                overrideDefaultEmailVerification: true,
                async sendVerificationOTP({ email, otp, type }, ctx) {
                    if (type === 'change-email') {
                        return;
                    }
                    // Signing in with an unverified email sends a code too,
                    // and the check in `hooks` doesn't cover it.
                    const isSignIn = ctx?.request?.url.includes('/sign-in/');
                    if (isSignIn && (await codeRefusal(email))) {
                        return;
                    }
                    void limits.addToday('codes');
                    sendOtpEmail(email, otp, type);
                },
            }),
            passkey({
                rpName: 'Analog',
                // Asks for a fingerprint, face or PIN every time.
                authenticatorSelection: { userVerification: 'required' },
            }),
            twoFactor({
                issuer: 'Analog',
                trustDeviceMaxAge: TRUST_DEVICE_MAX_AGE,
                otpOptions: {
                    digits: OTP_LENGTH,
                    period: OTP_EXPIRES_IN_MINUTES,
                    storeOTP: 'hashed',
                    async sendOTP({ user, otp }, ctx) {
                        const refusal = await limits.refusal(
                            'signInCodes',
                            user.id
                        );
                        if (refusal) {
                            if (ctx?.request) {
                                refusedSignInCodes.set(ctx.request, refusal);
                            }
                            return;
                        }
                        sendOtpEmail(user.email, otp, 'sign-in');
                    },
                },
            }),
        ],
        hooks: {
            before: createAuthMiddleware(async (ctx) => {
                await checkPasskeyRequest(db, ctx);

                const schema = BODY_SCHEMAS[ctx.path];
                if (schema) {
                    const result = schema.safeParse(ctx.body);
                    if (!result.success) {
                        throw new APIError('BAD_REQUEST', {
                            message:
                                result.error.issues[0]?.message ??
                                'Invalid request',
                        });
                    }
                }

                if (
                    ctx.path === '/email-otp/send-verification-otp' &&
                    ctx.body?.type === 'sign-in'
                ) {
                    throw new APIError('NOT_FOUND');
                }

                if (CAPTCHA_PATHS.includes(ctx.path)) {
                    const refusal = await codeRefusal(
                        String(ctx.body?.email ?? '')
                    );
                    if (refusal) {
                        throw new APIError('TOO_MANY_REQUESTS', {
                            message: refusal,
                        });
                    }
                }

                if (ctx.path === '/email-otp/verify-email') {
                    const found =
                        await ctx.context.internalAdapter.findUserByEmail(
                            String(ctx.body?.email ?? '').toLowerCase()
                        );

                    if (found?.user.emailVerified) {
                        throw new APIError('BAD_REQUEST', {
                            message: 'Invalid OTP',
                            code: 'INVALID_OTP',
                        });
                    }
                }
            }),
            after: createAuthMiddleware(async (ctx) => {
                const refusal =
                    ctx.request && refusedSignInCodes.get(ctx.request);
                if (refusal) {
                    throw new APIError('TOO_MANY_REQUESTS', {
                        message: refusal,
                    });
                }

                await finishPasskeyRequest(db, ctx, alert);
            }),
        },
    });

    logger.info(
        { baseUrl: config.appUrl, trustedOrigins: config.cors.origins },
        'auth initialized'
    );

    return auth;
}
