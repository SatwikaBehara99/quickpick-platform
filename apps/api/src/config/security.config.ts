import { ConfigService } from '@nestjs/config';

const INSECURE_JWT_PLACEHOLDERS = new Set([
  'local-dev-change-me',
  'replace-with-a-strong-random-secret',
  'changeme',
  'secret',
  'quickpick-secret',
]);

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1']);

/** Returns true only when running explicitly in local development or automated test mode. */
export function isDevOrTestEnv(nodeEnv?: string | null): boolean {
  const normalized = (nodeEnv || 'development').trim().toLowerCase();
  return normalized === 'development' || normalized === 'test';
}

/** Resolves and validates JWT_SECRET; rejects missing or weak secrets outside dev/test. */
export function resolveJwtSecret(configService: ConfigService): string {
  const nodeEnv = configService.get<string>('NODE_ENV', 'development');
  const rawSecret = configService.get<string>('JWT_SECRET');
  const secret = (rawSecret ?? '').trim();

  if (isDevOrTestEnv(nodeEnv)) {
    return secret || 'local-dev-change-me';
  }

  if (!secret || secret.length < 32 || INSECURE_JWT_PLACEHOLDERS.has(secret)) {
    throw new Error(
      'JWT_SECRET must be set to a strong non-default value of at least 32 characters outside development/test.',
    );
  }

  return secret;
}

/** Resolves allowed CORS origins; requires explicit HTTPS non-localhost origins outside dev/test. */
export function resolveCorsOrigins(configService: ConfigService): string[] {
  const nodeEnv = configService.get<string>('NODE_ENV', 'development');
  const raw = (configService.get<string>('CORS_ORIGINS') ?? '').trim();

  if (isDevOrTestEnv(nodeEnv) && !raw) {
    return ['http://localhost:3000', 'http://127.0.0.1:3000'];
  }

  const origins = raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (isDevOrTestEnv(nodeEnv)) {
    return origins;
  }

  if (origins.length === 0) {
    throw new Error(
      'CORS_ORIGINS must be explicitly configured with HTTPS origin(s) outside development/test.',
    );
  }

  for (const origin of origins) {
    if (origin === '*') {
      throw new Error('Wildcard "*" is not permitted in CORS_ORIGINS outside development/test.');
    }

    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`Invalid CORS_ORIGINS entry: "${origin}". Expected an exact https:// origin.`);
    }

    if (parsed.protocol !== 'https:') {
      throw new Error(
        `CORS_ORIGINS entry "${origin}" must use https:// outside development/test.`,
      );
    }

    if (LOCAL_HOSTNAMES.has(parsed.hostname.toLowerCase())) {
      throw new Error(
        `CORS_ORIGINS entry "${origin}" cannot target localhost or loopback outside development/test.`,
      );
    }
  }

  return origins;
}

/**
 * Resolves bounded numeric Express trust proxy hops.
 * Rejects blanket `true` so client IPs cannot be spoofed behind arbitrary hops.
 */
export function resolveTrustProxyHops(configService: ConfigService): number {
  const nodeEnv = configService.get<string>('NODE_ENV', 'development');
  const raw = (configService.get<string>('TRUST_PROXY') ?? '').trim().toLowerCase();

  if (!raw) {
    return isDevOrTestEnv(nodeEnv) ? 0 : 1;
  }

  if (raw === 'true' || raw === '*') {
    throw new Error(
      'TRUST_PROXY cannot be set to "true" or "*". Specify an explicit hop count (e.g. 1).',
    );
  }

  if (raw === 'false') {
    return 0;
  }

  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 3) {
    throw new Error(
      'TRUST_PROXY must be an integer between 0 and 3 (use 1 behind a single reverse proxy).',
    );
  }

  return parsed;
}

/** Swagger is enabled in dev/test (unless false) and disabled by default in production unless opted in. */
export function isSwaggerEnabled(configService: ConfigService): boolean {
  const nodeEnv = configService.get<string>('NODE_ENV', 'development');
  const raw = (configService.get<string>('ENABLE_SWAGGER') ?? '').trim().toLowerCase();

  if (isDevOrTestEnv(nodeEnv)) {
    return raw !== 'false';
  }

  return raw === 'true';
}
