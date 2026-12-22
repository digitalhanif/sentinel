export interface TlsObservation {
  assetId:string;
  hostname:string;
  observedAt:number;
  chainValid:boolean;
  hostnameValid:boolean;
  notBefore:number;
  notAfter:number;
  protocol:string;
}
export interface TlsSource {
  // Authenticate collector and resolve approved asset hostname independently.
  authorize(observation:TlsObservation):Promise<boolean>;
}
export async function assessTls(observation:TlsObservation,source:TlsSource,
  now=Date.now()):Promise<{state:"healthy"|"warning"|"critical"|"unknown";reasons:string[]}>{
  try {
    if(!observation.assetId||!observation.hostname||
       !Number.isFinite(observation.observedAt)||observation.observedAt>now+5000||
       now-observation.observedAt>300000||
       !Number.isFinite(observation.notBefore)||!Number.isFinite(observation.notAfter)||
       observation.notAfter<=observation.notBefore||!await source.authorize(observation))
      return {state:"unknown",reasons:["unverified_observation"]};
    const reasons:string[]=[];
    if(observation.chainValid!==true) reasons.push("certificate_chain_invalid");
    if(observation.hostnameValid!==true) reasons.push("hostname_mismatch");
    if(observation.notBefore>now||observation.notAfter<=now) reasons.push("certificate_not_valid");
    if(observation.protocol!=="TLSv1.3") reasons.push("transport_policy_mismatch");
    if(reasons.length) return {state:"critical",reasons};
    if(observation.notAfter-now<30*86400000) return {state:"warning",reasons:["certificate_expiring"]};
    return {state:"healthy",reasons:[]};
  }catch{return {state:"unknown",reasons:["collector_unavailable"]};}
}

export interface ArtifactRelease {
  tenantId:string; applicationId:string; artifactDigest:string; sbomDigest:string;
  provenanceDigest:string; policyVersion:string;
}
export interface ArtifactVerifier {
  // Verify immutable bytes against digests, approved signer identity/trust
  // roots, build provenance, SBOM binding, fresh vulnerability scan and policy.
  verify(release:ArtifactRelease):Promise<boolean>;
  // Atomically bind verified release to repository, authorized deployment and
  // policy version. Recheck trust revocation and artifact digests at deployment.
  record(release:ArtifactRelease):Promise<boolean>;
}
const sha256=/^sha256:[a-f0-9]{64}$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export async function acceptArtifact(release:ArtifactRelease,verifier:ArtifactVerifier):Promise<boolean>{
  if(!uuid.test(release.tenantId)||!uuid.test(release.applicationId)||
     ![release.artifactDigest,release.sbomDigest,release.provenanceDigest].every(v=>sha256.test(v))||
     !/^[A-Za-z0-9_.-]{1,128}$/.test(release.policyVersion)) return false;
  try {return await verifier.verify(release)&&await verifier.record(release);}
  catch{return false;}
}
// Native TLS collector must validate the actual peer with SNI and trusted CA;
// certificate expiry checks never replace validation. Artifact verifier must use
// maintained signing and SBOM tooling, e.g. Sigstore and Trivy, with policy review.
