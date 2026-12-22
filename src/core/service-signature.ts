export interface SignedServiceRequest {
  method: string;
  authority: string;
  path: string;
  query: string;
  body: Uint8Array;
  signatureInput: string;
  signature: string;
  contentDigest: string;
}
export interface VerifiedSignature {
  serviceId: string;
  keyId: string;
  nonce: string;
  created: number;
  expires: number;
}
export interface AuthenticatedService {
  serviceId: string;
  tenantId: string;
  applicationId: string;
}
export interface SignatureDependencies {
  // Maintained RFC 9421/RFC 9530 verifier, fixed approved algorithms and key
  // registry. Require coverage of method, authority, path, full query,
  // content-digest, content-type and signature parameters. Verify the exact
  // received bytes and reject ambiguous headers or unsupported parameters.
  verify(request: SignedServiceRequest): Promise<VerifiedSignature | null>;
  authorize(signature: VerifiedSignature, peer: AuthenticatedService,
    method: string, path: string): Promise<boolean>;
  // Atomic uniqueness on service identity + nonce across all active keys.
  consume(serviceId: string, nonce: string, expires: number): Promise<boolean>;
}
export async function authorizeSignedRequest(request: SignedServiceRequest,
  peer: AuthenticatedService, deps: SignatureDependencies,
  now = Math.floor(Date.now()/1000)): Promise<boolean> {
  if (!/^(GET|POST|PUT|PATCH|DELETE)$/.test(request.method) ||
      !request.authority || request.authority.length > 253 ||
      !request.path.startsWith("/") || request.path.length > 2048 ||
      request.query.length > 4096 || request.body.byteLength > 1048576 ||
      !request.signatureInput || request.signatureInput.length > 4096 ||
      !request.signature || request.signature.length > 4096 ||
      !request.contentDigest || request.contentDigest.length > 256) return false;
  try {
    const signed = await deps.verify(request);
    if (!signed || signed.serviceId !== peer.serviceId ||
        !/^[A-Za-z0-9_-]{22,128}$/.test(signed.nonce) ||
        !Number.isSafeInteger(signed.created) || !Number.isSafeInteger(signed.expires) ||
        signed.created > now + 5 || signed.created < now - 60 ||
        signed.expires <= now || signed.expires <= signed.created ||
        signed.expires - signed.created > 60) return false;
    if (!await deps.authorize(signed,peer,request.method,request.path)) return false;
    return await deps.consume(signed.serviceId,signed.nonce,signed.expires + 5);
  } catch { return false; }
}
// Peer identity must originate in verified private mTLS/WireGuard ingress.
// Request scope and authorization are bound again in the data transaction.
// Replay store failure denies access. Never accept client-provided peer identity.
