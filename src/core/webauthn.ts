// Inject the maintained verifier at the trusted composition boundary.
// Generic parameters retain the concrete SDK response and credential types.
export interface Credential {
  id: string;
  counter: number;
  publicKey: Uint8Array;
}
export type AssertionVerifier<R, C> = (options: {
  response: R;
  credential: C;
  expectedChallenge: string;
  expectedOrigin: string;
  expectedRPID: string;
  requireUserVerification: true;
}) => Promise<{ verified: boolean; authenticationInfo: { newCounter: number } }>;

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
export interface CredentialStore<C extends Credential = Credential> {
  // Atomic single consumption of unexpired challenge; match all scope fields.
  consume(challengeId: string, scope: StepUpScope): Promise<StepUpChallenge | null>;
  credential(scope: StepUpScope, id: string): Promise<C | null>;
  // Atomically recheck active credential, scope, current session and old counter,
  // then update counter and create a short-lived action-bound step-up receipt.
  commit(scope: StepUpScope, credentialId: string, oldCounter: number, newCounter: number): Promise<boolean>;
}

export async function verifyStepUp<R extends { id: string }, C extends Credential>(response: R,
  challengeId: string, scope: StepUpScope, store: CredentialStore<C>,
  verifyAuthenticationResponse?: AssertionVerifier<R, C>): Promise<boolean> {
  if (!verifyAuthenticationResponse || !challengeId || !response || !response.id || typeof response.id !== "string" || response.id.length > 2048) return false;
  try {
    scope = Object.freeze({ ...scope });
    const challenge = await store.consume(challengeId, scope);
    if (!challenge || challenge.tenantId !== scope.tenantId ||
        challenge.subjectId !== scope.subjectId || challenge.sessionId !== scope.sessionId ||
        challenge.action !== scope.action) return false;
    const credential = await store.credential(scope, response.id);
    if (!credential || credential.id !== response.id) return false;
    const previous = credential.counter;
    const result = await verifyAuthenticationResponse({
      response, credential, expectedChallenge: challenge.challenge,
      expectedOrigin: challenge.origin, expectedRPID: challenge.rpId,
      requireUserVerification: true,
    });
    if (result.verified !== true) return false;
    const next = result.authenticationInfo.newCounter;
    if (![previous, next].every(n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff) ||
        (next <= previous && previous !== 0)) return false;
    return await store.commit(scope, credential.id, previous, next);
  } catch { return false; }
}
// RP ID and origin come from approved server configuration. Registration,
// credential revocation and recovery use webauthn-lifecycle.ts. Attestation and storage are separate
// flows. Synced passkeys do not establish exclusive hardware custody.
