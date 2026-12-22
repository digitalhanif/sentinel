import { verifyAuthenticationResponse, type AuthenticationResponseJSON, type WebAuthnCredential } from "@simplewebauthn/server";

export interface StepUpScope {
  tenantId: string;
  subjectId: string;
  sessionId: string;
  action: string;
}
export interface StepUpChallenge extends StepUpScope {
  challenge: string;
  origin: string;
  rpId: string;
}
export interface CredentialStore {
  // Atomic single consumption of unexpired challenge; match all scope fields.
  consume(challengeId: string, scope: StepUpScope): Promise<StepUpChallenge | null>;
  credential(scope: StepUpScope, id: string): Promise<WebAuthnCredential | null>;
  // Atomically recheck active credential, scope, current session and old counter,
  // then update counter and create a short-lived action-bound step-up receipt.
  commit(scope: StepUpScope, credentialId: string, oldCounter: number, newCounter: number): Promise<boolean>;
}

export async function verifyStepUp(response: AuthenticationResponseJSON,
  challengeId: string, scope: StepUpScope, store: CredentialStore): Promise<boolean> {
  if (!response || typeof response.id !== "string" || response.id.length > 2048) return false;
  try {
    const challenge = await store.consume(challengeId, scope);
    if (!challenge || challenge.tenantId !== scope.tenantId ||
        challenge.subjectId !== scope.subjectId || challenge.sessionId !== scope.sessionId ||
        challenge.action !== scope.action) return false;
    const credential = await store.credential(scope, response.id);
    if (!credential || credential.id !== response.id) return false;
    const result = await verifyAuthenticationResponse({
      response, credential, expectedChallenge: challenge.challenge,
      expectedOrigin: challenge.origin, expectedRPID: challenge.rpId,
      requireUserVerification: true,
    });
    if (!result.verified) return false;
    return await store.commit(scope, credential.id, credential.counter,
      result.authenticationInfo.newCounter);
  } catch { return false; }
}
// RP ID and origin come from approved server configuration. Registration,
// credential revocation, recovery, attestation policy and storage are separate
// flows. Synced passkeys do not establish exclusive hardware custody.
