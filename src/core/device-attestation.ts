export interface DeviceIdentity {
  tenantId: string;
  applicationId: string;
  deviceId: string;
  keyId: string;
}
export interface AttestationChallenge extends DeviceIdentity {
  nonce: Uint8Array;
  policyVersion: string;
  expiresAt: number;
}
export interface Evidence {
  quote: Uint8Array;
  signature: Uint8Array;
  eventLog: Uint8Array;
  pcrValues: Uint8Array;
}
export interface AttestationStore {
  // Atomic, single-use and scope-bound challenge consumption.
  consume(id: string, scope: DeviceIdentity, now: number): Promise<AttestationChallenge | null>;
  // Atomically recheck enrollment, key revocation and applicable policy version.
  record(scope: DeviceIdentity, version: string, outcome: "verified" | "rejected"): Promise<boolean>;
}
export interface TpmVerifier {
  // Trusted native verifier must validate AK enrollment, EK trust, quote signature,
  // TPM-generated nonce, approved PCR selection, PCR digest, event-log replay,
  // cryptographic algorithms and reference measurements for this device policy.
  verify(challenge: AttestationChallenge, evidence: Evidence): Promise<boolean>;
}

export async function verifyDeviceAttestation(
  scope: DeviceIdentity, challengeId: string, evidence: Evidence,
  store: AttestationStore, verifier: TpmVerifier,
): Promise<"verified" | "rejected" | "unknown"> {
  try {
    const fields = [
      [evidence.quote, 16384], [evidence.signature, 8192],
      [evidence.eventLog, 4 * 1024 * 1024], [evidence.pcrValues, 16384],
    ] as const;
    if (fields.some(([value, max]) => !(value instanceof Uint8Array) ||
        value.byteLength === 0 || value.byteLength > max)) return "rejected";
    const challenge = await store.consume(challengeId, scope, Date.now());
    if (!challenge || challenge.expiresAt <= Date.now() ||
        challenge.nonce.byteLength !== 32 ||
        challenge.tenantId !== scope.tenantId || challenge.applicationId !== scope.applicationId ||
        challenge.deviceId !== scope.deviceId || challenge.keyId !== scope.keyId) return "rejected";
    const outcome = await verifier.verify(challenge, evidence) ? "verified" : "rejected";
    return await store.record(scope, challenge.policyVersion, outcome) ? outcome : "rejected";
  } catch { return "unknown"; }
}
// TPM quote parsing, certificate validation and reference measurement evaluation
// require a maintained native implementation and isolated execution.
// A successful attestation is evidence about the enrolled device's measured state,
// and is consumed by the policy and authentication layers.
