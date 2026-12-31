import { createHash } from 'node:crypto';

import type { Logger } from './logger.js';
import { answerInTime, type Redis } from './redis.js';
import { HTTPException } from 'hono/http-exception';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

interface Limit {
    max: number;
    seconds: number;
    message: string;
}

/** What one person, or one email address, can do. */
const LIMITS = {
    /** Sign-up and reset codes, by email address. */
    codes: {
        max: 5,
        seconds: HOUR,
        message: 'Too many codes for this email. Try again in an hour.',
    },
    /** Separate, so nobody can use up someone else's sign-in codes. */
    signInCodes: {
        max: 10,
        seconds: HOUR,
        message: 'Too many codes. Try again in an hour.',
    },
    wrongPasswords: {
        max: 5,
        seconds: 15 * MINUTE,
        message: 'Too many wrong passwords. Try again in 15 minutes.',
    },
    lookups: {
        max: 200,
        seconds: DAY,
        message:
            "You've looked up a lot of new books today. Try again tomorrow.",
    },
    avatars: {
        max: 10,
        seconds: HOUR,
        message: 'Too many new photos. Try again in an hour.',
    },
    requests: {
        max: 600,
        seconds: MINUTE,
        message: 'Too many requests. Try again in a minute.',
    },
} satisfies Record<string, Limit>;

/** The login library checks this one itself. */
export const SIGN_UPS_PER_IP = { max: 10, window: HOUR };

interface DailyTotal {
    max: number;
    label: string;
    timeZone: string;
}

/** Totals for everyone together. */
const DAILY_TOTALS = {
    /** Leaves room for sign-in codes, which don't count here. */
    codes: { max: 50, label: 'sign-up and reset codes', timeZone: 'UTC' },
    /** What our Resend plan sends. */
    emails: { max: 100, label: 'emails', timeZone: 'UTC' },
    /** Google starts a new day at midnight Pacific time. */
    google: {
        max: 1000,
        label: 'Google Books requests',
        timeZone: 'America/Los_Angeles',
    },
} satisfies Record<string, DailyTotal>;

const CLOSE_TO_LIMIT = 0.8;

type LimitName = keyof typeof LIMITS;
type DailyTotalName = keyof typeof DAILY_TOTALS;

export type Limits = ReturnType<typeof createLimits>;

/** Hashed, so email addresses aren't kept in Redis. */
function limitKey(name: LimitName, id: string): string {
    return `limit:${name}:${createHash('sha256').update(id).digest('hex')}`;
}

function totalKey(name: DailyTotalName): string {
    const today = new Date().toLocaleDateString('en-CA', {
        timeZone: DAILY_TOTALS[name].timeZone,
    });
    return `total:${name}:${today}`;
}

/** Counts kept in Redis. When it's down, nothing is refused. */
export function createLimits(
    redis: Redis,
    logger: Logger,
    alert: (message: string) => void
) {
    /**
     * Adds one to a count that starts again `seconds` after its first use.
     * Null when Redis is down.
     */
    async function count(key: string, seconds: number) {
        try {
            const [, total, resetsIn] = await answerInTime(
                redis
                    .multi()
                    .set(key, 0, {
                        expiration: { type: 'EX', value: seconds },
                        condition: 'NX',
                    })
                    .incr(key)
                    .ttl(key)
                    .execTyped()
            );
            return { total, resetsIn };
        } catch {
            return null;
        }
    }

    /** Counts one use, and returns a message when it's over the limit. */
    async function refusal(
        name: LimitName,
        id: string
    ): Promise<string | null> {
        const { max, seconds, message } = LIMITS[name];
        const used = await count(limitKey(name, id), seconds);
        if (!used || used.total <= max) {
            return null;
        }
        logger.warn({ limit: name }, 'Over a limit');
        return message;
    }

    return {
        count,
        refusal,

        /** Counts one use, and throws a 429 when it's over the limit. */
        async check(name: LimitName, id: string): Promise<void> {
            const message = await refusal(name, id);
            if (message) {
                throw new HTTPException(429, { message });
            }
        },

        async clear(name: LimitName, id: string): Promise<void> {
            try {
                await answerInTime(redis.del(limitKey(name, id)));
            } catch {
                // It runs out on its own.
            }
        },

        /** Counts one toward today's total. Alerts at 80% and when it's used up. */
        async addToday(name: DailyTotalName): Promise<void> {
            const { max, label } = DAILY_TOTALS[name];
            const used = await count(totalKey(name), DAY);
            if (used?.total === Math.ceil(max * CLOSE_TO_LIMIT)) {
                alert(`Getting close: ${used.total} of ${max} ${label} today.`);
            } else if (used?.total === max) {
                alert(`Used up: all ${max} ${label} for today.`);
            }
        },

        async isUsedUpToday(name: DailyTotalName): Promise<boolean> {
            try {
                const used = Number(
                    await answerInTime(redis.get(totalKey(name)))
                );
                return used >= DAILY_TOTALS[name].max;
            } catch {
                return false;
            }
        },

        /** Sends `message` when this happens `times` times within an hour. */
        async alertAt(
            times: number,
            name: string,
            message: string
        ): Promise<void> {
            const seen = await count(`alert:${name}`, HOUR);
            if (seen?.total === times) {
                alert(message);
            }
        },
    };
}
