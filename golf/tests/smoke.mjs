// Tests for the "Golf Stats has moved" page: it finds the old app's rounds, saves them in the
// format the new app imports, and never changes what is stored.
//   cd golf/tests && npm install && npx playwright install chromium
//   node smoke.mjs                (BROWSER=webkit for Safari's engine)
//   OLD=/path/to/old/golf node smoke.mjs   also upgrades a real installed copy of the old app:
//     mkdir /tmp/old && git archive c62d5ea golf | tar x -C /tmp/old    then OLD=/tmp/old/golf
// Screenshots go to golf/tests/out/.
import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), now = path.resolve(here, '..'), out = path.join(here, 'out');
fs.mkdirSync(out, { recursive: true });
let root = now;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const p = req.url.split('?')[0], f = path.join(root, p.replace(/^\/golf\//, '') || 'index.html');
  if (!p.startsWith('/golf/') || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});
await new Promise(r => server.listen(0, r));
const APP = `http://localhost:${server.address().port}/golf/`;
const browser = await (process.env.BROWSER === 'webkit' ? webkit : chromium).launch();

const holes = Array.from({ length: 9 }, (_, i) => ({ n: i + 1, par: 4, yards: 380, hcp: i + 1, strokes: 5, putts: 2, fw: 'hit', pen: 0, sand: false, done: true }));
const DB = JSON.stringify({ v: 1, active: 'r2', lastBackup: null,
  courses: [{ id: 'c1', name: 'Test <b>Links</b>', holes: holes.map(({ par, yards, hcp }) => ({ par, yards, hcp })), updated: 5 }, { id: 'sample-course', name: 'Sample Links', holes: [], sample: true }],
  rounds: [{ id: 'r1', courseId: 'c1', course: { name: 'Test Links', size: 9 }, date: '2026-12-01', holes, cur: 8, finished: true, updated: 6 },
    { id: 'r2', courseId: 'c1', course: { name: 'Test Links', size: 9 }, date: '2026-12-20', holes, cur: 3, finished: false, updated: 7 },
    { id: 'sample-0', courseId: 'sample-course', course: { name: 'Sample Links', size: 18 }, holes: [], sample: true }] });
const SETTINGS = JSON.stringify({ name: 'Pat <img src=x onerror=window.hacked=1>', bag: ['Driver', '7i', 'Putter'], goals: { score: { on: true, t: 85 }, fw: { on: false, t: 60 } } });
const stored = page => page.evaluate(() => ({ db: localStorage.getItem('clsGolf.v1'), set: localStorage.getItem('clsGolf.settings') }));

let failed = 0;
async function test(name, opts, fn) {
  const { seed, ...ctxOpts } = opts, ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 390, height: 844 }, ...ctxOpts }), page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    if (seed) { await page.goto(APP + 'icon.png'); await page.evaluate(s => Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v)), seed); }
    await fn(page, ctx); assert.deepEqual(errors, []); console.log('✓', name);
  } catch (e) { failed++; console.error('✗', name, '\n ', e.message); }
  await ctx.close();
}

for (const [device, viewport] of [['iphone-320', { width: 320, height: 640 }], ['ipad', { width: 820, height: 1180 }], ['mac', { width: 1440, height: 900 }]]) {
  await test(`rounds are saved to a file the new app reads (${device})`, { viewport, seed: { 'clsGolf.v1': DB, 'clsGolf.settings': SETTINGS } }, async page => {
    await page.goto(APP);
    assert.equal(await page.textContent('#count'), 'You have 2 rounds and 1 course saved here, including 1 unfinished round.');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export')]);
    assert.match(dl.suggestedFilename(), /^golf-stats-\d{4}-\d\d-\d\d\.json$/);
    const d = JSON.parse(fs.readFileSync(await dl.path(), 'utf8')), was = JSON.parse(DB);
    assert.equal(d.app, 'centerline-golf');
    assert.deepEqual(d.rounds, was.rounds.slice(0, 2)); assert.deepEqual(d.courses, was.courses.slice(0, 1));
    const list = await page.textContent('#setList');
    assert.ok(list.includes('Pat <img') && list.includes('Driver, 7i, Putter') && list.includes('Score under 85') && !list.includes('Fairways'), list);
    assert.equal(await page.evaluate(() => window.hacked), undefined);
    assert.deepEqual(await stored(page), { db: DB, set: SETTINGS });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
    await page.screenshot({ path: path.join(out, device + '.png'), fullPage: true });
  });
}
await test('with nothing saved, it points to the new app', {}, async page => {
  await page.goto(APP);
  assert.ok(await page.isVisible('#none')); assert.ok(!await page.isVisible('#save')); assert.ok(!await page.isVisible('#settings'));
  assert.equal(await page.getAttribute('#go', 'href'), 'https://apexfoundryworks.com/golf/');
  await page.waitForTimeout(500); assert.equal(page.url(), APP);
});
await test('data it cannot read is reported and kept', { seed: { 'clsGolf.v1': '{"rounds":' } }, async page => {
  await page.goto(APP);
  assert.ok(await page.isVisible('#broken')); assert.ok(!await page.isVisible('#none')); assert.equal((await stored(page)).db, '{"rounds":');
});
await test('the old guide address leads here', {}, async page => { await page.goto(APP + 'how-to.html'); await page.waitForSelector('#moved'); });

if (process.env.OLD) await test('an installed copy of the old app gets this page, with its rounds, and works offline', { seed: { 'clsGolf.v1': DB, 'clsGolf.settings': SETTINGS } }, async (page, ctx) => {
  root = process.env.OLD;
  await page.goto(APP); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(1500);
  await page.reload(); assert.ok(await page.$('#menuBtn'), 'the old app is running');
  root = now;
  await page.reload();
  const first = await page.$('#menuBtn') ? 'old app' : 'new page';
  if (first === 'old app') { await page.waitForSelector('#updPop', { timeout: 15000 }); await page.click('[data-upd="now"]'); }
  await page.waitForSelector('#moved', { timeout: 15000 });
  console.log(`  first open after the change: ${first}`);
  assert.match(await page.textContent('#count'), /2 rounds/);
  const kept = JSON.parse((await stored(page)).db); assert.equal(kept.rounds.length, 3);
  // The new worker takes over a few seconds after the page opens and drops the old app's saved copy.
  await page.waitForFunction(async () => (await caches.keys()).join() === 'golf-stats-v30', null, { timeout: 20000, polling: 500 });
  await ctx.setOffline(true); await page.reload(); await page.waitForSelector('#export'); assert.match(await page.textContent('#count'), /2 rounds/);
});
await browser.close(); server.close();
console.log(failed ? `${failed} failed` : 'All passed'); process.exit(failed ? 1 : 0);
