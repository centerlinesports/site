// The 🌐 drill exchange in every sport, against the real Worker code with a pretend GitHub.
// Nothing leaves this computer. For each sport this test checks that
//   - exchange/<sport>.json is a valid, readable list and points at the Worker,
//   - every starter drill and Playbook play in the pack can be shared: the Worker takes it, and the
//     drawing (view, players, gear, lines, the sport's own keys) comes back the same,
//   - every skill tag the sport offers is in the exchange's skill filter,
//   - a coach can browse, copy, share and report from the screen.
//
//   cd shared/planner/tests && npm install && npx playwright install chromium
//   node exchange.mjs                (BROWSER=webkit, SOURCE=1 for src modules, SPORT=soccer for one)
import { chromium, webkit } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { serve, repo, SPORTS, openApp } from './serve.mjs';
import { handle } from '../../../workers/drill-exchange/worker.js';

const SOURCE = !!process.env.SOURCE;
const BROWSER = process.env.BROWSER || 'chromium';
const sports = process.env.SPORT ? process.env.SPORT.split(',') : SPORTS;
const { server, base } = await serve();
const browser = await (BROWSER === 'webkit' ? webkit : chromium).launch();
console.log(`Browser: ${BROWSER}${SOURCE ? ', src modules' : ''}`);

let passed = 0, failed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log(`  ✓ ${name}`); }
  catch (e) { failed++; console.log(`  ✗ ${name}\n      ${String(e && e.message || e).split('\n').slice(0, 8).join('\n      ')}`); }
}
function ok(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const API = 'https://drill-exchange.test';
const env = { GITHUB_TOKEN: 'test', PER_HOUR: 1e6 };
// A pretend GitHub that holds one sport's list.
function pretendGitHub(sport) {
  const gh = { file: { v: 1, sport, api: API, updated: '2026-12-28T00:00:00.000Z', drills: [] }, paths: new Set() };
  gh.fetch = async (url, opt) => {
    gh.paths.add(new URL(url).pathname);
    if (opt.method === 'PUT') gh.file = JSON.parse(Buffer.from(JSON.parse(opt.body).content, 'base64').toString());
    return new Response(JSON.stringify({ sha: 's', content: Buffer.from(JSON.stringify(gh.file)).toString('base64') }));
  };
  gh.worker = async (p, body) => { const r = await handle(new Request(API + p, { method: 'POST', body }), env, gh.fetch); return { status: r.status, text: await r.text() }; };
  return gh;
}

for (const sport of sports) {
  console.log(sport);
  await test('the list on the site is ready', () => {
    const l = JSON.parse(fs.readFileSync(path.join(repo, 'exchange', sport + '.json'), 'utf8'));
    ok(l.v === 1 && l.sport === sport && Array.isArray(l.drills), 'not a valid list');
    ok(/^https:\/\/[\w.-]+\.workers\.dev$/.test(l.api), `api is ${l.api}`);
  });

  const gh = pretendGitHub(sport), J = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.route(`**/exchange/${sport}.json*`, r => r.fulfill({ headers: J, body: JSON.stringify(gh.file) }));
  await ctx.route(API + '/**', async r => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...J, 'access-control-allow-headers': 'Content-Type' } });
    const a = await gh.worker(new URL(r.request().url()).pathname, r.request().postData()); return r.fulfill({ status: a.status, headers: J, body: a.text });
  });
  const page = await openApp(ctx, `${base}${sport}/${SOURCE ? 'src/app.html' : sport + '.html'}`);

  await test('every starter drill and play in the pack can be shared and comes back the same', async () => {
    const packs = await page.evaluate(() => [...STARTER_PACK, ...(PLAYBOOK && PLAYBOOK.pack || [])].map(x => packDrill(x.drill)));
    ok(packs.length > 20, `only ${packs.length} drills found`);
    const mem = pretendGitHub(sport), bad = [];
    const shape = d => JSON.stringify([d.v, d.k, d.x, d.o, d.l]);
    for (const d of packs) {
      const a = await mem.worker('/submit', JSON.stringify({ sport, d, ages: ['U12'], tags: [], own: true })), j = JSON.parse(a.text);
      if (!j.ok) { bad.push(`${d.n}: ${a.status} ${j.say}`); continue; }
      const back = await page.evaluate(d => packDrill(unpackDrill(d)), mem.file.drills.find(x => x.id === j.id).d);
      const was = await page.evaluate(d => packDrill(unpackDrill(d)), d);
      if (shape(back) !== shape(was)) bad.push(`${d.n}: drawing changed`);
      if (back.o.length !== d.o.length || back.l.length !== d.l.length) bad.push(`${d.n}: ${d.o.length - back.o.length} objects and ${d.l.length - back.l.length} lines lost`);
    }
    ok(!bad.length, bad.join('\n'));
    ok([...mem.paths].every(p => p.endsWith(`/contents/exchange/${sport}.json`)), 'wrote somewhere else: ' + [...mem.paths]);
  });

  await test('every skill is in the skill filter', async () => {
    await page.evaluate(() => ACT.exOpen()); await page.waitForSelector('#modal .exEmpty');
    const r = await page.evaluate(() => { const have = [...document.querySelectorAll('#exTag option')].map(o => o.textContent);
      return TAG_PRESETS.filter(t => !/^(U\d+\+?|Adult|(Full|Half) (ice|field|court))$/.test(t) && !have.includes(t)); });
    ok(!r.length, 'missing: ' + r.join(', '));
  });

  await test('share, browse, copy and report from the screen', async () => {
    await page.evaluate(() => { const p = plan.book ? db.plans.find(x => !x.book) : plan; plan = p; drill = p.drills.find(d => d.objects.length) || p.drills[0]; renderAll(); ACT.exSend(); });
    await page.fill('#exN', 'My test drill'); await page.fill('#exBy', 'Coach Test'); await page.click('#exAgesT [data-v=U12]'); await page.locator('#exTagsT .tag').first().click();
    await page.check('#exOwn'); await page.click('#modal [data-act=exSendGo]');
    await page.waitForFunction(() => /Shared/.test(document.querySelector('#modal h3').textContent));
    ok(gh.file.drills.length === 1 && gh.file.drills[0].by === 'Coach Test' && gh.file.drills[0].ages[0] === 'U12', 'the Worker saved it');
    await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (/^cls\.exchange\..*\.(mine|pending|list)$/.test(k)) localStorage.removeItem(k); EXS.list = null; EXS.fetched = 0; }); // now as another coach
    await page.evaluate(() => ACT.exOpen()); await page.waitForSelector('#modal .exCard');
    ok(await page.evaluate(() => document.querySelector('#modal .mcard').scrollWidth <= document.querySelector('#modal .mcard').clientWidth + 1), 'fits the phone');
    const n = await page.evaluate(() => plan.drills.length);
    await page.click('#modal .exCard'); await page.click('#modal [data-act=exAdd]');
    ok(await page.evaluate(n => plan.drills.length === n + 1 && drill.name === 'My test drill' && /shared by Coach Test/.test(drill.notes), n), 'copied into the plan');
    await page.evaluate(() => ACT.exOpen()); await page.click('#modal .exCard'); await page.click('#modal [data-act=exReport]'); await page.click('#modal [data-act=exReportGo]');
    await page.waitForFunction(() => !document.querySelector('#exRMsg')); ok(gh.file.drills[0].reports === 1, 'the report was counted');
    ok(!page.errors.length, 'page errors: ' + page.errors.join(' | '));
  });
  await ctx.close();
}
await browser.close(); server.close();
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
