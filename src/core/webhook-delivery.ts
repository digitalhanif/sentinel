import { createHmac } from "node:crypto";

export interface WebhookDelivery {
  tenantId: string;
  applicationId: string;
  endpointId: string;
  eventId: string;
  eventType: string;
  occurredAt: string;
  safeData: Record<string, string | number | boolean | null>;
}
export interface AuthorizedEndpoint {
  url: string;
  keyVersion: string;
  secret: Uint8Array;
}
export interface WebhookDependencies {
  // Rechecks current entitlement, tenant/app, event subscription and verified
  // endpoint ownership before returning scoped secret and destination.
  authorize(delivery: WebhookDelivery): Promise<AuthorizedEndpoint | null>;
  // Dedicated egress enforces public resolved IP allowlist, pins DNS resolution,
  // rejects redirects, private/reserved addresses, proxy bypass and oversized
  // responses; applies bounded timeout and TLS certificate validation.
  post(url: URL, body: string, headers: Record<string,string>): Promise<number>;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function deliverWebhook(delivery: WebhookDelivery,
  deps: WebhookDependencies): Promise<"delivered" | "retry" | "denied" | "failed"> {
  if (![delivery.tenantId,delivery.applicationId,delivery.endpointId,delivery.eventId]
      .every(value => typeof value === "string" && uuid.test(value)) ||
      !/^[a-z0-9_.-]{1,128}$/.test(delivery.eventType) ||
      !Number.isFinite(Date.parse(delivery.occurredAt))) return "denied";
  try {
    const endpoint = await deps.authorize(delivery);
    if (!endpoint || endpoint.secret.byteLength < 32 ||
        !/^[A-Za-z0-9_.-]{1,128}$/.test(endpoint.keyVersion)) return "denied";
    const url = new URL(endpoint.url);
    if (url.protocol !== "https:" || url.username || url.password || url.hash ||
        (url.port && url.port !== "443")) return "denied";
    // Only approved event-specific schemas may construct safeData.
    const body = JSON.stringify({ version: 1, id: delivery.eventId,
      applicationId: delivery.applicationId, type: delivery.eventType,
      occurredAt: delivery.occurredAt, data: delivery.safeData });
    if (Buffer.byteLength(body) > 16384) return "denied";
    const timestamp = String(Math.floor(Date.now()/1000));
    const signature = createHmac("sha256",endpoint.secret)
      .update(timestamp + "." + delivery.eventId + "." + body).digest("hex");
    const status = await deps.post(url,body,{
      "content-type": "application/json", "x-sentinel-event-id": delivery.eventId,
      "x-sentinel-timestamp": timestamp, "x-sentinel-key-version": endpoint.keyVersion,
      "x-sentinel-signature": "v1=" + signature,
    });
    if (status >= 200 && status < 300) return "delivered";
    if (status === 408 || status === 429 || status >= 500 && status < 600) return "retry";
    return "failed";
  } catch { return "retry"; }
}
// Durable worker owns bounded retry attempts, exponential backoff with jitter,
// stable event IDs, atomic claim/ack and redacted delivery history. Endpoint
// addresses and event payloads must not appear in generalized operational logs.
