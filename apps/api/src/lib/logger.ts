import { Stage } from '@analog/types';

import pino from 'pino';

const REDACT_PATHS = [
    'authorization',
    '*.authorization',
    'cookie',
    '*.cookie',
    'password',
    '*.password',
    'secret',
    '*.secret',
    'token',
    '*.token',
    'accessToken',
    '*.accessToken',
    'refreshToken',
    '*.refreshToken',
];

const ERROR_LEVEL = pino.levels.values.error ?? 50;

/** Everything logged as an error is also passed to `onError`. */
export function createLogger(
    stage: Stage,
    onError: (error: Error, logMessage?: string) => void
) {
    const isDev = stage === Stage.Local;

    return pino({
        level: process.env.LOG_LEVEL ?? (isDev ? 'debug' : 'info'),
        base: { service: 'analog-api', stage },
        redact: REDACT_PATHS,
        hooks: {
            logMethod(args, method, level) {
                if (level >= ERROR_LEVEL) {
                    const [details, message]: unknown[] = args;
                    const logMessage = [message, details].find(
                        (arg) => typeof arg === 'string'
                    );
                    onError(
                        getError(details) ?? new Error(logMessage),
                        logMessage
                    );
                }
                method.apply(this, args);
            },
        },
        ...(isDev && {
            transport: {
                target: 'pino-pretty',
                options: { colorize: true },
            },
        }),
    });
}

function getError(details: unknown): Error | undefined {
    return typeof details === 'object' &&
        details !== null &&
        'err' in details &&
        details.err instanceof Error
        ? details.err
        : undefined;
}

export type Logger = ReturnType<typeof createLogger>;
