const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict'), {test} = require('node:test');
const {createHash, webcrypto} = require('node:crypto');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..'));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const boot = html.slice(html.lastIndexOf('<script>\n/*'), html.lastIndexOf('</script>\n\n<!-- Cloudflare')).replace(/^<script>\n/, '');
const files = {data:['data/reference.js','data/textures.js','data/imperial2.js','data/fleet.js'], core:'js/core.js', gfx:'js/gfx.js', engine:'js/engine.js', app:'js/app.js', worker:'js/worker.js'};
const all = [...files.data, files.core, files.gfx, files.engine, files.app];
// 2026-12-22 (repaired with the change of the boot loader): the Worker's snapshot has held the ships' table (data/fleet.js) and told the Worker the
// page's address and hashes since the bundled ships are files; the expectations below had not followed (11 of 15 failed).
const engineFiles = ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', files.core, files.gfx, files.engine];
const workerPrefix = cx => `self.__ksWorker=true;self.KS_SOURCE_STAMP=${JSON.stringify(cx.KS_SOURCE_STAMP)};self.KS_ASSET_BASE=${JSON.stringify(cx.document.baseURI)};self.KS_SOURCE_SHA256=${JSON.stringify(cx.KS_FILES.hashes||{})};\n`;
const digest = sources => createHash('sha256').update(Buffer.concat(sources.map(s => createHash('sha256').update(s).digest()))).digest('hex').slice(0,20);
const tick = () => new Promise(resolve => setImmediate(resolve));
async function load(options = {}) {
  const configuredFiles = {...files, data:options.dataOrder || files.data};
  const configuredAll = [...configuredFiles.data, files.core, files.gfx, files.engine, files.app];
  const origin = options.file ? 'file:///app/index.html' : 'https://example.test/app/index.html' + (options.inline?'?inline':options.marked?'?_kspage=earlier':'');
  const current = Object.fromEntries(configuredAll.map(f => [f, '// ' + f + ' current\n']));
  current[files.gfx] += options.gfx || 'const currentRenderer = true;\n';
  const stale = {...current, [files.gfx]: '// old gfx from before the release\n'};
  const requests = [], scripts = [], workers = [], errors = [], urls = new Map(), timers = new Set();
  const status = {textContent: ''}; let paintedStatus = '';
  let nextURL = 1, appLoaded = false;
  class BrowserURL extends URL {
    static createObjectURL(blob) { const url = 'blob:source-' + nextURL++; urls.set(url,blob); return url; }
    static revokeObjectURL(url) { urls.delete(url); }
  }
  class FakeWorker {
    constructor(url) {
      if (options.workerFails) throw new Error('worker refused');
      assert.ok(url.startsWith('blob:'), 'the worker must not refetch worker.js or its unversioned dependencies');
      workers.push(this); this.terminated = false;
      urls.get(url).text().then(source => {
        this.source = source;
        this.stamp = JSON.parse(source.match(/self\.KS_SOURCE_STAMP=(.*?);self\.KS_ASSET_BASE/)[1]);
        this.onmessage?.({data:{type:'ready'}});
      });
    }
    terminate() { this.terminated = true; }
  }
  const document = {baseURI:origin, readyState:'complete', querySelector:selector=>selector==='#titleStatus'?status:null, getElementById:()=>null,
    createElement:() => ({remove(){}}), body:{appendChild(script) {
      (async () => {
        const blob = urls.get(script.src);
        if (blob && options.rejectBlob) { script.onerror(); return; }
        let source;
        if (blob) {
          source = await blob.text();
          if (options.rejectBlobAt && source === current[options.rejectBlobAt]) {
            await cx.KSBoot.workerReady; // Reject after the shared worker is already ready.
            script.onerror(); return;
          }
        }
        else {
          const u = new URL(script.src, origin), file = u.pathname.replace(/^\/app\//,'');
          source = u.protocol === 'file:' || u.searchParams.has('_ksload') ? current[file] : stale[file];
        }
        scripts.push({url:script.src, source, stamp:cx.KS_SOURCE_STAMP, status:status.textContent, paintedStatus});
        script.onload();
        if (source === current[files.app]) appLoaded = true;
      })().catch(error => errors.push(error));
    }}};
  const location = new URL(origin), replaced = [], kept = new Map(), listed = {};
  location.replace = to => replaced.push(to);
  // options.hashes: the page lists the hash of every source (as the published index.html does); hashes[f] === 'other' stands for a file of another release.
  if (options.hashes) for (const f of configuredAll) listed[f] = options.hashes[f] === 'other' ? 'f'.repeat(64) : createHash('sha256').update(current[f]).digest('hex');
  const caches = {open:async()=>({match:async u=>kept.has(u)?new Response(kept.get(u)):undefined, put:async(u,r)=>{kept.set(u,Buffer.from(await r.arrayBuffer()));}, delete:async u=>kept.delete(u)}), keys:async()=>[]};
  const cx = vm.createContext({console:{warn(){}, error:e=>errors.push(e)}, document, location, navigator:{webdriver:true}, caches, Response,
    history:{state:null, replaceState(state, title, to) { location.href = to; }},
    URL:BrowserURL, Blob, crypto:options.noCrypto?undefined:webcrypto, Uint8Array,
    requestAnimationFrame:fn=>setImmediate(()=>{paintedStatus=status.textContent;fn();}),
    setTimeout:(fn, ms) => { const timer = setTimeout(fn, ms); if (ms > 0) { timer.unref?.(); timers.add(timer); } return timer; }, clearTimeout,/* 2026-12-23: a timer of 0 ms is the page's wait for a painted frame; cleared below while the last one was pending, the page never ended its start (20 of 80 runs of this test alone) */
    setInterval:(fn, ms) => { const timer = setInterval(fn, ms); timer.unref?.(); timers.add(timer); return timer; }, clearInterval,
    KS_FILES:{...configuredFiles, ...(options.hashes?{hashes:listed}:{}), sizes:options.noSizes?undefined:Object.fromEntries(configuredAll.map(f=>[f,999]))}});
  cx.window = cx;
  if (options.hashes) vm.runInContext(fs.readFileSync(path.join(root,'js/asset-cache.js'),'utf8'), cx, {filename:'js/asset-cache.js'});
  if (!options.noWorker) cx.Worker = FakeWorker;
  if (!options.noFetch) cx.fetch = async (url, init = {}) => {
    requests.push({url, ...init});
    const at = new URL(url, origin), file = at.pathname.replace(/^\/app\//, ''), again = at.searchParams.has('_ksload');
    if (at.searchParams.has('_kspage')) { const site = options.siteIsPage ? cx.KS_FILES : typeof options.site === 'function' ? options.site(current) : options.site; if (!site) throw new Error('offline'); return {ok:true, text:async()=>`<script>window.KS_FILES=${JSON.stringify(site)};</script>`}; }
    if (file === options.failFetch || file === options.failOnce && !again) throw new Error('temporary source failure');
    const source = init.cache === 'no-cache' ? current[file] : stale[file];
    if (options.streaming) {
      const bytes = new TextEncoder().encode(source); let done = false;
      return {ok:true, body:{getReader:()=>({read:async()=>done?{done:true}:(done=true,{done:false,value:bytes})})}};
    }
    return {ok:true, arrayBuffer:async()=>new TextEncoder().encode(source).buffer};
  };
  vm.runInContext(boot, cx, {filename:'index.html bootstrap'});
  for (let n = 0; !appLoaded && !replaced.length && !errors.length && n < 1000; n++) await new Promise(resolve=>setTimeout(resolve,1));
  if (replaced.length) { for (let n = 0; n < 50; n++) await tick(); for (const timer of timers) clearTimeout(timer); return {cx, current, requests, scripts, workers, replaced, status}; }
  await tick();
  const worker = await cx.KSBoot.workerReady.then(value=>value,()=>null);
  for (const timer of timers) clearTimeout(timer);
  assert.equal(errors.length,0, errors.map(String).join('\n'));
  assert.ok(appLoaded, 'the app must finish loading');
  return {cx, current, stale, requests, scripts, workers, worker, replaced, location};
}

