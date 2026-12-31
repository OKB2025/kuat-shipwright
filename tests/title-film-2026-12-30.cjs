// The film behind the start screen and the recorded holograms of the harbour: docs/title-film-2026-12-30.md
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), app = read('js/app.js'), html = read('index.html'), at = f => path.join(root, 'data/title', f);
const between = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i + a.length); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };

class Video {
  constructor(can = true) { this.kids = []; this.cls = new Set(); this.on = {}; this.paused = true; this.isConnected = true; this.loads = 0; this.classList = {add: c => this.cls.add(c), remove: c => this.cls.delete(c)}; if (can) this.canPlayType = () => 'maybe'; }
  get firstChild() { return this.kids[0] || null; } appendChild(k) { this.kids.push(k); } replaceChildren() { this.kids = []; } removeAttribute(k) { delete this[k]; }
  addEventListener(t, f) { (this.on[t] ||= []).push(f); } load() { this.loads++; } pause() { this.paused = true; } getClientRects() { return [1]; }
  play() { if (this.deny) return Promise.reject(Object.assign(Error('no'), {name: this.deny})); this.paused = false; for (const f of this.on.playing || []) f(); return Promise.resolve(); }
}
function film({calm = false, save = false, av1 = null} = {}) {
  const timers = new Set();
  const later = (fn, ms) => { if (ms !== 5000) return setTimeout(fn, ms); timers.add(fn); return fn; };
  const tick = () => { for (const fn of [...timers]) { timers.delete(fn); fn(); } };
  const on = {}, document = {hidden: false, createElement: () => ({}), addEventListener: (t, f) => { on[t] = f; }, removeEventListener: (t, f) => { if (on[t] === f) delete on[t]; }}, window = {matchMedia: () => ({matches: calm})};
  vm.runInContext(between(html, 'window.KSFilm = (() => {', "const splashEl = document.getElementById('splash')"), vm.createContext({window, document, setTimeout: later, clearTimeout: fn => timers.delete(fn), navigator: {...(save ? {connection: {saveData: true}} : {}), ...(av1 ? {mediaCapabilities: {decodingInfo: () => Promise.resolve(av1)}} : {})}, console, Set})); return {F: window.KSFilm, document, on, tick};
}

test('a film runs without sound and without end, H.264 everywhere, AV1 before it where the device has a circuit for it', async () => {
  for (const av1 of [null, {supported: true, smooth: true, powerEfficient: false}]) { const {F} = film({av1}), v = new Video(); await new Promise(r => setImmediate(r)); F.play(v, 'x'); assert.deepEqual(v.kids.map(k => k.src), ['x.mp4']); }
  const {F} = film({av1: {supported: true, smooth: true, powerEfficient: true}}), v = new Video(); await new Promise(r => setImmediate(r)); assert.equal(F.play(v, 'data/title/film'), true);
  assert.deepEqual(v.kids.map(k => k.src), ['data/title/film-av1.mp4', 'data/title/film.mp4']); assert.match(v.kids[0].type, /av01/); assert.match(v.kids[1].type, /avc1/);
  assert.ok(v.muted && v.defaultMuted && v.loop && v.playsInline); assert.ok(v.cls.has('on'), 'seen once it runs');
});

test('the still picture stays where less motion or less data is asked for, and where the phone does not let a film start', async () => {
  for (const o of [{calm: true}, {save: true}]) { const v = new Video(); assert.equal(film(o).F.play(v, 'x'), false); assert.equal(v.kids.length, 0, 'nothing is loaded'); assert.equal(v.loads, 0); }
  const v = new Video(), {F} = film(); v.deny = 'NotAllowedError'; F.play(v, 'x'); await new Promise(r => setImmediate(r)); assert.equal(v.kids.length, 0); assert.ok(!v.cls.has('on'));
  const w = new Video(); w.deny = 'AbortError'; F.play(w, 'x'); await new Promise(r => setImmediate(r)); assert.equal(w.kids.length, 1, 'a start that was only interrupted is not given up');
  assert.equal(F.play(new Video(false), 'x'), false);
});

test('a film that is left gives everything back, and one that is seen goes on after the app was away', () => {
  const {F, document, on} = film(), v = new Video(); F.play(v, 'x'); v.pause(); document.hidden = true; on.visibilitychange(); assert.ok(v.paused); document.hidden = false; on.visibilitychange(); assert.ok(!v.paused);
  F.stop(v); assert.equal(v.kids.length, 0); assert.ok(v.paused && !v.cls.has('on')); assert.equal(v.loads, 2, 'load() without a source frees the decoder'); on.visibilitychange(); assert.ok(v.paused);
});

