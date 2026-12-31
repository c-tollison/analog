import { auth } from './init.js';
import { isAPIError } from 'better-auth/api';
import { HTTPException } from 'hono/http-exception';

const MAX_WRONG = 5;
const WINDOW_MS = 15 * 60_000;

/** When each person's recent wrong passwords were. */
const wrongTries = new Map<string, number[]>();

/**
 * Checks the signed-in user's password before something that can't be undone.
 * Allows five wrong tries in 15 minutes.
 */
export async function confirmPassword(
    userId: string,
    password: string,
    headers: Headers
): Promise<void> {
    const cutoff = Date.now() - WINDOW_MS;
    const recent = (wrongTries.get(userId) ?? []).filter((at) => at > cutoff);
    if (recent.length >= MAX_WRONG) {
        throw new HTTPException(429, {
            message: 'Too many wrong passwords. Try again in 15 minutes.',
        });
    }

    // Counted before the check, so many tries at once can't get past the limit.
    wrongTries.set(userId, [...recent, Date.now()]);
    try {
        await auth().api.verifyPassword({ body: { password }, headers });
    } catch (error) {
        if (isAPIError(error) && error.statusCode === 400) {
            throw new HTTPException(400, { message: 'Wrong password' });
        }
        throw error;
    }
    wrongTries.delete(userId);
}
