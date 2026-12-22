import { isIP } from "node:net";

export type NetworkIntelligence =
  | { status: "verified"; proxy: boolean; hosting: boolean; countryCode: string; asn: string; observedAt: string }
  | { status: "unknown"; reason: "invalid_ip" | "provider_unavailable" | "rate_limited" | "invalid_response" };

export interface IpIntelligenceDependencies {
  // Trusted ingress provides canonical public IP classification, including
  // IANA special-use ranges and IPv4-mapped IPv6 normalization.
  publicIp(value: string): string | null;
  secret(): Promise<string>;
  fetch: typeof fetch;
  // Distributed admission control is required before dispatch.
  acquire(): Promise<boolean>;
}

export async function lookupNetwork(
  input: string, deps: IpIntelligenceDependencies,
): Promise<NetworkIntelligence> {
  try {
    const ip = deps.publicIp(input);
    if (!ip || !isIP(ip)) return { status: "unknown", reason: "invalid_ip" };
    if (!await deps.acquire()) return { status: "unknown", reason: "rate_limited" };
    const key = await deps.secret();
    if (!key) return { status: "unknown", reason: "provider_unavailable" };

    const endpoint = new URL("https://pro.ip-api.com/json/" + encodeURIComponent(ip));
    endpoint.searchParams.set("fields", "status,query,proxy,hosting,countryCode,as");
    endpoint.searchParams.set("key", key);
    const response = await deps.fetch(endpoint, {
      method: "GET", redirect: "error", cache: "no-store",
      signal: AbortSignal.timeout(4000), headers: { accept: "application/json" },
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      return { status: "unknown", reason: response.status === 429 ? "rate_limited" : "provider_unavailable" };
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let bytes = 0;
    let body = "";
    try {
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        bytes += chunk.value.byteLength;
        if (bytes > 8192) {
          await reader.cancel();
          return { status: "unknown", reason: "invalid_response" };
        }
        body += decoder.decode(chunk.value, { stream: true });
      }
      body += decoder.decode();
    } finally {
      reader.releaseLock();
    }
    let value: unknown;
    try { value = JSON.parse(body); }
    catch { return { status: "unknown", reason: "invalid_response" }; }
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return { status: "unknown", reason: "invalid_response" };
    }
    const v = value as Record<string, unknown>;
    if (v.status !== "success" || typeof v.query !== "string" ||
        deps.publicIp(v.query) !== ip || typeof v.proxy !== "boolean" ||
        typeof v.hosting !== "boolean" || typeof v.countryCode !== "string" ||
        !/^[A-Z]{2}$/.test(v.countryCode) || typeof v.as !== "string" ||
        v.as.length > 256 || /[\x00-\x1f\x7f]/.test(v.as)) {
      return { status: "unknown", reason: "invalid_response" };
    }
    return { status: "verified", proxy: v.proxy, hosting: v.hosting,
      countryCode: v.countryCode, asn: v.as, observedAt: new Date().toISOString() };
  } catch {
    // Never propagate provider errors, URLs or credentials into logs.
    return { status: "unknown", reason: "provider_unavailable" };
  }
}
