export type ScanMode = "quick" | "live";

export function scanOrigin(value: string | undefined, mode: ScanMode): string | undefined {
  try {
    const url = new URL(value ?? "");
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return;
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (host === "chromewebstore.google.com" || (host === "chrome.google.com" && url.pathname.startsWith("/webstore")) ||
      /\.pdf$/i.test(url.pathname)) return;
    // Browser DNS resolution is separate from the web scanner's server-side pinning.
    if (mode === "quick" && (url.port || !host.includes(".") || /^[\d.]+$/.test(host) ||
      !/^[a-z\d.-]+$/.test(host) || /(?:^|\.)(?:localhost|local|internal|home|lan|test|invalid|onion|example|arpa)$/.test(host))) return;
    return url.origin;
  } catch { return; }
}

export function permissionPattern(origin: string): string {
  const url = new URL(origin);
  return `${url.protocol}//${url.hostname}/*`;
}
