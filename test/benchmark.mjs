// In-process synthetic envelopes only. No sockets, SDK verification or database.
import { performance } from 'node:perf_hooks';
import { enrolled, assertion, scope } from './webauthn-fixture.mjs';
import { createPortal } from '../dist/portal/portal.js';
const iterations=Number(process.env.BENCH_ITERATIONS ?? 5000);
const workers=Number(process.env.BENCH_WORKERS ?? 4);
if (!Number.isInteger(iterations)||iterations<100||iterations>100000||
    !Number.isInteger(workers)||workers<1||workers>32) throw Error('Invalid benchmark bounds');

async function measure(label, factory) {
  const handlers=await Promise.all(Array.from({length:workers},factory));
  for (const handle of handlers) for(let i=0;i<50;i++) await handle();
  const latency=new Float64Array(iterations);
  const memory=process.memoryUsage();
  const cpu=process.cpuUsage();
  const start=performance.now();
  await Promise.all(handlers.map(async (handle,worker)=>{
    for(let i=worker;i<iterations;i+=workers) {
      const t=performance.now();
      await handle();
      latency[i]=performance.now()-t;
    }
  }));
  const elapsed=performance.now()-start;
  const usage=process.cpuUsage(cpu);
  const end=process.memoryUsage();
  latency.sort();
  const percentile=p=>Number(latency[Math.ceil(iterations*p)-1].toFixed(4));
  console.log(JSON.stringify({label,iterations,workers,node:process.version,
    p50ms:percentile(.5),p95ms:percentile(.95),p99ms:percentile(.99),
    operationsPerSecond:Math.round(iterations*1000/elapsed),
    cpuMs:(usage.user+usage.system)/1000,rssBytes:end.rss,
    rssDelta:end.rss-memory.rss,heapDelta:end.heapUsed-memory.heapUsed}));
}
await measure('synthetic-assertion',async()=>{
  const {api}=await enrolled();
  return async()=>{
    const row=await api.begin(scope,'authenticate');
    if (!await api.authenticate(scope,row.id,{id:'key'},assertion)) throw Error('Assertion failed');
  };
});
await measure('synthetic-usage',async()=>{
  const actor='00000000-0000-4000-8000-000000000001';
  const handler=createPortal({query:async()=>({rows:[{tenant_id:actor,subject_id:actor}]})},
    {query:async()=>({rows:[{plan_code:'essential',status:'active',month_start:'2026-01-01',
      checks_limit:'10000',checks_used:'1',checks_reserved:'0'}]})});
  return async()=>{
    const req=new Request('https://portal.invalid/api/customer/usage',{
      headers:{cookie:'__Host-sentinel-session='+'a'.repeat(43)}});
    const result=await handler(req);
    if(result.status!==200||(await result.json()).usage.used!=='1') throw Error('Usage failed');
  };
});
