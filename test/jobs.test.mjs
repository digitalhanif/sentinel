import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

test('disposable runner and scheduled entry point parse',()=>{
  for (const file of ['db/verify/disposable.sh','db/jobs/run.sh'])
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
  for (const line of entries) assert.match(line,/flock -n .*\.lock bash .*run\.sh /);
});
