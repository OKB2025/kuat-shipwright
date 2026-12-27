// What a fortress guards on the ground (Ground.SITES), as the ground battle draws it from near by: designs of solids alone, data/ground-sites/<key>.json.gz, listed with their SHA-256 in js/app.js (GS_SITE_MODELS).
//   node scripts/build-ground-sites.cjs gun <reference.js>       the orbital gun: the 960 TT single ball ion cannon of the armament list (asset capital_ball960_single_ion, scripts/build-ball-single-ion.cjs; the user's R24 turret sheet) at 3.5 times its size, raised by 60°, in its pit
//   node scripts/build-ground-sites.cjs shield <design.json>     the planetary shield generator: the outer solids of the ground shield gate station (made for this game, 2026-12-27); its rooms and devices are not seen and left out
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), zlib = require('node:zlib'), crypto = require('node:crypto'), ROOT = path.resolve(__dirname, '..');
const [, , what, from] = process.argv, SCALE = 3.5, RAISED = Math.PI / 3, r5 = v => Math.round(v * 1e5) / 1e5;
const x = vm.createContext({console, structuredClone, performance});for (const f of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), x, {filename: f});const C = vm.runInContext('Core', x);
const plain = v => JSON.parse(JSON.stringify(v));
// A solid of points and faces (m; x forward, y up, z right) as a part.
const mesh = (label, V, F, paint) => { const lo = [0, 1, 2].map(k => Math.min(...V.map(p => p[k]))), hi = [0, 1, 2].map(k => Math.max(...V.map(p => p[k]))), c = lo.map((v, k) => (v + hi[k]) / 2), d = lo.map((v, k) => Math.max(.02, hi[k] - v));
 return {k: 'struct', label, paint, c: c.map(r5), s: [r5(d[0]), r5(d[2]), r5(d[1])], taper: 0, form: 'mesh', yaw: 0, offsetX: 0, offsetZ: 0, skin: 'plain', mesh: {v: V.map(p => p.map((v, k) => r5((v - c[k]) / d[k]))), f: F}}; };
const lathe = (rings, n = 40) => { const V = [], F = [];rings.forEach(([y, r]) => { for (let i = 0; i < n; i++) { const a = (i + .5) / n * 2 * Math.PI;V.push([r * Math.cos(a), y, r * Math.sin(a)]); } });
 for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = k * n + i, b = k * n + j, c = a + n, d = b + n;F.push([a, c, d], [a, d, b]); }const o = (rings.length - 1) * n;F.push([...Array(n).keys()], [...Array(n).keys()].map(i => o + n - 1 - i));return [V, F]; };
