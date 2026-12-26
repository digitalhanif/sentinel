import { createServer } from "node:http";
import type { PostgresUsageConnection } from "../core/postgres-usage.js";
import { createPortal } from "./portal.js";

export function startPortal(socketPath: string, sessions: PostgresUsageConnection,
  usage: PostgresUsageConnection) {
  if (!socketPath.startsWith("/") || socketPath.includes("\0")) {
    throw new Error("An absolute Unix socket path is required");
  }
  const route = createPortal(sessions, usage);
  const server = createServer({ requestTimeout: 10_000, headersTimeout: 5_000 }, async (req, res) => {
    try {
      if (!req.url?.startsWith("/") || req.url.startsWith("//") || req.url.includes("\\")) {
        res.writeHead(400).end();
        return;
      }
      const headers = new Headers();
      for (const cookie of req.headersDistinct.cookie ?? []) headers.append("cookie", cookie);
      const response = await route(new Request("https://sentinel.invalid" + req.url, {
        method: req.method === "GET" ? "GET" : "POST", headers,
      }));
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch {
      if (!res.headersSent) res.writeHead(503, { "Cache-Control": "no-store" });
      res.end();
    }
  });
  return server.listen(socketPath);
}
