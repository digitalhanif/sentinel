import { settleBillableDispatch, type UsageRequest, type UsageStore } from "./usage-accounting.js";

type Scope = Pick<UsageRequest, "tenantId" | "applicationId">;
type Pending = UsageRequest & { reservedAt: Date };
type Receipt = Scope & {
  requestId: string;
  units: bigint;
  outcome: "billable" | "not_billable" | "uncertain";
};

export interface ReconciliationDependencies {
  pending(scope: Scope, limit: number): Promise<readonly Pending[]>;
  // Resolve an authoritative receipt through the configured provider or
  // durable receipt store. Missing, ambiguous or stale evidence returns null.
  receipt(request: Readonly<Pending>): Promise<Receipt | null>;
  usage: UsageStore;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function reconcileUsage(scope: Scope, deps: ReconciliationDependencies) {
  const result = { reviewed: 0, closed: 0, deferred: 0, unavailable: false };
  try {
    if (!uuid.test(scope.tenantId) || !uuid.test(scope.applicationId)) {
      return { ...result, unavailable: true };
    }
    const limit = 25;
    const rows = await deps.pending(scope, limit);
    if (rows.length > limit || rows.some(row =>
      row.tenantId !== scope.tenantId || row.applicationId !== scope.applicationId ||
      !uuid.test(row.requestId) || typeof row.units !== "bigint" || row.units < 1n)) {
      return { ...result, unavailable: true };
    }
    const seen = new Set<string>();
    for (const row of rows) {
      const key = row.requestId.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.reviewed++;
      try {
        const request = Object.freeze({ ...row });
        const receipt = await deps.receipt(request);
        if (receipt && receipt.tenantId === request.tenantId &&
            receipt.applicationId === request.applicationId && receipt.requestId === request.requestId &&
            receipt.units === request.units &&
            (receipt.outcome === "billable" || receipt.outcome === "not_billable") &&
            await settleBillableDispatch(request, receipt.outcome, deps.usage)) {
          result.closed++;
          continue;
        }
      } catch {
        // Preserve held quota for the next reconciliation attempt.
      }
      result.deferred++;
    }
    return result;
  } catch {
    return { ...result, unavailable: true };
  }
}
