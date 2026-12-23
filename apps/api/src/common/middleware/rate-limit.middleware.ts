import { NextFunction, Request, Response } from 'express';

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  authMaxRequests?: number;
  maxBuckets?: number;
  protectedPrefixes?: string[];
}

interface BucketEntry {
  timestamps: number[];
}

const DEFAULT_PROTECTED_PREFIXES = [
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/otp',
  '/api/orders/merchant/verify-pickup',
  '/api/ai/smart-search',
];

const STRICT_AUTH_PREFIXES = new Set([
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/otp',
  '/api/orders/merchant/verify-pickup',
  '/api/orders/:id/status',
]);

const ORDER_STATUS_PATH_REGEX = /^\/api\/orders\/[^/]+\/status$/;

function normalizeClientIp(rawIp?: string): string {
  if (!rawIp) return 'unknown';
  return rawIp.startsWith('::ffff:') ? rawIp.slice(7) : rawIp;
}

/** Normalizes request paths to lowercase canonical form so casing or extra slashes cannot bypass limits. */
export function normalizeRateLimitPath(rawUrl?: string): string {
  const rawPath = (rawUrl || '').split('?')[0].trim();
  let decoded = rawPath;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    decoded = rawPath;
  }
  const collapsed = decoded.replace(/\/+/g, '/');
  const trimmed = collapsed.length > 1 ? collapsed.replace(/\/+$/, '') : collapsed;
  return trimmed.toLowerCase();
}

/**
 * Single-instance in-memory sliding-window rate limiter for auth, OTP, pickup verification,
 * and AI endpoints. Relies on bounded Express `trust proxy` hops (`req.ip`) and evicts stale/oldest
 * buckets to bound memory. Migrate to Redis / Upstash before running >1 horizontal API replica.
 */
export function createSensitiveRateLimiter(options: RateLimitOptions) {
  const windowMs = Math.max(1000, options.windowMs);
  const defaultMaxRequests = Math.max(1, options.maxRequests);
  const authMaxRequests = options.authMaxRequests
    ? Math.max(1, options.authMaxRequests)
    : defaultMaxRequests;
  const maxBuckets = Math.max(100, options.maxBuckets ?? 5000);
  const prefixes = (options.protectedPrefixes ?? DEFAULT_PROTECTED_PREFIXES).map(
    (p) => normalizeRateLimitPath(p),
  );
  const buckets = new Map<string, BucketEntry>();

  return function sensitiveRateLimitMiddleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ): void {
    const reqPath = normalizeRateLimitPath(req.originalUrl || req.url || '');
    const method = (req.method || 'GET').toUpperCase();

    let matchedRule: string | undefined;
    if (method === 'PATCH' && ORDER_STATUS_PATH_REGEX.test(reqPath)) {
      matchedRule = '/api/orders/:id/status';
    } else {
      matchedRule = prefixes.find(
        (prefix) => reqPath === prefix || reqPath.startsWith(`${prefix}/`),
      );
    }

    if (!matchedRule) {
      next();
      return;
    }

    const limitForPrefix = STRICT_AUTH_PREFIXES.has(matchedRule)
      ? Math.min(defaultMaxRequests, authMaxRequests)
      : defaultMaxRequests;

    const now = Date.now();
    const clientIp = normalizeClientIp(req.ip || req.socket?.remoteAddress);
    const bucketKey = `${clientIp}:${matchedRule}`;
    const existing = buckets.get(bucketKey) ?? { timestamps: [] };
    const recent = existing.timestamps.filter((ts) => now - ts < windowMs);

    const oldestInWindow = recent[0] ?? now;
    const resetEpochSec = Math.ceil((oldestInWindow + windowMs) / 1000);

    if (recent.length >= limitForPrefix) {
      const retryAfterSec = Math.max(1, Math.ceil((oldestInWindow + windowMs - now) / 1000));
      res.setHeader('X-RateLimit-Limit', String(limitForPrefix));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('X-RateLimit-Reset', String(resetEpochSec));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        statusCode: 429,
        message: 'Too many requests. Please wait a moment before retrying.',
      });
      return;
    }

    recent.push(now);
    // Refresh insertion order so LRU eviction removes oldest inactive buckets first
    buckets.delete(bucketKey);
    buckets.set(bucketKey, { timestamps: recent });

    // Prevent unbounded map growth across long-lived single-instance deployments
    if (buckets.size > maxBuckets) {
      const cutoff = now - windowMs;
      for (const [key, entry] of buckets.entries()) {
        if (entry.timestamps.every((ts) => ts < cutoff)) {
          buckets.delete(key);
        }
      }
      while (buckets.size > maxBuckets) {
        const oldestKey = buckets.keys().next().value;
        if (!oldestKey) break;
        buckets.delete(oldestKey);
      }
    }

    res.setHeader('X-RateLimit-Limit', String(limitForPrefix));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, limitForPrefix - recent.length)));
    res.setHeader('X-RateLimit-Reset', String(resetEpochSec));
    next();
  };
}
