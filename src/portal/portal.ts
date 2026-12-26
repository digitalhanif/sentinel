import { createHash } from "node:crypto";
import type { PostgresUsageConnection } from "../core/postgres-usage.js";
import { createUsageRoutes } from "./usage-route.js";

export function sessionDigest(request: Request) {
  const cookies = (request.headers.get("cookie") ?? "").split(";");
  const prefix = "__Host-sentinel-session=";
  const session = cookies.map(cookie => cookie.trim()).filter(cookie => cookie.startsWith(prefix));
  const token = session[0]?.slice(prefix.length);
  if (session.length !== 1 || !token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return createHash("sha256").update(token).digest("hex");
}

export function createPortal(pool: PostgresUsageConnection, usage: PostgresUsageConnection) {
  return createUsageRoutes(async request => {
    const digest = sessionDigest(request);
    if (!digest) return null;
    const { rows } = await pool.query(
      "SELECT tenant_id::text,subject_id::text FROM sentinel.authenticate_portal_session($1)", [digest],
    );
    const row = rows[0];
    if (rows.length !== 1 || typeof row.tenant_id !== "string" || typeof row.subject_id !== "string") return null;
    return { digest, tenantId: row.tenant_id, subjectId: row.subject_id };
  }, usage);
}
