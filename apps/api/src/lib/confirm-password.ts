import { auth, limits } from './init.js';
import { isAPIError } from 'better-auth/api';
import { HTTPException } from 'hono/http-exception';

/**
 * Checks the signed-in user's password before something that can't be undone.
 * Allows five wrong tries in 15 minutes.
 */
export async function confirmPassword(
    userId: string,
    password: string,
    headers: Headers
): Promise<void> {
    // Counted before the check, so many tries at once can't get past the limit.
    await limits().check('wrongPasswords', userId);
    try {
        await auth().api.verifyPassword({ body: { password }, headers });
    } catch (error) {
        if (isAPIError(error) && error.statusCode === 400) {
            throw new HTTPException(400, { message: 'Wrong password' });
        }
        throw error;
    }
    await limits().clear('wrongPasswords', userId);
}
