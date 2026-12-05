import { Redis } from "@upstash/redis";

interface Bucket { count: number; resetsAt: number }
export interface QuotaResult { allowed: boolean; remaining: number; retryAfter: number; configured: boolean }

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 10;
const buckets = new Map<string, Bucket>();
export interface RedisConfig { url: string; token: string }

export function parseRedisConfig(urlValue: string | undefined, tokenValue: string | undefined): RedisConfig | null {
  const url = urlValue?.trim();
  const token = tokenValue?.trim();
  if (!url || !token) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return null;
  } catch {
    return null;
  }
  return { url, token };
}

const redisConfig = parseRedisConfig(process.env.UPSTASH_REDIS_REST_URL, process.env.UPSTASH_REDIS_REST_TOKEN);
// Next/Vercel's server-side fetch implementation does not need the Node
// client's keep-alive hint. Leaving it enabled can make the bundled Undici
// dispatcher reject the request with `invalid onError method`.
const redisClient = redisConfig ? new Redis({
  ...redisConfig,
  keepAlive: false,
  retry: false,
  signal: () => AbortSignal.timeout(2_000),
  // Avoid the Redis client's auto-pipeline dispatcher. It is incompatible
  // with the fetch dispatcher bundled into this Next/Vercel runtime.
  enableAutoPipelining: false,
}) : null;
const REDIS_KEY_PREFIX = "shieldcircle:scan";

export const distributedRateLimitConfigured = Boolean(redisConfig);

/**
 * Increment and expiry run in one Redis transaction. NX preserves an
 * existing window and repairs a counter left without expiry by older code.
 */
async function consumeDistributed(identifier: string): Promise<QuotaResult> {
  if (!redisClient) throw new Error("Distributed rate-limit client is not configured.");
  const key = `${REDIS_KEY_PREFIX}:${identifier}`;
  const [count, , ttl] = await redisClient.multi()
    .incr(key)
    .expire(key, WINDOW_MS / 1000, "NX")
    .ttl(key)
    .exec<[number, number, number]>();
  if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(ttl) || ttl < 0) {
    throw new Error("Redis returned an invalid quota result.");
  }
  const retryAfter = Math.max(1, ttl > 0 ? ttl : Math.ceil(WINDOW_MS / 1000));
  return {
    allowed: count <= MAX_REQUESTS,
    remaining: Math.max(0, MAX_REQUESTS - count),
    retryAfter: count > MAX_REQUESTS ? retryAfter : 0,
    configured: true,
  };
}

/** Verifies the configured Redis endpoint without consuming a scan quota. */
export async function checkDistributedRateLimit(): Promise<boolean> {
  if (!redisClient) return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      redisClient.ping(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Distributed rate-limit health check timed out.")), 3_000);
        timer.unref?.();
      }),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function consumeLocal(identifier: string, now: number): QuotaResult {
  const current = buckets.get(identifier);
  if (!current || current.resetsAt <= now) {
    buckets.set(identifier, { count: 1, resetsAt: now + WINDOW_MS });
    return { allowed: true, remaining: MAX_REQUESTS - 1, retryAfter: 0, configured: true };
  }
  if (current.count >= MAX_REQUESTS) return { allowed: false, remaining: 0, retryAfter: Math.max(1, Math.ceil((current.resetsAt - now) / 1000)), configured: true };
  current.count += 1;
  return { allowed: true, remaining: MAX_REQUESTS - current.count, retryAfter: 0, configured: true };
}

/** Uses shared Redis in production and a deterministic local bucket in development/test. */
export async function consumeScanQuota(identifier: string, now = Date.now()): Promise<QuotaResult> {
  if (redisClient) return consumeDistributed(identifier);
  const localAllowed = process.env.NODE_ENV !== "production" || process.env.ALLOW_IN_MEMORY_RATE_LIMIT === "true";
  if (!localAllowed) return { allowed: false, remaining: 0, retryAfter: 0, configured: false };
  return consumeLocal(identifier, now);
}
