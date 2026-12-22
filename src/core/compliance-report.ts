export interface ReportScope {tenantId:string;applicationId:string}
export interface ControlEvidence extends ReportScope {
  controlId:string; evidenceId:string; observedAt:number;
  outcome:"pass"|"fail"|"unknown";
}
export interface ReportControl {
  id:string; maximumAgeMs:number;
}
export interface ReportSource {
  // Authorize current role, entitlement and application ownership; return
  // authoritative control definitions and evidence under this exact scope.
  controls(scope:ReportScope):Promise<readonly ReportControl[]|null>;
  evidence(scope:ReportScope,controlIds:readonly string[]):Promise<readonly ControlEvidence[]>;
}
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export async function generateReport(scope:ReportScope,source:ReportSource,now=Date.now()){
  if(!uuid.test(scope.tenantId)||!uuid.test(scope.applicationId))return null;
  try{
    const controls=await source.controls(scope);
    if(!controls||controls.length===0||controls.length>500)return null;
    const registry=new Map<string,ReportControl>();
    for(const control of controls){
      if(!/^[a-zA-Z0-9_.-]{1,128}$/.test(control.id)||registry.has(control.id)||
        !Number.isFinite(control.maximumAgeMs)||control.maximumAgeMs<=0)return null;
      registry.set(control.id,control);
    }
    const evidence=await source.evidence(scope,[...registry.keys()]);
    if(evidence.length>10000)return null;
    const latest=new Map<string,ControlEvidence>();
    for(const item of evidence){
      if(item.tenantId!==scope.tenantId||item.applicationId!==scope.applicationId||
        !registry.has(item.controlId)||!uuid.test(item.evidenceId)||
        !Number.isFinite(item.observedAt)||item.observedAt>now||
        !["pass","fail","unknown"].includes(item.outcome))return null;
      const prior=latest.get(item.controlId);
      if(!prior||item.observedAt>prior.observedAt)latest.set(item.controlId,item);
      else if(item.observedAt===prior.observedAt&&item.outcome!==prior.outcome)return null;
    }
    const findings=controls.map(control=>{
      const item=latest.get(control.id);
      if(!item||now-item.observedAt>control.maximumAgeMs)
        return {controlId:control.id,status:"unknown" as const,evidenceId:null};
      return {controlId:control.id,status:item.outcome,evidenceId:item.evidenceId};
    });
    if(!await source.controls(scope))return null;
    return {generatedAt:new Date(now).toISOString(),findings,
      verified:findings.filter(item=>item.status==="pass").length,
      failed:findings.filter(item=>item.status==="fail").length,
      unknown:findings.filter(item=>item.status==="unknown").length};
  }catch{return null;}
}
// Evidence coverage and control outcomes are not independent compliance
// certification. Export authorization and redaction must be enforced separately.
