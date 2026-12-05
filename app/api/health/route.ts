import { NextResponse } from "next/server";
import { checkDistributedRateLimit, distributedRateLimitConfigured } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET() {
  const distributedRateLimitReachable = await checkDistributedRateLimit();
  const ready = distributedRateLimitReachable || process.env.NODE_ENV !== "production" || process.env.ALLOW_IN_MEMORY_RATE_LIMIT === "true";
  return NextResponse.json({ status: ready ? "ok" : "misconfigured", service: "shieldcircle", version: process.env.npm_package_version ?? "unknown", distributedRateLimit: distributedRateLimitConfigured, distributedRateLimitReachable }, {
    status: ready ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
