import test from 'node:test';
import assert from 'node:assert/strict';
import { lookupNetwork } from '../dist/core/ip-intelligence.js';

// Documentation-only address mapped by a synthetic ingress classifier.
const ip='192.0.2.1';
const fixture={status:'success',query:ip,proxy:false,hosting:true,countryCode:'DE',as:'AS64512 Fixture'};
const deps={publicIp:value=>value===ip?ip:null,async acquire(){return true;},async secret(){return 'fixture-only';}};
test('S01 provider uses bounded HTTPS requests with redirects disabled',async()=>{
  let options,target;
  const result=await lookupNetwork(ip,{...deps,async fetch(url,init){
    options=init;target=url;return Response.json(fixture);
  }});
  assert.equal(target.origin,'https://pro.ip-api.com');
  assert.equal(options.redirect,'error');
  assert.ok(options.signal instanceof AbortSignal);
  assert.equal(result.status,'verified');
  assert.equal(result.hosting,true);
});
for (const [label,fetch,reason] of [
  ['mismatch',()=>Response.json({...fixture,query:'192.0.2.2'}),'invalid_response'],
  ['missing signal',()=>Response.json({...fixture,hosting:null}),'invalid_response'],
  ['oversize',()=>new Response('x'.repeat(8193)),'invalid_response'],
  ['rate limit',()=>new Response(null,{status:429}),'rate_limited'],
  ['HTTP failure',()=>new Response(null,{status:503}),'provider_unavailable'],
  ['redirect',()=>Response.redirect('https://fixture.invalid'),'provider_unavailable'],
  ['timeout',()=>{throw new DOMException('fixture-only','TimeoutError');},'provider_unavailable']
]) test('S01 '+label,async()=>{
  assert.deepEqual(await lookupNetwork(ip,{...deps,fetch}),{status:'unknown',reason});
});
test('S01 ingress rejection stops dispatch',async()=>{
  for (const value of ['localhost','127.0.0.1','::1','bad']) {
    assert.equal((await lookupNetwork(value,{...deps,fetch:undefined})).reason,'invalid_ip');
  }
});
