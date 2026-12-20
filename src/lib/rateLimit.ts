const WINDOW_MS = 60_000;
const MAX_REQUESTS = 12;
const CLEANUP_THRESHOLD = 200;

const requestLog = new Map<string, number[]>();

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
}

function pruneExpired(now: number): void {
  const cutoff = now - WINDOW_MS;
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
 * Allows up to 12 requests per 60 seconds per key.
 */
export function checkRateLimit(key: string): RateLimitResult {
  const now = Date.now();
  const normalizedKey = key.trim() || 'local';
  const cutoff = now - WINDOW_MS;

  if (requestLog.size >= CLEANUP_THRESHOLD) {
    pruneExpired(now);
  }

  const existing = requestLog.get(normalizedKey) ?? [];
  const active = existing.filter((ts) => ts > cutoff);

  if (active.length >= MAX_REQUESTS) {
    const oldestActive = active[0];
    const msUntilReset = Math.max(0, oldestActive + WINDOW_MS - now);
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