test('revalidation replaces stale cached gfx and the worker executes the exact page source snapshot', async () => {
  const r = await load({streaming:true});
  assert.deepEqual(r.requests.map(x=>x.url),all);
  assert.ok(r.requests.every(x=>x.cache==='no-cache'),'revalidate without disabling HTTP storage');
  assert.deepEqual(r.scripts.map(x=>x.source),all.map(f=>r.current[f]));
  assert.ok(r.worker);
  const prefix = workerPrefix(r.cx);
  assert.equal(r.worker.source,prefix+engineFiles.map(f=>r.current[f]+'\n').join(''));
  assert.equal(r.worker.stamp,digest(engineFiles.map(f=>r.current[f])));
  assert.equal(r.cx.KS_SOURCE_STAMP,r.worker.stamp);
  assert.equal(r.scripts.find(s=>s.source===r.current[files.engine]).stamp,r.worker.stamp,'identity is available before engine execution');
});

const publishedData = JSON.parse(html.match(/window\.KS_FILES=(\{[^\n]+\});/)[1]).data;
for (const [name, dataOrder] of [['published planet-texture order', publishedData], ['reordered data dependencies', [...publishedData].reverse()]]) {
  test(name+' keeps both ship-design dependencies in the worker snapshot', async () => {
    const r = await load({dataOrder});
    assert.deepEqual(r.scripts.map(s=>s.source),[...dataOrder, files.core, files.gfx, files.engine, files.app].map(f=>r.current[f]));
    assert.ok(r.worker, 'visual data cannot force the engine to fall back to the interface thread');
    const prefix = workerPrefix(r.cx);
    assert.equal(r.worker.source,prefix+engineFiles.map(f=>r.current[f]+'\n').join(''));
    assert.equal(r.worker.stamp,digest(engineFiles.map(f=>r.current[f])));
    assert.equal(r.worker.stamp,r.cx.KS_SOURCE_STAMP);
  });
}

