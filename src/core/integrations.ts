import { scopedCheck } from "./billable-check.js";
import { postgresUsageStore, type PostgresUsageConnection } from "./postgres-usage.js";
import { persistVerifiedReceipt, type ProviderReceiptVerifier } from "./provider-usage-receipt.js";
import type { UsageRequest } from "./usage-accounting.js";

type Scope = Pick<UsageRequest, "tenantId" | "applicationId">;
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const validId = (id: string) => typeof id === "string" && uuid.test(id);

// Construct once per authenticated scope. Only server policy determines the cost.
export function providerCheck<T>(scope: Scope, units: bigint, deps: {
  accounting: PostgresUsageConnection;
  writer: PostgresUsageConnection;
  verifier: ProviderReceiptVerifier;
  submit(request: Readonly<UsageRequest>, key: string, signal: AbortSignal):
    Promise<{ value: T; evidence: unknown }>;
}) {
  const { tenantId, applicationId } = scope;
  const check = scopedCheck<T>({ tenantId, applicationId }, {
    usage: postgresUsageStore(deps.accounting),
    async dispatch(request) {
      const key = [tenantId, applicationId, request.requestId].join(":").toLowerCase();
      const signal = AbortSignal.timeout(5000);
      const submission = await Promise.race([
        deps.submit(request, key, signal),
        new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(new Error("Timeout")), { once: true })),
      ]);
      const verified = await deps.verifier.verify(submission.evidence);
      if (!verified || verified.outcome === "uncertain") return { outcome: "uncertain" };
      const recorded = await persistVerifiedReceipt(request, verified, deps.writer);
      if (recorded !== "recorded") return { outcome: "uncertain" };
      return { outcome: verified.outcome, value: submission.value };
    },
  });
  return (requestId: string) => check({ tenantId, applicationId, units, requestId });
}

export interface SubscriptionEvent {
  tenantId: string;
  eventId: string;
  revision: number;
  plan: "essential" | "professional" | "business" | "enterprise";
  version: number;
  status: "pending" | "active" | "suspended" | "expired" | "cancelled";
  startsMs: number;
  expiresMs: number;
}
type Applied = "applied" | "duplicate" | "conflict";
export interface BillingPort {
  // Authenticate the provider and resolve the external customer via trusted mapping.
  verify(evidence: unknown): Promise<SubscriptionEvent | null>;
  // In one transaction check the plan FK, deduplicate event ID and payload,
  // enforce increasing tenant revision and persist the subscription. Never reset usage.
  apply(event: Readonly<SubscriptionEvent>): Promise<Applied>;
}

export async function receiveSubscription(tenant: string, evidence: unknown, port: BillingPort):
Promise<Applied | "rejected" | "unavailable"> {
  if (!validId(tenant)) return "rejected";
  try {
    const event = await port.verify(evidence);
    if (!event || event.tenantId !== tenant || !validId(event.eventId) ||
        ![event.revision,event.version].every(n => Number.isSafeInteger(n) && n > 0) ||
        ![event.startsMs,event.expiresMs].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 8.64e15) ||
        event.expiresMs <= event.startsMs ||
        !["essential","professional","business","enterprise"].includes(event.plan) ||
        !["pending","active","suspended","expired","cancelled"].includes(event.status)) return "rejected";
    const status = await port.apply(Object.freeze({ ...event }));
    return status === "applied" || status === "duplicate" || status === "conflict" ? status : "unavailable";
  } catch { return "unavailable"; }
}
