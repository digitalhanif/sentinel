import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptPortal } from './staging-browser.mjs';

test('browser harness requires all four independent denials and closes contexts',async()=>{
  let closed=0;
  const changes=[];
  const browser={async newContext(){
    let status=401,callback,expected;
    const page={
      setDefaultTimeout(){},on(_,fn){callback=fn;},goto(){},waitForURL(){},
      getByRole(){return {waitFor(){},click(){status=401;}};},
      getByText(){return {waitFor(){}};},
      locator(){return {first:()=>({innerText:()=>expected.plan})};},
      reload(){return {status:()=>status};},
      login(summary){
        status=200;
        expected=summary;
        callback({url:()=>origin+'/auth/callback',status:()=>303});
      },
      deny(){status=401;}
    };
    return {newPage:()=>page,close(){closed++;},request:{get:()=>({
      status:()=>status,headers:()=>({'cache-control':'private, no-store'}),json:()=>expected,dispose(){}
    })}};
  }};
  const origin='https://portal.invalid';
  const fixtures=['essential','business'].map(plan=>({
    expected:{plan},signIn(page){this.page=page;page.login(this.expected);}
  }));
  await acceptPortal({browser,origin,fixtures,async withChange(fixture,change,verify){
    changes.push(change);
    fixture.page.deny();
    await verify();
  }});
  assert.deepEqual(changes,['expiry','suspension','membership','epoch']);
  assert.equal(closed,6);
  await assert.rejects(acceptPortal({browser,origin,fixtures,withChange(){}}),/acceptance failed/);
  assert.equal(closed,9);
});
