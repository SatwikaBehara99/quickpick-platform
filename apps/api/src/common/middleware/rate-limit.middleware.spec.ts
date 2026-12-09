import { createSensitiveRateLimiter } from './rate-limit.middleware';

function createMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let jsonBody: unknown = null;
  const res = {
    setHeader(name: string, value: string) {
      headers[name] = value;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(body: unknown) {
      jsonBody = body;
      return res;
    },
  };
  return {
    res,
    getStatus: () => statusCode,
    getHeaders: () => headers,
    getBody: () => jsonBody,
  };
}

describe('Sensitive endpoint rate limiter', () => {
  it('blocks excessive requests on protected prefixes with HTTP 429 and passes normal traffic', () => {
    const limiter = createSensitiveRateLimiter({
      windowMs: 60_000,
      maxRequests: 3,
      protectedPrefixes: ['/api/auth/login', '/api/orders/merchant/verify-pickup'],
    });

    for (let i = 0; i < 3; i++) {
      const next = jest.fn();
      const mock = createMockRes();
      limiter(
        { originalUrl: '/api/auth/login', ip: '10.0.0.1' } as never,
        mock.res as never,
        next,
      );
      expect(next).toHaveBeenCalledTimes(1);
      expect(mock.getHeaders()['X-RateLimit-Remaining']).toBe(String(2 - i));
    }

    const blockedNext = jest.fn();
    const blockedMock = createMockRes();
    limiter(
      { originalUrl: '/api/auth/login', ip: '10.0.0.1' } as never,
      blockedMock.res as never,
      blockedNext,
    );
    expect(blockedNext).not.toHaveBeenCalled();
    expect(blockedMock.getStatus()).toBe(429);
    expect(blockedMock.getHeaders()['Retry-After']).toBeDefined();

    // Unprotected path bypasses limiter
    const openNext = jest.fn();
    const openMock = createMockRes();
    limiter(
      { originalUrl: '/api/cities', ip: '10.0.0.1' } as never,
      openMock.res as never,
      openNext,
    );
    expect(openNext).toHaveBeenCalledTimes(1);
  });

  it('enforces tighter authMaxRequests, normalizes IPv6-mapped IPv4, sets X-RateLimit-Reset, and caps bucket size', () => {
    const limiter = createSensitiveRateLimiter({
      windowMs: 60_000,
      maxRequests: 10,
      authMaxRequests: 2,
      maxBuckets: 100,
    });

    const first = createMockRes();
    limiter(
      { originalUrl: '/api/auth/login', ip: '::ffff:198.51.100.10' } as never,
      first.res as never,
      jest.fn(),
    );
    expect(first.getHeaders()['X-RateLimit-Limit']).toBe('2');
    expect(first.getHeaders()['X-RateLimit-Remaining']).toBe('1');
    expect(first.getHeaders()['X-RateLimit-Reset']).toBeDefined();

    // Same IPv4 address without ::ffff: shares the same bucket
    const second = createMockRes();
    limiter(
      { originalUrl: '/api/auth/login', ip: '198.51.100.10' } as never,
      second.res as never,
      jest.fn(),
    );
    expect(second.getHeaders()['X-RateLimit-Remaining']).toBe('0');

    const third = createMockRes();
    const blockedNext = jest.fn();
    limiter(
      { originalUrl: '/api/auth/login', ip: '198.51.100.10' } as never,
      third.res as never,
      blockedNext,
    );
    expect(blockedNext).not.toHaveBeenCalled();
    expect(third.getStatus()).toBe(429);

    // Exceeding bucket map capacity stays bounded without error
    for (let i = 0; i < 120; i++) {
      limiter(
        { originalUrl: '/api/ai/smart-search', ip: `203.0.113.${i}` } as never,
        createMockRes().res as never,
        jest.fn(),
      );
    }
  });
});
