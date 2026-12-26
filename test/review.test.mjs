import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveFingerprint,compareFingerprint } from '../dist/core/device-intelligence.js';
import { mkdtempSync,readFileSync,rmSync,writeFileSync } from 'node:fs';
import { resolve,join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';

test('device hints are separated by tenant, application and subject and become unknown across key rotation',()=>{
  const scope={tenantId:randomUUID(),applicationId:randomUUID(),subjectId:randomUUID()};
  const visitor='b'.repeat(32);
  const derive=(s,v='fixture')=>deriveFingerprint(s,visitor,new Uint8Array(32).fill(1),v);
  const hint=derive(scope);
  assert.deepEqual(Object.keys(hint).sort(),['digest','keyVersion']);
  assert.equal(compareFingerprint(hint,derive(scope)),'clear');
  for(const field of Object.keys(scope))
    assert.equal(compareFingerprint(hint,derive({...scope,[field]:randomUUID()})),'detected');
  assert.equal(compareFingerprint(hint,derive(scope,'rotated')),'unknown');
  assert.equal(compareFingerprint(null,hint),'unknown');
});

test('SDK isolated inspection rejects version drift and unreviewed transitive metadata',t=>{
  const dir=mkdtempSync(join(tmpdir(),'candidate-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const manifest=JSON.parse(readFileSync('test/sdk/candidates.json','utf8'));
  writeFileSync(join(dir,'package.json'),JSON.stringify(manifest));
  const pkg={license:'MIT',resolved:'https://registry.npmjs.org/fixture.tgz',
    integrity:'sha512-'+Buffer.alloc(64).toString('base64')};
  function inspect(change={},drift=false){
    const packages={'node_modules/fixture':{...pkg,version:'1.0.0',...change}};
    for(const [name,version] of Object.entries(manifest.dependencies))
      packages['node_modules/'+name]={...pkg,version:drift?'0.0.1':version};
    writeFileSync(join(dir,'package-lock.json'),JSON.stringify({packages,lockfileVersion:3}));
    return spawnSync(process.execPath,[resolve('test/sdk/inspect.mjs')],{cwd:dir}).status;
  }
  assert.equal(inspect(),0);
  assert.equal(inspect({},true),1);
  for(const change of [{license:'UNKNOWN'},{resolved:'https://example.invalid/fixture'},
    {integrity:'invalid'},{hasInstallScript:true}]) assert.equal(inspect(change),1);
});
