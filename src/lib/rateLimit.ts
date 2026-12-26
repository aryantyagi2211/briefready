import crypto from 'node:crypto';

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_MAX_REQUESTS = 12;
const CLEANUP_THRESHOLD = 200;
const REDIS_TIMEOUT_MS = 2_000;
const REDIS_KEY_PREFIX = 'br:rl:';

const requestLog = new Map<string, number[]>();

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
}

export interface RateLimitOptions {
  maxRequests?: number;
  windowMs?: number;
  keyPrefix?: string;
}

function getUpstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) {
    return null;
  }
  return { url: url.replace(/\/+$/, ''), token };
}

function hashRateLimitBucket(key: string): string {
  return crypto
    .createHash('sha256')
    .update(key.trim() || 'local')
    .digest('hex')
    .slice(0, 24);
}

async function upstashCommand<T>(
  config: { url: string; token: string },
  command: string[]
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REDIS_TIMEOUT_MS);

  try {
    const res = await fetch(config.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`Upstash Redis request failed with status ${res.status}`);
    }

    const data = (await res.json()) as { result: T; error?: string };
    if (data.error) {
      throw new Error(`Upstash Redis error: ${data.error}`);
    }
    return data.result;
  } finally {
    clearTimeout(timer);
  }
}

function pruneExpired(now: number, windowMs: number): void {
  const cutoff = now - windowMs;
  for (const [key, timestamps] of requestLog.entries()) {
    const active = timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      requestLog.delete(key);
    } else if (active.length !== timestamps.length) {
      requestLog.set(key, active);
    }
  }
}

/**
 * In-memory sliding-window rate limiter keyed by client identifier (e.g. IP).
 * Defaults to 12 requests per 60 seconds per key.
 */
export function checkRateLimit(
  key: string,
  options: RateLimitOptions = {}
): RateLimitResult {
  const maxRequests = options.maxRequests ?? DEFAULT_MAX_REQUESTS;
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
  const now = Date.now();
  const normalizedKey = `${options.keyPrefix ?? ''}${key.trim() || 'local'}`;
  const cutoff = now - windowMs;

  if (requestLog.size >= CLEANUP_THRESHOLD) {
    pruneExpired(now, windowMs);
  }

  const existing = requestLog.get(normalizedKey) ?? [];
  const active = existing.filter((ts) => ts > cutoff);

  if (active.length >= maxRequests) {
    const oldestActive = active[0];
    const msUntilReset = Math.max(0, oldestActive + windowMs - now);
    const retryAfterSec = Math.max(1, Math.ceil(msUntilReset / 1000));
    requestLog.set(normalizedKey, active);
    return {
      allowed: false,
      retryAfterSec,
    };
  }

  active.push(now);
  requestLog.set(normalizedKey, active);

  return {
    allowed: true,
    retryAfterSec: 0,
  };
}

/**
 * Distributed atomic rate limiter using Upstash Redis REST (`INCR` + `EXPIRE`
 * on first hit, keyed by hashed IP + fixed time window).
 * Falls back gracefully to the in-memory limiter if Redis is not configured
 * or temporarily unreachable.
 */
export async function checkRateLimitAsync(
  key: string,
  options: RateLimitOptions = {}
): Promise<RateLimitResult> {
  const upstash = getUpstashConfig();
  if (!upstash) {
    return checkRateLimit(key, options);
  }

  const maxRequests = options.maxRequests ?? DEFAULT_MAX_REQUESTS;
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
  const prefix = options.keyPrefix ?? REDIS_KEY_PREFIX;
  const now = Date.now();
  const windowIndex = Math.floor(now / windowMs);
  const bucket = hashRateLimitBucket(key);
  const redisKey = `${prefix}${bucket}:${windowIndex}`;
  const ttlSec = Math.max(1, Math.ceil(windowMs / 1000));

  try {
    const count = await upstashCommand<number>(upstash, ['INCR', redisKey]);
    if (count === 1) {
      await upstashCommand<number>(upstash, ['EXPIRE', redisKey, String(ttlSec)]);
    }

    if (count > maxRequests) {
      const msUntilReset = Math.max(0, (windowIndex + 1) * windowMs - now);
      const retryAfterSec = Math.max(1, Math.ceil(msUntilReset / 1000));
      return {
        allowed: false,
        retryAfterSec,
      };
    }

    return {
      allowed: true,
      retryAfterSec: 0,
    };
  } catch (err) {
    const safeName = err instanceof Error ? err.name : 'UnknownError';
    console.warn(
      '[BriefReady RateLimit] Redis unavailable, falling back to local limiter:',
      { name: safeName }
    );
    return checkRateLimit(key, options);
  }
}

/**
 * Helper to extract a client IP key from incoming request headers.
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const firstIp = forwarded.split(',')[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }

  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) {
    return realIp;
  }

  return 'local';
}
