import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('reviewed dependency sources, metadata and install hooks',()=>{
  const lock=JSON.parse(readFileSync('package-lock.json','utf8'));
  for (const [name,entry] of Object.entries(lock.packages)) {
    if (!name) continue;
    const url=new URL(entry.resolved);
    assert.equal(url.origin,'https://registry.npmjs.org',name);
    assert.match(entry.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/,name);
    assert.ok(!entry.hasInstallScript,name);
    assert.ok(['MIT','ISC','Apache-2.0'].includes(entry.license),name);
    const installed=JSON.parse(readFileSync(name+'/package.json','utf8'));
    assert.equal(installed.version,entry.version,name);
  }
});
