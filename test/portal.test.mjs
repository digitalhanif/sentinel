import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rmdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createPortalServer, startPortal } from '../dist/portal/server.js';
import { launchPortal } from '../dist/portal/bootstrap.js';

test('startup fails closed without configuration and before discovery for duplicate roles', async () => {
  const result = spawnSync(process.execPath,['dist/portal/main.js'],{env:{},encoding:'utf8'});
  assert.equal(result.status,1);
  assert.match(result.stderr,/startup failed/);
  const identity = {user:'fixture',password:'fake'};
  await assert.rejects(launchPortal({socket:'/tmp/unused',database:{port:5432,ca:'fake',host:'db.invalid',
    name:'fixture',login:identity,session:identity,usage:identity}}),/Distinct/);
});

test('listener login, binding, replay, tenant scope, revocation and logout', async t => {

  const origin = 'https://portal.invalid', issuer = 'https://issuer.invalid';
  const tenant = randomUUID(), subject = randomUUID();
  let tx, session, assurance = 'standard', active = true, fail = false, calls = 0;
  const pool = {async query(sql, values) {
    if (sql.startsWith('INSERT')) tx = values;
    if (sql.startsWith('DELETE') && tx && tx[0] === values[0] && tx[3] === values[1]) {
      const [state,nonce,verifier,,expires_ms] = tx;
      tx = null;
      return {rows:[{state,nonce,verifier,expires_ms}]};
    }
    if (sql.includes('issue_portal_session')) {
      session = values[2];
      return {rows:[{issued:true}]};
    }
    if (sql.includes('end_portal_session') && values[0] === session) session = null;
    if (sql.includes('authenticate_portal_session') && session === values[0] && active)
      return {rows:[{tenant_id:tenant,subject_id:subject}]};
    return {rows:[]};
  }};
  const usage = {async query(sql, values) {
    calls++;
    assert.match(sql,/portal_usage/);
    assert.deepEqual(values,[session,tenant,subject]);
    if (fail) throw Error('private');
    return {rows:[{plan_code:'<fixture>',status:'active',month_start:'2026-12-01',
      checks_limit:'9007199254740993',checks_used:'1',checks_reserved:'0'}]};
  }};
  let auth;
  const client = {
    authorizationUrl(params) { auth = params; return new URL(issuer + '/authorize'); },
    async exchange({nonce,verifier}) {
      assert.equal(auth.nonce,nonce);
      assert.equal(auth.challenge,createHash('sha256').update(verifier).digest('base64url'));
      return {issuer,subject,authTime:Date.now()/1000,assurance};
    }
  };
  const args=[pool,usage,{pool,client,issuer,callback:new URL(origin+'/auth/callback')}];
  const native = process.env.SENTINEL_TEST_SOCKET === 'yes';
  const dir = native ? await mkdtemp('/tmp/portal-') : '';
  const socketPath = dir + '/test.sock';
  const server = native ? startPortal(socketPath,...args) : createPortalServer(...args);
  if (native) {
    t.after(async () => { await new Promise(resolve => server.close(resolve)); await rmdir(dir); });
    await once(server,'listening');
  }
  function send(path,cookie='',method='GET',source=origin) {
    if (!native) return new Promise(resolve => {
      const headers = {};
      server.emit('request',{url:path,method,headersDistinct:{cookie:[cookie],origin:[source]}},{
        setHeader(key,value) { headers[key.toLowerCase()]=value; },
        writeHead(status,values) { this.status=status; Object.assign(headers,values); return this; },
        end(body) { resolve({status:this.status,headers,cookies:headers['set-cookie'],body:String(body)}); }
      });
    });
    return new Promise((resolve,reject) => {
      request({socketPath,path,method,headers:{cookie,origin:source},agent:false},res=>{
        let body='';
        res.on('data',chunk=> body+=chunk);
        res.on('end',()=>resolve({status:res.statusCode,body,cookies:res.headers['set-cookie'],headers:res.headers}));
      }).on('error',reject).end();
    });
  }
  const api='/api/customer/usage';
  assert.equal((await send(api)).status,401);
  for (assurance of ['standard','mfa']) {
    const start=await send('/auth/login');
    assert.equal(start.status,303);
    const binding=start.cookies[0].split(';')[0];
    const callback='/auth/callback?code=fixture&state='+auth.state;
    assert.equal((await send(callback,binding+'x')).status,403);
    const result=await send(callback,binding);
    assert.equal(result.status,assurance==='standard'?403:303);
    assert.equal((await send(callback,binding)).status,403);
    if (assurance==='standard') { assert.equal(session,undefined); continue; }
    assert.equal(result.cookies.length,2);
    assert.match(result.cookies[1],/Secure; HttpOnly; SameSite=Lax/);
    const cookie=result.cookies[1].split(';')[0];
    assert.equal((await send(api,cookie+'; '+cookie)).status,401);
    active=false;
    assert.equal((await send(api,cookie)).status,401);
    assert.equal(calls,0);
    active=true;
    const summary=await send(api+'?tenant='+randomUUID(),cookie);
    assert.equal(JSON.parse(summary.body).usage.limit,'9007199254740993');
    assert.match(summary.headers['cache-control'],/no-store/);
    assert.match((await send('/customer/usage',cookie)).body,/&lt;fixture&gt;/);
    fail=true;
    assert.equal((await send(api,cookie)).status,503);
    assert.equal((await send('/auth/logout',cookie,'POST',issuer)).status,403);
    assert.equal((await send('/auth/logout',cookie,'DELETE')).status,405);
    assert.match((await send('/auth/logout',cookie,'POST')).cookies[0],/Max-Age=0/);
    assert.equal((await send(api,cookie)).status,401);
  }
});
