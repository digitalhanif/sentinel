import { reconcileUsage } from "./usage-reconciliation.js";
import { postgresUsageStore, type PostgresUsageConnection } from "./postgres-usage.js";
import type { UsageRequest } from "./usage-accounting.js";

type Scope = Pick<UsageRequest, "tenantId" | "applicationId">;
type Outcome = "billable" | "not_billable";

export function reconcilePostgresUsage(
  scope: Scope, reader: PostgresUsageConnection, accounting: PostgresUsageConnection,
) {
  return reconcileUsage(scope, {
    usage: postgresUsageStore(accounting),
    async pending(current, limit) {
      const { rows } = await reader.query(
        "SELECT request_id::text, units::text, reserved_at FROM sentinel.pending_usage_reconciliation($1::uuid,$2::uuid,$3::integer)",
        [current.tenantId, current.applicationId, String(limit)],
      );
      return rows.map(row => {
        if (typeof row.request_id !== "string" || typeof row.units !== "string" ||
            !/^[1-9][0-9]{0,18}$/.test(row.units) ||
            !(row.reserved_at instanceof Date) || !Number.isFinite(row.reserved_at.getTime())) {
          throw new Error("Invalid reconciliation row");
        }
        return { ...current, requestId: row.request_id, units: BigInt(row.units), reservedAt: row.reserved_at };
      });
    },
    async receipt(request) {
      const { rows } = await reader.query(
        "SELECT outcome FROM sentinel.usage_provider_receipt WHERE tenant_id=$1::uuid AND application_id=$2::uuid AND request_id=$3::uuid AND units=$4::bigint",
        [request.tenantId, request.applicationId, request.requestId, String(request.units)],
      );
      const outcome = rows[0]?.outcome;
      if (rows.length !== 1 || (outcome !== "billable" && outcome !== "not_billable")) return null;
      return { ...request, outcome };
    },
  });
}

// Call only after authenticating the provider evidence and binding it to this request.
export async function recordVerifiedUsageReceipt(
  writer: PostgresUsageConnection, request: UsageRequest, outcome: Outcome,
): Promise<void> {
  if (outcome !== "billable" && outcome !== "not_billable") throw new Error("Invalid receipt outcome");
  await writer.query(
    "INSERT INTO sentinel.usage_provider_receipt(tenant_id,application_id,request_id,units,outcome) VALUES($1::uuid,$2::uuid,$3::uuid,$4::bigint,$5)",
    [request.tenantId, request.applicationId, request.requestId, String(request.units), outcome],
  );
}
