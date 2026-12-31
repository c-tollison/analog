import type { DeleteAccountSchema } from '@analog/types';
import { api, unwrap } from '@/lib/api';
import { useSearchStore } from '@/stores/search';
import { useSessionStore } from '@/stores/session';

import { useMutation, useQuery } from '@tanstack/vue-query';
import type { z } from 'zod';

export const ACCOUNT_KEY = ['account'] as const;

/** The shelves the signed-in user owns and shares, with who else is on each. */
export function useSharedShelves() {
    return useQuery({
        queryKey: [...ACCOUNT_KEY, 'shared-shelves'],
        queryFn: async () => unwrap(await api.account['shared-shelves'].$get()),
        select: (rows) => {
            const shelves = new Map<
                string,
                { id: string; name: string; people: typeof rows }
            >();
            for (const row of rows) {
                const shelf = shelves.get(row.collectionId) ?? {
                    id: row.collectionId,
                    name: row.collectionName,
                    people: [],
                };
                shelf.people.push(row);
                shelves.set(shelf.id, shelf);
            }
            return [...shelves.values()];
        },
        // Someone may have joined or left since the page was last open.
        staleTime: 0,
    });
}

/** Deletes the signed-in user's account and signs them out. */
export function useDeleteAccount() {
    const sessionStore = useSessionStore();
    const searchStore = useSearchStore();

    return useMutation({
        mutationFn: async (values: z.output<typeof DeleteAccountSchema>) =>
            unwrap(await api.account.$delete({ json: values })),
        onSuccess: () => {
            searchStore.clearRecent();
            sessionStore.clear();
        },
    });
}
