export interface RevocationCommand {
  tenantId: string;
  subjectId: string;
  actorId: string;
  requestId: string;
  stepUpReceipt: string;
  action: "suspend" | "restore" | "revoke";
  reasonCode: string;
}
export interface AccessState {
  epoch: bigint;
  suspended: boolean;
}
export interface RevocationStore {
  // Resolve actor from server authentication. In one transaction verify role,
  // tenant subject, action-bound step-up, and idempotency; update epoch and
  // persist audit plus delivery rows. Identical retries return the prior receipt.
  change(command: RevocationCommand): Promise<"accepted" | "conflict" | "denied">;
  current(tenantId: string, subjectId: string): Promise<AccessState | null>;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function changeAccess(command: RevocationCommand,
  store: RevocationStore): Promise<"accepted" | "conflict" | "denied"> {
  if (![command.tenantId,command.subjectId,command.actorId,command.requestId]
      .every(value => typeof value === "string" && uuid.test(value)) ||
      !["suspend","restore","revoke"].includes(command.action) ||
      !/^[A-Za-z0-9_-]{32,128}$/.test(command.stepUpReceipt) ||
      !/^[a-z0-9_]{1,128}$/.test(command.reasonCode)) return "denied";
  try { return await store.change(command); }
  catch { return "denied"; }
}

export async function sessionAllowed(tenantId: string,subjectId: string,
  sessionEpoch: bigint,store: RevocationStore): Promise<boolean> {
  if (!uuid.test(tenantId) || !uuid.test(subjectId) || typeof sessionEpoch !== "bigint" ||
      sessionEpoch < 1n) return false;
  try {
    const state = await store.current(tenantId,subjectId);
    return state !== null && state.suspended === false && state.epoch === sessionEpoch;
  } catch { return false; }
}
// Apply sessionAllowed at authenticated request, refresh, stream and job
// boundaries. On invalidation recheck state and close access immediately.
// For irreversible mutations bind epoch validation to the committing transaction.
