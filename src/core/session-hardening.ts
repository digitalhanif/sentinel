import { createHash, randomBytes } from "node:crypto";

export interface SessionIdentity {
  subjectId: string;
  issuer: string;
  epoch: bigint;
}
export interface SessionRotationStore {
  // One transaction: verify current authenticated transition and epoch, consume
  // login transaction, revoke previous session, create fresh hashed token with
  // bounded lifetime and return false on duplicate or conflicting transitions.
  rotate(input: { previousDigest: string | null; nextDigest: string;
    identity: SessionIdentity; expiresAt: Date; transitionId: string }): Promise<boolean>;
}
export async function rotateSession(previousToken: string | null,
  identity: SessionIdentity, transitionId: string, store: SessionRotationStore,
  lifetimeMs: number): Promise<{ cookie: string; expiresAt: Date } | null> {
  if (previousToken !== null && !/^[A-Za-z0-9_-]{43}$/.test(previousToken) ||
      !identity.subjectId || !identity.issuer || typeof identity.epoch !== "bigint" ||
      identity.epoch < 1n || !/^[A-Za-z0-9_-]{32,128}$/.test(transitionId) ||
      !Number.isSafeInteger(lifetimeMs) || lifetimeMs < 1000 || lifetimeMs > 43200000) return null;
  const token = randomBytes(32).toString("base64url");
  const digest = (value: string) => createHash("sha256").update(value).digest("hex");
  const expiresAt = new Date(Date.now() + lifetimeMs);
  try {
    if (!await store.rotate({ previousDigest: previousToken ? digest(previousToken) : null,
      nextDigest: digest(token), identity, expiresAt, transitionId })) return null;
    return { cookie: "__Host-sentinel-session=" + token +
      "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=" + Math.floor(lifetimeMs/1000), expiresAt };
  } catch { return null; }
}

export interface RecoveryQueue {
  // Always enqueue the same bounded job shape, independent of account
  // existence. A private worker resolves the account and handles delivery.
  submit(identifier: string): Promise<void>;
}
export async function requestRecovery(identifier: unknown, queue: RecoveryQueue): Promise<{
  status: 202; message: string;
}> {
  const value = typeof identifier === "string" ? identifier.trim().slice(0,254) : "";
  // Use the same queue path for invalid/nonexistent identifiers; worker validates.
  try { await queue.submit(value); } catch { /* Public response remains uniform. */ }
  return { status: 202, message: "If the account is eligible, recovery instructions will be sent." };
}
// Apply request admission and generic response headers before public endpoints;
// independently measure timing across valid/invalid accounts. Queue failures
// require restricted operational alerts. Never log submitted identifiers or tokens.