test('unchanged sources retain their identity; a renderer edit changes both thread identities', async () => {
  const a = await load(), b = await load(), c = await load({gfx:'const changedRenderer = true;\n'});
  assert.equal(a.cx.KS_SOURCE_STAMP,b.cx.KS_SOURCE_STAMP);
  assert.notEqual(a.cx.KS_SOURCE_STAMP,c.cx.KS_SOURCE_STAMP);
  assert.equal(c.worker.stamp,c.cx.KS_SOURCE_STAMP);
});

test('stale or missing progress sizes cannot disable revalidation or source identity', async () => {
  const r = await load({noSizes:true});
  assert.equal(r.requests.length,all.length);
  assert.equal(r.worker.stamp,r.cx.KS_SOURCE_STAMP);
});

test('startup paints the current loading stage before the core and app scripts execute', async () => {
  const r = await load();
  const core = r.scripts.find(s=>s.source===r.current[files.core]);
  const app = r.scripts.find(s=>s.source===r.current[files.app]);
  assert.equal(core.status,'設計計算を準備中…');
  assert.equal(core.paintedStatus,core.status,'core execution cannot leave an older loading stage painted');
  assert.equal(app.status,'設計画面を準備中…');
  assert.equal(app.paintedStatus,app.status,'app startup cannot hide its stage behind the previous88% label');
});

for (const [name, options] of [['Worker unavailable',{noWorker:true}],['Worker refused',{workerFails:true}],['inline requested',{inline:true}]]) {
  test(name+' retains the verified page snapshot for inline rendering', async () => {
    const r = await load(options);
    assert.equal(r.worker,null);
    assert.deepEqual(r.scripts.map(x=>x.source),all.map(f=>r.current[f]));
    assert.equal(r.cx.KS_SOURCE_STAMP,digest(engineFiles.map(f=>r.current[f])));
  });
}

for (const [name, options] of [['fetch unavailable',{noFetch:true}],['blob scripts refused',{rejectBlob:true}],['one fetch failed twice',{failFetch:files.gfx}],['later blob script refused',{rejectBlobAt:files.gfx}]]) {
  test(name+' uses cache-busted HTTP scripts, inline rendering, and no disk identity', async () => {
    const r = await load(options), fallback = r.scripts.filter(s=>!s.url.startsWith('blob:'));
    assert.ok(fallback.length);
    const tokens = fallback.map(s=>new URL(s.url).searchParams.get('_ksload'));
    assert.ok(tokens.every(Boolean)); assert.equal(new Set(tokens).size,1);
    assert.equal(r.worker,null);
    assert.equal(r.cx.KS_SOURCE_STAMP,null);
    assert.ok(r.workers.every(w=>w.terminated));
    if (options.rejectBlobAt) assert.equal(r.workers.length,1,'an already ready worker must be retired before script fallback');
    assert.deepEqual(r.scripts.map(x=>x.source),all.map(f=>r.current[f]));
  });
}

test('file:// loading uses unchanged relative script paths without network fetch or disk caching', async () => {
  const r = await load({file:true});
  assert.equal(r.requests.length,0);
  assert.deepEqual(r.scripts.map(s=>s.url),all);
  assert.equal(r.worker,null); assert.equal(r.cx.KS_SOURCE_STAMP,null);
});

test('missing crypto keeps identical main/worker rendering but disables persistent identity', async () => {
  const r = await load({noCrypto:true});
  assert.ok(r.worker); assert.equal(r.worker.stamp,null); assert.equal(r.cx.KS_SOURCE_STAMP,null);
});

