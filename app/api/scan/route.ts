import { NextResponse } from "next/server";
import { scanTarget } from "@/lib/scanner/scan";
import { consumeScanQuota } from "@/lib/rate-limit";
import { anonymize, errorCause, logEvent, requestId } from "@/lib/logging";
import { acquireScanSlot } from "@/lib/concurrency";
import { readScanBody } from "@/lib/request-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const id = requestId();
  const started = performance.now();
  const budget = AbortSignal.timeout(12_000);
  try {
    const trustedHeader = process.env.TRUSTED_IP_HEADER ?? (process.env.VERCEL ? "x-forwarded-for" : process.env.CF_PAGES ? "cf-connecting-ip" : "");
    const forwarded = trustedHeader ? request.headers.get(trustedHeader)?.split(",")[0]?.trim() : undefined;
    let quota: Awaited<ReturnType<typeof consumeScanQuota>>;
    try {
      quota = await consumeScanQuota(anonymize(forwarded || "local-development"));
    } catch (error) {
      logEvent("rate_limit.failed", { requestId: id, reason: error instanceof Error ? error.name : "Unknown", cause: errorCause(error) });
      return NextResponse.json({ error: "The distributed rate-limit service is unavailable. Please try again later." }, { status: 503, headers: { "Cache-Control": "no-store", "X-Request-Id": id } });
    }
    if (!quota.configured) return NextResponse.json({ error: "Scanner rate limiting is not configured for this deployment." }, { status: 503, headers: { "X-Request-Id": id } });
    if (!quota.allowed) return NextResponse.json(
      { error: "Too many scans. Please wait before trying again." },
      { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(quota.retryAfter), "X-RateLimit-Remaining": "0", "X-Request-Id": id } },
    );
    const body = await readScanBody(request, budget);
    if (typeof body.url !== "string") return NextResponse.json({ error: "A URL is required." }, { status: 400 });
    const release = acquireScanSlot();
    if (!release) return NextResponse.json({ error: "The scanner is busy. Please try again shortly." }, { status: 503, headers: { "Retry-After": "5", "X-Request-Id": id } });
    let result;
    try { result = await scanTarget(body.url, budget); }
    finally { release(); }
    logEvent("scan.completed", { requestId: id, target: anonymize(result.finalUrl), score: result.score, durationMs: Math.round(performance.now() - started) });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store", "X-RateLimit-Remaining": String(quota.remaining), "X-Request-Id": id } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The scan could not be completed.";
    const timeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    logEvent("scan.failed", { requestId: id, reason: error instanceof Error ? error.name : "Unknown", cause: errorCause(error), durationMs: Math.round(performance.now() - started) });
    const tooLarge = error instanceof RangeError && message === "Request body is too large.";
    const targetUnavailable = /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|InvalidArgumentError|invalid onError method|fetch failed/i.test(`${message} ${errorCause(error) ?? ""}`);
    const responseMessage = targetUnavailable ? "The target website could not be reached. Please verify the URL and try again." : timeout ? "The scan exceeded its time limit." : message;
    const status = targetUnavailable ? 502 : timeout ? 504 : tooLarge ? 413 : 400;
    return NextResponse.json({ error: responseMessage }, { status, headers: { "Cache-Control": "no-store", "X-Request-Id": id } });
  }
}
