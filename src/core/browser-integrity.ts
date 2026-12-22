export interface EdgeEvidence {
  tenantId: string;
  applicationId: string;
  requestId: string;
  ja4: string;
  observedAt: number;
}
export interface BrowserEvidence {
  tenantId: string;
  applicationId: string;
  requestId: string;
  automation: "observed" | "not_observed" | "unknown";
  rendering: "consistent" | "inconsistent" | "unknown";
}
export interface FingerprintProfile {
  version: string;
  // An approved reference corpus evaluates known compatible pairs; absent or
  // stale entries are unknown. The edge collector uses BSD-licensed JA4 only.
  classify(ja4: string): Promise<"consistent" | "inconsistent" | "unknown">;
}
const ja4 = /^[tqd][a-z0-9]{2}[di][0-9]{4}[a-z0-9]{2}_[a-f0-9]{12}_[a-f0-9]{12}$/;

export async function assessBrowserIntegrity(edge: EdgeEvidence | null,
  browser: BrowserEvidence, profile: FingerprintProfile,
  now = Date.now()): Promise<{ state: "risk" | "clear" | "unknown"; reasons: string[] }> {
  if (!edge || edge.tenantId !== browser.tenantId ||
      edge.applicationId !== browser.applicationId || edge.requestId !== browser.requestId ||
      !ja4.test(edge.ja4) || !Number.isFinite(edge.observedAt) ||
      edge.observedAt > now + 5000 || now-edge.observedAt > 60000) {
    return { state: "unknown", reasons: ["edge_evidence_unavailable"] };
  }
  try {
    const classification = await profile.classify(edge.ja4);
    const reasons: string[] = [];
    if (classification === "inconsistent") reasons.push("tls_profile_mismatch");
    if (browser.automation === "observed") reasons.push("browser_automation");
    if (browser.rendering === "inconsistent") reasons.push("rendering_mismatch");
    if (reasons.length) return { state: "risk", reasons };
    if (classification !== "consistent" || browser.automation !== "not_observed" ||
        browser.rendering !== "consistent") return { state: "unknown", reasons: ["insufficient_evidence"] };
    return { state: "clear", reasons: [] };
  } catch { return { state: "unknown", reasons: ["profile_unavailable"] }; }
}
// JA4 comes from the actual client TLS edge via authenticated service provenance;
// reject arbitrary client headers. Browser evidence remains spoofable. JA4 is
// a shared network characteristic, not a unique device or proof of identity.
// JA4+ variants outside BSD-3-Clause JA4 TLS client fingerprinting require a
// separate license review before commercial use.
