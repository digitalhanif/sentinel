import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

test('disposable runner and scheduled entry point parse',()=>{
  for (const file of ['db/verify/disposable.sh','db/jobs/run.sh','db/jobs/observe.sh','test/sdk/review.sh'])
    assert.equal(spawnSync('bash',['-n',file]).status,0);
});
test('job templates use distinct service profiles and bounded arguments',t=>{
  const dir=mkdtempSync(join(tmpdir(),'jobs-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  writeFileSync(join(dir,'psql'),'#!/bin/sh\necho "$PGSERVICE $*"\nexit "${EXIT:-0}"\n',{mode:0o700});
  const run=(args,code=0)=>spawnSync('/bin/bash',['db/jobs/run.sh',...args],{encoding:'utf8',
    env:{PATH:dir+':/usr/bin',PGSERVICEFILE:'/dev/null',EXIT:String(code)}});
  const tenant=randomUUID(),app=randomUUID();
  for (const args of [[],['cleanup','extra'],['recovery',tenant],['recovery','bad',app],['other']])
    assert.equal(run(args).status,2);
  assert.match(run(['cleanup']).stdout,/^sentinel_cleanup -X -w -v ON_ERROR_STOP=1 -f ..\/verify\/cleanup.sql/);
  const recovery=run(['recovery',tenant,app]);
  assert.match(recovery.stdout,/^sentinel_recovery /);
  assert.ok(recovery.stdout.includes('tenant='+tenant+' -v app='+app+' -f ../verify/recover-usage.sql'));
  assert.equal(run(['cleanup'],7).status,7);
  const entries=readFileSync('db/jobs/crontab.example','utf8').split('\n').filter(l=>l.startsWith('*'));
  assert.equal(entries.length,2);
  for (const line of entries) assert.match(line,/flock -n .*\.lock bash .*observe\.sh /);
});
test('scheduled reports reject malformed, failed and inconsistent results without exposing job inputs',t=>{
  const dir=mkdtempSync(join(tmpdir(),'observe-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  writeFileSync(join(dir,'psql'),'#!/bin/sh\necho "private diagnostic" >&2\necho "$ROW"\nexit "$CODE"\n',{mode:0o700});
  const args=[randomUUID(),randomUUID()];
  for (const [job,row,status,code=0] of [
    ['cleanup','1|2','ok'],['cleanup','250|0','full'],['cleanup','251|0','invalid'],
    ['recovery','25|25','full'],['recovery','3|2','mismatch'],['recovery','0|1','invalid'],
    ['recovery','0|0','ok'],['cleanup','private','invalid'],['cleanup','0|0','failed',1]
  ]) {
    const run=spawnSync('/bin/bash',['db/jobs/observe.sh',job,...(job==='cleanup'?[]:args)],{
      encoding:'utf8',env:{PATH:dir+':/usr/bin',PGSERVICEFILE:'/dev/null',ROW:row,CODE:String(code)}});
    assert.equal(run.status,['ok','full'].includes(status)?0:1);
    assert.equal(JSON.parse(run.stdout).status,status);
    assert.equal(run.stderr,'');
    assert.ok(!['private',...args].some(raw=>run.stdout.includes(raw)));
  }
});
