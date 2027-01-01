import { hasAdminAccess, SESSION_FIELDS, USER_FIELDS } from '@analog/types';
import { useSessionStore } from '@/stores/session';

import { API_URL } from './env';
import { passkeyClient } from '@better-auth/passkey/client';
import {
    emailOTPClient,
    inferAdditionalFields,
    twoFactorClient,
    usernameClient,
} from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/vue';

export const authClient = createAuthClient({
    baseURL: `${API_URL}/api/auth`,
    plugins: [
        emailOTPClient(),
        twoFactorClient(),
        usernameClient(),
        passkeyClient(),
        inferAdditionalFields({ user: USER_FIELDS, session: SESSION_FIELDS }),
    ],
    fetchOptions: {
        credentials: 'include',
        onSuccess: (ctx) => {
            // Passkeys don't change who is signed in.
            const isPasskey = String(ctx.request.url).includes('/passkey/');
            if (ctx.request.method !== 'GET' && !isPasskey) {
                useSessionStore().clear();
            }
        },
    },
});

export const { signIn, signUp, signOut, useSession, emailOtp, twoFactor } =
    authClient;

export type Session = Awaited<ReturnType<typeof authClient.getSession>>['data'];

type UnauthorizedHandler = () => void;

let unauthorizedHandler: UnauthorizedHandler | undefined;

/** Registered once at startup so this module doesn't need to import the router. */
export function setUnauthorizedHandler(handler: UnauthorizedHandler): void {
    unauthorizedHandler = handler;
}

/**
 * Called when the API refuses a request. Admin access may have ended on another
 * device, so load the session again and the next admin page asks for a passkey.
 */
export function reportForbidden(): void {
    const store = useSessionStore();
    if (hasAdminAccess(store.session?.session)) {
        void store.refresh();
    }
}

/** Called when the API rejects a request because the session is gone. */
export function reportUnauthorized(): void {
    useSessionStore().clear();
    unauthorizedHandler?.();
}
