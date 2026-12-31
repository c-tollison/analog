import { alias, asc, type Column, eq, inArray, schema, sql } from '@analog/db';
import { ProgressStatus } from '@analog/types';

import type { Transaction } from './books.js';
import { db } from './init.js';

// Ratings and reviews only count once the item is finished. Un-marking keeps
// them stored but hidden, so every read goes through these.
export const isCompleted = sql`${schema.progress.status} = ${ProgressStatus.Completed}`;

export function whenCompleted<T>(column: Column) {
    return sql<T | null>`case when ${isCompleted} then ${column} end`;
}

/**
 * Recounts the items' saves and ratings from everyone's progress. Run it after
 * anything changes their progress. It locks the items first, so two recounts
 * at once run one after the other, and the last one sees every change.
 */
export async function refreshItemStats(
    catalogItemIds: string[],
    tx?: Transaction
): Promise<void> {
    if (!tx) {
        await db().transaction((own) => refreshItemStats(catalogItemIds, own));
        return;
    }
    const { catalogItem, progress } = schema;
    await tx
        .select({ id: catalogItem.id })
        .from(catalogItem)
        .where(inArray(catalogItem.id, catalogItemIds))
        .orderBy(asc(catalogItem.id))
        .for('update');

    const counted = alias(catalogItem, 'counted');
    // A left join, so an item nobody has saved goes back to zero.
    const stats = tx
        .select({
            id: counted.id,
            saveCount: sql<number>`count(${progress.status})::int`.as(
                'new_save_count'
            ),
            ratingCount:
                sql<number>`count(${whenCompleted(progress.rating)})::int`.as(
                    'new_rating_count'
                ),
            ratingAverage: sql<
                number | null
            >`avg(${whenCompleted(progress.rating)})::real`.as(
                'new_rating_average'
            ),
        })
        .from(counted)
        .leftJoin(progress, eq(progress.catalogItemId, counted.id))
        .where(inArray(counted.id, catalogItemIds))
        .groupBy(counted.id)
        .as('stats');
    await tx
        .update(catalogItem)
        .set({
            saveCount: sql`${stats.saveCount}`,
            ratingCount: sql`${stats.ratingCount}`,
            ratingAverage: sql`${stats.ratingAverage}`,
        })
        .from(stats)
        .where(eq(catalogItem.id, stats.id));
}
