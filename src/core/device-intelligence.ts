import { createHmac, timingSafeEqual } from "node:crypto";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const visitorId = /^[a-f0-9]{32}$/i;

export interface DeviceScope {
  tenantId: string;
  applicationId: string;
  subjectId: string;
}

export interface ScopedFingerprint {
  digest: string;
  keyVersion: string;
}

/** Store derived identifiers in an authenticated, authorized device registry.
 * A browser-supplied identifier remains spoofable and cannot establish identity.
 */
export function deriveFingerprint(
  scope: DeviceScope, candidate: unknown, key: Uint8Array, keyVersion: string,
): ScopedFingerprint | null {
  if (![scope.tenantId, scope.applicationId, scope.subjectId].every(v => uuid.test(v)) ||
      typeof candidate !== "string" || !visitorId.test(candidate) ||
      key.byteLength < 32 || !/^[A-Za-z0-9._-]{1,128}$/.test(keyVersion)) return null;

  const digest = createHmac("sha256", key)
    .update(JSON.stringify(["sentinel-device-v1", scope.tenantId.toLowerCase(),
      scope.applicationId.toLowerCase(), scope.subjectId.toLowerCase(),
      candidate.toLowerCase()]))
    .digest("hex");
  return { digest, keyVersion };
}

export function compareFingerprint(
  current: ScopedFingerprint | null,
  registered: ScopedFingerprint | null,
): "clear" | "detected" | "unknown" {
  if (!current || !registered || current.keyVersion !== registered.keyVersion ||
      !/^[a-f0-9]{64}$/.test(current.digest) ||
      !/^[a-f0-9]{64}$/.test(registered.digest)) return "unknown";
  return timingSafeEqual(Buffer.from(current.digest, "hex"), Buffer.from(registered.digest, "hex"))
    ? "clear" : "detected";
}
