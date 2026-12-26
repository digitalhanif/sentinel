import { createServer } from "node:http";
import type { PostgresUsageConnection } from "../core/postgres-usage.js";
import { createPortalLogin } from "./login.js";
import type { OidcClient } from "../core/oidc-login.js";
import { createPortal } from "./portal.js";

export function createPortalServer(sessions: PostgresUsageConnection,
  usage: PostgresUsageConnection, auth: {
    pool: PostgresUsageConnection; client: OidcClient; issuer: string; callback: URL;
  }) {
  const route = createPortal(sessions, usage);
  const callback = new URL(auth.callback.href);
  const login = createPortalLogin(auth.pool, auth.client, auth.issuer, callback);
  const server = createServer({ requestTimeout: 10_000, headersTimeout: 5_000 }, async (req, res) => {
    try {
      if (!req.url?.startsWith("/") || req.url.startsWith("//") || req.url.includes("\\")) {
        res.writeHead(400).end();
        return;
      }
      const headers = new Headers();
      headers.set("cookie", (req.headersDistinct.cookie ?? []).join("; "));
      const origins = req.headersDistinct.origin;
      if (origins?.length === 1) headers.set("origin", origins[0]);
      const request = new Request(callback.origin + req.url, {
        method: req.method === "GET" || req.method === "POST" ? req.method : "PUT", headers,
      });
      const response = await login(request) ?? await route(request);
      const cookies = response.headers.getSetCookie();
      const outgoing = Object.fromEntries(response.headers);
      delete outgoing["set-cookie"];
      if (cookies.length) res.setHeader("Set-Cookie", cookies);
      res.writeHead(response.status, outgoing);
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch {
      if (!res.headersSent) res.writeHead(503, { "Cache-Control": "no-store" });
      res.end();
    }
  });
  return server;
}

export function startPortal(socketPath: string, ...args: Parameters<typeof createPortalServer>) {
  if (!socketPath.startsWith("/") || socketPath.includes("\0")) {
    throw new Error("An absolute Unix socket path is required");
  }
  return createPortalServer(...args).listen(socketPath);
}
