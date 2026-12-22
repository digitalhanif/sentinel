export type ScanProfile = "passive" | "baseline" | "active-approved";
export interface ScanRequest {
  tenantId: string;
  applicationId: string;
  assetId: string;
  requestId: string;
  profile: ScanProfile;
  approvalReceipt?: string;
}
export interface VerifiedAsset {
  tenantId: string;
  applicationId: string;
  assetId: string;
  origin: string;
  ownershipValidUntil: number;
  permittedProfiles: readonly ScanProfile[];
}
export interface ScanStore {
  // Resolve authenticated caller, current entitlement, ownership and role.
  asset(request: ScanRequest): Promise<VerifiedAsset | null>;
  // Atomically recheck current asset, approval, quotas, target scope, allowed
  // profile and idempotency. Persist a bounded job with audit and outbox.
  enqueue(request: ScanRequest, asset: VerifiedAsset): Promise<"accepted"|"duplicate"|"denied"|"conflict">;
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const profiles=new Set(["passive","baseline","active-approved"]);
export async function requestScan(request: ScanRequest,store: ScanStore):
  Promise<"accepted"|"duplicate"|"denied"|"conflict"> {
  if (![request.tenantId,request.applicationId,request.assetId,request.requestId]
      .every(value=>typeof value==="string"&&uuid.test(value)) ||
      !profiles.has(request.profile) ||
      (request.profile==="active-approved"&&!/^[A-Za-z0-9_-]{32,128}$/.test(request.approvalReceipt??""))) return "denied";
  try {
    const asset=await store.asset(request);
    if(!asset||asset.tenantId!==request.tenantId||asset.applicationId!==request.applicationId||
       asset.assetId!==request.assetId||!Number.isFinite(asset.ownershipValidUntil)||
       asset.ownershipValidUntil<=Date.now()||!asset.permittedProfiles.includes(request.profile)) return "denied";
    const url=new URL(asset.origin);
    if(url.protocol!=="https:"||url.username||url.password||url.hash||url.search||
       url.pathname!=="/"||(url.port&&url.port!=="443")) return "denied";
    return await store.enqueue(request,asset);
  } catch { return "denied"; }
}
// Worker uses maintained scanner integrations with immutable reviewed profiles.
// Revalidate ownership and approval before dispatch. Dedicated egress resolves
// and pins permitted public addresses, rejects private/metadata routes and
// cross-origin redirects, and caps requests, time, concurrency and response sizes.
// Never expose raw tool commands, exploit templates or arbitrary URLs to callers.
