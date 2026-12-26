import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {providerCheck,receiveSubscription} from '../dist/core/integrations.js';
import {finishLogin} from '../dist/core/oidc-login.js';
import {settleBillableDispatch} from '../dist/core/usage-accounting.js';

const tenantId=randomUUID(), applicationId=randomUUID(), requestId=randomUUID();
for (const mode of ['billable','not_billable','unverified','foreign','write-failed','uncertain']) {
  test('provider receipt before settlement: '+mode,async()=>{
    const order=[];
    let key;
    const run=providerCheck({tenantId,applicationId},2n,{
      accounting:{async query(sql,v){
        const reserve=sql.includes('reserve_usage');
        order.push(reserve?'reserve':v[3]);
        return {rows:[{result:reserve?'reserved':v[3]==='true'?'settled':'released'}]};
      }},
      writer:{async query(){order.push('persist');if(mode==='write-failed') throw Error();}},
      async submit(request,id,signal){
        key=id;
        order.push('submit');
        return {value:42,evidence:{request,signal}};
      },
      verifier:{async verify({request,signal}){
        if (mode==='unverified'||signal.aborted) return null;
        return {request:mode==='foreign'?{...request,tenantId:randomUUID()}:request,
          outcome:['foreign','write-failed'].includes(mode)?'billable':mode};
      }}
    });
    const result=await run(requestId);
    assert.equal(key,[tenantId,applicationId,requestId].join(':'));
    const completed=['billable','not_billable'].includes(mode);
    assert.equal(result.status,completed?'completed':'reconciliation_required');
    assert.deepEqual(order,['reserve','submit',...(completed?['persist',String(mode==='billable')]:
      mode==='write-failed'?['persist']:[])]);
  });
}
test('unknown outcome cannot release capacity',async()=>{
  let called=false;
  await settleBillableDispatch({},'other',{finish(){called=true;}});
  assert.equal(called,false);
});
test('billing accepts authenticated monotonic events and rejects foreign and inconsistent input',async()=>{
  const event={tenantId,eventId:randomUUID(),revision:2,plan:'essential',version:1,
    status:'active',startsMs:100,expiresMs:200};
  let saved,calls=0;
  const port={verify:async e=>e,async apply(e){
    calls++;
    if (JSON.stringify(e)===JSON.stringify(saved)) return 'duplicate';
    if (saved && (saved.eventId===e.eventId || saved.revision>=e.revision)) return 'conflict';
    saved=e;
    return 'applied';
  }};
  const send=e=>receiveSubscription(tenantId,e,port);
  for (const change of [{tenantId:randomUUID()},{version:0},{plan:'other'},{status:'other'},{expiresMs:100}])
    assert.equal(await send({...event,...change}),'rejected');
  assert.equal(await send(null),'rejected');
  assert.equal(calls,0);
  assert.deepEqual(await Promise.all([send(event),send(event)]),['applied','duplicate']);
  assert.equal(await send({...event,status:'expired'}),'conflict');
  assert.equal(await send({...event,eventId:randomUUID(),revision:1}),'conflict');
  assert.equal(await send({...event,eventId:randomUUID(),revision:3,status:'cancelled'}),'applied');
  assert.equal(await receiveSubscription(tenantId,event,{...port,apply(){throw Error();}}),'unavailable');
});
test('OIDC rejects stale, ambiguous, expired and mismatched identity responses',async()=>{
  const binding='b'.repeat(43),state='s'.repeat(43),issuer='https://id.invalid';
  const base=new URL('https://portal.invalid/auth/callback');
  const callback=new URL('?code=test&state='+state,base);
  const identity={issuer,subject:'fixture',authTime:Date.now()/1000,assurance:'mfa'};
  const run=(change,url=callback,ttl=60000)=>finishLogin(url,base,binding,issuer,true,
    {consume:async()=>({state,browserBinding:binding,expiresAt:Date.now()+ttl})},
    {exchange:async()=>({...identity,...change})});
  assert.deepEqual(await run({}),identity);
  for(const change of [{issuer:'other'},{subject:'x'.repeat(256)},{subject:1},{authTime:0},
    {authTime:identity.authTime+100},{assurance:'standard'}]) assert.equal(await run(change),null);
  assert.equal(await run({},new URL(callback+'&code=second')),null);
  assert.equal(await run({},callback,-1),null);
});
