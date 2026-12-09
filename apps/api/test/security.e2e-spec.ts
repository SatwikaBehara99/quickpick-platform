import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { bootstrapAdminUser } from '../prisma/bootstrap-admin.lib';
import { configureApp } from '../src/app.bootstrap';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/database/prisma.service';

describe('Production Security Hardening (e2e)', () => {
  const makeProdConfig = (overrides: Record<string, string | undefined> = {}) => {
    const base: Record<string, string | undefined> = {
      NODE_ENV: 'production',
      JWT_SECRET: 'prod-e2e-verification-secret-at-least-32-chars',
      JWT_EXPIRES_IN: '24h',
      CORS_ORIGINS: 'https://quickpick.example',
      TRUST_PROXY: '1',
      RATE_LIMIT_MAX: '5',
      RATE_LIMIT_AUTH_MAX: '2',
      RATE_LIMIT_WINDOW_MS: '60000',
      DATABASE_URL: process.env.DATABASE_URL,
      ...overrides,
    };
    return {
      get: <T = string>(key: string, fallback?: T): T =>
        (base[key] !== undefined ? base[key] : fallback) as T,
    } as ConfigService;
  };

  let app: INestApplication;
  let prisma: PrismaService;
  let createdAdminId: string | null = null;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ConfigService)
      .useValue(makeProdConfig())
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app, app.get(ConfigService));
    await app.init();

    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (createdAdminId) {
      await prisma.user.deleteMany({ where: { id: createdAdminId } });
    }
    await app.close();
  });

  it('disables Swagger by default in production, sets trust proxy=1, sets security headers, and guards register role', async () => {
    const expressApp = app.getHttpAdapter().getInstance() as {
      get: (setting: string) => unknown;
    };
    expect(expressApp.get('trust proxy')).toBe(1);

    await request(app.getHttpServer()).get('/api/docs').expect(404);

    const healthRes = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);
    expect(healthRes.headers['x-powered-by']).toBeUndefined();
    expect(healthRes.headers['x-frame-options']).toBe('DENY');
    expect(healthRes.headers['x-content-type-options']).toBe('nosniff');
    expect(healthRes.headers['strict-transport-security']).toContain('max-age=31536000');
    expect(healthRes.headers['x-request-id']).toBeDefined();

    // Reject client-supplied admin role escalation field via ValidationPipe forbidNonWhitelisted
    await request(app.getHttpServer())
      .post('/api/auth/register/customer')
      .send({
        email: `escalate.${Date.now()}@example.com`,
        fullName: 'Bad Actor',
        password: 'Password123',
        role: 'ADMIN',
      })
      .expect(400);
  });

  it('returns HTTP 503 on /api/health when PostgreSQL connection fails', async () => {
    const spy = jest
      .spyOn(prisma, '$queryRaw')
      .mockRejectedValueOnce(new Error('DB connection lost'));

    const res = await request(app.getHttpServer())
      .get('/api/health')
      .expect(503);
    expect(res.body).toMatchObject({
      status: 'degraded',
      database: 'unreachable',
    });

    spy.mockRestore();
  });

  it('tracks proxied client IPs independently behind single trusted proxy and enforces 429 limit', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', '203.0.113.11')
      .send({ email: 'nobody1@example.com', password: 'WrongPassword123' })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', '203.0.113.11')
      .send({ email: 'nobody2@example.com', password: 'WrongPassword123' })
      .expect(401);

    // 3rd request from 203.0.113.11 exceeds authMaxRequests=2 -> 429
    const blocked = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', '203.0.113.11')
      .send({ email: 'nobody3@example.com', password: 'WrongPassword123' })
      .expect(429);
    expect(blocked.headers['retry-after']).toBeDefined();

    // Distinct client IP behind proxy still passes rate limiter -> 401 invalid credentials
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', '203.0.113.12')
      .send({ email: 'nobody4@example.com', password: 'WrongPassword123' })
      .expect(401);

    // Anti-spoofing check: changing leftmost spoofed X-Forwarded-For IP cannot bypass 1-hop trust proxy
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', '198.51.100.1, 203.0.113.15')
      .send({ email: 'nobody5@example.com', password: 'WrongPassword123' })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', '198.51.100.2, 203.0.113.15')
      .send({ email: 'nobody6@example.com', password: 'WrongPassword123' })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', '198.51.100.3, 203.0.113.15')
      .send({ email: 'nobody7@example.com', password: 'WrongPassword123' })
      .expect(429);
  });

  it('bootstraps a real hashed ADMIN user safely in PostgreSQL, logs in cleanly, and rejects duplicates', async () => {
    const uniqueEmail = `prod.admin.${Date.now()}@example.com`;
    const adminPassword = 'Prod!Admin#Bootstrap2026';
    const created = await bootstrapAdminUser(prisma, {
      email: uniqueEmail,
      fullName: 'Production Smoke Admin',
      password: adminPassword,
    });
    createdAdminId = created.id;
    expect(created.role).toBe('ADMIN');

    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .set('X-Forwarded-For', '203.0.113.20')
      .send({ email: uniqueEmail, password: adminPassword })
      .expect(200);
    expect(loginRes.body.accessToken).toBeDefined();
    expect(loginRes.body.user.role).toBe('ADMIN');

    await expect(
      bootstrapAdminUser(prisma, {
        email: uniqueEmail,
        fullName: 'Duplicate Attempt',
        password: adminPassword,
      }),
    ).rejects.toThrow(/already exists/i);
  });

  it('fails fast on invalid production JWT_SECRET and CORS_ORIGINS during Nest bootstrap', async () => {
    await expect(
      Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(ConfigService)
        .useValue(makeProdConfig({ JWT_SECRET: 'local-dev-change-me' }))
        .compile(),
    ).rejects.toThrow(/JWT_SECRET/);

    const badCorsModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ConfigService)
      .useValue(makeProdConfig({ CORS_ORIGINS: 'http://localhost:3000' }))
      .compile();

    const badCorsApp = badCorsModule.createNestApplication();
    try {
      expect(() =>
        configureApp(badCorsApp, badCorsApp.get(ConfigService)),
      ).toThrow(/CORS_ORIGINS/);
    } finally {
      await badCorsApp.close();
    }
  });

  it('allows Swagger only when ENABLE_SWAGGER=true in production', async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ConfigService)
      .useValue(makeProdConfig({ ENABLE_SWAGGER: 'true' }))
      .compile();

    const swaggerApp = moduleFixture.createNestApplication();
    const result = configureApp(swaggerApp, swaggerApp.get(ConfigService));
    expect(result.swaggerEnabled).toBe(true);
    await swaggerApp.init();

    await request(swaggerApp.getHttpServer()).get('/api/docs-json').expect(200);
    await swaggerApp.close();
  });
});
