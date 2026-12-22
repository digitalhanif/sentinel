type ControlState = "pass"|"fail"|"unknown";
export interface AssetObservation {
  tenantId: string;
  applicationId: string;
  assetId: string;
  observedAt: number;
  controls: Readonly<Record<string,ControlState>>;
  exposedPorts: readonly number[] | null;
}
export interface PosturePolicy {
  version: string;
  maximumAgeMs: number;
  requiredControls: readonly string[];
  permittedPorts: readonly number[];
}
export interface PostureFinding {
  code: string;
  severity: "high"|"medium";
}
export interface PostureSource {
  // Verify entitlement, tenant/app ownership, approved collector and asset scope.
  authorize(observation: AssetObservation): Promise<boolean>;
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const port=(value:number)=>Number.isInteger(value)&&value>=1&&value<=65535;
export async function assessPosture(observation: AssetObservation,policy: PosturePolicy,
  source: PostureSource,now=Date.now()):Promise<{
  status:"verified"|"incomplete"|"denied"; findings:PostureFinding[]; version:string;
}>{
  const denied={status:"denied" as const,findings:[],version:policy.version};
  if(![observation.tenantId,observation.applicationId,observation.assetId].every(v=>uuid.test(v))||
     !policy.version||!Number.isFinite(policy.maximumAgeMs)||policy.maximumAgeMs<1||
     !Number.isFinite(observation.observedAt)||observation.observedAt>now+5000||
     policy.requiredControls.length>128||policy.permittedPorts.length>65535||
     !policy.permittedPorts.every(port)) return denied;
  try {
    if(!await source.authorize(observation)) return denied;
    if(now-observation.observedAt>policy.maximumAgeMs) return {
      status:"incomplete",findings:[{code:"stale_observation",severity:"medium"}],version:policy.version};
    const findings:PostureFinding[]=[];
    let incomplete=false;
    for(const control of new Set(policy.requiredControls)){
      if(!/^[a-z0-9_]{1,80}$/.test(control)) return denied;
      const state=Object.hasOwn(observation.controls,control)?observation.controls[control]:"unknown";
      if(state==="fail") findings.push({code:"control_failed:"+control,severity:"high"});
      else if(state!=="pass") {incomplete=true;findings.push({code:"control_unverified:"+control,severity:"medium"});}
    }
    if(observation.exposedPorts===null) incomplete=true;
    else {
      if(observation.exposedPorts.length>65535||!observation.exposedPorts.every(port)) return denied;
      const allowed=new Set(policy.permittedPorts);
      for(const value of new Set(observation.exposedPorts))
        if(!allowed.has(value)) findings.push({code:"unexpected_port:"+value,severity:"high"});
    }
    return {status:incomplete?"incomplete":"verified",findings,version:policy.version};
  }catch{return denied;}
}
// Collect only authorized assets. TLS, patching, container isolation, secret
// exposure and backup checks are named controls backed by actual collectors.
// Do not infer asset safety from an empty scan or perform unauthorized discovery.
