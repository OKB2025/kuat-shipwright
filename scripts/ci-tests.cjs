#!/usr/bin/env node
'use strict';
// Runs every tests/*.cjs split over several machines and compares the failures with the ledger
// (tests/known-failures.json). Used by .github/workflows/all-tests.yml; see docs/ci-all-tests.md.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const root = path.resolve(__dirname, '..');
const SEP = ' › ';

const readJSON = (file, fallback) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { if (fallback !== undefined && e.code === 'ENOENT') return fallback; throw e; } };
const listTests = () => fs.readdirSync(path.join(root, 'tests')).filter(f => f.endsWith('.cjs')).sort();

// A long file listed test by test in tests/ci-seconds.json is cut into pieces of whole top-level tests.
// A piece skips the tests of the other pieces, so a test not listed yet runs in every piece: never in none.
const PIECE_MS = 180e3;
function pieces(file, ms, tests) {
  const top = Object.entries(tests).sort((a, b) => b[1] - a[1]), names = top.map(([n]) => n), count = Math.min(top.length, Math.ceil(ms / PIECE_MS));
  if (count < 2) return null;
  const bins = Array.from({ length: count }, () => ({ ms: 0, own: new Set() }));
  for (const [n, t] of top) { const b = bins.reduce((x, y) => y.ms < x.ms ? y : x); b.own.add(n); b.ms += t; }
  return bins.map((b, i) => ({ key: `${file}#${i + 1}/${count}`, file, ms: b.ms, skip: names.filter(n => !b.own.has(n)) }));
}

// Longest first onto the lightest machine. seconds: tests/ci-seconds.json, {file: s} or {file: {test: s}}; base: main's latest run.
function plan(files, seconds, shards, base = {}) {
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0), scale = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v * 1000]));
  const ms = {}, cut = {}; for (const [f, v] of Object.entries(seconds)) { if (typeof v === 'object') cut[f] = scale(v); ms[f] = typeof v === 'object' ? sum(cut[f]) : v * 1000; }
  for (const [f, r] of Object.entries(base)) { ms[f] = r.ms; if (cut[f] && r.top) cut[f] = r.top; }
  const known = files.map(f => ms[f]).filter(Number.isFinite).sort((a, b) => a - b), guess = Object.keys(base).length ? known[known.length >> 1] * 2 : 3000;
  const bins = Array.from({ length: shards }, () => ({ ms: 0, items: [] }));
  const items = files.flatMap(f => cut[f] && pieces(f, ms[f], cut[f]) || [{ key: f, file: f, ms: ms[f] ?? guess }]);
  for (const it of items.sort((a, b) => b.ms - a.ms || (a.key < b.key ? -1 : 1))) {
    const b = bins.reduce((x, y) => y.ms < x.ms ? y : x); b.items.push(it); b.ms += it.ms;
  }
  return bins;
}

// Puts the pieces of a file together again; a file with a piece missing has no result.
function join(raw) {
  const out = {}, parts = {};
  for (const [key, r] of Object.entries(raw)) {
    const m = /^(.*)#(\d+)\/(\d+)$/.exec(key); if (m) (parts[m[1]] ||= { of: +m[3], list: [] }).list.push(r); else out[key] = r;
  }
  for (const [f, { of, list }] of Object.entries(parts)) if (list.length === of) {
    const tests = new Map();
    for (const t of list.flatMap(r => r.tests)) if ((t.name !== '(file)' || t.err) && !(tests.get(t.name)?.err)) tests.set(t.name, t);
    out[f] = { ms: list.reduce((n, r) => n + r.ms, 0), top: Object.assign({}, ...list.map(r => r.top)), tests: [...tests.values()] };
  }
  return out;
}

// One line that names the failure without the parts that change from run to run.
const tidy = s => s.replaceAll(root + '/', '').replace(/(\/tmp\/[\w-]+-)\w{6}\b/g, '$1#').slice(0, 200);
const firstLine = e => { const c = e?.cause ?? e; return String(c?.message ?? c ?? '').split('\n').map(s => s.trim()).filter(Boolean).slice(0, 2).join(' / '); };

