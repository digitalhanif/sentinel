import test from 'node:test';
import assert from 'node:assert/strict';
import { collectDeviceFingerprint } from '../dist/browser/device-fingerprint.js';
import { verifyStepUp } from '../dist/core/webauthn.js';

test('fingerprint collection requires consent, browser and a local loader', async t => {
  let loads = 0;
  const loader = async () => ({ async load(options) {
    loads++;
    assert.deepEqual(options, {monitoring:false});
    return {get:async()=>({visitorId:'A'.repeat(32)})};
  }});
  assert.equal((await collectDeviceFingerprint(true,loader)).status,'unavailable');
  globalThis.window = {};
  t.after(()=>delete globalThis.window);
  for (const consent of [false,'true']) assert.equal((await collectDeviceFingerprint(consent,loader)).status,'unavailable');
  assert.equal(loads,0);
  assert.equal((await collectDeviceFingerprint(true,loader)).visitorId,'a'.repeat(32));
  assert.equal((await collectDeviceFingerprint(true,async()=>{throw Error();})).status,'unavailable');
});
const scope={tenantId:'tenant',subjectId:'subject',sessionId:'session',action:'change'};
function fixture(previous=1) {
  let available=true;
  return {
    async consume() {
      if (!available) return null;
      available=false;
      return {...scope,challenge:'fixture',origin:'https://test.invalid',rpId:'test.invalid'};
    },
    async credential(){return {id:'key',counter:previous,publicKey:new Uint8Array([1])};},
    async commit(s,id,old,next){return id==='key' && old===previous && Number.isInteger(next);}
  };
}
const verify = newCounter => async options=>({
  verified:options.requireUserVerification && options.expectedRPID==='test.invalid',
  authenticationInfo:{newCounter}
});
test('single-use action-bound step-up with two concurrent consumers',async()=>{
  const store=fixture();
  const run=()=>verifyStepUp({id:'key'},'id',scope,store,verify(2));
  assert.deepEqual((await Promise.all([run(),run()])).sort(),[false,true]);
});
test('step-up checks scope, counter, verifier and atomic commit',async()=>{
  const check=(store,fn,s=scope)=>verifyStepUp({id:'key'},'id',s,store,fn);
  for (const key of Object.keys(scope)) assert.equal(await check(fixture(),verify(2),{...scope,[key]:'other'}),false);
  for (const n of [0,1,-1,NaN,2**32]) assert.equal(await check(fixture(),verify(n)),false);
  assert.equal(await check(fixture(0),verify(0)),true);
  assert.equal(await check(fixture(),undefined),false);
  assert.equal(await check({...fixture(),commit:async()=>false},verify(2)),false);
});
