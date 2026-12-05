import tls from "node:tls";
import { addAbortListener } from "node:events";
import type { TlsDetails } from "./types";
import type { ResolvedTarget } from "./url-security";

/** Inspects the certificate through the same validated IP while verifying the requested hostname. */
export function inspectTls(url: URL, target: ResolvedTarget, budget: AbortSignal): Promise<TlsDetails | null> {
  if (url.protocol !== "https:" || budget.aborted) return Promise.resolve(null);
  const signal = AbortSignal.any([budget, AbortSignal.timeout(1_500)]);
  return new Promise((resolve) => {
    const socket = tls.connect({ host: target.address, port: 443, servername: url.hostname, rejectUnauthorized: true }, () => {
      const certificate = socket.getPeerCertificate();
      const validFromMs = Date.parse(certificate.valid_from ?? "");
      const validToMs = Date.parse(certificate.valid_to ?? "");
      if (!Number.isFinite(validFromMs) || !Number.isFinite(validToMs)) {
        socket.destroy();
        resolve(null);
        return;
      }
      const validFrom = new Date(validFromMs);
      const validTo = new Date(validToMs);
      resolve({
        protocol: socket.getProtocol() ?? "unknown",
        validFrom: validFrom.toISOString(),
        validTo: validTo.toISOString(),
        daysRemaining: Math.max(0, Math.floor((validToMs - Date.now()) / 86_400_000)),
        issuer: [certificate.issuer?.O ?? certificate.issuer?.CN ?? "unknown"].flat().join(", "),
      });
      socket.end();
    });
    const subscription = addAbortListener(signal, () => { socket.destroy(); resolve(null); });
    socket.once("close", () => { subscription[Symbol.dispose](); resolve(null); });
    socket.once("error", () => { socket.destroy(); resolve(null); });
  });
}
