type ResponseAction = "notify" | "revoke_session" | "suspend_subject" | "revoke_peer" | "quarantine_file";
export interface ResponseCommand {
  tenantId: string; applicationId: string; incidentId: string;
  requestId: string; targetId: string; policyVersion: string;
  action: ResponseAction; approvalReceipt?: string;
}
export interface IncidentResponseStore {
  // Resolve authenticated principal independently. Atomically check role,
  // entitlement, incident, exact target ownership, current policy and approval;
  // consume receipt, enqueue idempotent command and record audit/outbox.
  enqueue(command: ResponseCommand): Promise<"accepted"|"duplicate"|"denied"|"conflict">;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const actions = new Set(["notify","revoke_session","suspend_subject","revoke_peer","quarantine_file"]);
const privileged = new Set(["suspend_subject","revoke_peer","quarantine_file"]);
export async function requestIncidentResponse(command: ResponseCommand,
  store: IncidentResponseStore): Promise<"accepted"|"duplicate"|"denied"|"conflict"> {
  if (![command.tenantId,command.applicationId,command.incidentId,command.requestId,command.targetId]
    .every(value=>typeof value==="string"&&uuid.test(value)) ||
    !actions.has(command.action) || !/^[1-9][0-9]{0,18}$/.test(command.policyVersion) ||
    (privileged.has(command.action) && !/^[A-Za-z0-9_-]{32,128}$/.test(command.approvalReceipt??""))) {
    return "denied";
  }
  try { return await store.enqueue(command); } catch { return "denied"; }
}
// Execution uses fixed action handlers only. Recheck authorization and target
// before execution, record receipts and reconcile uncertain outcomes.
// AI analysis may suggest actions; deterministic approved policy is authoritative.
