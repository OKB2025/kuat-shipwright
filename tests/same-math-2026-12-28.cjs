// 2026-12-28 (user「作り始める」, docs/same-result-everywhere-2026-12-28.md): the functions whose last digits the language leaves to each browser are js/core.js's own, so that one battle comes out the same in every browser.
// The bits below were the same in V8 (Chrome), JavaScriptCore (Safari's family) and SpiderMonkey (Firefox).
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), crypto = require('node:crypto');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..')), read = f => fs.readFileSync(path.join(root, f), 'utf8'), core = read('js/core.js');
const text = core.slice(core.indexOf('const Math=(()=>{'), core.indexOf('\nreturn out;})();') + 17), own = new Function(text + '\nreturn Math;')();
const NAMES = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh', 'exp', 'expm1', 'log', 'log1p', 'log2', 'log10', 'pow', 'cbrt', 'hypot'];
const f64 = new Float64Array(1), u8 = new Uint8Array(f64.buffer);
// the bits of what a function gives for a fixed row of numbers
function bits(f, two) { let a = 7;const rnd = () => { a = (a + 0x6D2B79F5) | 0;let t = global.Math.imul(a ^ a >>> 15, 1 | a);t = t + global.Math.imul(t ^ t >>> 7, 61 | t) ^ t;return ((t ^ t >>> 14) >>> 0) / 4294967296; }, h = crypto.createHash('sha256');
 for (let i = 0; i < 20000; i++) { const size = [.01, .1, 1, 10, 100][i % 5], x = (rnd() - (i % 2 ? .5 : 0)) * size, y = (rnd() - .5) * 8;f64[0] = two ? f(x, y) : f(x);if (f64[0] !== f64[0]) f64[0] = 0;h.update(u8); }return h.digest('hex').slice(0, 16); }
const WANT = {sin: '19408f097caf4e47', cos: 'dd410368e4dbb25c', tan: '1c484e6c9fba0faf', asin: '000a229b1020351b', acos: '2433f395c914d913', atan: '7654eb07777c9daa', atan2: 'dc13bb4a2091aac8', sinh: '32ebb5b2373cced6', cosh: '4300529613edf67e', tanh: '2ca3cd70de8327fc', asinh: 'e6a495d752a6b508', acosh: '50e8c98ff6a70097', atanh: '8bc3d34283467567', exp: 'cbef262a6f5760ba', expm1: '9a7ef08400b06a04', log: 'ec061cc4d1de9898', log1p: '62fa099cdeae2437', log2: 'b1a05c65b08c1096', log10: 'f5807ab3036fcfa0', pow: '5d072e9e9bf6c2f9', cbrt: 'dc12207dbd7c3eb4', hypot: '31565420fd8c182c'};
test('every function gives the bits it was entered with', () => { const got = Object.fromEntries(NAMES.map(k => [k, bits(own[k], ['atan2', 'pow', 'hypot'].includes(k))]));if (process.env.KS_SAME_MATH_SHOW) console.log(JSON.stringify(got));assert.deepEqual(got, WANT); });
test('they are right: within two units of the last digit of the machine\'s own, and the ends are what the language asks', () => {
 for (const k of NAMES) for (let i = 0; i < 4000; i++) { const x = (i - 2000) / 137, y = (i % 89 - 44) / 11, two = ['atan2', 'pow', 'hypot'].includes(k), a = Math[k](x, ...(two ? [y] : [])), b = own[k](x, ...(two ? [y] : []));assert.ok(Object.is(a, b) || Math.abs(a - b) <= 4.5e-16 * Math.max(Math.abs(a), 1e-300), `${k}(${x}, ${y}) ${b} for ${a}`); }
 for (const x of [0, -0, 1, -1, .5, 2, Infinity, -Infinity, NaN, 5e-324, 1e-310, 1.7976931348623157e308, 1e22, -823550]) for (const k of NAMES) { if (['atan2', 'pow', 'hypot'].includes(k)) for (const y of [0, -0, 1, -1, .5, 2, 3, -3, Infinity, -Infinity, NaN]) same(k, x, y);else same(k, x); }
 function same(k, ...q) { const a = Math[k](...q), b = own[k](...q);assert.ok(Object.is(a, b) || Math.abs(a - b) <= 4.5e-16 * Math.abs(a), `${k}(${q}) ${b} for ${a}`); }
 assert.equal(own.hypot(), 0);assert.equal(own.hypot(3, 4), 5);assert.equal(own.hypot(1, 2, 2), 3);assert.equal(own.hypot(1, 1, 1, 1), 2);assert.equal(own.hypot(NaN, 1, Infinity, 2), Infinity);
});
test('Core, Rts, Ground, Galaxy and what is read after them use it; the rest of Math is the browser\'s, also when it is changed later', () => {
 const cx = vm.createContext({console, performance});vm.runInContext('var native=Math;Math.sin=()=>{throw Error("the browser\'s sin")};', cx);for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js']) vm.runInContext(read(f), cx, {filename: f});
 assert.ok(vm.runInContext('Math!==native&&Math.sin(1)===' + own.sin(1), cx));assert.ok(!/const \{[^}]*\bMath\b[^}]*\}\s*=\s*globalThis/.test(core), 'none takes the browser\'s Math from globalThis');
 vm.runInContext('native.random=()=>.25', cx);assert.equal(vm.runInContext('Math.random()', cx), .25);assert.equal(vm.runInContext('Math.floor(1.5)+Math.max(2,3)', cx), 4);
});
// x ** y is the browser's own, and Safari and Chrome differ in it (a square is a square in both)
test('no power but the square is written with ** in js/core.js and js/gfx.js', () => { for (const f of ['js/core.js', 'js/gfx.js']) { const l = [...read(f).matchAll(/[^/*\n]{0,40}(?<![/*])\*\*(?![*/=])(?!\s*2(?![\d.]))[^\n]{0,30}/g)].map(m => m[0]).filter(s => !/^\s*\/?\*\*/.test(s));assert.deepEqual(l, [], `${f}: write Math.pow(x, y)`);assert.doesNotMatch(read(f), /[\w)\]]\s*\*\*=/, `${f}: nor x **= y`); } });
