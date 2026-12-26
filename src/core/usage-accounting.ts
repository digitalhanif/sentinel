export interface UsageRequest {
  readonly tenantId: string;
  readonly applicationId: string;
  readonly requestId: string;
  readonly units: bigint;
}

export type Reservation =
  | "reserved" | "existing_reserved" | "existing_settled" | "existing_released"
  | "conflict" | "denied" | "quota_unavailable";

export interface UsageStore {
  reserve(request: UsageRequest): Promise<Reservation>;
  finish(request: Omit<UsageRequest, "units">, bill: boolean): Promise<string>;
}

// The caller supplies identity-bound scope and a stable request ID. A replay
// never starts another provider call, even when the original outcome is unknown.
export async function admitBillableDispatch(request: UsageRequest, store: UsageStore):
  Promise<"dispatch" | "reconcile" | "denied" | "unavailable"> {
  try {
    const result = await store.reserve(request);
    switch (result) {
      case "reserved": return "dispatch";
      case "existing_reserved":
      case "existing_settled":
      case "existing_released": return "reconcile";
      case "denied":
      case "conflict":
      case "quota_unavailable": return "denied";
      default: return "unavailable";
    }
  } catch {
    return "unavailable";
  }
}

// An inconclusive provider outcome leaves the reservation for reconciliation.
export async function settleBillableDispatch(request: Omit<UsageRequest, "units">,
  outcome: "billable" | "not_billable" | "uncertain", store: UsageStore): Promise<boolean> {
  if (outcome !== "billable" && outcome !== "not_billable") return false;
  const bill = outcome === "billable";
  const expected = bill ? "settled" : "released";
  try {
    const result = await store.finish(request, bill);
    return result === expected || result === "existing_" + expected;
  } catch {
    return false;
  }
}

export interface UsageAnalyticsSources<TTotals, TTrend> {
  // Both queries enforce the authenticated tenant and application scope.
  postgresTotals(): Promise<TTotals>;
  openSearchTrend(): Promise<TTrend>;
}

export async function readUsageAnalytics<TTotals, TTrend>(
  sources: UsageAnalyticsSources<TTotals, TTrend>,
): Promise<{ totals: TTotals; trends: TTrend | null }> {
  const totals = await sources.postgresTotals();
  try {
    return { totals, trends: await sources.openSearchTrend() };
  } catch {
    return { totals, trends: null };
  }
}
