import { user } from './auth.js';
import { appSchema, createdAt, id } from './primitives.js';
import { index, jsonb, text, uuid } from 'drizzle-orm/pg-core';

// Every change an admin made. Rows are only ever added.
export const adminAction = appSchema.table(
    'admin_action',
    {
        id: id(),
        // Null when it was run on the server, or their account is gone.
        userId: uuid('user_id').references(() => user.id, {
            onDelete: 'set null',
        }),
        // Like `DELETE /api/admin/items/<id>`, or a script's name.
        action: text('action').notNull(),
        // What was sent.
        body: jsonb('body'),
        createdAt: createdAt(),
    },
    (table) => [
        index('admin_action_created_at_idx').on(table.createdAt),
        index('admin_action_user_id_idx').on(table.userId),
    ]
);
