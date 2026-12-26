import { ceremonies } from '../dist/core/webauthn-lifecycle.js';
export const origin='https://portal.example.invalid', rpId='portal.example.invalid';
export const scope={tenantId:'tenant',subjectId:'subject',sessionId:'session',action:'change'};
export const register={...scope,action:'register'}, recover={...scope,action:'recover'}, revoke={...scope,action:'revoke'};
export const approval='a'.repeat(43), replacement='b'.repeat(43), retire='c'.repeat(43);
export const registration=async ({response,requireUserVerification})=>({
  verified:true, registrationInfo:{userVerified:requireUserVerification,credentialDeviceType:'multiDevice',
    credentialBackedUp:true,credential:{id:response.id,counter:0,publicKey:Uint8Array.of(1)},ignored:'private'}
});
export const assertion=async ({credential,requireUserVerification})=>({
  verified:requireUserVerification,authenticationInfo:{newCounter:credential.counter+1}
});
export function fixture() {
  const keys=new Map(), pending=new Map(), retired=new Set();
  const approvals=new Map([[approval,'register'],[replacement,'recover'],[retire,'revoke:key']]);
  let active=true;
  const allowed=s=>active && s.tenantId===scope.tenantId && s.subjectId===scope.subjectId && s.sessionId===scope.sessionId;
  const store={
    async issue(row,receipt){
      if (!allowed(row)) return false;
      if(row.kind!=='authenticate'){
        if(approvals.get(receipt)!==row.kind) return false;
        approvals.delete(receipt);
      }
      pending.set(row.id,row);
      return true;
    },
    async claim(id,s,kind){
      const row=pending.get(id);
      if(!allowed(s)||row?.kind!==kind||row.action!==s.action) return null;
      pending.delete(id);
      return row;
    },
    async enroll(row,info){
      if (!allowed(row)||keys.has(info.credential.id)||retired.has(info.credential.id)) return false;
      if(row.kind==='recover'){
        for(const key of keys.keys()) retired.add(key);
        keys.clear();
        active=false;
      }
      keys.set(info.credential.id,info.credential);
      return true;
    },
    async credential(s,id){return allowed(s)?keys.get(id):null;},
    async confirm(row,key,previous,next){
      if (!allowed(row)||keys.get(key)?.counter!==previous) return false;
      keys.set(key,{...keys.get(key),counter:next});
      return true;
    },
    async retire(s,key,receipt){
      if(!allowed(s)||approvals.get(receipt)!=='revoke:'+key||!keys.has(key)) return false;
      approvals.delete(receipt);
      retired.add(key);
      keys.delete(key);
      active=false;
      return true;
    }
  };
  return {api:ceremonies(origin,rpId,store),store,keys,pending,approvals};
}
export async function enrolled() {
  const f=fixture();
  const tx=await f.api.begin(register,'register',approval);
  if(!await f.api.register(register,tx.id,{id:'key'},registration)) throw Error('Fixture enrollment failed');
  return f;
}
