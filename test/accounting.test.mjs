import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { scopedCheck } from '../dist/core/billable-check.js';
import { postgresUsageStore } from '../dist/core/postgres-usage.js';
import { reconcilePostgresUsage } from '../dist/core/postgres-usage-reconciliation.js';
import { ingestProviderUsageReceipt } from '../dist/core/provider-usage-receipt.js';
import { readUsageAnalytics } from '../dist/core/usage-accounting.js';

const scope={tenantId:randomUUID(),applicationId:randomUUID()};
const input={...scope,requestId:randomUUID(),units:1n};
test('out-of-scope requests never reach SQL, timeout replay never dispatches twice',async()=>{
  let queries=0, calls=0;
  const usage=postgresUsageStore({async query(){
    return {rows:[{result:++queries===1?'reserved':'existing_reserved'}]};
  }});
  const check=scopedCheck(scope,{usage,async dispatch(){ calls++; throw Error('timeout'); }});
  for (const change of [{tenantId:randomUUID()},{applicationId:randomUUID()},{units:0n}])
    assert.equal((await check({...input,...change})).status,'denied');
  assert.equal(queries,0);
  for (const result of await Promise.all([check(input),check(input)]))
    assert.equal(result.status,'reconciliation_required');
  assert.equal(calls,1);
});
for (const outcome of ['billable','not_billable','uncertain']) {
  test('receipt recovery '+outcome,async()=>{
    let stored, finished;
    const writer={async query(sql,v){stored=v[4];return {rows:[]};}};
    const verify=async request=>({request,outcome});
    assert.equal(await ingestProviderUsageReceipt(input,{...input,units:2n},{verify},writer),'unverified');
    assert.equal(stored,undefined);
    await ingestProviderUsageReceipt(input,input,{verify},writer);
    const reader={async query(sql){return {rows:sql.includes('pending_usage')?
      [{request_id:input.requestId,units:'1',reserved_at:new Date()}]:stored?[{outcome:stored}]:[]};}};
    const accounting={async query(sql,v){finished=v[3];return {rows:[{result:finished==='true'?'settled':'released'}]};}};
    const result=await reconcilePostgresUsage(scope,reader,accounting);
    assert.equal(result.closed,outcome==='uncertain'?0:1);
    assert.equal(result.deferred,1-result.closed);
    assert.equal(finished,outcome==='uncertain'?undefined:String(outcome==='billable'));
  });
}
test('analytics outage preserves authoritative counters',async()=>{
  assert.deepEqual(await readUsageAnalytics({async postgresTotals(){return 42;},async openSearchTrend(){throw Error();}}),
    {totals:42,trends:null});
});
