import { isIP } from "node:net";

export interface PeerCandidate {
  tenantId: string;
  networkId: string;
  applicationId: string;
  gatewayId: string;
  peerId: string;
  publicKey: string;
  ipv4?: string;
  ipv6?: string;
  generation: number;
}
export interface ProvisioningStore {
  // In a serializable transaction: authorize caller and entitlement, lock gateway
  // allocation, verify pool containment and non-overlap, active tenant/app/device,
  // unique canonical IP/key, generation, and record desired state plus outbox.
  reserve(candidate: PeerCandidate): Promise<"accepted" | "conflict" | "denied">;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function requestPeer(candidate: PeerCandidate,
  store: ProvisioningStore): Promise<"accepted" | "conflict" | "denied"> {
  if (![candidate.tenantId,candidate.networkId,candidate.applicationId,
    candidate.gatewayId,candidate.peerId].every(v => typeof v === "string" && uuid.test(v)) ||
    !Number.isSafeInteger(candidate.generation) || candidate.generation < 1 ||
    typeof candidate.publicKey !== "string" || !/^[A-Za-z0-9+/]{43}=$/.test(candidate.publicKey) ||
      !candidate.ipv4 && !candidate.ipv6) return "denied";
  const decoded = Buffer.from(candidate.publicKey,"base64");
  if (decoded.length !== 32 || decoded.toString("base64") !== candidate.publicKey ||
      decoded.every(byte => byte === 0)) return "denied";
  if (candidate.ipv4 !== undefined && isIP(candidate.ipv4) !== 4 ||
      candidate.ipv6 !== undefined && isIP(candidate.ipv6) !== 6) return "denied";
  try { return await store.reserve(candidate); }
  catch { return "denied"; }
}

export interface GatewayRevision {
  gatewayId: string;
  revision: number;
  // Exact host routes; no customer-supplied shell arguments, wide routes or commands.
  peers: readonly { publicKey: string; allowedIPs: readonly string[] }[];
}
export interface GatewayReconciler {
  // Trusted desired-state store validates all peers and canonical routes,
  // verifies cross-tenant isolation and current revocation before returning.
  desired(gatewayId: string): Promise<GatewayRevision>;
  // Privileged isolated gateway agent serializes revisions, validates allowlists,
  // denies traffic while changing rules, verifies kernel state and records receipt.
  apply(revision: GatewayRevision): Promise<boolean>;
  record(gatewayId: string, revision: number): Promise<void>;
}
export async function reconcileGateway(gatewayId: string, agent: GatewayReconciler): Promise<boolean> {
  if (!uuid.test(gatewayId)) return false;
  try {
    const desired = await agent.desired(gatewayId);
    if (desired.gatewayId !== gatewayId || !Number.isSafeInteger(desired.revision) ||
        desired.revision < 1) return false;
    if (!await agent.apply(desired)) return false;
    await agent.record(gatewayId, desired.revision);
    return true;
  } catch { return false; }
}
// Gateway agent uses authenticated private WireGuard management transport.
// Activation is contingent on observed kernel/firewall state and current revision.
