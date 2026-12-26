import * as oidc from "openid-client";
import type { OidcClient } from "../core/oidc-login.js";

export async function createAutheliaClient(options: {
  issuer: URL; callback: URL; clientId: string; secret: string; mfaAcr?: string;
}): Promise<OidcClient & { issuer: string }> {
  const { clientId, secret, mfaAcr } = options;
  const issuer = new URL(options.issuer.href);
  const callback = new URL(options.callback.href);
  if ([issuer, callback].some(url => url.protocol !== "https:" || url.username ||
      url.password || url.search || url.hash) || callback.pathname !== "/auth/callback" || !clientId || !secret ||
      (mfaAcr !== undefined && (typeof mfaAcr !== "string" || !mfaAcr.trim()))) {
    throw new Error("Invalid OIDC configuration");
  }

  const config = await oidc.discovery(issuer, clientId,
    { id_token_signed_response_alg: "RS256" }, oidc.ClientSecretBasic(secret),
    { timeout: 8, execute: [oidc.enableNonRepudiationChecks] });
  config.timeout = 8;
  const metadata = config.serverMetadata();
  for (const endpoint of [metadata.authorization_endpoint, metadata.token_endpoint, metadata.jwks_uri]) {
    if (!endpoint) throw new Error("Incomplete OIDC metadata");
    const url = new URL(endpoint);
    if (url.origin !== issuer.origin || url.username || url.password || url.hash) {
      throw new Error("Unexpected OIDC endpoint");
    }
  }

  return {
    issuer: metadata.issuer,
    authorizationUrl({ state, nonce, challenge }) {
      return oidc.buildAuthorizationUrl(config, {
        redirect_uri: callback.href, response_type: "code", scope: "openid",
        state, nonce, code_challenge: challenge, code_challenge_method: "S256",
        max_age: "300",
      });
    },
    async exchange({ callback: incoming, state, nonce, verifier }) {
      const tokens = await oidc.authorizationCodeGrant(config, incoming, {
        expectedState: state, expectedNonce: nonce, pkceCodeVerifier: verifier,
        idTokenExpected: true, maxAge: 300,
      });
      const claims = tokens.claims();
      if (!claims || typeof claims.auth_time !== "number" || !claims.sub) {
        throw new Error("Missing OIDC identity claims");
      }
      const mfa = (Array.isArray(claims.amr) && claims.amr.includes("mfa")) ||
        (Boolean(mfaAcr) && claims.acr === mfaAcr);
      return { issuer: claims.iss, subject: claims.sub, authTime: claims.auth_time,
        assurance: mfa ? "mfa" : "standard" };
    },
  };
}
