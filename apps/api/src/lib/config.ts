import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { Stage } from '@analog/types';

import { parse } from 'smol-toml';
import { z } from 'zod';

const StageConfigSchema = z.object({
    appUrl: z.url(),
    server: z.object({
        port: z.number().int(),
    }),
    cors: z.object({
        origins: z.array(z.url()).min(1, 'cors.origins must not be empty'),
    }),
    db: z.object({
        maxConnections: z.number().int().positive(),
        ssl: z.boolean(),
    }),
    email: z.object({
        from: z.string().min(1),
    }),
    posthog: z.object({
        enabled: z.boolean(),
        host: z.url(),
        token: z.string().startsWith('phc_'),
    }),
});

const EnvSchema = z.object({
    STAGE: z.enum(Stage),
    LOG_LEVEL: z
        .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal'])
        .optional(),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    BETTER_AUTH_SECRET: z.string().min(32),
    RESEND_API_KEY: z.string().min(1).optional(),
    GOOGLE_BOOKS_API_KEY: z.string().min(1),
    REDIS_URL: z.url({ protocol: /^rediss?$/ }).optional(),
    TURNSTILE_SECRET_KEY: z.string().min(1).optional(),
});

// The Redis in docker-compose.local.yml.
const LOCAL_REDIS_URL = 'redis://localhost:6380';
// Cloudflare's public test key, which accepts every captcha.
const TEST_TURNSTILE_SECRET_KEY = '1x0000000000000000000000000000000AA';

const REQUIRED_WHEN_DEPLOYED = [
    'RESEND_API_KEY',
    'REDIS_URL',
    'TURNSTILE_SECRET_KEY',
] as const;

type StageConfig = z.infer<typeof StageConfigSchema>;

export type Config = Omit<StageConfig, 'db'> & {
    stage: Stage;
    db: StageConfig['db'] & { url: string };
    auth: { secret: string };
    email: StageConfig['email'] & { resendApiKey: string | undefined };
    googleBooks: { apiKey: string };
    redis: { url: string };
    turnstile: { secretKey: string };
};

const CONFIG_PATH = resolve(import.meta.dirname, '../../config/config.toml');

export function loadConfig(
    env: NodeJS.ProcessEnv = process.env,
    configPath = CONFIG_PATH
): Config {
    const parsedEnv = EnvSchema.parse(env);
    const stage = parsedEnv.STAGE;

    const toml = parse(readFileSync(configPath, 'utf-8'));

    const stageTable = toml[stage];
    if (!stageTable) {
        throw new Error(`No config for stage '${stage}' in ${configPath}`);
    }

    const stageConfig = StageConfigSchema.parse(stageTable);

    const missing = REQUIRED_WHEN_DEPLOYED.filter((name) => !parsedEnv[name]);
    if (stage !== Stage.Local && missing.length) {
        throw new Error(
            `${missing.join(', ')} must be set for stage '${stage}'`
        );
    }

    return {
        stage,
        ...stageConfig,
        db: { ...stageConfig.db, url: parsedEnv.DATABASE_URL },
        auth: { secret: parsedEnv.BETTER_AUTH_SECRET },
        email: { ...stageConfig.email, resendApiKey: parsedEnv.RESEND_API_KEY },
        googleBooks: { apiKey: parsedEnv.GOOGLE_BOOKS_API_KEY },
        redis: { url: parsedEnv.REDIS_URL ?? LOCAL_REDIS_URL },
        turnstile: {
            secretKey:
                parsedEnv.TURNSTILE_SECRET_KEY ?? TEST_TURNSTILE_SECRET_KEY,
        },
    };
}
