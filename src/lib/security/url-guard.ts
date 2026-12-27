import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata.azure.com",
  "postgres",
  "redis",
  "latex",
  "app",
  "db",
]);

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateIpv6(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().split("%")[0];
  if (ip === "::" || ip === "::1") return true;
  if (ip.startsWith("fc") || ip.startsWith("fd")) return true; // unique local
  if (/^fe[89ab]/.test(ip)) return true; // link-local
  if (ip.startsWith("ff")) return true; // multicast
  if (ip.startsWith("::ffff:")) {
    const mapped = ip.slice(7);
    if (isIP(mapped) === 4) return isPrivateIpv4(mapped);
  }
  return false;
}

export function isBlockedIp(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return isPrivateIpv4(ip);
  if (family === 6) return isPrivateIpv6(ip);
  return true;
}

export function validatePublicHttpUrlSync(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Only http(s) URLs are allowed");
  }
  if (parsed.username || parsed.password) {
    throw new Error("URLs with embedded credentials are not allowed");
  }
  const hostname = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    throw new Error("Internal or private URLs are not allowed");
  }
  if (isIP(hostname) !== 0 && isBlockedIp(hostname)) {
    throw new Error("Internal or private IP addresses are not allowed");
  }
  return parsed;
}

export async function assertPublicHttpUrl(rawUrl: string): Promise<URL> {
  const parsed = validatePublicHttpUrlSync(rawUrl);
  const hostname = parsed.hostname.replace(/^\[|\]$/g, "");
  if (isIP(hostname) !== 0) {
    if (isBlockedIp(hostname)) throw new Error("Internal or private IP addresses are not allowed");
    return parsed;
  }
  const records = await lookup(hostname, { all: true, verbatim: true });
  if (!records.length) throw new Error("Could not resolve host");
  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new Error("Internal or private IP addresses are not allowed");
    }
  }
  return parsed;
}

/**
 * Fetches a public HTML/text URL while blocking SSRF targets on every redirect
 * hop, enforcing a timeout, and bounding response bytes.
 */
export async function safeFetchPublicText(
  rawUrl: string,
  options: { maxBytes?: number; timeoutMs?: number; maxRedirects?: number } = {},
): Promise<string> {
  const maxBytes = options.maxBytes ?? 2 * 1024 * 1024;
  const timeoutMs = options.timeoutMs ?? 8000;
  const maxRedirects = options.maxRedirects ?? 3;

  let currentUrl = rawUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const safeUrl = await assertPublicHttpUrl(currentUrl);
    const res = await fetch(safeUrl.toString(), {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; ATSWeave/1.0)",
        Accept: "text/html,text/plain;q=0.9,*/*;q=0.1",
      },
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location || hop === maxRedirects) {
        throw new Error("Too many redirects");
      }
      currentUrl = new URL(location, safeUrl).toString();
      continue;
    }

    if (!res.ok) {
      throw new Error(`HTTP_${res.status}`);
    }

    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (contentType && !contentType.includes("text/") && !contentType.includes("html") && !contentType.includes("xml")) {
      throw new Error("Unsupported content type");
    }

    const contentLength = Number(res.headers.get("content-length") || "0");
    if (contentLength > maxBytes) {
      throw new Error("Response too large");
    }

    if (!res.body) return "";
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          throw new Error("Response too large");
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    return new TextDecoder("utf-8", { fatal: false }).decode(Buffer.concat(chunks));
  }

  throw new Error("Too many redirects");
}
