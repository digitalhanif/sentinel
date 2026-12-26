import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const manifest = read('package.json');
const lock = read('package-lock.json');
assert.equal(lock.lockfileVersion, 3);
for (const [name, version] of Object.entries(manifest.dependencies)) {
  const pkg = lock.packages['node_modules/' + name];
  assert.equal(pkg.version, version);
  assert.equal(pkg.license, 'MIT');
}
for (const [name,pkg] of Object.entries(lock.packages)) {
  if (!name) continue;
  const url = new URL(pkg.resolved);
  assert.equal(url.origin,'https://registry.npmjs.org');
  assert.ok(!url.username && !url.password && !url.search && !url.hash);
  assert.match(pkg.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/);
  assert.ok(!pkg.hasInstallScript && !pkg.link, name);
  assert.ok(['MIT','Apache-2.0','ISC','BSD-2-Clause','BSD-3-Clause'].includes(pkg.license),
    'Manual license review required for '+name);
  console.log(name, pkg.version, pkg.license, pkg.engines?.node ?? 'unspecified');
}
console.log('Lock SHA256',createHash('sha256').update(readFileSync('package-lock.json')).digest('hex'));
