export type SignalState = "clear" | "detected" | "unknown";
export type Decision = "allow" | "challenge" | "step-up" | "deny";
export type RiskAction = "allow" | "challenge" | "step-up" | "deny";

export interface Policy {
  readonly version: string;
  readonly network: RiskAction;
  readonly changedDevice: RiskAction;
  readonly unknownRequiredSignal: "challenge" | "deny";
  readonly requireNetwork: boolean;
  readonly requireDevice: boolean;
  readonly requireChallenge: boolean;
}

export interface Signals {
  readonly network: SignalState;
  readonly changedDevice: SignalState;
  readonly challenge: "verified" | "required" | "unknown";
  readonly rateLimit: "clear" | "blocked" | "unknown";
  readonly revoked: boolean;
}

export interface PolicyDecision {
  readonly outcome: Decision;
  readonly policyVersion: string;
  readonly reasons: readonly string[];
}

const priority: Record<Decision, number> = {
  allow: 0, challenge: 1, "step-up": 2, deny: 3,
};

/** Evaluate validated signals derived from trusted server-side sources.
 * Caller authentication, tenant policy resolution and signal verification
 * must occur before this pure policy function is invoked.
 */
export function evaluatePolicy(policy: Policy, signals: Signals): PolicyDecision {
  let outcome: Decision = "allow";
  const reasons: string[] = [];
  function apply(action: Decision, reason: string): void {
    if (action === "allow") return;
    reasons.push(reason);
    if (priority[action] > priority[outcome]) outcome = action;
  }

  if (signals.revoked) apply("deny", "access_revoked");
  if (signals.rateLimit !== "clear") {
    apply("deny", signals.rateLimit === "blocked" ? "rate_limited" : "rate_limit_unverified");
  }
  if (signals.network === "detected") apply(policy.network, "network_risk");
  if (signals.network === "unknown" && policy.requireNetwork) {
    apply(policy.unknownRequiredSignal, "network_unverified");
  }
  if (signals.changedDevice === "detected") apply(policy.changedDevice, "device_change");
  if (signals.changedDevice === "unknown" && policy.requireDevice) {
    apply(policy.unknownRequiredSignal, "device_unverified");
  }
  if (policy.requireChallenge && signals.challenge !== "verified") {
    apply("challenge", "challenge_required");
  }
  return Object.freeze({
    outcome,
    policyVersion: policy.version,
    reasons: Object.freeze(reasons),
  });
}
