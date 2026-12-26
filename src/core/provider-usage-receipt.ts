import { recordVerifiedUsageReceipt } from "./postgres-usage-reconciliation.js";
import type { PostgresUsageConnection } from "./postgres-usage.js";
import type { UsageRequest } from "./usage-accounting.js";

export interface ProviderReceiptVerifier {
  // Verify provider identity and resolve the receipt to an authoritative
  // dispatch record. Supply an adapter for the configured provider.
  verify(evidence: unknown): Promise<{
    request: UsageRequest;
    outcome: "billable" | "not_billable" | "uncertain";
  } | null>;
}

export async function ingestProviderUsageReceipt(
  expected: Readonly<UsageRequest>,
  evidence: unknown,
  verifier: ProviderReceiptVerifier,
  writer: PostgresUsageConnection,
): Promise<"recorded" | "unverified" | "unavailable"> {
  const request = { ...expected };
  try {
    const verified = await verifier.verify(evidence);
    if (!verified ||
        (verified.outcome !== "billable" && verified.outcome !== "not_billable") ||
        verified.request.tenantId !== request.tenantId ||
        verified.request.applicationId !== request.applicationId ||
        verified.request.requestId !== request.requestId ||
        verified.request.units !== request.units) return "unverified";

    await recordVerifiedUsageReceipt(writer, request, verified.outcome);
    return "recorded";
  } catch {
    // Preserve quota when evidence or storage cannot be confirmed.
    return "unavailable";
  }
}
