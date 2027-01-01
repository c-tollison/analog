import { eq, schema } from '@analog/db';

import { loadConfig } from '../lib/config.js';
import { close, db, init, logger } from '../lib/init.js';
import { z } from 'zod';

// Removes a user's passkeys and signs them out everywhere, for a lost device
// or a passkey they didn't add. They can then add a new one.
// Usage: remove-passkeys <email>

const { adminAction, passkey, session, user } = schema;

const ArgsSchema = z.tuple([z.email().toLowerCase()]);

async function main() {
    const args = ArgsSchema.safeParse(process.argv.slice(2));
    if (!args.success) {
        throw new Error('Usage: remove-passkeys <email>');
    }
    const [email] = args.data;

    await init(loadConfig());
    try {
        const [found] = await db()
            .select({ id: user.id })
            .from(user)
            .where(eq(user.email, email));
        if (!found) {
            throw new Error(`No user with email ${email}`);
        }
        const { id } = found;
        const removed = await db().transaction(async (tx) => {
            const rows = await tx
                .delete(passkey)
                .where(eq(passkey.userId, id))
                .returning({ id: passkey.id });
            await tx.delete(session).where(eq(session.userId, id));
            await tx.insert(adminAction).values({
                action: 'remove-passkeys',
                body: { id, removed: rows.length },
            });
            return rows.length;
        });
        logger().info({ id, removed }, 'Passkeys removed');
    } finally {
        await close();
    }
}

main().catch((err) => {
    // biome-ignore lint/suspicious/noConsole: The logger may not have started
    console.error(err);
    process.exitCode = 1;
});
