import { evaluatePolicy, type Policy, type Signals, type Decision } from "./policy.js";

export interface SimulationScope {
  tenantId: string;
  applicationId: string;
}
export interface SimulationInput {
  scope: SimulationScope;
  baselineVersion: string;
  candidateVersion: string;
  from: number;
  to: number;
}
export interface SimulationSample {
  tenantId: string;
  applicationId: string;
  observedAt: number;
  eventId: string;
  signals: Signals;
}
export interface SimulationSource {
  // Server-side authorization: verify current tenant membership and permission
  // to simulate on this application. Resolve immutable published/draft versions.
  policies(input: SimulationInput): Promise<{ baseline: Policy; candidate: Policy } | null>;
  // Return minimal authorized evidence, bounded by time range and max samples.
  samples(input: SimulationInput,limit: number): Promise<readonly SimulationSample[]>;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const outcomes: Decision[] = ["allow","challenge","step-up","deny"];

export async function simulatePolicy(input: SimulationInput,source: SimulationSource): Promise<{
  sampleCount: number; changedCount: number; transitions: Record<string,number>;
  baselineVersion: string; candidateVersion: string;
} | null> {
  if (!uuid.test(input.scope.tenantId)||!uuid.test(input.scope.applicationId)||
      !Number.isFinite(input.from)||!Number.isFinite(input.to)||
      input.to<=input.from||input.to-input.from>31*86400000||
      input.to>Date.now()||!input.baselineVersion||!input.candidateVersion||
      input.baselineVersion===input.candidateVersion) return null;
  try {
    const policies = await source.policies(input);
    if(!policies||policies.baseline.version!==input.baselineVersion||
       policies.candidate.version!==input.candidateVersion) return null;
    const samples=await source.samples(input,10000);
    if(samples.length>10000) return null;
    const transitions: Record<string,number>={};
    for(const from of outcomes) for(const to of outcomes) transitions[from+":"+to]=0;
    let changedCount=0;
    const seen=new Set<string>();
    for(const sample of samples){
      if(sample.tenantId!==input.scope.tenantId||
         sample.applicationId!==input.scope.applicationId||
         !Number.isFinite(sample.observedAt)||sample.observedAt<input.from||
         sample.observedAt>=input.to||!uuid.test(sample.eventId)||seen.has(sample.eventId)) return null;
      seen.add(sample.eventId);
      const old=evaluatePolicy(policies.baseline,sample.signals).outcome;
      const next=evaluatePolicy(policies.candidate,sample.signals).outcome;
      if(!outcomes.includes(old)||!outcomes.includes(next)) return null;
      transitions[old+":"+next]++;
      if(old!==next) changedCount++;
    }
    // Recheck authorization before releasing aggregate results.
    if(!await source.policies(input)) return null;
    return {sampleCount:samples.length,changedCount,transitions,
      baselineVersion:input.baselineVersion,candidateVersion:input.candidateVersion};
  } catch { return null; }
}
// No policy publication, user blocking or incident actions occur here.
// Historical replay reports decision changes, not measured attack prevention.
