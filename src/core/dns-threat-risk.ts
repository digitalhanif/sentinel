export interface DnsWindow {
  tenantId: string;
  applicationId: string;
  collectorId: string;
  observedAt: number;
  queryCount: number;
  distinctSubdomains: number;
  longLabelCount: number;
  highEntropyLabelCount: number;
  txtQueryCount: number;
  nxdomainCount: number;
}
export interface DnsRiskPolicy {
  version: string;
  minimumQueries: number;
  distinctRatio: number;
  unusualLabelRatio: number;
  txtRatio: number;
  nxdomainRatio: number;
}
export interface DnsThreatFeed {
  // Authorized collector supplies normalized domain; lookup is tenant-scoped,
  // versioned and must return unknown for expired/unavailable intelligence.
  lookup(domain: string): Promise<"listed" | "not_listed" | "unknown">;
}
export async function assessDnsRisk(window: DnsWindow, domain: string,
  policy: DnsRiskPolicy, feed: DnsThreatFeed, now = Date.now()): Promise<{
    state: "risk" | "clear" | "unknown"; reasons: string[]; policyVersion: string;
}> {
  const result = (state: "risk"|"clear"|"unknown",reasons: string[]) =>
    ({state,reasons,policyVersion:policy.version});
  const counts = [window.queryCount,window.distinctSubdomains,window.longLabelCount,
    window.highEntropyLabelCount,window.txtQueryCount,window.nxdomainCount];
  const thresholds = [policy.distinctRatio,policy.unusualLabelRatio,policy.txtRatio,policy.nxdomainRatio];
  if (!policy.version || !Number.isFinite(window.observedAt) || window.observedAt > now+5000 ||
      now-window.observedAt > 300000 || !counts.every(n=>Number.isSafeInteger(n)&&n>=0) ||
      window.queryCount>1000000 || counts.slice(1).some(n=>n>window.queryCount) ||
      !Number.isSafeInteger(policy.minimumQueries)||policy.minimumQueries<1 ||
      !thresholds.every(n=>Number.isFinite(n)&&n>0&&n<=1) ||
      !domain || domain.length>253 ||
      !domain.split(".").every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))) {
    return result("unknown",["invalid_observation"]);
  }
  try {
    const listed = await feed.lookup(domain.toLowerCase());
    const reasons: string[] = [];
    if (listed==="listed") reasons.push("threat_feed_match");
    const total=window.queryCount;
    if(total>=policy.minimumQueries){
      const distinct=window.distinctSubdomains/total>=policy.distinctRatio;
      const labels=Math.max(window.longLabelCount,window.highEntropyLabelCount)/total>=policy.unusualLabelRatio;
      if(distinct&&labels) reasons.push("unusual_subdomain_pattern");
      if(labels&&window.txtQueryCount/total>=policy.txtRatio) reasons.push("unusual_txt_pattern");
      if(distinct&&window.nxdomainCount/total>=policy.nxdomainRatio) reasons.push("unusual_nxdomain_pattern");
    }
    if(reasons.length) return result("risk",reasons);
    return listed==="not_listed"&&total>=policy.minimumQueries
      ?result("clear",[]):result("unknown",["insufficient_or_unavailable_evidence"]);
  } catch { return result("unknown",["intelligence_unavailable"]); }
}
// Accept only authenticated, tenant-authorized DNS collectors. Aggregate
// observations at source; avoid retaining query strings or DNS payloads by default.
// These patterns can reflect legitimate traffic; block only under approved policy.