async function runFile(file, timeout, skip = []) {
  const { run } = require('node:test'), abs = path.join(root, 'tests', file), t0 = Date.now(), tests = [], top = {}, stack = [], seen = new Map();
  const more = skip.length ? { testSkipPatterns: skip.map(n => new RegExp('^' + n.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&') + '$')) } : {};
  let stderr = '';
  for await (const { type, data: d } of run({ files: [abs], timeout, ...more })) {
    if (type === 'test:start') { stack.length = d.nesting; stack[d.nesting] = d.name === abs ? '(file)' : d.name; }
    if (type === 'test:stderr') stderr = (stderr + d.message).slice(-20000);
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    const err = d.details?.error; if (d.nesting === 0 && d.name !== abs) top[d.name] = (top[d.name] || 0) + Math.round(d.details?.duration_ms || 0);
    if (type === 'test:fail' && err?.failureType === 'subtestsFailed') continue; // the failing child is listed itself
    let name = [...stack.slice(0, d.nesting), d.name === abs ? '(file)' : d.name].join(SEP);
    const n = (seen.get(name) || 0) + 1; seen.set(name, n); if (n > 1) name += ' #' + n;
    const r = { name, ms: Math.round(d.details?.duration_ms || 0) };
    if (d.skip !== undefined) r.skip = 1; else if (type === 'test:fail' && d.todo === undefined) r.err = tidy((d.name === abs && err?.failureType === 'testCodeFailure' && stderr.match(/^\w*Error\b.*$/m)?.[0]) || firstLine(err) || 'failed');
    tests.push(r);
  }
  return { ms: Date.now() - t0, top, tests };
}

// A file the ledger knows to hang is stopped early, so that it does not hold up every run.
const LIMIT = 25 * 60e3, HUNG = 3 * 60e3;
const limitOf = (file, ledger) => /timed out/.test(ledger[file]?.['(file)'] || '') ? HUNG : LIMIT;

async function runShard(items, workers, ledger) {
  const queue = [...items], out = {};
  await Promise.all(Array.from({ length: workers }, async () => {
    for (let it; (it = queue.shift());) {
      const f = it.key, r = out[f] = await runFile(it.file, limitOf(it.file, ledger), it.skip), bad = r.tests.filter(t => t.err).length;
      console.log(`${bad ? 'x' : 'o'} ${f} ${(r.ms / 1000).toFixed(1)}s ${r.tests.length}${bad ? ' fail ' + bad : ''}`);
    }
  }));
  return out;
}

// ---- comparison with the ledger ----
// Ledger and baseline use the same key: "file › test › subtest".
const flatten = byFile => new Map(Object.entries(byFile).flatMap(([f, tests]) => Object.entries(tests).map(([n, v]) => [f + SEP + n, v])));
const normal = s => String(s).replace(/\/tmp\/[^\s'"]*/g, '#').replace(/-?\d[\d.,_]*(e[+-]?\d+)?/gi, '#');

/* results: {file: {ms, tests:[{name, err?, skip?}]}}; ledger: {file: {name: reason}};
   baseline: main's latest complete run {sha, ledger:[keys], files:{file:{ms, fail:{name:reason}, pass:[names]}}} or null.
   onMain: this run is main itself. contains: this commit contains the baseline commit. */
function compare({ files, results, ledger, baseline = null, onMain = false, contains = false }) {
  const known = flatten(ledger), failed = new Map(), passed = new Set(), skipped = new Set();
  for (const [f, r] of Object.entries(results)) for (const t of r.tests) {
    const k = f + SEP + t.name; if (t.err) failed.set(k, t.err); else (t.skip ? skipped : passed).add(k);
  }
  const mainFail = new Set(), mainPass = new Set();
  for (const [f, r] of Object.entries(baseline?.files || {})) { for (const n of Object.keys(r.fail)) mainFail.add(f + SEP + n); for (const n of r.pass) mainPass.add(f + SEP + n); }
  const listed = new Set(baseline?.ledger), missing = files.filter(f => !results[f]), lost = new Set(missing), ran = k => passed.has(k) || failed.has(k) || skipped.has(k), here = k => !lost.has(k.split(SEP)[0]);
  const fails = [...failed.keys()], out = {
    total: failed.size + passed.size + skipped.size, passed: passed.size, skipped: skipped.size, missing,
    fresh: fails.filter(k => !known.has(k) && (onMain || !mainFail.has(k))),
    onMainToo: onMain ? [] : fails.filter(k => !known.has(k) && mainFail.has(k)),
    // Listed as known on main too, but main passes it now: it was repaired and broke again.
    broken: contains ? fails.filter(k => known.has(k) && mainPass.has(k) && listed.has(k)) : [],
    behind: fails.filter(k => known.has(k) && mainPass.has(k) && !contains),
    known: fails.filter(k => known.has(k)),
    fixed: [...known.keys()].filter(k => passed.has(k)),
    absent: [...known.keys()].filter(k => !ran(k) || skipped.has(k)).filter(here),
    gone: contains ? [...mainPass].filter(k => !passed.has(k) && !failed.has(k)).filter(here) : [],
    added: contains ? [...known.keys()].filter(k => !listed.has(k)) : [],
    reason: Object.fromEntries(failed),
  };
  out.changed = out.known.filter(k => normal(known.get(k)) !== normal(failed.get(k)));
  out.red = !!(missing.length || out.fresh.length || out.broken.length);
  return out;
}

// "top" (ms of each top-level test) is kept only where the file may be cut: a skip pattern also reaches a subtest of the same name.
const cuttable = r => r.top && !r.tests.some(t => t.name.split(SEP).slice(1).some(n => n in r.top));
const toBaseline = (results, sha, ledger = {}) => ({ sha, ledger: [...flatten(ledger).keys()], files: Object.fromEntries(Object.entries(results).map(([f, r]) => [f, {
  ms: r.ms, ...(cuttable(r) ? { top: r.top } : {}), fail: Object.fromEntries(r.tests.filter(t => t.err).map(t => [t.name, t.err])), pass: r.tests.filter(t => !t.err && !t.skip).map(t => t.name) }])) });

function toLedger(reason) {
  const out = {};
  for (const k of Object.keys(reason).sort()) { const i = k.indexOf(SEP), f = k.slice(0, i); (out[f] ||= {})[k.slice(i + SEP.length)] = reason[k]; }
  return out;
}

const SECTIONS = [
  ['missing', 'error', '結果が届かなかった試験ファイル'],
  ['fresh', 'error', '新しい失敗（台帳に無い）'],
  ['broken', 'error', '直っていたのにまた失敗した試験（mainでは成功）'],
  ['added', 'warning', 'この変更で台帳に足した失敗（了承が要る）'],
  ['onMainToo', 'warning', 'mainでも失敗しているが台帳に無い試験'],
  ['behind', 'warning', 'mainでは成功している既知の失敗（このブランチにmainの最新が入っていない）'],
  ['gone', 'warning', 'mainにはあるのに走らなかった試験'],
  ['fixed', 'warning', '成功するようになった既知の失敗（台帳から外せる）'],
  ['absent', 'warning', '台帳にあるのに走らなかった試験（台帳から外すか、名前を直す）'],
  ['changed', 'notice', '失敗の理由が台帳と変わった既知の失敗'],
];
const headline = c => `新しい失敗 ${c.fresh.length + c.broken.length}件・既知の失敗 ${c.known.length}件・成功 ${c.passed}件（全${c.total}件）`;

function render(c) {
  const line = k => k + (c.reason[k] ? '：' + c.reason[k] : '');
  const md = [`## ${c.red ? '❌' : '✅'} ${headline(c)}`, ''], notes = [];
  for (const [key, level, title] of SECTIONS) {
    const list = c[key]; if (!list.length) continue;
    const open = level === 'error';
    md.push(`<details${open ? ' open' : ''}><summary>${title}：${list.length}件</summary>`, '', ...list.slice(0, 300).map(k => '- ' + line(k).replace(/[<>|`*_[\]]/g, '\\$&')), ...(list.length > 300 ? [`- ほか ${list.length - 300}件`] : []), '', '</details>', '');
    // An annotation is what a session reads through the API, so it stays short.
    let text = '', n = 0; for (const k of list) { const s = '\n' + line(k); if (n >= 25 || Buffer.byteLength(text + s) > 3000) break; text += s; n++; }
    notes.push([level, `${title}：${list.length}件`, text.trim() + (n < list.length ? `\nほか ${list.length - n}件` : '')]);
  }
  md.push(`<details><summary>既知の失敗：${c.known.length}件</summary>`, '', ...c.known.map(k => '- ' + k.replace(/[<>|`*_[\]]/g, '\\$&')), '', '</details>');
  notes.push(['notice', '全試験の結果', headline(c)]);
  return { md: md.join('\n') + '\n', notes };
}

// ---- reading a run back from GitHub (gh api) ----
const REPORT = '結果', DATA = 'ledger-data:';
const ghText = p => require('node:child_process').execFileSync('gh', ['api', 'repos/{owner}/{repo}/' + p], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
const gh = p => JSON.parse(ghText(p));
function findRun(id) {
  if (id) return gh('actions/runs/' + id);
  const sha = require('node:child_process').execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const runs = gh(`actions/workflows/all-tests.yml/runs?head_sha=${sha}&per_page=20`).workflow_runs, run = runs.find(r => r.conclusion !== 'cancelled') || runs[0];
  if (!run) { console.error(`${sha.slice(0, 8)} の実行がありません（push したか確かめる）`); process.exit(1); }
  return run;
}
function fromLog(run) {
  const job = gh(`actions/runs/${run.id}/jobs?per_page=100`).jobs.find(j => j.name === REPORT);
  if (job?.status !== 'completed') { console.error('まだ終わっていません'); process.exit(1); }
  const data = ghText(`actions/jobs/${job.id}/logs`).split('\n').map(l => l.indexOf(DATA) < 0 ? '' : l.slice(l.indexOf(DATA) + DATA.length).trim()).join('');
  return JSON.parse(require('node:zlib').gunzipSync(Buffer.from(data, 'base64')));
}

module.exports = { plan, join, listTests, runFile, compare, toBaseline, toLedger, render, headline, SEP };

if (require.main === module) (async () => {
  const [cmd, ...rest] = process.argv.slice(2), opt = {};
  for (let i = 0; i < rest.length; i += 2) opt[rest[i].replace(/^--/, '')] = rest[i + 1];
  const LEDGER = path.join(root, 'tests/known-failures.json'), SECONDS = path.join(root, 'tests/ci-seconds.json');
  if (cmd === 'plan') {
    const p = plan(listTests(), readJSON(SECONDS, {}), +opt.shards, opt.baseline ? readJSON(opt.baseline, {}).files : {}); fs.writeFileSync(opt.out, JSON.stringify(p));
    p.forEach((b, i) => console.log(`${i}: ${b.items.length}本 ${Math.round(b.ms / 1000)}秒 ${b.items[0].key}`));
  } else if (cmd === 'run') {
    const out = await runShard(readJSON(opt.plan)[+opt.shard].items, +opt.workers || os.availableParallelism(), readJSON(LEDGER, {}));
    fs.writeFileSync(opt.out, JSON.stringify(out));
  } else if (cmd === 'report') {
    // --results DIR --baseline FILE --contains true|false --main true|false --out DIR
    const results = join(Object.assign({}, ...fs.readdirSync(opt.results).filter(f => /^result-\d+\.json$/.test(f)).map(f => readJSON(path.join(opt.results, f)))));
    const c = compare({ files: listTests(), results, ledger: readJSON(LEDGER), baseline: opt.baseline ? readJSON(opt.baseline, null) : null, onMain: opt.main === 'true', contains: opt.contains === 'true' });
    const { md, notes } = render(c), esc = s => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
    fs.mkdirSync(opt.out, { recursive: true });
    if (!c.missing.length) fs.writeFileSync(path.join(opt.out, 'baseline.json'), JSON.stringify(toBaseline(results, process.env.GITHUB_SHA || null, readJSON(LEDGER))));
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md.slice(0, 900000));
    for (const [level, title, text] of notes) console.log(`::${level} title=${esc(title).replace(/:/g, '%3A').replace(/,/g, '%2C')}::${esc(text)}`);
    // Artifacts cannot be downloaded from a cloud session, but the log can: "ledger" reads this back.
    const { files, sha } = toBaseline(results, process.env.GITHUB_SHA || null), slim = { sha, files: Object.fromEntries(Object.entries(files).map(([f, r]) => [f, { ms: r.ms, fail: r.fail, ...(r.ms > PIECE_MS && r.top ? { top: r.top } : {}) }])) };
    console.log('::group::台帳用のデータ'); for (const part of require('node:zlib').gzipSync(JSON.stringify(slim)).toString('base64').match(/.{1,8000}/g)) console.log(DATA + part); console.log('::endgroup::');
    process.exitCode = c.red ? 1 : 0;
  } else if (cmd === 'show') {
    // What a session reads: the state of the run for HEAD (or --run ID) and only what needs attention.
    const run = findRun(opt.run); console.log(`${run.html_url}\n${run.head_sha.slice(0, 8)} ${run.status}${run.conclusion ? ' ' + run.conclusion : ''}`);
    const jobs = gh(`actions/runs/${run.id}/jobs?per_page=100`).jobs, job = jobs.find(j => j.name === REPORT);
    if (run.status === 'completed' && job?.conclusion !== 'success' && job?.conclusion !== 'failure') return console.log('結果が出る前に止まりました（続けて push したときは、新しいほうの実行を見る）');
    if (job?.status !== 'completed') return console.log(`実行中：${jobs.filter(j => j.status === 'completed').length}/${jobs.length} 台が終了`);
    const level = { failure: '✗', warning: '！', notice: '・' };
    for (const a of gh(`check-runs/${job.id}/annotations`)) if (a.title) console.log(`${level[a.annotation_level]} ${a.title}\n${a.message}`);
  } else if (cmd === 'ledger') {
    // Rewrites the ledger from the run for HEAD (or --run ID, or --from FILE): drops what passes or no longer exists, and refreshes reasons.
    // New failures are added only with --add true.
    const base = opt.from ? readJSON(opt.from) : fromLog(findRun(opt.run)), old = flatten(readJSON(LEDGER, {})), reason = {}, absent = listTests().filter(f => !base.files[f]);
    if (absent.length) { console.error('結果が全部そろっていないので台帳は変えません：' + absent.slice(0, 5).join(' ')); process.exit(1); }
    for (const [f, r] of Object.entries(base.files)) for (const [n, why] of Object.entries(r.fail)) { const k = f + SEP + n; if (old.has(k) || opt.add === 'true') reason[k] = why; }
    fs.writeFileSync(LEDGER, JSON.stringify(toLedger(reason), null, 1) + '\n');
    const now = new Set(Object.keys(reason));
    console.log(`外した ${[...old.keys()].filter(k => !now.has(k)).length}件・足した ${[...now].filter(k => !old.has(k)).length}件・残り ${now.size}件`);
  } else if (cmd === 'seconds') {
    // Rewrites tests/ci-seconds.json from a run: files of 20 s or more, those over PIECE_MS test by test.
    const base = opt.from ? readJSON(opt.from) : fromLog(findRun(opt.run)), out = {}, s = ms => Math.max(1, Math.round(ms / 1000));
    for (const f of Object.keys(base.files).sort()) { const r = base.files[f]; if (r.ms >= 20e3) out[f] = r.ms > PIECE_MS && Object.keys(r.top || {}).length > 1 ? Object.fromEntries(Object.entries(r.top).map(([n, t]) => [n, s(t)])) : s(r.ms); }
    fs.writeFileSync(SECONDS, JSON.stringify(out, null, 1) + '\n'); console.log(`${Object.keys(out).length}本`);
  } else { console.error('ci-tests.cjs show|ledger|seconds|plan|run|report（docs/ci-all-tests.md）'); process.exit(2); }
})();
