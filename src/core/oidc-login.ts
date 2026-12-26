import { randomBytes, createHash } from "node:crypto";

export interface LoginTransaction {
  state: string;
  nonce: string;
  verifier: string;
  browserBinding: string;
  expiresAt: number;
}
export interface LoginStore {
  create(transaction: LoginTransaction): Promise<void>;
  // Atomically consume only on matching browser binding and unexpired state.
  consume(state: string, browserBinding: string, now: number): Promise<LoginTransaction | null>;
}
export interface VerifiedIdentity {
  issuer: string;
  subject: string;
  authTime: number;
  assurance: "mfa" | "standard";
}
export interface OidcClient {
  // Maintained OIDC library adapter; fixed issuer discovery, exact callback,
  // signature, audience, issuer, expiry, nonce and PKCE verification required.
  authorizationUrl(input: { state: string; nonce: string; challenge: string }): URL;
  exchange(input: { callback: URL; state: string; nonce: string; verifier: string }): Promise<VerifiedIdentity>;
}

export async function beginLogin(browserBinding: string, store: LoginStore,
  client: OidcClient): Promise<URL> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(browserBinding)) throw new Error("Invalid login binding");
  const transaction: LoginTransaction = {
    state: randomBytes(32).toString("base64url"),
    nonce: randomBytes(32).toString("base64url"),
    verifier: randomBytes(32).toString("base64url"),
    browserBinding, expiresAt: Date.now() + 300000,
  };
  await store.create(transaction);
  const challenge = createHash("sha256").update(transaction.verifier).digest("base64url");
  return client.authorizationUrl({ state: transaction.state, nonce: transaction.nonce, challenge });
}

export async function finishLogin(callback: URL, expectedCallback: URL,
  browserBinding: string, expectedIssuer: string, requireMfa: boolean,
  store: LoginStore, client: OidcClient): Promise<VerifiedIdentity | null> {
  if (callback.origin !== expectedCallback.origin || callback.pathname !== expectedCallback.pathname ||
      callback.hash || callback.username || callback.password ||
      !/^[A-Za-z0-9_-]{43}$/.test(browserBinding)) return null;
  const states = callback.searchParams.getAll("state");
  const codes = callback.searchParams.getAll("code");
  if (states.length !== 1 || codes.length !== 1 || !codes[0] ||
      !/^[A-Za-z0-9_-]{43}$/.test(states[0]) || callback.searchParams.has("error")) return null;
  try {
    const transaction = await store.consume(states[0], browserBinding, Date.now());
    if (!transaction || transaction.expiresAt <= Date.now() ||
        transaction.browserBinding !== browserBinding || transaction.state !== states[0]) return null;
    const identity = await client.exchange({ callback, state: transaction.state,
      nonce: transaction.nonce, verifier: transaction.verifier });
    if (identity.issuer !== expectedIssuer || typeof identity.subject !== "string" ||
        !/^[\x21-\x7e]{1,255}$/.test(identity.subject) || transaction.expiresAt <= Date.now() ||
        !Number.isFinite(identity.authTime) || identity.authTime < Date.now() / 1000 - 300 || identity.authTime > Date.now() / 1000 + 5 ||
        (requireMfa && identity.assurance !== "mfa")) return null;
    return identity;
  } catch { return null; }
}
// Issue a rotated host-only session only after authenticated identity mapping.
// MFA assurance must come from verified provider configuration and claims.