test('one film is decoded at a time: the harbour\'s waits until the start screen\'s is given back', () => {
  const {F} = film(), a = new Video(), b = new Video(); F.play(a, 'film'); assert.equal(F.play(b, 'ship'), true); assert.equal(b.kids.length, 0, 'nothing is loaded yet'); F.stop(a); assert.equal(a.kids.length, 0); assert.deepEqual(b.kids.map(k => k.src), ['ship.mp4']); assert.ok(!b.paused);
  F.play(a, 'film'); F.stop(a); F.stop(b); assert.equal(a.kids.length + b.kids.length, 0, 'one that was called off while it waited does not start'); F.play(a, 'film'); a.isConnected = false; F.play(b, 'ship'); assert.equal(b.kids.length, 1, 'a film whose screen is gone holds nobody up');
});

test('the harbour waits until the start screen is left', () => {
  const {F} = film(), log = []; F.after(() => log.push('a')); assert.equal(log.length, 0); F.enter(); F.enter(); assert.deepEqual(log, ['a']); F.after(() => log.push('b')); assert.deepEqual(log, ['a', 'b']);
});

function startFilm(options, deny) {
  const env = film(options), v = new Video(), classes = new Set();
  v.deny = deny;
  v.currentTime = 0;
  const root = {isConnected: true, classList: classes, querySelector: s => s === '.splash-film video' ? v : null};
  env.F.splash(root);
  return {...env, v, looping: () => classes.has('film-loop')};
}

test('the splash starts without the game downloads, even if hardware detection never settles', async () => {
  const start = between(html, "document.body.classList.add('splash-on')", 'let workerReady;');
  assert.match(start, /window\.KSFilm\?\.splash\(splashEl\)/);
  assert.doesNotMatch(between(html, 'async function bootFiles(', 'function splashFallback('), /KSFilm\.play/);
  const {v} = startFilm({av1: new Promise(() => {})});
  await new Promise(r => setTimeout(r, 200));
  assert.deepEqual(v.kids.map(s => s.src), ['data/title/film.mp4']);
  assert.equal(v.paused, false);
});

test('leaving the splash while probing the codec never starts a late film', async () => {
  const {F, v} = startFilm({});
  F.enter();
  await new Promise(r => setImmediate(r));
  assert.equal(v.loads, 0);
});

test('a denied or interrupted start plays the animated copy without a gesture or a second decoder', async () => {
  assert.doesNotMatch(html, /splash-replay|背景動画を再生/);
  assert.match(html, /class="splash-film"[^>]*><video autoplay muted loop playsinline/);
  for (const deny of ['NotAllowedError', 'AbortError', 'NotSupportedError']) {
    const {F, v, looping} = startFilm({}, deny);
    await new Promise(r => setImmediate(r));
    assert.ok(looping());
    assert.equal(F.entered, false);
    assert.equal(v.firstChild, null);
    const ship = new Video(); F.enter(); F.play(ship, 'ship');
    assert.equal(ship.paused, false);
  }
});

test('the splash uses the loop only if the clock stops in the foreground', async () => {
  const {F, v, looping, tick, document, on} = startFilm({});
  await new Promise(r => setImmediate(r));
  v.currentTime = 4; tick(); assert.equal(looping(), false);
  document.hidden = true; on.visibilitychange(); tick(); assert.equal(looping(), false);
  document.hidden = false; on.visibilitychange(); tick(); assert.ok(looping());
  assert.equal(v.firstChild, null);
  F.enter(); tick();
  const left = startFilm({});
  await new Promise(r => setImmediate(r));
  left.F.enter(); left.tick(); left.v.on.error[0]();
  assert.equal(left.looping(), false);
});

test('reduced motion and data saving skip both moving sources', async () => {
  for (const options of [{save: true}, {calm: true}]) {
    const {v, looping, tick} = startFilm(options);
    await new Promise(r => setImmediate(r));
    tick(); assert.equal(v.loads, 0); assert.equal(looping(), false);
  }
});

