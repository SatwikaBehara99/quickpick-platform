import { NextFunction, Request, Response } from 'express';

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  protectedPrefixes?: string[];
}

interface BucketEntry {
  timestamps: number[];
}

const DEFAULT_PROTECTED_PREFIXES = [
  '/api/auth/login',
  '/api/auth/register',
  '/api/orders/merchant/verify-pickup',
  '/api/ai/smart-search',
];

/**
 * Lightweight in-memory sliding-window rate limiter for auth, counter verification,
 * and Gemini AI search endpoints without adding external runtime dependencies.
 */
export function createSensitiveRateLimiter(options: RateLimitOptions) {
  const windowMs = Math.max(1000, options.windowMs);
  const maxRequests = Math.max(1, options.maxRequests);
  const prefixes = options.protectedPrefixes ?? DEFAULT_PROTECTED_PREFIXES;
  const buckets = new Map<string, BucketEntry>();

  return function sensitiveRateLimitMiddleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ): void {
    const reqPath = (req.originalUrl || req.url || '').split('?')[0];
    const matchedPrefix = prefixes.find((prefix) => reqPath.startsWith(prefix));
    if (!matchedPrefix) {
      next();
      return;
    }

    const now = Date.now();
    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
    const bucketKey = `${clientIp}:${matchedPrefix}`;
    const existing = buckets.get(bucketKey) ?? { timestamps: [] };
    const recent = existing.timestamps.filter((ts) => now - ts < windowMs);

    if (recent.length >= maxRequests) {
      const oldestInWindow = recent[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldestInWindow + windowMs - now) / 1000));
      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        statusCode: 429,
        message: 'Too many requests. Please wait a moment before retrying.',
      });
      return;
    }

    recent.push(now);
    buckets.set(bucketKey, { timestamps: recent });

    // Prevent unbounded map growth across long-lived processes
    if (buckets.size > 5000) {
      const cutoff = now - windowMs;
      for (const [key, entry] of buckets.entries()) {
        if (entry.timestamps.every((ts) => ts < cutoff)) {
          buckets.delete(key);
        }
      }
    }

    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - recent.length)));
    next();
  };
}
