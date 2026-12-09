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
});
