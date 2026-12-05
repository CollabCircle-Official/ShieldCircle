import { describe, expect, it, vi } from "vitest";
import { consumeScanQuota, parseRedisConfig } from "./rate-limit";

describe("scan rate limiting", () => {
  it("accepts a plain HTTPS REST URL and token", () => {
    expect(parseRedisConfig(" https://example.upstash.io ", " token ")).toEqual({ url: "https://example.upstash.io", token: "token" });
  });

  it.each([
    ["example.upstash.io", "token"],
    ['"https://example.upstash.io"', "token"],
    ["UPSTASH_REDIS_REST_URL=https://example.upstash.io", "token"],
    ["https://example.upstash.io", ""],
  ])("rejects malformed Redis configuration", (url, token) => {
    expect(parseRedisConfig(url, token)).toBeNull();
  });

  it("allows ten requests and rejects the eleventh within a window", async () => {
    const id = `test-${Math.random()}`;
    for (let index = 0; index < 10; index += 1) expect((await consumeScanQuota(id, 1_000)).allowed).toBe(true);
    expect(await consumeScanQuota(id, 1_000)).toMatchObject({ allowed: false, remaining: 0, retryAfter: 60 });
  });

  it("opens a fresh bucket after the window", async () => {
    const id = `test-${Math.random()}`;
    await consumeScanQuota(id, 1_000);
    expect(await consumeScanQuota(id, 61_000)).toMatchObject({ allowed: true, remaining: 9 });
  });

  it("sends the counter and conditional expiry in one Redis transaction", async () => {
    const fetchRedis = vi.fn<typeof fetch>().mockImplementation(async () =>
      Response.json([{ result: 11 }, { result: 0 }, { result: 23 }]));
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://example.upstash.io");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-token");
    vi.stubGlobal("fetch", fetchRedis);
    vi.resetModules();
    try {
      const limiter = await import("./rate-limit");
      expect(await limiter.consumeScanQuota("client")).toMatchObject({ allowed: false, retryAfter: 23 });
      expect(fetchRedis).toHaveBeenCalledTimes(1);
      const [endpoint, request] = fetchRedis.mock.calls[0];
      expect(endpoint).toBe("https://example.upstash.io/multi-exec");
      expect(JSON.parse(String(request?.body))).toEqual([
        ["incr", "shieldcircle:scan:client"],
        ["expire", "shieldcircle:scan:client", 60, "NX"],
        ["ttl", "shieldcircle:scan:client"],
      ]);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });
});
