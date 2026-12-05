import { Ratelimit } from "@upstash/ratelimit";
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
const redisClient = redisConfig ? new Redis({ ...redisConfig, keepAlive: false }) : null;
const distributedLimiter = redisClient ? new Ratelimit({
  redis: redisClient, limiter: Ratelimit.slidingWindow(MAX_REQUESTS, "1 m"),
  prefix: "shieldcircle:scan",
}) : null;

export const distributedRateLimitConfigured = Boolean(redisConfig);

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
  if (distributedLimiter) {
    const result = await distributedLimiter.limit(identifier);
    return { allowed: result.success, remaining: result.remaining, retryAfter: result.success ? 0 : Math.max(1, Math.ceil((result.reset - now) / 1000)), configured: true };
  }
  const localAllowed = process.env.NODE_ENV !== "production" || process.env.ALLOW_IN_MEMORY_RATE_LIMIT === "true";
  if (!localAllowed) return { allowed: false, remaining: 0, retryAfter: 0, configured: false };
  return consumeLocal(identifier, now);
}
