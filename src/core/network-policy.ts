import { isIP } from "node:net";
import { BlockList } from "node:net";

type AccessAction = "allow" | "challenge" | "deny";
interface NetworkRule {
  id: string;
  action: AccessAction;
  cidr?: string;
  asn?: number;
  country?: string;
}
export interface NetworkPolicy {
  version: string;
  rules: readonly NetworkRule[];
  defaultAction: AccessAction;
  unknownAction: "challenge" | "deny";
}
export interface NetworkContext {
  ip: string;
  asn: number | null;
  country: string | null;
}
const rank: Record<AccessAction,number> = { allow: 0, challenge: 1, deny: 2 };
const validAction = (value: unknown): value is AccessAction =>
  value === "allow" || value === "challenge" || value === "deny";

function matchesCidr(ip: string, cidr: string): boolean {
  const parts = cidr.split("/");
  if (parts.length !== 2 || !/^(0|[1-9][0-9]{0,2})$/.test(parts[1])) throw new Error("Invalid subnet");
  const family = isIP(parts[0]), prefix = Number(parts[1]);
  if (!family || prefix > (family === 4 ? 32 : 128)) throw new Error("Invalid subnet");
  const block = new BlockList();
  block.addSubnet(parts[0],prefix,family === 4 ? "ipv4" : "ipv6");
  return isIP(ip) === family && block.check(ip,family === 4 ? "ipv4" : "ipv6");
}
export function evaluateNetwork(policy: NetworkPolicy,ctx: NetworkContext): {
  action: AccessAction; reasons: string[]; version: string;
} {
  const invalid = () => ({ action: "deny" as const,reasons: ["invalid_network_policy"],version: policy.version });
  if (!isIP(ctx.ip) || ctx.ip.toLowerCase().startsWith("::ffff:") ||
      !validAction(policy.defaultAction) || !["challenge","deny"].includes(policy.unknownAction) ||
      policy.rules.length > 1000) return invalid();
  const matches: AccessAction[] = [], reasons: string[] = [];
  let unknown = false;
  try {
    for (const rule of policy.rules) {
      if (!validAction(rule.action) || !/^[a-zA-Z0-9_-]{1,128}$/.test(rule.id) ||
          (rule.cidr === undefined && rule.asn === undefined && rule.country === undefined) ||
          rule.asn !== undefined && (!Number.isInteger(rule.asn) || rule.asn<1 || rule.asn>4294967295) ||
          rule.country !== undefined && !/^[A-Z]{2}$/.test(rule.country)) return invalid();
      if (rule.cidr !== undefined && !matchesCidr(ctx.ip,rule.cidr)) continue;
      if (rule.asn !== undefined && ctx.asn !== null && rule.asn !== ctx.asn) continue;
      if (rule.country !== undefined && ctx.country !== null && rule.country !== ctx.country) continue;
      if (rule.asn !== undefined && ctx.asn === null || rule.country !== undefined && ctx.country === null) {
        unknown = true;
        continue;
      }
      matches.push(rule.action);
      reasons.push(rule.id);
    }
    if (unknown) { matches.push(policy.unknownAction); reasons.push("network_evidence_unknown"); }
    const action = matches.length ? matches.reduce((a,b) => rank[a]>=rank[b] ? a : b) : policy.defaultAction;
    return {action,reasons,version:policy.version};
  } catch { return invalid(); }
}
// Normalize canonical IPs including mapped IPv6 at the trusted ingress, validate
// rule policies before publication and use provider-sourced ASN/country only.
// An allow result is one policy input; never overrides authentication/revocation.
