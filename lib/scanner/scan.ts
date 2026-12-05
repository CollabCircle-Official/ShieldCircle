import { Agent, fetch as undiciFetch } from "undici";
import { untilAborted } from "../abort";
import { auditResponse } from "./audit";
import { collectObservations } from "./observations";
import { evaluateHeaders } from "./score";
import type { ScanResult } from "./types";
import { assertPublicTarget, normalizeTarget, selectConnectionTarget } from "./url-security";
import { inspectTls } from "./tls";

const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 5;
const HTML_SAMPLE_LIMIT = 512 * 1024;

interface PinnedResponse { response: Response; dispatcher: Agent; target: Awaited<ReturnType<typeof assertPublicTarget>>[number] }

async function readBoundedSample(response: Response): Promise<{ html: string; complete: boolean } | null> {
  if (response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "text/html" || !response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let complete = false;
  while (size < HTML_SAMPLE_LIMIT) {
    const { done, value } = await reader.read();
    if (done) {
      complete = true;
      break;
    }
    const remaining = HTML_SAMPLE_LIMIT - size;
    chunks.push(value.byteLength <= remaining ? value : value.slice(0, remaining));
    size += Math.min(value.byteLength, remaining);
  }
  await reader.cancel();
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return { html: new TextDecoder().decode(bytes), complete };
}

/** Connects to the DNS result that was validated, closing the check/use gap used by DNS rebinding. */
async function fetchPinned(url: URL, signal: AbortSignal): Promise<PinnedResponse> {
  signal.throwIfAborted();
  const targets = await untilAborted(assertPublicTarget(url), signal);
  signal.throwIfAborted();
  const target = selectConnectionTarget(targets);
  const dispatcher = new Agent({
    connect: {
      // Return the same validated address in the shape requested by Node's lookup API.
      // Vercel may not have reliable outbound IPv6, so selectConnectionTarget prefers IPv4.
      lookup: (_hostname, options, callback) => {
        if (options.all) callback(null, [target]);
        else callback(null, target.address, target.family);
      },
    },
  });
  try {
    // Use Undici directly because Next/Vercel wraps global fetch with an
    // Edge-compatible dispatcher that rejects custom DNS-pinning agents.
    const nodeFetch = undiciFetch as unknown as (input: URL, init?: Record<string, unknown>) => Promise<Response>;
    const response = await nodeFetch(url, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      signal,
      headers: { "User-Agent": "ShieldCircle/2.2 Security Header Scanner", Accept: "text/html,*/*;q=0.1" },
      dispatcher,
    });
    return { response, dispatcher, target };
  } catch (error) {
    await dispatcher.destroy().catch(() => {});
    throw error;
  }
}

export async function scanTarget(input: string, signal = AbortSignal.timeout(TIMEOUT_MS)): Promise<ScanResult> {
  const requested = normalizeTarget(input);
  const started = performance.now();
  let current = requested;
  let finalHeaders: Headers | undefined;
  let finalStatus = 0;
  let finalCookies: string[] = [];
  let finalTarget: Awaited<ReturnType<typeof assertPublicTarget>>[number] | undefined;
  let finalHtmlSample: Awaited<ReturnType<typeof readBoundedSample>> = null;
  const redirectChain: { url: string; statusCode: number }[] = [];

  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect += 1) {
    const { response, dispatcher, target } = await fetchPinned(current, signal);
    const headers = new Headers(response.headers);
    const status = response.status;
    const cookies = (response.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
    redirectChain.push({ url: current.toString(), statusCode: status });

    const isRedirect = [301, 302, 303, 307, 308].includes(status);
    const location = headers.get("location");
    try {
      if (!isRedirect || !location) {
        finalHtmlSample = await readBoundedSample(response).catch(() => null);
      } else {
        await response.body?.cancel();
      }
    } finally {
      await dispatcher.destroy().catch(() => {});
    }

    if (!isRedirect || !location) {
      finalHeaders = headers;
      finalStatus = status;
      finalCookies = cookies;
      finalTarget = target;
      break;
    }
    if (redirect === MAX_REDIRECTS) throw new Error("The target redirected too many times.");
    current = normalizeTarget(new URL(location, current).href);
  }

  if (!finalHeaders) throw new Error("The target did not return a response.");
  const assessment = evaluateHeaders(finalHeaders, { url: current });
  const tls = finalTarget ? await inspectTls(current, finalTarget, signal) : null;
  return {
    methodologyVersion: "2.2",
    requestedUrl: requested.toString(), finalUrl: current.toString(), statusCode: finalStatus,
    scannedAt: new Date().toISOString(), durationMs: Math.round(performance.now() - started), redirectChain,
    ...assessment, passed: assessment.findings.filter((item) => item.status === "pass").length,
    total: assessment.findings.length, tls,
    observations: collectObservations(finalHeaders, current, finalCookies, tls, finalHtmlSample?.html),
    audit: auditResponse(finalHeaders, current, finalCookies, redirectChain, tls, finalHtmlSample),
  };
}
