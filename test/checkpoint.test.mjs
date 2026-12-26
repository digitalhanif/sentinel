import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

test('016 matches the complete LF checkpoint including EOF', () => {
  const sql = readFileSync('db/migrations/016-portal-login.sql');
  assert.equal(createHash('sha256').update(sql).digest('hex'),
    'fb051679ae3118e8745d0e7b3ccd6b35a3b426c88b1c27057bd434792ae1b5eb');
});
test('native runners parse and reject malformed IDs before psql', () => {
  for (const script of ['run-usage-acceptance', 'usage-concurrency']) {
    const path = 'db/verify/' + script + '.sh';
    execFileSync('bash', ['-n', path]);
    assert.throws(() => execFileSync('bash', [path,'bad','bad','bad','bad'], {env:{
      SENTINEL_DISPOSABLE_DB:'yes', PGSERVICE:'runtime', SENTINEL_ADMIN_PGSERVICE:'admin',
      SENTINEL_STAGING_DATABASE:'sentinel_usage_test_local'
    }}), {status:2});
  }
});
