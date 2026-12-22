import { createHmac, timingSafeEqual } from "node:crypto";

export interface AuditRecord {
  tenantId: string;
  sequence: string;
  occurredAt: string;
  eventId: string;
  eventType: string;
  payloadDigest: string;
  previousMac: string;
  keyVersion: string;
}
const digest = /^[a-f0-9]{64}$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function authenticateAuditRecord(record: AuditRecord, key: Uint8Array): string {
  if (key.byteLength < 32 || !uuid.test(record.tenantId) || !uuid.test(record.eventId) ||
      !/^[1-9][0-9]{0,18}$/.test(record.sequence) ||
      !Number.isFinite(Date.parse(record.occurredAt)) ||
      !/^[a-z0-9_.-]{1,128}$/.test(record.eventType) ||
      !digest.test(record.payloadDigest) || !digest.test(record.previousMac) ||
      !/^[A-Za-z0-9_.-]{1,128}$/.test(record.keyVersion)) {
    throw new Error("Invalid audit record");
  }
  return createHmac("sha256", key).update(JSON.stringify([
    "sentinel-audit-v1",record.tenantId,record.sequence,record.occurredAt,
    record.eventId,record.eventType,record.payloadDigest,record.previousMac,record.keyVersion,
  ])).digest("hex");
}

export interface AuditCheckpoint {
  tenantId: string;
  sequence: string;
  mac: string;
}
export async function verifyAuditChain(start: AuditCheckpoint, expectedEnd: AuditCheckpoint,
  records: readonly (AuditRecord & { mac: string })[],
  keyFor: (version: string) => Promise<Uint8Array>): Promise<boolean> {
  try {
    if (!uuid.test(start.tenantId) || start.tenantId !== expectedEnd.tenantId ||
      !digest.test(start.mac) || !digest.test(expectedEnd.mac) ||
      !/^(0|[1-9][0-9]{0,18})$/.test(start.sequence) ||
      !/^(0|[1-9][0-9]{0,18})$/.test(expectedEnd.sequence)) return false;
    let sequence = BigInt(start.sequence);
    let previous = start.mac;
    for (const record of records) {
      if (record.tenantId !== start.tenantId || record.sequence !== String(++sequence) ||
          record.previousMac !== previous || !digest.test(record.mac)) return false;
      const expected = authenticateAuditRecord(record,await keyFor(record.keyVersion));
      if (!timingSafeEqual(Buffer.from(expected,"hex"),Buffer.from(record.mac,"hex"))) return false;
      previous = record.mac;
    }
    return String(sequence) === expectedEnd.sequence &&
      timingSafeEqual(Buffer.from(previous,"hex"),Buffer.from(expectedEnd.mac,"hex"));
  } catch { return false; }
}
// Persist append and head update atomically under a tenant chain lock. Store
// checkpoints independently with separate restricted signing/access controls.
// Verification must also recompute payloadDigest over the canonical stored payload.
// Expired records may be pruned only from independently authenticated checkpoints.
