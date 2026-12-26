import { randomBytes, randomUUID } from "node:crypto";
import { verifyStepUp, type AssertionVerifier, type Credential, type CredentialStore,
  type StepUpChallenge, type StepUpScope } from "./webauthn.js";

type Ceremony = "register" | "authenticate" | "recover";
export interface Handoff extends StepUpChallenge {
  id: string;
  kind: Ceremony;
  expiresAt: number;
}
export interface RegistrationEvidence {
  credential: Credential;
  credentialDeviceType: "singleDevice" | "multiDevice";
  credentialBackedUp: boolean;
  userVerified: boolean;
}
export type RegistrationVerifier<R> = (input: {
  response: R; expectedChallenge: string; expectedOrigin: string;
  expectedRPID: string; requireUserVerification: true;
}) => Promise<{ verified: boolean; registrationInfo?: RegistrationEvidence }>;

export interface LifecycleStore<C extends Credential> extends Pick<CredentialStore<C>, "credential"> {
  // Check authenticated scope and rate limits. For register/recover atomically
  // consume the corresponding independent approval and bind it to this handoff.
  issue(handoff: Readonly<Handoff>, approval?: string): Promise<boolean>;
  // Atomic compare-and-delete matching id, kind, expiry and entire scope.
  claim(id: string, scope: StepUpScope, kind: Ceremony): Promise<Handoff | null>;
  // Recheck approval, expiry, epoch, session and RP-wide credential uniqueness.
  // Recovery retires old credentials and invalidates sessions in this transaction.
  enroll(handoff: Readonly<Handoff>, evidence: RegistrationEvidence): Promise<boolean>;
  // Compare counter, recheck session, expiry and epoch, then issue one scoped receipt.
  confirm(handoff: Readonly<Handoff>, key: string, previous: number, next: number): Promise<boolean>;
  // Consume a fresh target-bound step-up. Audit and rotate the epoch atomically.
  retire(scope: StepUpScope, credentialId: string, approval: string): Promise<boolean>;
}
const opaque = (s: string) => typeof s === "string" && /^[A-Za-z0-9_-]{32,128}$/.test(s);
const validKey = (s: string) => typeof s === "string" && /^[A-Za-z0-9_-]{1,2048}$/.test(s);
const nonce = () => randomBytes(32).toString("base64url");
function snapshot(s: StepUpScope) {
  const {tenantId,subjectId,sessionId,action} = s;
  if (![tenantId,subjectId,sessionId,action].every(v => typeof v === "string" && v.trim() && v.length <= 256))
    throw Error("Invalid scope");
  return Object.freeze({tenantId,subjectId,sessionId,action});
}

// Inject only server-owned configuration and a store restricted to this RP.
export function ceremonies<C extends Credential>(origin: string, rpId: string, store: LifecycleStore<C>) {
  const url = new URL(origin);
  if (url.protocol !== "https:" || url.origin !== origin || !rpId ||
      !(url.hostname === rpId || url.hostname.endsWith("." + rpId))) throw Error("Invalid relying party");
  async function claim(id: string, scope: StepUpScope, kind: Ceremony) {
    const row = await store.claim(id,scope,kind);
    if (!row || row.id !== id || row.kind !== kind || row.origin !== origin || row.rpId !== rpId ||
        row.tenantId !== scope.tenantId || row.subjectId !== scope.subjectId ||
        row.sessionId !== scope.sessionId || row.action !== scope.action ||
        !opaque(row.challenge) || !Number.isSafeInteger(row.expiresAt) || row.expiresAt <= Date.now()) return null;
    return Object.freeze({...row});
  }
  return {
    async begin(input: StepUpScope, kind: Ceremony, approval?: string) {
      try {
        const scope = snapshot(input);
        if (!["register","authenticate","recover"].includes(kind) ||
            (kind !== "authenticate" && (!approval || !opaque(approval) || scope.action !== kind))) return null;
        const id = randomUUID(), challenge = nonce(), expiresAt = Date.now()+120000;
        const row = Object.freeze({...scope,id,kind,challenge,expiresAt,origin,rpId});
        if (await store.issue(row,kind === "authenticate" ? undefined : approval) !== true) return null;
        return {id,challenge,rpId,expiresAt,userVerification:"required" as const};
      } catch { return null; }
    },
    async register<R extends {id:string}>(input: StepUpScope, id: string, response: R,
      verify: RegistrationVerifier<R>) {
      try {
        const scope = snapshot(input);
        if (!validKey(response.id) || (scope.action !== "register" && scope.action !== "recover")) return false;
        const row = await claim(id,scope,scope.action);
        if (!row) return false;
        const result = await verify({response,expectedChallenge:row.challenge,expectedOrigin:origin,
          expectedRPID:rpId,requireUserVerification:true});
        const info = result.registrationInfo;
        if (result.verified !== true || info?.userVerified !== true || row.expiresAt <= Date.now() ||
            !["singleDevice","multiDevice"].includes(info.credentialDeviceType) ||
            typeof info.credentialBackedUp !== "boolean" ||
            (info.credentialBackedUp && info.credentialDeviceType === "singleDevice")) return false;
        const {id:keyId,counter,publicKey} = info.credential;
        if (keyId !== response.id || !(publicKey instanceof Uint8Array) || !publicKey.length ||
            publicKey.length > 8192 || !Number.isInteger(counter) || counter < 0 || counter > 0xffffffff) return false;
        return await store.enroll(row,{credential:{id:keyId,counter,publicKey:new Uint8Array(publicKey)},
          credentialDeviceType:info.credentialDeviceType,credentialBackedUp:info.credentialBackedUp,userVerified:true}) === true;
      } catch { return false; }
    },
    async authenticate<R extends {id:string}>(input: StepUpScope, id: string, response: R,
      verify: AssertionVerifier<R,C>) {
      try {
        const scope = snapshot(input);
        if (!validKey(response.id)) return false;
        const row = await claim(id,scope,"authenticate");
        if (!row) return false;
        return await verifyStepUp(response,id,scope,{
          consume:async()=>row,
          credential:(s,key)=>store.credential(s,key),
          commit:async(_,key,old,next)=>row.expiresAt > Date.now() && await store.confirm(row,key,old,next) === true,
        },verify);
      } catch { return false; }
    },
    async revoke(input: StepUpScope, key: string, approval: string) {
      try {
        const scope = snapshot(input);
        return scope.action === "revoke" && validKey(key) && opaque(approval) &&
          await store.retire(scope,key,approval) === true;
      } catch { return false; }
    },
  };
}
