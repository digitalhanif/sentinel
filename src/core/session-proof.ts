export interface ProtectedSession {
  tenantId: string;
  applicationId: string;
  subjectId: string;
  sessionId: string;
  deviceKeyId: string;
}
export interface SessionChallenge extends ProtectedSession {
  nonce: string;
  action: string;
  expiresAt: number;
}
export interface SessionProofStore {
  // Atomically consume the challenge only for this verified session and action.
  consume(id: string, session: ProtectedSession, action: string): Promise<SessionChallenge | null>;
  // Atomically recheck revocation, key binding, session expiry and action scope.
  grant(session: ProtectedSession, action: string, challengeId: string): Promise<boolean>;
}
export interface DeviceProofVerifier {
  // Maintained WebAuthn/native platform verifier validates origin, RP, signature,
  // enrolled key custody, nonce and user verification according to policy.
  verify(challenge: SessionChallenge, assertion: unknown): Promise<boolean>;
}

export async function authorizeBoundAction(session: ProtectedSession,
  action: string, challengeId: string, assertion: unknown,
  store: SessionProofStore, verifier: DeviceProofVerifier): Promise<boolean> {
  if (!action || action.length > 128 || !challengeId || challengeId.length > 128 ||
      !assertion || typeof assertion !== "object") return false;
  try {
    const challenge = await store.consume(challengeId, session, action);
    if (!challenge || challenge.expiresAt <= Date.now() ||
        !/^[A-Za-z0-9_-]{43}$/.test(challenge.nonce) ||
        challenge.tenantId !== session.tenantId ||
        challenge.applicationId !== session.applicationId ||
        challenge.subjectId !== session.subjectId ||
        challenge.sessionId !== session.sessionId ||
        challenge.deviceKeyId !== session.deviceKeyId ||
        challenge.action !== action) return false;
    if (!await verifier.verify(challenge, assertion)) return false;
    return await store.grant(session, action, challengeId);
  } catch { return false; }
}
// Session is resolved from server authentication, never browser claims.
// The resulting grant is single-use and consumed transactionally with the
// protected action or token rotation. No cookie-only fallback for required proof.
// WebAuthn alone is not a general per-request device-bound session protocol;
// native proof or supported browser DBSC capability must be verified separately.
