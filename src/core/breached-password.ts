import { createHash } from "node:crypto";

export type PasswordExposure = "compromised" | "not_found" | "unknown";

export interface ExposureDependencies {
  fetch: typeof fetch;
  acquire(): Promise<boolean>;
}

/** Intended for password creation/change inside the authenticated identity
 * service. Never log or persist the password, lookup hash, or response.
 */
export async function checkPasswordExposure(password: unknown,
  deps: ExposureDependencies): Promise<PasswordExposure> {
  if (typeof password !== "string" || !password.length ||
      Buffer.byteLength(password, "utf8") > 4096) return "unknown";
  try {
    if (!await deps.acquire()) return "unknown";
    // SHA-1 is used solely for compatibility with the breach corpus.
    const hash = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
    const response = await deps.fetch("https://api.pwnedpasswords.com/range/" + hash.slice(0, 5), {
      method: "GET", redirect: "error", cache: "no-store",
      signal: AbortSignal.timeout(4000),
      headers: { "Add-Padding": "true", "User-Agent": "DH-Sentinel" },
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
        if (bytes > 1024 * 1024) { await reader.cancel(); return "unknown"; }
        body += decoder.decode(chunk.value, { stream: true });
      }
      body += decoder.decode();
    } finally { reader.releaseLock(); }
    const lines = body.trim().split(/\r?\n/);
    if (!lines.length || lines.length > 20000) return "unknown";
    let found = false;
    let actual = 0;
    const seen = new Set<string>();
    for (const line of lines) {
      const match = /^([A-F0-9]{35}):([0-9]{1,12})$/i.exec(line);
      if (!match) return "unknown";
      const suffix = match[1].toUpperCase();
      if (seen.has(suffix)) return "unknown";
      seen.add(suffix);
      if (Number(match[2]) > 0) {
        actual++;
        if (suffix === hash.slice(5)) found = true;
      }
    }
    if (!actual) return "unknown";
    return found ? "compromised" : "not_found";
  } catch { return "unknown"; }
}
// Prefer offline corpus lookup where approved. Argon2id remains password
// storage hashing. Do not call this on keystrokes or send account identifiers.
// Unavailable checks cannot be represented as a successful screening.
