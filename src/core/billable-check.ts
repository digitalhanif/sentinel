import { admitBillableDispatch, settleBillableDispatch,
  type UsageRequest, type UsageStore } from "./usage-accounting.js";

type FinalOutcome = "billable" | "not_billable";
type ProviderResult<T> =
  | { outcome: FinalOutcome; value: T }
  | { outcome: "uncertain" };

export type CheckResult<T> =
  | { status: "completed"; value: T }
  | { status: "denied" | "unavailable" | "reconciliation_required" };

export interface BillableCheckDependencies<T> {
  usage: UsageStore;
  // Use the same request ID as the provider idempotency key if supported.
  dispatch(request: Readonly<UsageRequest>): Promise<ProviderResult<T>>;
}

export async function runBillableCheck<T>(
  request: UsageRequest, deps: BillableCheckDependencies<T>,
): Promise<CheckResult<T>> {
  const scopedRequest = Object.freeze({ ...request });
  const admission = await admitBillableDispatch(scopedRequest, deps.usage);
  if (admission === "reconcile") return { status: "reconciliation_required" };
  if (admission !== "dispatch") return { status: admission };

  let result: ProviderResult<T>;
  try {
    result = await deps.dispatch(scopedRequest);
  } catch {
    return { status: "reconciliation_required" };
  }
  if (result.outcome !== "billable" && result.outcome !== "not_billable") {
    return { status: "reconciliation_required" };
  }
  if (!await settleBillableDispatch(scopedRequest, result.outcome, deps.usage)) {
    return { status: "reconciliation_required" };
  }
  return { status: "completed", value: result.value };
}
