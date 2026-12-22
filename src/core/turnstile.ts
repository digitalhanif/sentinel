import { createHash } from "node:crypto";

export interface ChallengeContext {
  hostname: string;
  action: string;
  nonce: string;
}
export interface ChallengeDependencies {
  secret(): Promise<string>;
  fetch: typeof fetch;
  // Trusted server resolves context, including tenant and active challenge.
  // Atomically reserve the token digest globally and bind to this nonce.
  reserve(digest: string, nonce: string): Promise<boolean>;
}

export async function verifyChallenge(token: unknown, context: ChallengeContext,
  deps: ChallengeDependencies): Promise<"verified" | "rejected" | "unknown"> {
  if (typeof token !== "string" || !token.length || token.length > 2048 ||
      !/^[A-Za-z0-9_-]{16,128}$/.test(context.nonce)) return "rejected";
  try {
    const digest = createHash("sha256").update(token).digest("hex");
    if (!await deps.reserve(digest, context.nonce)) return "rejected";
    const secret = await deps.secret();
    if (!secret) return "unknown";
    const response = await deps.fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", redirect: "error", cache: "no-store",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret, response: token }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      return "unknown";
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let body = "", bytes = 0;
    try {
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        bytes += chunk.value.byteLength;
        if (bytes > 8192) { await reader.cancel(); return "unknown"; }
        body += decoder.decode(chunk.value, { stream: true });
      }
      body += decoder.decode();
    } finally { reader.releaseLock(); }
    const result = JSON.parse(body);
    if (!result || result.success !== true || result.hostname !== context.hostname ||
        result.action !== context.action || result.cdata !== context.nonce) return "rejected";
    const issued = Date.parse(result.challenge_ts);
    const now = Date.now();
    if (!Number.isFinite(issued) || issued > now + 5000 || issued < now - 300000) return "rejected";
    return "verified";
  } catch { return "unknown"; }
}
// Protected action proceeds only on verified; consume the bound challenge
// transactionally with the action. Never log token, digest or provider secret.