const box = (c, l, h, w) => { const V = [];for (const a of [-1, 1]) for (const b of [-1, 1]) for (const e of [-1, 1]) V.push([c[0] + a * l / 2, c[1] + b * h / 2, c[2] + e * w / 2]);return [V, [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]]; };
let ship;
if (what === 'gun') {
 const y = vm.createContext({});vm.runInContext(fs.readFileSync(from, 'utf8') + ';this.A=YardReferenceData.assets.capital_ball960_single_ion;', y);const A = y.A, b = Buffer.from(A.data, 'base64'), P = [], U = [], I = [], o = A.elevationPivot, floor = 40;
 for (let i = 0; i < A.n; i++) { const p = [0, 1, 2].map(k => (A.c[k] + b.readInt16LE(i * 6 + k * 2) / 65532 * A.size[k] - o[k]) * SCALE), c = Math.cos(RAISED), s = Math.sin(RAISED);P.push([p[0] * c - p[1] * s, p[0] * s + p[1] * c + floor, p[2]]);U.push(b.readUInt16LE(A.n * 6 + i * 4)); }
 for (let i = 0; i < A.faces * 3; i++) I.push(A.indexBytes === 2 ? b.readUInt16LE(A.n * 10 + i * 2) : b.readUInt32LE(A.n * 10 + i * 4));
 // Its colours: the first number of a point's texture place is its place in the palette.
 const by = new Map(), n = A.palette.length;for (let i = 0; i < I.length; i += 3) { const k = Math.min(n - 1, U[I[i]] % 256 < n ? U[I[i]] % 256 : 0);if (!by.has(k)) by.set(k, []);by.get(k).push([I[i], I[i + 1], I[i + 2]]); }
 const parts = [mesh('砲座', ...lathe([[-40, 104], [0, 104], [13, 97], [16, 92], [16, 80], [10, 78]]), '#868d8f'), mesh('砲座の床', ...lathe([[9.5, 80], [11, 80]]), '#363d42')];
 for (const s of [1, -1]) parts.push(mesh('支え', ...(([V, F]) => [V.map(p => p[1] > 40 ? [p[0] * .55, p[1], p[2] - s * 4] : p), F])(box([0, 35, s * 76], 56, 54, 14)), '#6f7576'));
 for (let i = 0; i < 6; i++) { const a = (i + .5) * Math.PI / 3, c = Math.cos(a), s = Math.sin(a);parts.push(mesh('蓄電室', ...(([V, F]) => [V.map(p => [p[0] * c - p[2] * s, p[1], p[0] * s + p[2] * c]), F])(box([104, 8, 0], 22, 16, 26)), '#a4a9a8')); }
 for (const [k, T] of [...by].sort((p, q) => p[0] - q[0])) { const at = new Map(), V = [], F = T.map(t => t.map(i => { const key = P[i].map(v => v.toFixed(3)).join();if (!at.has(key)) { at.set(key, V.length);V.push(P[i]); }return at.get(key); })).filter(t => new Set(t).size === 3);parts.push(mesh('単装ボールイオン砲', V, F, A.palette[k])); }
 ship = {name: '軌道砲', parts};
} else if (what === 'shield') { const j = JSON.parse(fs.readFileSync(from, 'utf8'));const N = Math.max(0, ...j.parts.map(p => p.id)) + 1;
 // A dish (a form that designs have from the shield gate on) as a solid of points: a paraboloid of wall t, its axis the part's own.
 const dish = p => { const R = p.s[0] / 2, H = p.s[2], t = p.shellThick || 2, ax = p.surfaceNormal || [0, 1, 0], l = Math.hypot(...ax), n = ax.map(v => v / l), u0 = [n[1], -n[0], 0], ul = Math.hypot(...u0) || 1, u = Math.hypot(...u0) < 1e-6 ? [1, 0, 0] : u0.map(v => v / ul), w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], seg = 48, k = 8, V = [], F = [];
  const at = (r, y, i) => { const a = i / seg * 2 * Math.PI, c = r * Math.cos(a), s = r * Math.sin(a);return [0, 1, 2].map(q => p.c[q] + n[q] * (y - H / 2) + u[q] * c + w[q] * s); };
  for (const inner of [0, 1]) { const o = V.length;V.push(at(0, inner ? t : 0, 0));for (let e = 1; e <= k; e++) for (let i = 0; i < seg; i++) { const r = R * e / k * (inner ? 1 - t / R / 2 : 1);V.push(at(r, inner ? t + (H - t) * (e / k) ** 2 : H * (e / k) ** 2, i)); }
   for (let e = 0; e < k; e++) for (let i = 0; i < seg; i++) { const g = (i + 1) % seg, A = e ? o + 1 + (e - 1) * seg + i : o, B = e ? o + 1 + (e - 1) * seg + g : o, C1 = o + 1 + e * seg + g, D = o + 1 + e * seg + i;F.push(inner ? [A, D, C1] : [A, C1, D]);if (e) F.push(inner ? [A, C1, B] : [A, B, C1]); } }
  const m = 1 + k * seg;for (let i = 0; i < seg; i++) { const g = (i + 1) % seg, a = m - seg + i, b = m - seg + g;F.push([a, b, m + b], [a, m + b, m + a]); }return {id: p.id, ...mesh(p.label, V, F, p.paint)}; };
 ship = {...j, parts: j.parts.filter(p => p.k === 'struct').map(p => p.form === 'dish' ? dish(p) : p), nextId: N, fits: [], groups: [], hatches: [], zoneContents: {}}; }
else throw Error('gun or shield');
let out;if (what === 'gun') { const s = plain(C.serialize(C.newShip({...C.HULLS.block, L: 1, W: 1, H: 1}, ship.name, 'station')));delete s.hull;out = {...s, parts: ship.parts.map((p, i) => ({id: i + 1, ...p})), nextId: ship.parts.length + 1, lights: 'off'};out.hull = plain(C.serialize(C.newShip({...C.HULLS.block, L: 2, W: 2, H: 2}, ship.name, 'station'))).hull; } else out = ship;
const t = C.deserialize(plain(out)), gz = zlib.gzipSync(Buffer.from(JSON.stringify(plain(C.serialize(t)))), {level: 9}), key = what === 'gun' ? 'orbital_gun' : 'shield_generator', file = path.join(ROOT, 'data/ground-sites', key + '.json.gz');
fs.writeFileSync(file, gz);console.log(key, 'parts', t.parts.length, 'bytes', gz.length, 'sha256', crypto.createHash('sha256').update(gz).digest('hex'));
