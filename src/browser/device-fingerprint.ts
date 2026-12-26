export type BrowserFingerprint = { status: "collected"; visitorId: string } | { status: "unavailable" };

export interface FingerprintAgent {
  load(options: { monitoring: false }): Promise<{ get(): Promise<{ visitorId: string }> }>;
}

// Call only from an approved authenticated security flow with the required
// notice and collection permission. Bundle the pinned OSS npm dependency locally.
export async function collectDeviceFingerprint(allowed: boolean, loadModule?: () => Promise<FingerprintAgent>,
  withdrawal?: AbortSignal): Promise<BrowserFingerprint> {
  if (allowed !== true || withdrawal?.aborted || !loadModule || typeof window === "undefined") return { status: "unavailable" };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  let cancel: () => void = () => {};
  const ended = new Promise<BrowserFingerprint>(resolve => {
    cancel = () => { closed = true; resolve({status:"unavailable"}); };
    withdrawal?.addEventListener("abort", cancel, {once:true});
    timer = setTimeout(cancel,2500);
  });
  try {
    const collect = async (): Promise<BrowserFingerprint> => {
      const FingerprintJS = await loadModule();
      if (closed) return {status:"unavailable"};
      const agent = await FingerprintJS.load({ monitoring: false });
      if (closed) return {status:"unavailable"};
      const result = await agent.get();
      if (closed || typeof result.visitorId !== "string" || !/^[a-f0-9]{32}$/i.test(result.visitorId)) return { status: "unavailable" };
      return { status: "collected", visitorId: result.visitorId.toLowerCase() };
    };
    return await Promise.race([collect(),ended]);
  } catch {
    return { status: "unavailable" };
  } finally {
    closed = true;
    withdrawal?.removeEventListener("abort",cancel);
    if (timer !== undefined) clearTimeout(timer);
  }
}
