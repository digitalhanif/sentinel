import { createHash } from "node:crypto";

export interface BackupObservation {
  tenantId:string; applicationId:string; assetId:string;
  completedAt:number; restoreTestAt:number|null;
  encrypted:boolean; integrityVerified:boolean; restoreVerified:boolean;
}
export interface BackupPolicy {
  maxBackupAgeMs:number; maxRestoreAgeMs:number;
}
export interface BackupSource {
  // Verify source identity and tenant/app asset binding before trusting reports.
  authorize(observation:BackupObservation):Promise<boolean>;
}
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export async function assessBackup(observation:BackupObservation,policy:BackupPolicy,
  source:BackupSource,now=Date.now()):Promise<{state:"ready"|"risk"|"unknown";reasons:string[]}>{
  if(![observation.tenantId,observation.applicationId,observation.assetId].every(v=>uuid.test(v))||
     ![policy.maxBackupAgeMs,policy.maxRestoreAgeMs].every(v=>Number.isFinite(v)&&v>0)||
     !Number.isFinite(observation.completedAt)||observation.completedAt>now||
     observation.restoreTestAt!==null&&(!Number.isFinite(observation.restoreTestAt)||observation.restoreTestAt>now))
    return {state:"unknown",reasons:["invalid_observation"]};
  try{
    if(!await source.authorize(observation))return {state:"unknown",reasons:["unverified_collector"]};
    const reasons:string[]=[];
    if(now-observation.completedAt>policy.maxBackupAgeMs)reasons.push("backup_stale");
    if(observation.encrypted!==true)reasons.push("encryption_unverified");
    if(observation.integrityVerified!==true)reasons.push("integrity_unverified");
    if(observation.restoreVerified!==true||observation.restoreTestAt===null||
       now-observation.restoreTestAt>policy.maxRestoreAgeMs)reasons.push("restore_unverified_or_stale");
    return {state:reasons.length?"risk":"ready",reasons};
  }catch{return {state:"unknown",reasons:["collector_unavailable"]};}
}

export interface EvidenceReceipt {
  tenantId:string; applicationId:string; incidentId:string; evidenceId:string;
  collectorId:string; observedAt:string; digest:string;
}
export interface EvidenceStore {
  // Authenticate collector, check incident/tenant/application and allowed evidence
  // category. Persist encrypted bounded bytes and immutable custody record in
  // an idempotent transaction with independent audit checkpoint.
  preserve(receipt:EvidenceReceipt,bytes:Uint8Array):Promise<boolean>;
}
export async function preserveEvidence(receipt:EvidenceReceipt,bytes:Uint8Array,
  store:EvidenceStore):Promise<boolean>{
  if(![receipt.tenantId,receipt.applicationId,receipt.incidentId,receipt.evidenceId,receipt.collectorId]
      .every(v=>uuid.test(v))||
     !Number.isFinite(Date.parse(receipt.observedAt))||
     !(bytes instanceof Uint8Array)||bytes.byteLength===0||bytes.byteLength>8*1024*1024||
     !/^[a-f0-9]{64}$/.test(receipt.digest)) return false;
  try{
    const snapshot=Uint8Array.from(bytes);
    if(createHash("sha256").update(snapshot).digest("hex")!==receipt.digest) return false;
    return await store.preserve(receipt,snapshot);
  }catch{return false;}
}
// Log access, transfer, export, retention and deletion in the custody chain.
// Restore testing uses isolated authorized snapshots, not production overwrite.
