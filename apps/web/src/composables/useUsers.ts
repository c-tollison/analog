import type {
    UpdatePreferencesSchema,
    UpdateProfileSchema,
} from '@analog/types';
import { ApiError, api, unwrap } from '@/lib/api';
import { authClient } from '@/lib/auth';
import { stopRecording } from '@/lib/posthog';
import { useSessionStore } from '@/stores/session';

import { COLLECTIONS_KEY } from './useCollections';
import {
    type PaginatedListOptions,
    pageLimit,
    usePaginatedList,
} from './usePaginatedList';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import { type MaybeRefOrGetter, toValue } from 'vue';
import type { z } from 'zod';

export const USERS_KEY = ['users'] as const;

/** People whose username starts with, or name contains, `q`. */
export function useUserSearch(
    q: MaybeRefOrGetter<string>,
    {
        limit,
        ...options
    }: PaginatedListOptions & {
        limit?: MaybeRefOrGetter<number | undefined>;
    } = {}
) {
    return usePaginatedList(
        () => [...USERS_KEY, 'search', toValue(q), toValue(limit)],
        async (offset) =>
            unwrap(
                await api.users.$get({
                    query: {
                        q: toValue(q),
                        offset,
                        ...pageLimit(limit),
                    },
                })
            ),
        options
    );
}

/** One person by username, with how the signed-in user relates to them. */
export function useUser(username: MaybeRefOrGetter<string>) {
    return useQuery({
        queryKey: () => [...USERS_KEY, 'detail', toValue(username)],
        queryFn: async () =>
            unwrap(
                await api.users[':username'].$get({
                    param: { username: toValue(username) },
                })
            ),
    });
}

/**
 * Saves the signed-in user's name and username, then reloads the session
 * past its cookie cache and refetches pages that show the name.
 */
export function useUpdateProfile() {
    const queryClient = useQueryClient();
    const sessionStore = useSessionStore();

    return useMutation({
        mutationFn: async (values: z.output<typeof UpdateProfileSchema>) => {
            const { error } = await authClient.updateUser(values);
            if (error) {
                throw new ApiError(
                    error.message ?? 'Unable to save your profile.',
                    error.status
                );
            }
            await sessionStore.refresh();
            await Promise.all(
                [USERS_KEY, COLLECTIONS_KEY].map((queryKey) =>
                    queryClient.invalidateQueries({ queryKey })
                )
            );
        },
    });
}

/**
 * Saves the signed-in user's preferences, like a public profile or screen
 * recordings, then reloads the session.
 */
export function useUpdatePreferences() {
    const queryClient = useQueryClient();
    const sessionStore = useSessionStore();

    return useMutation({
        // Stop right away, even if saving or reloading the session fails.
        onMutate: ({ allowRecordings }) => {
            if (allowRecordings === false) {
                stopRecording();
            }
        },
        mutationFn: async (values: z.infer<typeof UpdatePreferencesSchema>) =>
            unwrap(await api.users.me.preferences.$patch({ json: values })),
        onSuccess: async () => {
            await sessionStore.refresh();
            await queryClient.invalidateQueries({ queryKey: USERS_KEY });
        },
    });
}

/** Uploads a new profile photo for the signed-in user. */
export function useUploadAvatar() {
    const queryClient = useQueryClient();
    const sessionStore = useSessionStore();

    return useMutation({
        mutationFn: async (file: File) =>
            unwrap(await api.users.me.avatar.$put({ form: { file } })),
        onSuccess: async () => {
            await sessionStore.refresh();
            await queryClient.invalidateQueries({ queryKey: USERS_KEY });
        },
    });
}

/** Removes the signed-in user's profile photo. */
export function useRemoveAvatar() {
    const queryClient = useQueryClient();
    const sessionStore = useSessionStore();

    return useMutation({
        mutationFn: async () => unwrap(await api.users.me.avatar.$delete()),
        onSuccess: async () => {
            await sessionStore.refresh();
            await queryClient.invalidateQueries({ queryKey: USERS_KEY });
        },
    });
}
