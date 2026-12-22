import { createHmac } from "node:crypto";

export interface AbuseScope {
  tenantId: string;
  applicationId: string;
  action: "login" | "signup" | "recovery" | "challenge";
}
export interface AbuseSignals {
  account?: string;
  ip: string;
  device?: string;
}
export interface WindowLimit {
  limit: number;
  windowMs: number;
}
export interface AbuseLimits {
  application: WindowLimit;
  account: WindowLimit;
  ip: WindowLimit;
  device: WindowLimit;
}
export interface AtomicLimiter {
  eval(script: string, keys: string[], args: string[]): Promise<unknown>;
}

// All dimensions are counted, including denied attempts. Fixed-window counters
// expire automatically. Cluster deployments use one application hash slot.
export const admissionScript = `
local allowed = 1
for i = 1, #KEYS do
  local n = redis.call('INCR', KEYS[i])
  if n == 1 then redis.call('PEXPIRE', KEYS[i], ARGV[(i-1)*2+2]) end
  if n > tonumber(ARGV[(i-1)*2+1]) then allowed = 0 end
end
return allowed
`;

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const actions = new Set(["login", "signup", "recovery", "challenge"]);

export async function admitAttempt(scope: AbuseScope, signals: AbuseSignals,
  limits: AbuseLimits, key: Uint8Array, store: AtomicLimiter): Promise<"clear" | "blocked" | "unknown"> {
  if (!uuid.test(scope.tenantId) || !uuid.test(scope.applicationId) ||
      !actions.has(scope.action) || key.byteLength < 32 ||
      typeof signals.ip !== "string" || !signals.ip || signals.ip.length > 64) return "unknown";
  const dimensions: [string, string, WindowLimit][] = [
    ["application", scope.applicationId.toLowerCase(), limits.application],
    ["ip", signals.ip, limits.ip],
  ];
  if (signals.account) dimensions.push(["account", signals.account.trim().toLowerCase(), limits.account]);
  if (signals.device) dimensions.push(["device", signals.device, limits.device]);
  const prefix = "sentinel:abuse:{" + scope.tenantId.toLowerCase() + ":" +
    scope.applicationId.toLowerCase() + "}:" + scope.action + ":";
  const keys: string[] = [], args: string[] = [];
  for (const [dimension, value, policy] of dimensions) {
    if (!value.length || value.length > 512 || !Number.isSafeInteger(policy.limit) ||
        policy.limit < 1 || policy.limit > 100000 ||
        !Number.isSafeInteger(policy.windowMs) || policy.windowMs < 1000 ||
        policy.windowMs > 86400000) return "unknown";
    keys.push(prefix + dimension + ":" + createHmac("sha256", key).update(value).digest("hex"));
    args.push(String(policy.limit), String(policy.windowMs));
  }
  try {
    const result = await store.eval(admissionScript, keys, args);
    return result === 1 ? "clear" : result === 0 ? "blocked" : "unknown";
  } catch { return "unknown"; }
}
// Supply canonical IP from trusted ingress and canonical account identity from
// the server. Apply an additional global ingress limiter before this function.
// Do not disclose individual triggering dimensions to unauthenticated callers.
