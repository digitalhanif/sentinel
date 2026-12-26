import { sessionDigest } from "./portal.js";
import { createHash, randomBytes } from "node:crypto";
import { beginLogin, finishLogin, type LoginStore, type OidcClient } from "../core/oidc-login.js";
import type { PostgresUsageConnection } from "../core/postgres-usage.js";

const bindingCookie = "__Host-sentinel-login";
const attributes = "; Path=/; Secure; HttpOnly; SameSite=Lax";
const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export function postgresLoginStore(pool: PostgresUsageConnection): LoginStore {
  return {
    async create(tx) {
      await pool.query(
        "INSERT INTO sentinel.portal_login_transaction VALUES ($1,$2,$3,$4,to_timestamp($5::double precision/1000))",
        [tx.state, tx.nonce, tx.verifier, digest(tx.browserBinding), String(tx.expiresAt)],
      );
    },
    async consume(state, browserBinding, now) {
      const { rows } = await pool.query(
        "DELETE FROM sentinel.portal_login_transaction WHERE state=$1 AND browser_binding=$2 AND expires_at>statement_timestamp() AND expires_at>to_timestamp($3::double precision/1000) RETURNING state,nonce,verifier,(extract(epoch FROM expires_at)*1000)::bigint::text AS expires_ms",
        [state, digest(browserBinding), String(now)],
      );
      const row = rows[0];
      if (rows.length !== 1 || row.state !== state ||
          typeof row.nonce !== "string" || typeof row.verifier !== "string" ||
          typeof row.expires_ms !== "string" || !/^[0-9]{13}$/.test(row.expires_ms)) return null;
      return { state, nonce: row.nonce, verifier: row.verifier, browserBinding, expiresAt: Number(row.expires_ms) };
    },
  };
}

export function createPortalLogin(pool: PostgresUsageConnection, client: OidcClient,
  issuer: string, callback: URL) {
  if (callback.protocol !== "https:" || callback.pathname !== "/auth/callback" ||
      callback.search || callback.hash || callback.username || callback.password) {
    throw new Error("Invalid portal callback configuration");
  }
  const store = postgresLoginStore(pool);
  return async (request: Request): Promise<Response | null> => {
    const url = new URL(request.url);
    if (url.pathname === "/auth/logout") {
      if (request.method !== "POST") return new Response(null, { status: 405, headers: { ...headers, Allow: "POST" } });
      if (url.origin !== callback.origin || request.headers.get("origin") !== callback.origin)
        return new Response(null, { status: 403, headers });
      const tokenDigest = sessionDigest(request);
      if (!tokenDigest) return new Response(null, { status: 401, headers });
      try {
        await pool.query("SELECT sentinel.end_portal_session($1)", [tokenDigest]);
        return new Response("Signed out of Sentinel.", { headers: { ...headers,
          "Set-Cookie": "__Host-sentinel-session=" + attributes + "; Max-Age=0" } });
      } catch {
        return new Response("Sign-out failed. Please retry.", { status: 503, headers });
      }
    }
    if (url.pathname !== "/auth/login" && url.pathname !== "/auth/callback") return null;
    if (request.method !== "GET") return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
    if (url.origin !== callback.origin) return new Response(null, { status: 400, headers });
    try {
      if (url.pathname === "/auth/login") {
        const binding = randomBytes(32).toString("base64url");
        const target = await beginLogin(binding, store, client);
        if (target.origin !== new URL(issuer).origin || target.protocol !== "https:") throw new Error("Unexpected provider");
        return new Response(null, { status: 303, headers: { ...headers, Location: target.href,
          "Set-Cookie": bindingCookie + "=" + binding + attributes + "; Max-Age=300" } });
      }
      const matches = (request.headers.get("cookie") ?? "").split(";").map(value => value.trim())
        .filter(value => value.startsWith(bindingCookie + "="));
      const binding = matches.length === 1 ? matches[0].slice(bindingCookie.length + 1) : "";
      const identity = await finishLogin(url, callback, binding, issuer, true, store, client);
      const resultHeaders = new Headers(headers);
      resultHeaders.append("Set-Cookie", bindingCookie + "=" + attributes + "; Max-Age=0");
      if (!identity) return new Response("Sign-in could not be verified.", { status: 403, headers: resultHeaders });
      const token = randomBytes(32).toString("base64url");
      const { rows } = await pool.query("SELECT sentinel.issue_portal_session($1,$2,$3) AS issued",
        [identity.issuer, identity.subject, digest(token)]);
      if (rows.length !== 1 || rows[0].issued !== true) return new Response("Sign-in could not be verified.", { status: 403, headers: resultHeaders });
      resultHeaders.append("Set-Cookie", "__Host-sentinel-session=" + token + attributes + "; Max-Age=3600");
      resultHeaders.set("Location", "/customer/usage");
      return new Response(null, { status: 303, headers: resultHeaders });
    } catch {
      return new Response("Sign-in is temporarily unavailable.", { status: 503, headers });
    }
  };
}