// 2026-12-22 (user「あとタイトル画面から動かなくなったので確認」): one source that failed once, or was of another release than the page, put the engine on the
// interface thread for the visit (a large ship then stopped the screen for minutes), and sources of two releases could run together.
const siteHashes = (current, over = {}) => ({hashes:{...Object.fromEntries(all.map(f=>[f,createHash('sha256').update(current[f]).digest('hex')])), ...over}});
test('a page of an older release than its sources is replaced once by the present page; none of its sources of the other release runs', async () => {
  const r = await load({hashes:{[files.core]:'other', [files.app]:'other'}, site:siteHashes});
  assert.equal(r.replaced.length,1,'one replacement for all the files that do not fit'); assert.ok(new URL(r.replaced[0]).searchParams.get('_kspage'));
  assert.equal(new URL(r.replaced[0]).pathname,'/app/index.html');
  assert.equal(r.status.textContent,'新しい版に切り替えています…');
  assert.ok(!r.scripts.some(s=>s.source===r.current[files.core]||s.source===r.current[files.app]),'no script of the other release');
  assert.equal(r.requests.filter(q=>/_ksload/.test(q.url)).length,0,'nothing is fetched again for a page that goes');
});
test('the page that was put in its place is not replaced again: no endless reload', async () => {
  const r = await load({hashes:{[files.core]:'other'}, site:siteHashes, marked:true});
  assert.equal(r.replaced.length,0); assert.equal(r.requests.filter(q=>/_kspage/.test(q.url)).length,0);
  for (const until = Date.now() + 20000; Date.now() < until && new URL(r.location.href).searchParams.has('_kspage');) await tick();/* 2026-12-22: was 5 turns, too few on a busy machine (the hashes are worked out on other threads); 2026-12-23: by time, 500 turns can pass in less than the 1 ms of the page's last wait */
  assert.equal(new URL(r.location.href).searchParams.has('_kspage'),false,'the mark leaves the address once everything has run, so a later release can replace the page again');
});
test('a page the site still hands out from an older release is no replacement: it does not list the bytes that arrived', async () => {
  const older = current => siteHashes(current, {[files.core]:'0'.repeat(64)}), r = await load({hashes:{[files.core]:'other'}, site:older});
  assert.equal(r.replaced.length,0); assert.equal(r.requests.filter(q=>/_kspage/.test(q.url)).length,1,'the page is asked for once'); assert.equal(r.requests.filter(q=>q.url.includes(files.core)&&/_ksload/.test(q.url)).length,1);
});
test('a download that broke off is no reason to ask for the page', async () => {
  const r = await load({hashes:{}, failOnce:files.core, site:siteHashes}); assert.equal(r.replaced.length,0); assert.equal(r.requests.filter(q=>/_kspage/.test(q.url)).length,0); assert.ok(r.worker);
});
test('a source that failed once is fetched again past every kept copy, checked, and the Worker runs', async () => {
  const r = await load({hashes:{}, failOnce:files.gfx});
  assert.equal(r.replaced.length,0); assert.ok(r.worker,'the Worker runs'); assert.equal(r.worker.terminated,false);
  assert.ok(r.scripts.every(s=>s.url.startsWith('blob:')),'only verified copies run'); assert.deepEqual(r.scripts.map(x=>x.source),all.map(f=>r.current[f]));
  assert.equal(r.requests.filter(q=>q.url.includes(files.gfx)&&/_ksload/.test(q.url)).length,1); assert.equal(r.cx.KS_SOURCE_STAMP,digest(engineFiles.map(f=>r.current[f])));
});
test('the present page with one source that keeps failing is not replaced: that source runs by the plain path as before', async () => {
  const r = await load({hashes:{}, failFetch:files.gfx, siteIsPage:true});
  assert.equal(r.replaced.length,0,'the site has the same page'); assert.equal(r.worker,null); assert.deepEqual(r.scripts.map(x=>x.source),all.map(f=>r.current[f]));
});
test('a Worker that does not start is given up after two minutes of the page being shown; the time a phone keeps the page in the background does not count', async () => {
  // second review 2026-12-22: the overdue timer of a page that was put away while everything loaded ended a Worker that was only as asleep as the page.
  const at = boot.indexOf('function startWorker('), text = boot.slice(at, boot.indexOf('\n}', at) + 2); let beat = null, ended = 0;
  const cx = vm.createContext({document:{baseURI:'https://x/', hidden:false}, location:{search:''}, window:{}, Blob, URL:{createObjectURL:()=>'blob:1', revokeObjectURL(){}}, Worker:class { terminate() { ended++; } }, setInterval:(fn, ms) => { assert.equal(ms,1000); beat = fn; return 1; }, clearInterval() { beat = null; }});
  const start = vm.runInContext(text + ';startWorker', cx), first = start(['']); let failed = null; first.catch(e => { failed = e.message; });
  for (let n = 0; n < 100; n++) beat(); cx.document.hidden = true; for (let n = 0; n < 1000; n++) beat(); cx.document.hidden = false; for (let n = 0; n < 19; n++) beat();
  await tick(); assert.equal(failed,null); assert.equal(ended,0); beat(); await tick(); assert.equal(failed,'worker timeout'); assert.equal(ended,1); assert.equal(beat,null);
});
