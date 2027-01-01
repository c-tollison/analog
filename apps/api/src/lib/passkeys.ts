import { and, type Database, eq, ne, schema } from '@analog/db';
import { hasAdminAccess, hasRole, UserRole } from '@analog/types';

import type { createAuthMiddleware } from 'better-auth/api';
import {
    APIError,
    getAuthoritativeSessionFromCtx,
    isAPIError,
} from 'better-auth/api';

type AuthContext = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];

const { passkey, session: sessionTable } = schema;

export const USE_PASSKEY_PATH = '/passkey/verify-authentication';

const SAVE_PATH = '/passkey/verify-registration';
const REMOVE_PATH = '/passkey/delete-passkey';
const ADD_PATHS = ['/passkey/generate-register-options', SAVE_PATH];

/** How recently someone must have signed in to add their first passkey. */
export const FIRST_PASSKEY_MAX_AGE = 60 * 60 * 24; // 1 day
const READ_PATHS = [
    '/passkey/list-user-passkeys',
    '/passkey/generate-authenticate-options',
];

/**
 * Passkeys open the admin pages, on top of signing in. Once an admin has one,
 * adding or removing any needs a recent passkey check too. Otherwise someone
 * who got into their email could add their own.
 */
export async function checkPasskeyRequest(
    db: Database,
    ctx: AuthContext
): Promise<void> {
    if (!ctx.path.startsWith('/passkey/')) {
        return;
    }

    const found = await getAuthoritativeSessionFromCtx(ctx);
    if (!found) {
        throw new APIError('UNAUTHORIZED', { message: 'Unauthorized' });
    }
    const { user, session } = found;
    if (!hasRole({ role: user.role }, UserRole.Admin)) {
        throw new APIError('FORBIDDEN', { message: 'Forbidden' });
    }

    if (READ_PATHS.includes(ctx.path)) {
        return;
    }

    if (ctx.path === USE_PASSKEY_PATH) {
        const isTheirs = await db.$count(
            passkey,
            and(
                eq(passkey.userId, user.id),
                eq(passkey.credentialID, String(ctx.body?.response?.id))
            )
        );
        if (!isTheirs) {
            throw new APIError('FORBIDDEN', {
                message: "That passkey isn't on your account.",
            });
        }
        return;
    }

    if (hasAdminAccess({ passkeyUsedAt: session.passkeyUsedAt })) {
        return;
    }
    const isFirst =
        ADD_PATHS.includes(ctx.path) &&
        !(await db.$count(passkey, eq(passkey.userId, user.id)));
    if (!isFirst) {
        throw new APIError('FORBIDDEN', {
            message: 'Use your passkey first, then try again.',
        });
    }
    const age = Date.now() - new Date(session.createdAt).getTime();
    if (age >= FIRST_PASSKEY_MAX_AGE * 1000) {
        throw new APIError('FORBIDDEN', {
            message: 'Sign out and back in, then add your passkey.',
        });
    }
}

/** Runs after a passkey request, and does nothing if it failed. */
export async function finishPasskeyRequest(
    db: Database,
    ctx: AuthContext,
    alert: (message: string) => void
): Promise<void> {
    if (
        ![SAVE_PATH, REMOVE_PATH, USE_PASSKEY_PATH].includes(ctx.path) ||
        isAPIError(ctx.context.returned)
    ) {
        return;
    }

    const token = await ctx.getSignedCookie(
        ctx.context.authCookies.sessionToken.name,
        ctx.context.secret
    );
    if (!token) {
        return;
    }

    // Using a passkey starts a new session, so end the old one.
    if (ctx.path === USE_PASSKEY_PATH) {
        await ctx.context.internalAdapter.deleteSession(token);
        return;
    }

    const found = await ctx.context.internalAdapter.findSession(token);
    if (!found) {
        return;
    }
    if (ctx.path === SAVE_PATH) {
        alert(
            `An admin added a passkey. If that wasn't you, run remove-passkeys on the server. User ID: ${found.user.id}`
        );
        return;
    }
    // The passkey may be on a lost device that has admin pages open.
    await db
        .update(sessionTable)
        .set({ passkeyUsedAt: null })
        .where(
            and(
                eq(sessionTable.userId, found.user.id),
                ne(sessionTable.token, token)
            )
        );
}
