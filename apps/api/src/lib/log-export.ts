import { hidePrivateData } from '@analog/types';

import type { Config } from './config.js';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import {
    BatchLogRecordProcessor,
    LoggerProvider,
} from '@opentelemetry/sdk-logs';
import pino from 'pino';
import { z } from 'zod';

// Shorter than the time a stopping container gets to finish.
const SEND_TIMEOUT_MS = 3_000;

const LogLineSchema = z.looseObject({
    level: z.number(),
    time: z.number(),
    msg: z.string().optional(),
    err: z
        .object({ type: z.string(), message: z.string() })
        .optional()
        .catch(undefined),
});

/**
 * Sends each log line on through OpenTelemetry. PostHog gets them today. To use
 * another service, change the address and key here.
 */
export function createLogExport({ posthog }: Config) {
    const provider = new LoggerProvider({
        resource: resourceFromAttributes({ 'service.name': 'analog-api' }),
        processors: [
            new BatchLogRecordProcessor({
                exporter: new OTLPLogExporter({
                    url: `${posthog.host}/i/v1/logs`,
                    headers: { Authorization: `Bearer ${posthog.token}` },
                    timeoutMillis: SEND_TIMEOUT_MS,
                }),
            }),
        ],
    });
    const otel = provider.getLogger('pino');

    return {
        write(line: string) {
            const { level, time, msg, err, ...details } = LogLineSchema.parse(
                JSON.parse(line)
            );
            const { body, ...attributes } = hidePrivateData({
                // Nested details can hold database values, so they stay here.
                ...Object.fromEntries(
                    Object.entries(details).filter(
                        ([, value]) => typeof value !== 'object'
                    )
                ),
                // The name PostHog looks for to link a log to a person.
                posthogDistinctId: details.userId,
                'exception.type': err?.type,
                'exception.message': err?.message,
                body: msg,
            });
            otel.emit({
                timestamp: time,
                // Pino counts 10 to 60 and OpenTelemetry counts 1 to 21.
                severityNumber: (level / 10 - 1) * 4 + 1,
                severityText: pino.levels.labels[level],
                body,
                attributes,
            });
        },
        shutdown: () => provider.shutdown(),
    };
}
