'use strict';
// The site made of what the game reads (docs/site-only-game-2026-12-31.md).
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), {execFileSync} = require('node:child_process');
const {taken, files, named, build} = require('../scripts/build-site.cjs'), root = path.resolve(__dirname, '..');

test('every file that the start page and the designs name goes to the site, and it is in the repository', () => {
  const have = new Set(files(root)), list = named(root); assert.ok(list.length > 200 && list.includes('js/core.js') && list.includes('data/fleet.js'));
  assert.deepEqual(list.filter(f => !taken(f) || !have.has(f)), []);
});
test('all that lies beside the game stays behind, and a new file of the game goes along by itself', () => {
  for (const f of ['docs/images/a.png', 'tests/a.cjs', 'scripts/a.cjs', 'assets/source/a.stl', 'server/a.mjs', 'CLAUDE.md', 'data/user-examples.js', 'data/examples/manifest.json', 'data/examples/imperial/combat.json']) assert.equal(taken(f), false, f);
  for (const f of ['index.html', '.nojekyll', 'js/new.js', 'data/new/film.mp4', 'data/examples/imperial/design.json.gz', 'data/examples/imperial/model.bin.gz', 'assets/licenses/manifold-LICENSE.txt']) assert.equal(taken(f), true, f);
});
test("the game's code asks for none of the files left out", () => {
  const out = /(user-examples\.js|(?:combat|craft|ground|manifest|names|models)\.json\b)/;
  for (const f of ['index.html', ...fs.readdirSync(path.join(root, 'js')).map(f => 'js/' + f)]) {
    const code = fs.readFileSync(path.join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '');
    const hit = code.match(out); assert.equal(hit && code.slice(Math.max(0, hit.index - 60), hit.index + 40), null, f);
  }
});
test('a file the game names that is missing stops the making of the site', () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-site-')), src = path.join(at, 'src'), put = (f, t) => { fs.mkdirSync(path.dirname(path.join(src, f)), {recursive: true}); fs.writeFileSync(path.join(src, f), t); };
  try {
    put('index.html', '<script src="js/a.js?v=1"></script><script>\nwindow.KS_FILES={"sizes":{"data/fleet.js":1}};\n</script>'); put('js/a.js', ''); put('.nojekyll', ''); put('docs/x.md', 'x'); put('data/fleet.js', '{"url":"data/examples/a/design.json.gz"}'); put('data/examples/a/design.json.gz', 'd'); put('data/examples/a/combat.json', '{}');
    const git = (...a) => execFileSync('git', a, {cwd: src, stdio: 'ignore'}); git('init', '-q'); git('add', '-A');
    assert.equal(build(src, path.join(at, 'one')).files, 5); assert.ok(!fs.existsSync(path.join(at, 'one/docs')) && !fs.existsSync(path.join(at, 'one/data/examples/a/combat.json')));
    assert.throws(() => build(src, path.join(at, 'one')), /not empty/);
    git('rm', '-q', '--cached', 'data/examples/a/design.json.gz'); assert.throws(() => build(src, path.join(at, 'two')), /design\.json\.gz/); assert.ok(!fs.existsSync(path.join(at, 'two')));
  } finally { fs.rmSync(at, {recursive: true, force: true}); }
});
