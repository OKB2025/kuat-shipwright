#!/usr/bin/env node
// 2026-12-30 The pictures of the shipped designs for the lists (data/examples/<key>/pic.webp, 320 x 160), taken by the game itself: designPicture in js/app.js, the one that takes the pictures of the player's own designs too.
//   node scripts/ship-pictures.cjs --missing                              which listed designs have none (exit 1 when there are any; tests/ship-pictures-2026-12-30.cjs asks the same)
//   node scripts/ship-pictures.cjs --take <key,key…|missing|all> --out <folder> [--url http://127.0.0.1:8765/] [--part 0/4]     needs Playwright (NODE_PATH) and the game served at the address
// The files go into <folder>/<key>.webp; look at them, then copy the ones that are wanted into data/examples/<key>/pic.webp.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), root = path.resolve(__dirname, '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1] ?? true; };
// What the lists show: every design with a listing but the places of the game's own (ports, buildings on the ground), as EXAMPLES in js/app.js.
function listed() {
  const c = vm.createContext({}); vm.runInContext(fs.readFileSync(path.join(root, 'data/fleet.js'), 'utf8') + ';globalThis.F=YardFleetData', c);
  const core = fs.readFileSync(path.join(root, 'js/core.js'), 'utf8'), places = new Set([...core.slice(core.indexOf('const SHIP_CLASSES'), core.indexOf(']);', core.indexOf('const SHIP_CLASSES'))).matchAll(/name: '([^']+)'[^\n]*?\b(?:port|ground): true/g)].map(m => m[1]));
  if (places.size < 2) throw new Error('the classes of ports and ground buildings were not found in js/core.js'); return Object.entries(c.F.blueprints).filter(([, b]) => b?.listing && !places.has(b.listing.cls)).map(([k]) => k);
}
const missing = () => listed().filter(k => !fs.existsSync(path.join(root, 'data/examples', k.split('#')[0], 'pic.webp')));
async function take(keys, url, out) {
  const pw = require('playwright'), browser = await pw.chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']}), T0 = Date.now(), say = (...a) => console.log(`[${Math.round((Date.now() - T0) / 1000)}s]`, ...a); fs.mkdirSync(out, {recursive: true}); let bad = 0;
  const open = async () => {
    const page = await (await browser.newContext({viewport: {width: 1440, height: 900}, locale: 'ja-JP'})).newPage(); page.on('pageerror', e => say('PAGEERROR', e.message.slice(0, 300))); await page.goto(url);
    await page.waitForFunction(() => { const s = document.querySelector('#splash'), b = s?.querySelector('.splash-start'); return !s || s.classList.contains('out') || b && !b.hidden; }, null, {timeout: 240000}); await page.evaluate(() => document.querySelector('.splash-start')?.click());
    await page.waitForFunction(() => window.__yard?.eng?.ready, null, {timeout: 180000}); await page.evaluate(() => window.KSPreload?.stop()); return page;
  };
  let page = null, n = 0;
  for (const k of keys) try {
    if (!page || n++ % 8 === 7) { await page?.context().close(); page = await open(); }/* the memory of the ships before goes with their page */
    const ok = await page.evaluate(async k => { const s = await __yard.openExample(k); __yard.title.hide(); return !!s; }, k); if (!ok) throw new Error('not opened');
    await page.waitForFunction(() => { const y = __yard, e = y.eng; return y.ship?._geoProxy && y.meshStore.bounds && e.geoGen >= e.gen && !e.uploading; }, null, {timeout: 900000, polling: 500}); await page.waitForTimeout(1500);
    const u = await page.evaluate(() => { const v = __yard.view(), no = v.noShadow; try { v.noShadow = false/* the design screen has none while the figures are still being worked out */; return __yard.picture(); } finally { v.noShadow = no; __yard.draw(); } });
    if (!u?.startsWith('data:image/webp;base64,')) throw new Error('no picture'); const b = u.split(',')[1]; fs.writeFileSync(path.join(out, k + '.webp'), Buffer.from(b, 'base64')); say(k, b.length * 3 / 4 | 0);
    if (process.env.PIC_LOG) for (let i = 0, N = 6000; i * N < b.length; i++) console.log(`@@PIC ${k} ${i} ${Math.ceil(b.length / N)} ${b.slice(i * N, i * N + N)}`);
  } catch (e) { bad++; say('FAILED', k, String(e.message).slice(0, 300).replace(/\n/g, ' ')); await page?.context().close().catch(() => {}); page = null; n = 0; }
  await browser.close(); return bad;
}
if (require.main === module) (async () => {
  if (process.argv.includes('--missing')) { const m = missing(); console.log(m.length ? m.join('\n') : 'every listed design has its picture'); process.exit(m.length ? 1 : 0); }
  const what = arg('take'), out = arg('out'); if (!what || !out) { console.error(fs.readFileSync(__filename, 'utf8').split('\n').filter(l => l.startsWith('//')).join('\n')); process.exit(2); }
  const [i, n] = String(arg('part', '0/1')).split('/').map(Number), keys = (what === 'all' ? listed() : what === 'missing' ? missing() : what.split(',')).filter((k, j) => j % n === i); process.exit(await take(keys, arg('url', 'http://127.0.0.1:8765/'), out) ? 1 : 0);
})();
module.exports = {listed, missing};
