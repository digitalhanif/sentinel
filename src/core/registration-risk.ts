import { domainToASCII } from "node:url";

export interface DomainList {
  version: string;
  expiresAt: number;
  // Approved, versioned domain list; suffix matching requires an explicit rule.
  contains(domain: string): Promise<boolean>;
}
export async function classifyEmailDomain(email: unknown, list: DomainList,
  now = Date.now()): Promise<"disposable" | "not_listed" | "unknown"> {
  if (typeof email !== "string" || email.length > 254 || !list.version ||
      !Number.isFinite(list.expiresAt) || list.expiresAt <= now) return "unknown";
  const at = email.lastIndexOf("@");
  if (at < 1 || email.slice(0,at).includes("@")) return "unknown";
  const domain = domainToASCII(email.slice(at+1).toLowerCase());
  if (!domain || domain.length > 253 || !domain.includes(".") ||
      !domain.split(".").every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return "unknown";
  try { return await list.contains(domain) ? "disposable" : "not_listed"; }
  catch { return "unknown"; }
}
type Signal = "clear" | "risk" | "unknown";
export interface RegistrationSignals {
  disposableEmail: "disposable" | "not_listed" | "unknown";
  automation: Signal;
  network: Signal;
  duplicateDevice: Signal;
  velocity: Signal;
  challenge: "verified" | "rejected" | "unknown";
}
export function evaluateRegistration(signals: RegistrationSignals): {
  action: "deny" | "challenge" | "continue-policy"; reasons: string[];
} {
  const reasons: string[] = [];
  if (signals.challenge !== "verified") reasons.push("challenge_unverified");
  if (signals.disposableEmail !== "not_listed") reasons.push("email_domain_" + signals.disposableEmail);
  const checks = [["automation",signals.automation],["network",signals.network],
    ["device",signals.duplicateDevice],["velocity",signals.velocity]] as const;
  for (const [name,state] of checks) if (state !== "clear") reasons.push(name + "_" + state);
  if (signals.challenge === "rejected") return { action: "deny", reasons };
  return { action: reasons.length ? "challenge" : "continue-policy", reasons };
}
// Separate email ownership verification remains mandatory. Domain lists are
// replaceable and versioned; legitimate privacy services can be misclassified.
// Do not send full email addresses to the domain-list provider.
