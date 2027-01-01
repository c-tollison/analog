import { ApiError } from '@/lib/api';
import { authClient } from '@/lib/auth';
import { useSessionStore } from '@/stores/session';

import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';

export const PASSKEYS_KEY = ['passkeys'] as const;

type AuthError = Awaited<
    ReturnType<typeof authClient.passkey.deletePasskey>
>['error'];

function throwIfFailed(error: AuthError, fallback: string) {
    if (error) {
        throw new ApiError(error.message ?? fallback, error.status);
    }
}

/** The signed-in admin's passkeys. */
export function usePasskeys() {
    return useQuery({
        queryKey: PASSKEYS_KEY,
        queryFn: async () => {
            const { data, error } = await authClient.passkey.listUserPasskeys();
            throwIfFailed(error, 'Unable to load your passkeys.');
            return data ?? [];
        },
    });
}

// Using a passkey starts a new session, so load it again.
function useReload() {
    const queryClient = useQueryClient();
    const sessionStore = useSessionStore();

    return async () => {
        await sessionStore.refresh();
        await queryClient.invalidateQueries({ queryKey: PASSKEYS_KEY });
    };
}

export function useAddPasskey() {
    return useMutation({
        mutationFn: async () => {
            const { error } = await authClient.passkey.addPasskey();
            throwIfFailed(error, 'Unable to add a passkey.');
        },
        onSuccess: useReload(),
    });
}

/** Asks for the passkey, which opens admin pages for the next 12 hours. */
export function useConfirmPasskey() {
    return useMutation({
        mutationFn: async () => {
            const { error } = await authClient.signIn.passkey();
            throwIfFailed(error, 'Unable to check your passkey.');
        },
        onSuccess: useReload(),
    });
}

export function useRemovePasskey() {
    return useMutation({
        mutationFn: async ({ id }: { id: string }) => {
            const { error } = await authClient.passkey.deletePasskey({ id });
            throwIfFailed(error, 'Unable to remove that passkey.');
        },
        onSuccess: useReload(),
    });
}
