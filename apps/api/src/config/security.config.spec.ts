import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import {
  assertNoSecretCliArgs,
  assertSeedAllowed,
  bootstrapAdminUser,
} from '../../prisma/bootstrap-admin.lib';
import {
  formatStructuredLog,
  redactLogMetadata,
} from '../common/logging/structured-logger';
import {
  isSwaggerEnabled,
  resolveCorsOrigins,
  resolveJwtSecret,
  resolveTrustProxyHops,
} from './security.config';

function makeConfig(values: Record<string, string | undefined>): ConfigService {
  return {
    get: <T = string>(key: string, defaultValue?: T): T => {
      const val = values[key];
      return (val !== undefined ? val : defaultValue) as T;
    },
  } as ConfigService;
}

describe('Security Configuration Helpers (QP-12A)', () => {
  it('enforces strong JWT_SECRET outside development/test and allows fallback only in dev/test', () => {
    expect(resolveJwtSecret(makeConfig({ NODE_ENV: 'development' }))).toBe(
      'local-dev-change-me',
    );

    expect(() =>
      resolveJwtSecret(makeConfig({ NODE_ENV: 'production' })),
    ).toThrow(/JWT_SECRET/);

    expect(() =>
      resolveJwtSecret(
        makeConfig({ NODE_ENV: 'production', JWT_SECRET: 'local-dev-change-me' }),
      ),
    ).toThrow(/JWT_SECRET/);

    expect(() =>
      resolveJwtSecret(
        makeConfig({ NODE_ENV: 'staging', JWT_SECRET: 'too-short-secret' }),
      ),
    ).toThrow(/JWT_SECRET/);

    const strong = 'a-very-strong-random-production-secret-32chars';
    expect(
      resolveJwtSecret(makeConfig({ NODE_ENV: 'production', JWT_SECRET: strong })),
    ).toBe(strong);
  });

  it('validates CORS_ORIGINS strictly outside development/test and rejects localhost/http/wildcard', () => {
    expect(resolveCorsOrigins(makeConfig({ NODE_ENV: 'development' }))).toEqual([
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ]);

    expect(() =>
      resolveCorsOrigins(makeConfig({ NODE_ENV: 'production' })),
    ).toThrow(/CORS_ORIGINS/);

    expect(() =>
      resolveCorsOrigins(makeConfig({ NODE_ENV: 'production', CORS_ORIGINS: '*' })),
    ).toThrow(/Wildcard/);

    expect(() =>
      resolveCorsOrigins(
        makeConfig({
          NODE_ENV: 'production',
          CORS_ORIGINS: 'http://localhost:3000',
        }),
      ),
    ).toThrow(/https:\/\//);

    expect(() =>
      resolveCorsOrigins(
        makeConfig({
          NODE_ENV: 'production',
          CORS_ORIGINS: 'https://localhost:3000',
        }),
      ),
    ).toThrow(/localhost/);

    expect(
      resolveCorsOrigins(
        makeConfig({
          NODE_ENV: 'production',
          CORS_ORIGINS: 'https://app.example.com/, https://admin.example.com',
        }),
      ),
    ).toEqual(['https://app.example.com', 'https://admin.example.com']);
  });

  it('configures bounded Express trust proxy hops and rejects blanket true/*', () => {
    expect(resolveTrustProxyHops(makeConfig({ NODE_ENV: 'development' }))).toBe(0);
    expect(resolveTrustProxyHops(makeConfig({ NODE_ENV: 'production' }))).toBe(1);
    expect(
      resolveTrustProxyHops(makeConfig({ NODE_ENV: 'production', TRUST_PROXY: '2' })),
    ).toBe(2);

    expect(() =>
      resolveTrustProxyHops(
        makeConfig({ NODE_ENV: 'production', TRUST_PROXY: 'true' }),
      ),
    ).toThrow(/TRUST_PROXY/);

    expect(() =>
      resolveTrustProxyHops(
        makeConfig({ NODE_ENV: 'production', TRUST_PROXY: '10' }),
      ),
    ).toThrow(/integer between 0 and 3/);
  });

  it('disables Swagger by default in production and honors explicit ENABLE_SWAGGER=true', () => {
    expect(isSwaggerEnabled(makeConfig({ NODE_ENV: 'development' }))).toBe(true);
    expect(isSwaggerEnabled(makeConfig({ NODE_ENV: 'production' }))).toBe(false);
    expect(
      isSwaggerEnabled(
        makeConfig({ NODE_ENV: 'production', ENABLE_SWAGGER: 'false' }),
      ),
    ).toBe(false);
    expect(
      isSwaggerEnabled(
        makeConfig({ NODE_ENV: 'production', ENABLE_SWAGGER: 'true' }),
      ),
    ).toBe(true);
  });

  it('redacts secret keys in structured JSON logs', () => {
    const cleaned = redactLogMetadata({
      password: 'plain',
      nested: { JWT_SECRET: 'topsecret', GEMINI_API_KEY: 'key', ok: 'yes' },
    }) as Record<string, unknown>;

    expect(cleaned.password).toBe('[REDACTED]');
    expect((cleaned.nested as Record<string, unknown>).JWT_SECRET).toBe('[REDACTED]');
    expect((cleaned.nested as Record<string, unknown>).GEMINI_API_KEY).toBe(
      '[REDACTED]',
    );
    expect((cleaned.nested as Record<string, unknown>).ok).toBe('yes');

    const line = formatStructuredLog('warn', 'test message', 'Auth', {
      token: 'abc',
    });
    expect(JSON.parse(line)).toMatchObject({
      level: 'warn',
      context: 'Auth',
      message: 'test message',
      token: '[REDACTED]',
    });
  });

  it('validates and hashes production admin bootstrap while preventing duplicates and demo secrets', async () => {
    const prismaMock = {
      user: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: 'adm-1',
          email: data.email,
          fullName: data.fullName,
          role: data.role,
          passwordHash: data.passwordHash,
        })),
      },
    };

    const created = await bootstrapAdminUser(prismaMock, {
      email: 'Ops.Admin@Example.com',
      fullName: 'Ops Administrator',
      password: 'Str0ng!Prod#Pass2026',
    });

    expect(created).toEqual({
      id: 'adm-1',
      email: 'ops.admin@example.com',
      fullName: 'Ops Administrator',
      role: 'ADMIN',
      passwordHash: expect.any(String),
    });

    const savedHash = prismaMock.user.create.mock.calls[0][0].data.passwordHash;
    expect(await bcrypt.compare('Str0ng!Prod#Pass2026', savedHash)).toBe(true);

    // Reject duplicate email
    prismaMock.user.findUnique.mockResolvedValueOnce({
      id: 'adm-1',
      email: 'ops.admin@example.com',
      role: 'ADMIN',
    });
    await expect(
      bootstrapAdminUser(prismaMock, {
        email: 'ops.admin@example.com',
        fullName: 'Ops Administrator',
        password: 'Str0ng!Prod#Pass2026',
      }),
    ).rejects.toThrow(/already exists/i);

    // Reject dev seed password and .local demo email
    await expect(
      bootstrapAdminUser(prismaMock, {
        email: 'ops@example.com',
        fullName: 'Ops Admin',
        password: 'QuickPick@2026',
      }),
    ).rejects.toThrow(/Refusing insecure/i);

    await expect(
      bootstrapAdminUser(prismaMock, {
        email: 'admin@quickpick.local',
        fullName: 'Ops Admin',
        password: 'Str0ng!Prod#Pass2026',
      }),
    ).rejects.toThrow(/quickpick\.local/i);

    expect(() => assertNoSecretCliArgs(['--password=leak'])).toThrow(/forbidden/i);
    expect(() => assertNoSecretCliArgs(['-p', 'leak'])).toThrow(/forbidden/i);
    expect(() => assertNoSecretCliArgs(['--password-stdin'])).not.toThrow();

    expect(() => assertSeedAllowed('production')).toThrow(/seed\.ts/i);
    expect(() => assertSeedAllowed(undefined)).toThrow(/seed\.ts/i);
    expect(() => assertSeedAllowed('staging')).toThrow(/seed\.ts/i);
    expect(() => assertSeedAllowed('development')).not.toThrow();

    // Unset or empty NODE_ENV must fail closed (treat as non-development)
    expect(() => resolveJwtSecret(makeConfig({}))).toThrow(/JWT_SECRET/);
    expect(() => resolveCorsOrigins(makeConfig({ NODE_ENV: '' }))).toThrow(/CORS_ORIGINS/);
    expect(isSwaggerEnabled(makeConfig({}))).toBe(false);
    expect(resolveTrustProxyHops(makeConfig({}))).toBe(1);
  });
});
