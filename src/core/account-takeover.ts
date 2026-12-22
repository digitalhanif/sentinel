export type EvidenceState = "present" | "absent" | "unknown";
export interface AccountSecurityEvidence {
  credentialReplay: EvidenceState;
  sessionTokenReplay: EvidenceState;
  revokedSessionReuse: EvidenceState;
  unexpectedDeviceChange: EvidenceState;
  unexpectedNetworkChange: EvidenceState;
  concurrentSessionConflict: EvidenceState;
  impossibleTravel: EvidenceState;
  recentRecoveryChange: EvidenceState;
  credentialStuffing: EvidenceState;
}

export interface AccountRisk {
  level: "high" | "elevated" | "low" | "unknown";
  reasons: readonly string[];
  recommendedAction: "deny" | "step-up" | "allow-policy-evaluation" | "challenge";
}

export function assessAccountRisk(evidence: AccountSecurityEvidence): AccountRisk {
  const confirmed = [
    ["credential_replay", evidence.credentialReplay],
    ["session_token_replay", evidence.sessionTokenReplay],
    ["revoked_session_reuse", evidence.revokedSessionReuse],
  ] as const;
  const contextual = [
    ["unexpected_device_change", evidence.unexpectedDeviceChange],
    ["unexpected_network_change", evidence.unexpectedNetworkChange],
    ["concurrent_session_conflict", evidence.concurrentSessionConflict],
    ["impossible_travel", evidence.impossibleTravel],
    ["recent_recovery_change", evidence.recentRecoveryChange],
    ["credential_stuffing", evidence.credentialStuffing],
  ] as const;
  const confirmedReasons = confirmed.filter(([, state]) => state === "present").map(([reason]) => reason);
  const contextualReasons = contextual.filter(([, state]) => state === "present").map(([reason]) => reason);
  const reasons = [...confirmedReasons, ...contextualReasons];
  if (confirmedReasons.length) return { level: "high", reasons, recommendedAction: "deny" };
  if (contextualReasons.length) return { level: contextualReasons.length >= 2 ? "high" : "elevated",
    reasons, recommendedAction: "step-up" };
  if ([...confirmed, ...contextual].some(([, state]) => state !== "absent")) {
    return { level: "unknown", reasons: ["insufficient_security_evidence"], recommendedAction: "challenge" };
  }
  return { level: "low", reasons: [], recommendedAction: "allow-policy-evaluation" };
}
// Evidence comes from authenticated, tenant-scoped server observations.
// IP/device changes alone do not establish session theft. Legitimate parallel
// sessions and duplicate network requests must not be classified as replay.
// The action is a policy input. Confirmed revoked access remains denied.
