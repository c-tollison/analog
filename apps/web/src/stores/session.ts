import { authClient, type Session } from '@/lib/auth';
import { setPostHogUser, stopRecording } from '@/lib/posthog';
import { queryClient } from '@/lib/query';

import { defineStore } from 'pinia';
import { computed, shallowRef } from 'vue';

function isExpired(session: Session): boolean {
    return (
        session !== null &&
        new Date(session.session.expiresAt).getTime() <= Date.now()
    );
}

/**
 * The signed-in session. Fetched once and then served from memory, so route
 * guards don't hit the API on every navigation. Use Better Auth's
 * `useSession()` instead if you need its polling and cross-tab refresh.
 */
export const useSessionStore = defineStore('session', () => {
    const cached = shallowRef<Session | undefined>();
    let pending: Promise<Session> | undefined;
    // Counted so a slow response from before a sign-out, or from an older
    // refresh, can't bring the old user back.
    let clears = 0;
    let refreshes = 0;

    const session = computed(() => cached.value ?? null);

    async function load(): Promise<Session> {
        const current = cached.value;
        if (current !== undefined && !isExpired(current)) {
            return current;
        }

        if (pending) {
            return pending;
        }

        const clearsBefore = clears;
        const request: Promise<Session> = authClient
            .getSession()
            .then(async ({ data, error }) => {
                if (clears !== clearsBefore) {
                    return load();
                }

                if (error) {
                    return data;
                }

                if (data && !data.user.emailVerified) {
                    await authClient.signOut();
                    cached.value = null;
                    return null;
                }

                cached.value = data;
                setPostHogUser(data?.user.id, !!data?.user.allowRecordings);
                return data;
            })
            .finally(() => {
                if (pending === request) {
                    pending = undefined;
                }
            });
        pending = request;

        return request;
    }

    /**
     * Refetches the session past Better Auth's cookie cache. Call it after
     * the API changes the user outside Better Auth.
     */
    async function refresh(): Promise<void> {
        const clearsBefore = clears;
        refreshes += 1;
        const thisRefresh = refreshes;
        const { data } = await authClient.getSession({
            query: { disableCookieCache: true },
        });
        if (data && clears === clearsBefore && thisRefresh === refreshes) {
            cached.value = data;
            setPostHogUser(data.user.id, !!data.user.allowRecordings);
        }
    }

    function clear(): void {
        clears += 1;
        cached.value = undefined;
        pending = undefined;
        stopRecording();
        queryClient.clear();
    }

    return { session, load, refresh, clear };
});
