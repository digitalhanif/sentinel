import test from 'node:test';
import assert from 'node:assert/strict';
import { ceremonies } from '../dist/core/webauthn-lifecycle.js';
import { collectDeviceFingerprint } from '../dist/browser/device-fingerprint.js';
import { origin,rpId,scope,register,recover,revoke,approval,replacement,retire,
  registration,assertion,fixture,enrolled } from './webauthn-fixture.mjs';

test('RP configuration and independent enrollment authorization',async()=>{
  for (const bad of ['http://portal.example.invalid',origin+'/path','https://other.invalid'])
    assert.throws(()=>ceremonies(bad,rpId,{}));
  const {api}=fixture();
  assert.equal(await api.begin(register,'register'),null);
  assert.equal(await api.begin(recover,'recover',approval),null);
  const claims=await Promise.all([1,2].map(()=>api.begin(register,'register',approval)));
  assert.equal(claims.filter(Boolean).length,1);
  const row=claims.find(Boolean);
  assert.deepEqual(Object.keys(row).sort(),['challenge','expiresAt','id','rpId','userVerification']);
  assert.equal(row.challenge.length,43);
});
test('registration binds RP, origin, challenge and verification and persists minimal material once',async()=>{
  const {api,keys}=fixture();
  const row=await api.begin(register,'register',approval);
  let options;
  const finish=()=>api.register(register,row.id,{id:'key'},o=>{options=o;return registration(o);});
  assert.deepEqual((await Promise.all([finish(),finish()])).sort(),[false,true]);
  assert.equal(options.expectedOrigin,origin);
  assert.equal(options.expectedRPID,rpId);
  assert.equal(options.expectedChallenge,row.challenge);
  assert.equal(options.requireUserVerification,true);
  assert.deepEqual(Object.keys(keys.get('key')).sort(),['counter','id','publicKey']);
});
test('invalid registration consumes handoff and stores nothing',async()=>{
  for(const patch of [{credentialBackedUp:'yes'},{userVerified:false},{credentialDeviceType:'singleDevice'},
    {credential:{id:'foreign',publicKey:Uint8Array.of(1),counter:0}},{credential:{id:'key',publicKey:new Uint8Array(),counter:0}}]){
    const {api,keys}=fixture();
    const row=await api.begin(register,'register',approval);
    const bad=async o=>{const r=await registration(o);Object.assign(r.registrationInfo,patch);return r;};
    assert.equal(await api.register(register,row.id,{id:'key'},bad),false);
    assert.equal(await api.register(register,row.id,{id:'key'},registration),false);
    assert.equal(keys.size,0);
  }
});
test('mismatched and expired handoffs fail even if returned by the store',async()=>{
  for (const patch of [{tenantId:'other'},{sessionId:'other'},{subjectId:'other'},{action:'other'},
    {kind:'recover'},{rpId:'bad'},{origin:'bad'},{expiresAt:0},{id:'other'}]){
    const {api,pending}=await enrolled();
    const row=await api.begin(scope,'authenticate');
    pending.set(row.id,{...pending.get(row.id),...patch});
    assert.equal(await api.authenticate(scope,row.id,{id:'key'},assertion),false);
  }
});
test('parallel assertions with the same prior counter commit once',async()=>{
  const {api,keys}=await enrolled();
  const pair=await Promise.all([1,2].map(()=>api.begin(scope,'authenticate')));
  assert.notEqual(pair[0].challenge,pair[1].challenge);
  const results=await Promise.all(pair.map(row=>api.authenticate(scope,row.id,{id:'key'},assertion)));
  assert.deepEqual(results.sort(),[false,true]);
  assert.equal(keys.get('key').counter,1);
});
test('target-bound revocation prevents in-flight assertion commit',async()=>{
  const {api}=await enrolled();
  assert.equal(await api.revoke(revoke,'other',retire),false);
  const row=await api.begin(scope,'authenticate');
  const ok=await api.authenticate(scope,row.id,{id:'key'},async o=>{
    await api.revoke(revoke,'key',retire);
    return assertion(o);
  });
  assert.equal(ok,false);
  assert.equal(await api.begin(scope,'authenticate'),null);
});
test('recovery requires separate approval and retires the prior session and keys',async()=>{
  const {api,keys}=await enrolled();
  const row=await api.begin(recover,'recover',replacement);
  assert.equal(await api.begin(recover,'recover',replacement),null);
  assert.equal(await api.register(recover,row.id,{id:'new'},registration),true);
  assert.deepEqual([...keys.keys()],['new']);
  assert.equal(await api.begin(scope,'authenticate'),null);
});
test('withdrawal cancels pending collection and suppresses late results',async t=>{
  globalThis.window={};
  t.after(()=>delete globalThis.window);
  for(const stage of ['before','load','get']){
    let reads=0;
    const c=new AbortController();
    if(stage==='before') c.abort();
    const result=await collectDeviceFingerprint(true,async()=>({async load(){
      if(stage==='load') c.abort();
      return {async get(){reads++;c.abort();return {visitorId:'a'.repeat(32)};}};
    }}),c.signal);
    assert.deepEqual(result,{status:'unavailable'});
    assert.equal(reads,stage==='get'?1:0);
  }
});
test('expiry during verification prevents enrollment and assertion commits',async t=>{
  const now=Date.now();
  const clock=t.mock.method(Date,'now',()=>now);
  const f=fixture();
  const tx=await f.api.begin(register,'register',approval);
  const result=await f.api.register(register,tx.id,{id:'key'},async o=>{
    clock.mock.mockImplementation(()=>tx.expiresAt);
    return registration(o);
  });
  assert.equal(result,false);
  assert.equal(f.keys.size,0);
  const {api,keys}=await enrolled();
  const challenge=await api.begin(scope,'authenticate');
  const success=await api.authenticate(scope,challenge.id,{id:'key'},async o=>{
    clock.mock.mockImplementation(()=>challenge.expiresAt);
    return assertion(o);
  });
  assert.equal(success,false);
  assert.equal(keys.get('key').counter,0);
});
test('failed verifier and unavailable lifecycle store deny cleanly',async()=>{
  const {api,store}=await enrolled();
  const tx=await api.begin(scope,'authenticate');
  const fail=async()=>{throw Error('private fixture');};
  assert.equal(await api.authenticate(scope,tx.id,{id:'key'},fail),false);
  assert.equal(await api.authenticate(scope,tx.id,{id:'key'},assertion),false);
  store.issue=fail;
  assert.equal(await api.begin(scope,'authenticate'),null);
});
