export type WafAction = "log"|"challenge"|"block";
export interface WafRule {
  id: string;
  action: WafAction;
  kind: "managed"|"virtual-patch";
  expiresAt?: number;
}
export interface WafPolicy {
  tenantId: string;
  applicationId: string;
  version: string;
  rules: readonly WafRule[];
  unavailableAction: "challenge"|"block";
}
export interface InspectionResult {
  tenantId: string;
  applicationId: string;
  policyVersion: string;
  matches: readonly string[];
  complete: boolean;
}
export interface WafDecision {
  action: "continue-policy"|"challenge"|"block";
  reasons: readonly string[];
}
const rank: Record<WafDecision["action"],number>={"continue-policy":0,challenge:1,block:2};
export function enforceWaf(policy: WafPolicy,inspection: InspectionResult,
  now=Date.now()): WafDecision {
  const unavailable=():WafDecision=>({action:policy.unavailableAction==="challenge"?"challenge":"block",
    reasons:["inspection_unavailable"]});
  if(!policy.version||policy.rules.length>10000||
     inspection.tenantId!==policy.tenantId||inspection.applicationId!==policy.applicationId||
     inspection.policyVersion!==policy.version||inspection.complete!==true||
     inspection.matches.length>10000) return unavailable();
  const rules=new Map<string,WafRule>();
  for(const rule of policy.rules){
    if(!/^[A-Za-z0-9_.-]{1,128}$/.test(rule.id)||rules.has(rule.id)||
       !["log","challenge","block"].includes(rule.action)||
       !["managed","virtual-patch"].includes(rule.kind)||
       rule.kind==="virtual-patch"&&(!Number.isFinite(rule.expiresAt)||rule.expiresAt!<=0))
      return unavailable();
    rules.set(rule.id,rule);
  }
  let action:WafDecision["action"]="continue-policy";
  const reasons:string[]=[];
  for(const id of new Set(inspection.matches)){
    const rule=rules.get(id);
    if(!rule) return unavailable();
    if(rule.kind==="virtual-patch"&&rule.expiresAt!<=now) continue;
    reasons.push(id);
    if(rule.action!=="log"&&rank[rule.action]>rank[action]) action=rule.action;
  }
  return {action,reasons};
}
// Inspection comes from a trusted WAF engine, e.g. a reviewed Coraza/OWASP
// CRS integration. It must inspect canonical request data before dispatch.
// Body size, decoding ambiguity, unsupported content and timeouts fail closed
// per policy. A virtual patch needs owner approval, expiry, audit and verified
// rollback. This evaluator does not parse or inspect HTTP request content.
