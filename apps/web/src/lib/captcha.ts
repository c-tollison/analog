const CAPTCHA_FAILED =
    "We couldn't check that you're not a bot. Turn off any ad blocker for this page, reload it and try again.";

// From the login library's captcha plugin.
const CAPTCHA_ERROR_CODES = [
    'VERIFICATION_FAILED',
    'MISSING_RESPONSE',
    'UNKNOWN_ERROR',
];

/** The part of `CaptchaCheck` that forms use. */
export interface Captcha {
    takeToken: () => Promise<string | null>;
}

interface AuthResult {
    error: { code?: string; message?: string } | null;
}

/**
 * Sends a login request with a captcha token. Returns a message when it
 * fails, and `fallback` when the server didn't send one.
 */
export async function sendWithCaptcha(
    captcha: Captcha | null,
    send: (options: { headers: Record<string, string> }) => Promise<AuthResult>,
    fallback: string
): Promise<string | undefined> {
    const token = await captcha?.takeToken();
    if (!token) {
        return CAPTCHA_FAILED;
    }
    const { error } = await send({ headers: { 'x-captcha-response': token } });
    if (!error) {
        return undefined;
    }
    return error.code && CAPTCHA_ERROR_CODES.includes(error.code)
        ? CAPTCHA_FAILED
        : (error.message ?? fallback);
}
