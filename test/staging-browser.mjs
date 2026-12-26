// Imported only by an authorized runner. No credentials, storage state or URLs are logged.
// Each fixture supplies protected signIn(page), expected summary and optional lifecycle controls.
import { isDeepStrictEqual } from 'node:util';

export async function acceptPortal({browser,origin,fixtures,withChange}) {
  if (new URL(origin).origin !== origin || !origin.startsWith('https://') ||
      fixtures.length !== 2 || isDeepStrictEqual(fixtures[0].expected,fixtures[1].expected))
    throw Error('Require an approved HTTPS origin and two distinguishable fixtures');
  const api='/api/customer/usage', usage='/customer/usage';
  const check = value => { if (!value) throw Error('Portal assertion failed'); };
  async function run(fixture,change) {
    const context=await browser.newContext({acceptDownloads:false,serviceWorkers:'block'});
    try {
      const page=await context.newPage();
      page.setDefaultTimeout(30000);
      async function summary(status) {
        const response=await context.request.get(origin+api,{maxRedirects:0});
        try {
          check(response.status()===status && response.headers()['cache-control']?.includes('no-store'));
          if (status===200) check(isDeepStrictEqual(await response.json(),fixture.expected));
        } finally { await response.dispose(); }
      }
      await summary(401);
      let callback=false;
      page.on('response',response=>{
        const url=new URL(response.url());
        if (url.origin===origin && url.pathname==='/auth/callback' && response.status()===303) callback=true;
      });
      await page.goto(origin+'/auth/login');
      await fixture.signIn(page);
      await page.waitForURL(origin+usage);
      check(callback);
      await page.getByRole('heading',{name:'Current plan'}).waitFor();
      check((await page.locator('dd').first().innerText())===fixture.expected.plan);
      await summary(200);
      if (change) {
        let verified=false;
        await withChange(fixture,change,async()=>{
          await summary(401);
          check((await page.reload()).status()===401);
          verified=true;
        });
        check(verified);
      } else {
        await page.getByRole('button',{name:'Sign out'}).click();
        await page.getByText('Signed out of Sentinel.',{exact:true}).waitFor();
        await summary(401);
      }
    } finally { await context.close(); }
  }
  try {
    for (const fixture of fixtures) await run(fixture);
    for (const change of ['expiry','suspension','membership','epoch']) await run(fixtures[0],change);
  } catch { throw Error('Portal browser acceptance failed'); }
}
