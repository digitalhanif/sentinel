type Observation = "consistent" | "inconsistent" | "unknown";
export interface DeviceObservations {
  fingerprint: Observation;
  rendering: Observation;
  browserAutomation: Observation;
  userAgent: Observation;
  timezoneNetwork: Observation;
  concurrentDeviceUse: Observation;
  signedChallenge: "verified" | "failed" | "unknown";
  replayDetected: boolean;
}

export interface SpoofingRisk {
  level: "low" | "elevated" | "high" | "unknown";
  reasons: readonly string[];
}

// Input must come from trusted server-side comparison and authenticated
// collectors. Browser attributes remain untrusted even when consistent.
export function assessSpoofing(signals: DeviceObservations): SpoofingRisk {
  const checks = [
    ["fingerprint_change", signals.fingerprint],
    ["rendering_inconsistency", signals.rendering],
    ["automation_signal", signals.browserAutomation],
    ["user_agent_mismatch", signals.userAgent],
    ["timezone_network_mismatch", signals.timezoneNetwork],
    ["concurrent_device_use", signals.concurrentDeviceUse],
  ] as const;
  const reasons: string[] = checks.filter(([, state]) => state === "inconsistent")
    .map(([reason]) => reason);
  if (signals.replayDetected) reasons.push("challenge_replay");
  if (signals.signedChallenge === "failed") reasons.push("cryptographic_verification_failed");
  if (signals.replayDetected || signals.signedChallenge === "failed") {
    return { level: "high", reasons };
  }
  if (reasons.length >= 2) return { level: "high", reasons };
  if (reasons.length === 1) return { level: "elevated", reasons };
  if (checks.some(([, state]) => state !== "consistent") || signals.signedChallenge !== "verified") {
    return { level: "unknown", reasons: ["insufficient_verified_signals"] };
  }
  return { level: "low", reasons };
}
// Low/elevated/high are risk observations, never an authentication grant.
// Rendering, automation and geography mismatches can occur on legitimate
// browsers and networks. The tenant policy selects challenge or step-up.
// Canvas/WebGL/audio comparison collectors and WebAuthn are separate integrations.
