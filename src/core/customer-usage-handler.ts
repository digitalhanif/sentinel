import type { PostgresUsageConnection } from "./postgres-usage.js";

interface PortalSession {
  digest: string;
  tenantId: string;
  subjectId: string;
}

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const response = (data: unknown, status: number) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

export function customerUsageHandler(
  authenticate: (request: Request) => Promise<PortalSession | null>,
  portalPool: PostgresUsageConnection,
) {
  return async (request: Request): Promise<Response> => {
    if (request.method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET" } });
    try {
      const session = await authenticate(request);
      if (!session || !/^[a-f0-9]{64}$/.test(session.digest) || !uuid.test(session.tenantId) || !uuid.test(session.subjectId)) {
        return response({ error: "authentication_required" }, 401);
      }
      const { rows } = await portalPool.query(
        "SELECT plan_code,status,expires_at,to_char(month_start,'YYYY-MM-DD') AS month_start,checks_limit,checks_used,checks_reserved FROM sentinel.portal_usage($1,$2::uuid,$3::uuid)",
        [session.digest, session.tenantId, session.subjectId],
      );
      if (rows.length === 0) return response({ error: "usage_unavailable" }, 404);
      if (rows.length !== 1) throw new Error("Invalid usage summary");
      const row = rows[0];
      return response({
        plan: row.plan_code, status: row.status, expiresAt: row.expires_at,
        usage: row.month_start == null ? null : {
          monthStart: row.month_start, limit: row.checks_limit,
          used: row.checks_used, reserved: row.checks_reserved,
        },
      }, 200);
    } catch {
      return response({ error: "temporarily_unavailable" }, 503);
    }
  };
}
