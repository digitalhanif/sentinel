export type BrowserFingerprint = { status: "collected"; visitorId: string } | { status: "unavailable" };

export interface FingerprintAgent {
  load(options: { monitoring: false }): Promise<{ get(): Promise<{ visitorId: string }> }>;
}

// Call only from an approved authenticated security flow with the required
// notice and collection permission. Bundle the pinned OSS npm dependency locally.
export async function collectDeviceFingerprint(allowed: boolean, loadModule?: () => Promise<FingerprintAgent>): Promise<BrowserFingerprint> {
  if (allowed !== true || !loadModule || typeof window === "undefined") return { status: "unavailable" };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const collect = async (): Promise<BrowserFingerprint> => {
      const FingerprintJS = await loadModule();
      const agent = await FingerprintJS.load({ monitoring: false });
      const result = await agent.get();
      if (typeof result.visitorId !== "string" || !/^[a-f0-9]{32}$/i.test(result.visitorId)) return { status: "unavailable" };
      return { status: "collected", visitorId: result.visitorId.toLowerCase() };
    };
    return await Promise.race([
      collect(),
      new Promise<BrowserFingerprint>(resolve => {
        timer = setTimeout(() => resolve({ status: "unavailable" }), 2500);
      }),
    ]);
  } catch {
    return { status: "unavailable" };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