test('the automatic fallback loops the full 34.5 second film and stays under 3 MB', () => {
  const buf = fs.readFileSync(at('film-loop.webp'));
  assert.match(html, /film-loop [^{]+\{[^}]*data\/title\/film-loop\.webp/);
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
  assert.ok(buf.length < 3e6);
  let frames = 0, ms = 0, loops;
  for (let offset = 12; offset + 8 <= buf.length;) {
    const tag = buf.toString('ascii', offset, offset + 4), size = buf.readUInt32LE(offset + 4);
    if (tag === 'ANIM') loops = buf.readUInt16LE(offset + 12);
    if (tag === 'ANMF') { frames++; ms += buf.readUIntLE(offset + 20, 3); }
    offset += 8 + size + (size & 1);
  }
  assert.equal(loops, 0); assert.equal(frames, 345); assert.equal(ms, 34500);
});

function harbour() {
  const store = {}, log = [], v = new Video(), box = {hidden: true, style: {}, dataset: {}, querySelector: () => v}, F = {entered: true, play: (x, b) => { log.push(b); x.kids = [1]; x.paused = false; }, stop: x => { log.push('stop'); x.kids = []; x.paused = true; }, resume: x => { log.push('resume'); x.paused = false; }, after() {}};
  const c = vm.createContext({LS: {get: k => store[k], set: (k, x) => { store[k] = x; }}, $: q => q === '#sheet' ? c.files : box, files: {hidden: true}, window: {KSFilm: F}, titleState: {panel: null}, seen: true}); vm.runInContext(between(app, 'const TITLE_HOLO =', 'function showTitle(') + ';function titleVisible(){return seen;} this.show=titleHoloShow;this.pick=titleHoloPick;this.list=TITLE_HOLO;', c); return {c, box, v, log, store};
}

test('the harbour shows one of the ships the user named or their like, never the same twice in a row', () => {
  const {c, store} = harbour(), seen = new Set(); for (const k of ['imperial2', 'victory', 'venator', 'munificent', 'republic_sd', 'mc80home']) assert.ok(c.list.includes(k), k);
  for (let i = 0, last = null; i < 400; i++) { const k = c.pick(); assert.notEqual(k, last); assert.equal(store['yard.holo'], k); seen.add(last = k); } assert.equal(seen.size, c.list.length);
});

test('only the chosen ship is loaded; a window over the harbour or leaving it frees the film, coming back brings another', () => {
  const {c, box, v, log} = harbour(); c.show(); const first = box.dataset.ship; assert.deepEqual(log, [`data/title/holo/${first}`]); assert.equal(box.style.backgroundImage, `url("data/title/holo/${first}.webp")`); assert.equal(box.hidden, false);
  c.show(); assert.deepEqual(log.slice(1), ['resume'], 'the menu drawn again keeps it'); c.titleState.panel = 'load'; c.show(); assert.ok(box.hidden && v.paused); assert.equal(v.kids.length, 0, 'given back before a design can be opened from the window'); c.titleState.panel = null; c.show(); assert.equal(box.dataset.ship, first); assert.ok(!v.paused);
  c.files.hidden = false; c.show(); assert.equal(v.kids.length, 0, 'the page of designs lies over it too'); c.files.hidden = true; c.show(); assert.ok(!v.paused);
  c.seen = false; c.show(); assert.equal(log.at(-1), 'stop'); assert.ok(box.hidden); c.seen = true; c.show(); assert.notEqual(box.dataset.ship, first);
});

test('nothing of the 3D view is drawn for the title', () => {
  assert.doesNotMatch(app, /titleCam|titleOrbit|title-ship|holo:\s*\{/); assert.match(app, /lastFrame>1500\)\) && !titleVisible\(\)/); assert.doesNotMatch(html + read('js/design-ui.css'), /title-ship/);
});

test('every film is there, small, and made for a phone', () => {
  const list = vm.runInNewContext(between(app, 'const TITLE_HOLO = ', ', titleHolo =').replace('const TITLE_HOLO = ', '')), all = ['film', ...list.map(k => 'holo/' + k)];
  for (const n of all) {
    const film = n === 'film', w = fs.readFileSync(at(n + '.webp')), h = fs.readFileSync(at(n + '.mp4')), a = fs.readFileSync(at(n + '-av1.mp4')); assert.equal(w.toString('latin1', 0, 4) + w.toString('latin1', 8, 12), 'RIFFWEBP', n); assert.ok(w.length < 1.5e5, n + ' still ' + w.length);
    for (const [b, tag, top] of [[h, 'avc1', film ? 7e6 : 2.7e6], [a, 'av01', film ? 4e6 : 1.8e6]]) { assert.ok(b.length < top, `${n} ${tag} ${b.length}`); assert.ok(b.includes(tag), n + ' ' + tag); assert.ok(b.indexOf('moov') < b.indexOf('mdat'), n + ' starts before all of it is there'); assert.ok(!b.includes('mp4a') && !b.includes('soun'), n + ' has no sound'); }
  }
  assert.equal(fs.readdirSync(at('holo')).length, list.length * 3, 'no file without a ship');
});
