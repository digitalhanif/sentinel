import type { Reservation, UsageRequest, UsageStore } from "./usage-accounting.js";

export interface PostgresUsageConnection {
  query(sql: string, values: string[]): Promise<{ rows: readonly Record<string, unknown>[] }>;
}

const reservationResults: readonly Reservation[] = [
  "reserved", "existing_reserved", "existing_settled", "existing_released",
  "conflict", "denied", "quota_unavailable",
];
const settlementResults = [
  "settled", "released", "existing_settled", "existing_released", "conflict", "denied",
];
const maxUnits = 9223372036854775807n;

function result(rows: readonly Record<string, unknown>[]): unknown {
  if (rows.length !== 1) throw new Error("Unexpected usage response");
  return rows[0].result;
}

// The trusted service supplies identity-bound identifiers. Use a private,
// non-owner pool granted sentinel_usage_runtime for the runtime methods.
export function postgresUsageStore(pool: PostgresUsageConnection): UsageStore {
  return {
    async reserve(request: UsageRequest): Promise<Reservation> {
      if (typeof request.units !== "bigint" || request.units < 1n || request.units > maxUnits) {
        return "denied";
      }
      const { rows } = await pool.query(
        "SELECT sentinel.reserve_usage($1::uuid,$2::uuid,$3::uuid,$4::bigint) AS result",
        [request.tenantId, request.applicationId, request.requestId, String(request.units)],
      );
      const status = reservationResults.find(value => value === result(rows));
      if (!status) throw new Error("Unexpected usage reservation status");
      return status;
    },

    async finish(request, bill): Promise<string> {
      if (typeof bill !== "boolean") throw new Error("Invalid settlement outcome");
      const { rows } = await pool.query(
        "SELECT sentinel.finish_usage($1::uuid,$2::uuid,$3::uuid,$4::boolean) AS result",
        [request.tenantId, request.applicationId, request.requestId, String(bill)],
      );
      const status = settlementResults.find(value => value === result(rows));
      if (!status) throw new Error("Unexpected usage settlement status");
      return status;
    },
  };
}

// Supply the separate provisioning pool. A false result leaves usage closed.
export async function provisionUsageMonth(
  pool: PostgresUsageConnection, tenantId: string,
): Promise<boolean> {
  const { rows } = await pool.query(
    "SELECT sentinel.open_usage_month($1::uuid) AS result", [tenantId],
  );
  const opened = result(rows);
  if (typeof opened !== "boolean") throw new Error("Unexpected quota provisioning status");
  return opened;
}
