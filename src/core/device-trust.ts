export type Signal = "clear" | "risk" | "unknown";
export interface DeviceTrustEvidence {
  deviceProof: "verified" | "failed" | "unknown";
  attestation: "verified" | "failed" | "unsupported" | "unknown";
  fingerprint: Signal;
  network: Signal;
  takeover: Signal;
  revoked: boolean;
}
export interface DeviceTrustPolicy {
  version: string;
  requireAttestation: boolean;
  requireDeviceProof: boolean;
  sensitiveAction: boolean;
}
export interface TrustDecision {
  score: number;
  confidence: "high" | "limited";
  action: "deny" | "step-up" | "challenge" | "continue-policy";
  policyVersion: string;
  reasons: readonly string[];
}

export function evaluateDeviceTrust(evidence: DeviceTrustEvidence, policy: DeviceTrustPolicy): TrustDecision {
  const reasons: string[] = [];
  let score = 0;
  if (evidence.deviceProof === "verified") score += 50;
  else reasons.push("device_proof_unverified");
  if (evidence.attestation === "verified") score += 25;
  else if (policy.requireAttestation) reasons.push("attestation_required");
  const signals = [
    ["fingerprint", evidence.fingerprint, 10],
    ["network", evidence.network, 5],
    ["takeover", evidence.takeover, 10],
  ] as const;
  for (const [name, state, weight] of signals) {
    if (state === "clear") score += weight;
    else reasons.push(name + "_" + state);
  }
  const confidence = evidence.deviceProof === "verified" &&
    signals.every(([, state]) => state !== "unknown") &&
    (!policy.requireAttestation || evidence.attestation === "verified") ? "high" : "limited";
  let action: TrustDecision["action"] = "continue-policy";
  if (evidence.revoked || evidence.deviceProof === "failed" ||
      (policy.requireAttestation && evidence.attestation !== "verified")) {
    if (evidence.revoked) reasons.push("device_revoked");
    action = "deny";
  } else if (evidence.attestation === "failed" || evidence.takeover === "risk" ||
      evidence.fingerprint === "risk" || evidence.network === "risk" ||
      policy.sensitiveAction || (policy.requireDeviceProof && evidence.deviceProof !== "verified")) {
    if (policy.sensitiveAction) reasons.push("sensitive_action");
    action = "step-up";
  } else if (confidence === "limited") action = "challenge";
  return { score, confidence, action, policyVersion: policy.version, reasons };
}
// Reasons and score are deterministic and explainable. Scores are an initial
// policy candidate, not calibrated probabilities. A successful step-up cannot
// satisfy required device attestation or device binding unless independently verified.
