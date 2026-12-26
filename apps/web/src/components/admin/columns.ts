import AddedHeader from '@/components/admin/AddedHeader.vue';
import CoverImage from '@/components/CoverImage.vue';
import { Badge } from '@/components/shadcn-components/badge';
import { formatDate } from '@/lib/dates';

import {
    type CellData,
    type ColumnDef,
    type RowData,
    rowSortingFeature,
    type TableFeatures,
    tableFeatures,
} from '@tanstack/vue-table';
import { h } from 'vue';
import { type RouteLocationRaw, RouterLink } from 'vue-router';

declare module '@tanstack/vue-table' {
    interface ColumnMeta<
        in out TFeatures extends TableFeatures,
        in out TData extends RowData,
        TValue extends CellData = CellData,
    > {
        // Classes for the column's header and cells, e.g. to hide it on phones.
        class?: string;
    }
}

// What the admin tables can do. The API pages and filters the rows.
export const adminTableFeatures = tableFeatures({ rowSortingFeature });

export type AdminColumn<T extends RowData> = ColumnDef<
    typeof adminTableFeatures,
    T
>;

// Columns both admin tables share.

/** Only shown on wide screens. The title shows the same details on phones. */
export const WIDE_ONLY = { class: 'hidden md:table-cell' };

export function coverColumn<
    T extends { coverUrl: string | null },
>(): AdminColumn<T> {
    return {
        id: 'cover',
        header: '',
        cell: ({ row }) =>
            h(CoverImage, {
                size: 'sm',
                src: row.original.coverUrl,
                alt: '',
                // Without max-w-none, a squeezed cell on a phone shrinks
                // the cover to nothing.
                class: 'h-12 w-8 max-w-none',
            }),
    };
}

/**
 * The title as a link, with a badge once it's verified. On phones, `details`
 * shows under it in place of the columns that hide.
 */
export function titleColumn<
    T extends { title: string; verifiedAt: string | null },
>(
    to: (row: T) => RouteLocationRaw,
    details: (row: T) => string | null
): AdminColumn<T> {
    return {
        id: 'title',
        header: 'Title',
        meta: { class: 'w-full whitespace-normal md:w-auto' },
        cell: ({ row }) => {
            const text = details(row.original);
            return h('div', { class: 'grid gap-0.5' }, [
                h('div', { class: 'flex flex-wrap items-center gap-x-2' }, [
                    h(
                        RouterLink,
                        {
                            to: to(row.original),
                            class: 'font-medium hover:underline',
                            // The row opens it too.
                            onClick: (event: MouseEvent) =>
                                event.stopPropagation(),
                        },
                        () => row.original.title
                    ),
                    row.original.verifiedAt
                        ? h(Badge, { variant: 'secondary' }, () => 'Verified')
                        : null,
                ]),
                text
                    ? h(
                          'span',
                          { class: 'text-muted-foreground md:hidden' },
                          text
                      )
                    : null,
            ]);
        },
    };
}

/** When it was added. Its header flips between newest and oldest first. */
export function addedColumn<T extends { createdAt: string }>(): AdminColumn<T> {
    return {
        id: 'createdAt',
        accessorFn: (row) => row.createdAt,
        header: ({ column }) =>
            h(AddedHeader, {
                newestFirst: column.getIsSorted() === 'desc',
                onToggle: () => column.toggleSorting(),
            }),
        cell: ({ row }) => formatDate(row.original.createdAt),
        meta: { class: 'hidden sm:table-cell' },
    };
}
