import { eq, schema } from '@analog/db';
import { UserRole } from '@analog/types';

import { loadConfig } from '../lib/config.js';
import { close, db, init, logger, posthog } from '../lib/init.js';
import { sendAlert } from '../lib/posthog.js';
import { z } from 'zod';

// Sets a user's role by email. There is no API for this, so nobody can make
// themselves an admin from the app.
// Usage: set-role <email> <admin|member>

const { adminAction, user } = schema;

const ArgsSchema = z.tuple([
    z.email().transform((email) => email.toLowerCase()),
    z.enum(UserRole),
]);

async function main() {
    const args = ArgsSchema.safeParse(process.argv.slice(2));
    if (!args.success) {
        throw new Error('Usage: set-role <email> <admin|member>');
    }
    const [email, role] = args.data;

    await init(loadConfig());
    try {
        const [found] = await db()
            .select({ id: user.id, role: user.role })
            .from(user)
            .where(eq(user.email, email));
        if (!found) {
            throw new Error(`No user with email ${email}`);
        }
        const { id } = found;
        if (found.role === role) {
            logger().info({ id, role }, 'They already have that role');
            return;
        }
        await db().transaction(async (tx) => {
            await tx.update(user).set({ role }).where(eq(user.id, id));
            await tx
                .insert(adminAction)
                .values({ action: 'set-role', body: { id, role } });
        });
        logger().info({ id, role }, 'Role updated');
        if (role === UserRole.Admin) {
            sendAlert(posthog(), `A user became an admin. User ID: ${id}`);
        }
    } finally {
        await close();
    }
}

main().catch((err) => {
    // biome-ignore lint/suspicious/noConsole: The logger may not have started
    console.error(err);
    process.exitCode = 1;
});
