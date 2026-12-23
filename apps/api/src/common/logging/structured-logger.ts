import { LoggerService } from '@nestjs/common';

const REDACTED_KEYS = new Set([
  'password',
  'passwordhash',
  'codehash',
  'otp',
  'demootp',
  'pickupcode',
  'accesstoken',
  'token',
  'authorization',
  'jwt_secret',
  'gemini_api_key',
  'database_url',
  'direct_url',
]);

/** Recursively masks secret fields before serializing structured logs. */
export function redactLogMetadata(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redactLogMetadata(item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(key.toLowerCase())) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactLogMetadata(val);
      }
    }
    return out;
  }
  return value;
}

export function formatStructuredLog(
  level: 'log' | 'error' | 'warn' | 'debug' | 'verbose',
  message: unknown,
  context?: string,
  extra?: Record<string, unknown>,
): string {
  const entry: Record<string, unknown> = {
    timestamp: new Date().toISOString(),
    level,
    ...(context ? { context } : {}),
    message: typeof message === 'string' ? message : redactLogMetadata(message),
    ...(extra ? (redactLogMetadata(extra) as Record<string, unknown>) : {}),
  };
  return JSON.stringify(entry);
}

/** Zero-dependency JSON structured logger for non-development deployments. */
export class StructuredLogger implements LoggerService {
  constructor(private readonly jsonOutput: boolean) {}

  log(message: unknown, context?: string) {
    this.emit('log', message, context);
  }

  error(message: unknown, trace?: string, context?: string) {
    this.emit('error', message, context, trace ? { trace } : undefined);
  }

  warn(message: unknown, context?: string) {
    this.emit('warn', message, context);
  }

  debug(message: unknown, context?: string) {
    this.emit('debug', message, context);
  }

  verbose(message: unknown, context?: string) {
    this.emit('verbose', message, context);
  }

  private emit(
    level: 'log' | 'error' | 'warn' | 'debug' | 'verbose',
    message: unknown,
    context?: string,
    extra?: Record<string, unknown>,
  ) {
    if (!this.jsonOutput) {
      const prefix = context ? `[${context}] ` : '';
      const line = `${prefix}${typeof message === 'string' ? message : JSON.stringify(redactLogMetadata(message))}`;
      if (level === 'error') {
        console.error(line, extra?.trace ?? '');
      } else if (level === 'warn') {
        console.warn(line);
      } else {
        console.log(line);
      }
      return;
    }

    const line = formatStructuredLog(level, message, context, extra);
    if (level === 'error') {
      process.stderr.write(`${line}\n`);
    } else {
      process.stdout.write(`${line}\n`);
    }
  }
}
