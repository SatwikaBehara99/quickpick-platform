import { HttpException, HttpStatus } from '@nestjs/common';
import { HealthController } from './health.controller';

describe('HealthController (QP-12A)', () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;

  afterEach(() => {
    process.env.DATABASE_URL = originalDatabaseUrl;
  });

  it('returns 200 payload with database connected when Prisma ping succeeds', async () => {
    process.env.DATABASE_URL = 'postgresql://localhost:5432/quickpick';
    const prismaMock = {
      $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    };
    const controller = new HealthController(prismaMock as never);

    const res = await controller.check();
    expect(res.status).toBe('ok');
    expect(res.database).toBe('connected');
  });

  it('throws HttpException 503 when PostgreSQL is unreachable', async () => {
    process.env.DATABASE_URL = 'postgresql://localhost:5432/quickpick';
    const prismaMock = {
      $queryRaw: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
    };
    const controller = new HealthController(prismaMock as never);

    let thrown: unknown;
    try {
      await controller.check();
    } catch (err) {
      thrown = err;
    }

    expect(thrown).toBeInstanceOf(HttpException);
    const httpErr = thrown as HttpException;
    expect(httpErr.getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    expect(httpErr.getResponse()).toMatchObject({
      status: 'degraded',
      database: 'unreachable',
    });
  });

  it('throws HttpException 503 when DATABASE_URL is absent', async () => {
    delete process.env.DATABASE_URL;
    const prismaMock = { $queryRaw: jest.fn() };
    const controller = new HealthController(prismaMock as never);

    let thrown: unknown;
    try {
      await controller.check();
    } catch (err) {
      thrown = err;
    }

    expect(thrown).toBeInstanceOf(HttpException);
    const httpErr = thrown as HttpException;
    expect(httpErr.getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    expect(httpErr.getResponse()).toMatchObject({
      status: 'degraded',
      database: 'disconnected',
    });
  });
});
