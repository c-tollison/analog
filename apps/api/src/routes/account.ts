import { and, asc, eq, inArray, ne, schema, sql } from '@analog/db';
import { CollectionRole, DeleteAccountSchema } from '@analog/types';

import type { AppEnv } from '../lib/app-env.js';
import { isOwnerMember, ownerMember } from '../lib/collections.js';
import { confirmPassword } from '../lib/confirm-password.js';
import { userColumns } from '../lib/friends.js';
import { auth, db } from '../lib/init.js';
import { refreshItemStats } from '../lib/progress.js';
import { schemaValidator } from '../lib/validator.js';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';

const { collection, collectionMember, progress, user } = schema;

function shelvesChanged(): never {
    throw new HTTPException(409, {
        message: 'Your shared shelves just changed. Check them and try again.',
    });
}

const account = new Hono<AppEnv>()
    // One row for each person on a shelf the user owns, not counting the user.
    .get('/shared-shelves', async (c) => {
        const me = c.get('user').id;
        const rows = await db()
            .select({
                ...userColumns,
                collectionId: collection.id,
                collectionName: collection.name,
            })
            .from(collection)
            .innerJoin(ownerMember, isOwnerMember)
            .innerJoin(
                collectionMember,
                and(
                    eq(collectionMember.collectionId, collection.id),
                    ne(collectionMember.userId, me)
                )
            )
            .innerJoin(user, eq(user.id, collectionMember.userId))
            .where(eq(ownerMember.userId, me))
            .orderBy(
                asc(collection.name),
                asc(collection.id),
                asc(user.name),
                asc(user.id)
            );
        return c.json(rows);
    })
    .delete('/', schemaValidator('json', DeleteAccountSchema), async (c) => {
        const { password, shelves } = c.req.valid('json');
        const me = c.get('user').id;
        const { headers } = c.req.raw;
        await confirmPassword(me, password, headers);

        const newOwners = new Map(
            shelves.map(({ collectionId, newOwnerId }) => [
                collectionId,
                newOwnerId,
            ])
        );

        await db().transaction(async (tx) => {
            // One account at a time. Two people with the same books would
            // otherwise lock them in a different order and block each other.
            await tx.execute(
                sql`select pg_advisory_xact_lock(hashtext('delete-account'))`
            );

            // Lock everyone involved, so a new owner can't delete their own
            // account halfway through and leave the shelf with nobody.
            const people = [me];
            for (const newOwnerId of newOwners.values()) {
                if (newOwnerId) people.push(newOwnerId);
            }
            await tx
                .select({ id: user.id })
                .from(user)
                .where(inArray(user.id, people))
                .orderBy(asc(user.id))
                .for('update');

            // Locked too, so nobody can join one while it's being deleted.
            const owned = await tx
                .select({ id: collection.id })
                .from(collection)
                .innerJoin(ownerMember, isOwnerMember)
                .where(eq(ownerMember.userId, me))
                .orderBy(asc(collection.id))
                .for('update');
            const ownedIds = owned.map(({ id }) => id);

            const members = await tx
                .select({ collectionId: collectionMember.collectionId })
                .from(collectionMember)
                .where(
                    and(
                        inArray(collectionMember.collectionId, ownedIds),
                        ne(collectionMember.userId, me)
                    )
                );
            // Never delete a shared shelf the user wasn't asked about.
            if (members.some((row) => !newOwners.has(row.collectionId))) {
                shelvesChanged();
            }

            for (const [collectionId, newOwnerId] of newOwners) {
                if (!newOwnerId) continue;
                if (!ownedIds.includes(collectionId)) {
                    shelvesChanged();
                }
                const [moved] = await tx
                    .update(collectionMember)
                    .set({ role: CollectionRole.Owner })
                    .where(
                        and(
                            eq(collectionMember.collectionId, collectionId),
                            eq(collectionMember.userId, newOwnerId),
                            ne(collectionMember.userId, me)
                        )
                    )
                    .returning({ userId: collectionMember.userId });
                if (!moved) {
                    shelvesChanged();
                }
            }

            await tx.delete(collection).where(
                inArray(
                    collection.id,
                    ownedIds.filter((id) => !newOwners.get(id))
                )
            );
            const logged = await tx
                .select({ id: progress.catalogItemId })
                .from(progress)
                .where(eq(progress.userId, me));
            // Everything else that's theirs goes with them.
            await tx.delete(user).where(eq(user.id, me));
            await refreshItemStats(
                logged.map(({ id }) => id),
                tx
            );
        });

        const signedOut = await auth().api.signOut({
            headers,
            returnHeaders: true,
        });
        for (const cookie of signedOut.headers.getSetCookie()) {
            c.header('Set-Cookie', cookie, { append: true });
        }
        return c.body(null, 204);
    });

export default account;
