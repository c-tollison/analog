import { Stage } from '@analog/types';

import { getRequestInfo } from './request-info.js';
import pino, { type DestinationStream } from 'pino';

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

interface LoggerOptions {
    stage: Stage;
    /** Gets everything logged as an error. */
    onError: (error: Error, logMessage?: string) => void;
    /** Gets a copy of every log line. */
    logExport: DestinationStream | undefined;
}

export function createLogger({ stage, onError, logExport }: LoggerOptions) {
    const isDev = stage === Stage.Local;
    const level = process.env.LOG_LEVEL ?? (isDev ? 'debug' : 'info');
    const output = isDev
        ? pino.transport({ target: 'pino-pretty', options: { colorize: true } })
        : pino.destination(1);

    return pino(
        {
            level,
            base: { service: 'analog-api', stage },
            redact: REDACT_PATHS,
            mixin: getRequestInfo,
            hooks: {
                logMethod(args, method, lineLevel) {
                    if (lineLevel >= ERROR_LEVEL) {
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
        },
        logExport
            ? pino.multistream([
                  { stream: output, level: 'trace' },
                  { stream: logExport, level: 'trace' },
              ])
            : output
    );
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
