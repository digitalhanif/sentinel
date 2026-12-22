import { createHmac } from "node:crypto";

export interface AbuseAttempt {
  tenantId: string;
  applicationId: string;
  ip: string;
  account: string;
  failed: boolean;
}
export interface CorrelationStore {
  eval(script: string, keys: string[], args: string[]): Promise<unknown>;
}
export interface CorrelationPolicy {
  windowMs: number;
  accountsPerIp: number;
  ipsPerAccount: number;
  applicationFailures: number;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Count distinct pseudonymous account/IP correlations without storing passwords.
// HyperLogLog bounds memory; its counts are approximate risk signals.
export const correlationScript = `
redis.call('PFADD', KEYS[1], ARGV[1])
redis.call('PFADD', KEYS[2], ARGV[2])
local failures = redis.call('INCR', KEYS[3])
for i=1,3 do
  if redis.call('PTTL', KEYS[i]) < 0 then redis.call('PEXPIRE',KEYS[i],ARGV[3]) end
end
return {redis.call('PFCOUNT',KEYS[1]),redis.call('PFCOUNT',KEYS[2]),failures}
`;

export async function detectDistributedAbuse(attempt: AbuseAttempt, policy: CorrelationPolicy,
  key: Uint8Array, store: CorrelationStore): Promise<{ state: "clear" | "detected" | "unknown"; reasons: string[] }> {
  if (!uuid.test(attempt.tenantId) || !uuid.test(attempt.applicationId) ||
      key.byteLength < 32 || !attempt.ip || attempt.ip.length > 64 ||
      !attempt.account || attempt.account.length > 512 ||
      !Number.isSafeInteger(policy.windowMs) || policy.windowMs < 1000 || policy.windowMs > 3600000 ||
      ![policy.accountsPerIp,policy.ipsPerAccount,policy.applicationFailures]
        .every(value => Number.isSafeInteger(value) && value > 0 && value < 1000000)) {
    return { state: "unknown", reasons: [] };
  }
  if (attempt.failed !== true) return { state: "unknown", reasons: [] };
  const digest = (value: string) => createHmac("sha256",key).update(value).digest("hex");
  const ip = digest("ip:" + attempt.ip);
  const account = digest("account:" + attempt.account.trim().toLowerCase());
  const prefix = "sentinel:correlation:{" + attempt.tenantId.toLowerCase() + ":" +
    attempt.applicationId.toLowerCase() + "}:";
  try {
    const counts = await store.eval(correlationScript,
      [prefix + "accounts:" + ip,prefix + "ips:" + account,prefix + "failures"],
      [account,ip,String(policy.windowMs)]);
    if (!Array.isArray(counts) || counts.length !== 3 ||
      !counts.every(value => Number.isSafeInteger(value) && value >= 0)) {
      return { state: "unknown", reasons: [] };
    }
    const reasons: string[] = [];
    if (counts[0] >= policy.accountsPerIp) reasons.push("multi_account_spray");
    if (counts[1] >= policy.ipsPerAccount) reasons.push("distributed_account_attempts");
    if (counts[2] >= policy.applicationFailures) reasons.push("application_failure_surge");
    return { state: reasons.length ? "detected" : "clear", reasons };
  } catch { return { state: "unknown", reasons: [] }; }
}
// Caller supplies server-observed authentication outcomes and canonical IPs.
// Apply scoped admission limits and maximum active correlation keys before
// recording; never retain submitted passwords or expose account existence.
