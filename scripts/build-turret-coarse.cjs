'use strict';
// The third, coarse level of the gun models (user 2026-12-30「武装モデルの遠距離表示を簡略化」, docs/memory-2026-12-30.md).
// A gun a few pixels long was still drawn with the 200 to 1,150 faces of its distant-view model (lod in data/reference.js). Here each of its three parts that turn apart (the fixed base, the
// housing, the barrels) becomes a few convex bodies in the model's own colours, about a quarter of those faces. How far they stand from the full model is measured both ways, and the game draws them,
// as it does the distant-view model, only where that is less than half a pixel (errorM, metres at scale 1; js/gfx.js, turretFarMesh). errorM is never less than 8 % of the gun's greatest measure: the
// coarse model takes over at 6 pixels of gun or less, where its picture differs from the full model's about as little as the distant-view model's does where that one takes over (rms 11 and 9 of 255 grey
// levels over the 82 guns: docs/benchmarks/gun-levels-2026-12-30.json).
//
//   node scripts/build-turret-coarse.cjs --out FILE [--only ID,ID] [--jobs N]    makes them and writes the block to FILE
//   node scripts/build-turret-coarse.cjs --write [--jobs N]                      … and puts it into data/reference.js (then: node scripts/update-asset-manifest.cjs)
//   node scripts/build-turret-coarse.cjs --check                                 whether the block belongs to the models that are there now
//
// To be run again after a gun model with a distant view is added or changed (scripts/build-r24-turrets.py, build-ship-weapons.py, build-small-ship-weapons.py); tests/gun-levels-2026-12-30.cjs says when it was not.
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto'), {spawn} = require('child_process');
const ROOT = path.resolve(__dirname, '..'), FILE = path.join(ROOT, 'data/reference.js'), BEGIN = '// BEGIN COARSE TURRET MODELS', END = '// END COARSE TURRET MODELS';
const SHARE = .08/* how far a body may stand from the model, as a share of the gun's greatest measure */, UNIT = 32766/* a point: 16 bits, in halves of the model's box, twice as far as the box reaches */;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.sqrt(dot(a, a));
const WAYS = []; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) WAYS.push(mul([x, y, z], 1 / Math.hypot(x, y, z)));
// The sides from which a picture of it is compared: [the picture's right, its up].
const LOOKS = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [.577, .577, .577], [.577, .577, -.577], [.577, -.577, .577], [-.577, .577, .577]].map(d => { const a = cross(Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0], d), A = mul(a, 1 / len(a)); return [A, cross(d, A)]; });
const EYES = LOOKS.map(([A, B]) => cross(A, B));

// The convex hull of a few points: triangles of their numbers, wound outwards; null where they lie in one plane.
function hull(P) {
  const n = P.length; if (n < 4) return null; let a = 0, b = -1, c = -1, d = -1, m = 1e-6; for (let i = 1; i < n; i++) if (P[i][0] < P[a][0]) a = i;
  for (let i = 0; i < n; i++) { const l = len(sub(P[i], P[a])); if (l > m) { m = l; b = i; } } if (b < 0) return null; const S = m, u = sub(P[b], P[a]);
  m = S * 1e-4; for (let i = 0; i < n; i++) { const l = len(cross(u, sub(P[i], P[a]))) / S; if (l > m) { m = l; c = i; } } if (c < 0) return null; const w = cross(u, sub(P[c], P[a])), wl = len(w); let side = 1;
  m = S * 1e-4; for (let i = 0; i < n; i++) { const l = dot(w, sub(P[i], P[a])) / wl; if (Math.abs(l) > m) { m = Math.abs(l); d = i; side = Math.sign(l); } } if (d < 0) return null;
  const eps = S * 1e-7, plane = f => { const N = cross(sub(P[f[1]], P[f[0]]), sub(P[f[2]], P[f[0]])), l = len(N) || 1; return [N[0] / l, N[1] / l, N[2] / l, dot(N, P[f[0]]) / l]; };
  let F = (side > 0 ? [[a, c, b], [a, b, d], [b, c, d], [c, a, d]] : [[a, b, c], [b, a, d], [c, b, d], [a, c, d]]).map(f => ({f, p: plane(f)}));
  for (let i = 0; i < n; i++) {
    if (i === a || i === b || i === c || i === d) continue; const seen = new Set(F.filter(q => dot(q.p, P[i]) - q.p[3] > eps)); if (!seen.size) continue;
    const E = new Map(); for (const {f} of seen) for (let k = 0; k < 3; k++) { const x = f[k], y = f[(k + 1) % 3], r = y + '_' + x; if (E.has(r)) E.delete(r); else E.set(x + '_' + y, [x, y]); }
    F = F.filter(q => !seen.has(q)); for (const [x, y] of E.values()) { const f = [x, y, i]; F.push({f, p: plane(f)}); }
  }
  return F.map(q => q.f);
}
// How far p is from the triangle a b c.
function toTriangle(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return len(ap);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return len(bp); const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return len(sub(ap, mul(ab, d1 / (d1 - d3 || 1))));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return len(cp); const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return len(sub(ap, mul(ac, d2 / (d2 - d6 || 1))));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return len(sub(bp, mul(sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6) || 1)))); const k = 1 / (va + vb + vc || 1); return len(sub(ap, add(mul(ab, vb * k), mul(ac, vc * k))));
}
// Triangles laid out in cells, to be asked how far a point is from the nearest of them (Infinity: more than `most`).
function nearTo(T, cell) {
  const at = new Map(), key = (i, j, k) => (i + 4096) * 67108864 + (j + 4096) * 8192 + k + 4096;
  T.forEach((t, q) => { const a = [0, 1, 2].map(k => Math.floor(Math.min(t[0][k], t[1][k], t[2][k]) / cell)), b = [0, 1, 2].map(k => Math.floor(Math.max(t[0][k], t[1][k], t[2][k]) / cell)); for (let i = a[0]; i <= b[0]; i++) for (let j = a[1]; j <= b[1]; j++) for (let k = a[2]; k <= b[2]; k++) { const K = key(i, j, k), l = at.get(K); if (l) l.push(q); else at.set(K, [q]); } });
  return (p, most) => {
    let best = Infinity; const c = p.map(v => Math.floor(v / cell)), far = Math.ceil(most / cell) + 1;
    for (let r = 0; r <= far && (r - 1) * cell <= best; r++) for (let i = c[0] - r; i <= c[0] + r; i++) for (let j = c[1] - r; j <= c[1] + r; j++) for (let k = c[2] - r; k <= c[2] + r; k++) { if (Math.max(Math.abs(i - c[0]), Math.abs(j - c[1]), Math.abs(k - c[2])) !== r) continue; for (const q of at.get(key(i, j, k)) || []) { const t = T[q], d = toTriangle(p, t[0], t[1], t[2]); if (d < best) best = d; } }
    return best <= most ? best : Infinity;
  };
}
// Points over triangles, no farther than `step` apart along their sides.
function* sprinkle(T, step) {
  for (const [a, b, c] of T) { const n = Math.max(1, Math.ceil(Math.max(len(sub(a, b)), len(sub(b, c)), len(sub(c, a))) / step)); for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v; yield [a[0] * w + b[0] * u + c[0] * v, a[1] * w + b[1] * u + c[1] * v, a[2] * w + b[2] * u + c[2] * v]; } }
}
// A convex body: T its triangles, planes theirs, seen how large it is in the pictures (mean of LOOKS, m²).
function body(P, F) {
  let seen = 0; const T = F.map(f => f.map(i => P[i])), planes = T.map(([a, b, c]) => { const n = cross(sub(b, a), sub(c, a)), l = len(n) || 1; for (const d of EYES) seen += Math.abs(dot(n, d)) / 4 / EYES.length; return [n[0] / l, n[1] / l, n[2] / l, dot(n, a) / l]; });
  return {P, F, T, planes, seen};
}
// How far p stands outside of it: 0 within.
function outside(B, p) { if (B.planes.every(q => q[0] * p[0] + q[1] * p[1] + q[2] * p[2] - q[3] <= 1e-9)) return 0; let d = Infinity; for (const t of B.T) d = Math.min(d, toTriangle(p, t[0], t[1], t[2])); return d; }
const farthest = (V, B, stop = Infinity) => { let m = 0; for (const p of V) { m = Math.max(m, outside(B, p)); if (m > stop) break; } return m; };
// The corners of the points' hull. What is flat is given some thickness.
function corners(P) {
  let F = hull(P);
  if (!F) { const lo = [0, 1, 2].map(k => Math.min(...P.map(p => p[k]))), hi = [0, 1, 2].map(k => Math.max(...P.map(p => p[k]))), e = Math.max(1e-3, 5e-4 * len(sub(hi, lo))); P = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [0, 1, 2].map(k => i >> k & 1 ? hi[k] + e : lo[k] - e)); F = hull(P); }
  return [...new Set(F.flat())].map(i => P[i]);
}
// A body with few corners for these ones: no corner of theirs farther outside than E·.45, and as large in the pictures as what it stands for (cover).
function simple(V, cover, E) {
  const lim = E * .45; let S = [...new Set(WAYS.map(w => { let b = 0, m = -Infinity; V.forEach((v, i) => { const d = dot(v, w); if (d > m + 1e-9) { m = d; b = i; } }); return b; }))].map(i => V[i]), H = hull(S); if (!H) { S = V; H = hull(S); if (!H) return null; }
  let B = body(S, H); for (let g = 0; g < 20 && farthest(V, B, lim) > lim; g++) { let far = null, m = -1; for (const p of V) { const d = outside(B, p); if (d > m) { m = d; far = p; } } S = [...S, far]; H = hull(S); if (!H) break; B = body(S, H); }
  for (;;) {
    S = [...new Set(B.F.flat())].map(i => B.P[i]); if (S.length <= 4) break; let best = null, least = Infinity;
    for (let i = 0; i < S.length; i++) { const R = S.filter((_, j) => j !== i), h = hull(R); if (!h) continue; const b = body(R, h); if (b.seen < cover * .8 && b.seen < B.seen * .9) continue; const d = outside(b, S[i]); if (d < least) { least = d; best = b; } }
    if (!best || least > lim || farthest(V, best, lim) > lim) break; B = best;
  }
  // A slender one is made thicker or thinner, any other larger or smaller.
  const mid = mul(B.P.reduce(add, [0, 0, 0]), 1 / B.P.length); let axis = [1, 0, 0], long = 0; for (const p of B.P) for (const q of B.P) { const d = sub(p, q), l = len(d); if (l > long) { long = l; axis = mul(d, 1 / l); } }
  const wide = Math.max(...B.P.map(p => { const d = sub(p, mid); return 2 * len(sub(d, mul(axis, dot(d, axis)))); })), r = cover / Math.max(1e-9, B.seen), slender = long > 2.2 * wide, k = slender ? Math.max(.6, Math.min(1.7, r)) : Math.max(.85, Math.min(1.25, Math.sqrt(r)));
  const Q = B.P.map(p => { const d = sub(p, mid), a = mul(axis, dot(d, axis)); return slender ? add(mid, add(a, mul(sub(d, a), k))) : add(mid, mul(d, k)); }), h = hull(Q); if (h) B = body(Q, h); B.miss = farthest(V, B); return B;
}
// What triangles cover in the pictures, on one grid for the whole gun.
function grid(span, N) {
  const s = 2.2 * span / N; return {area: on => { let n = 0; for (const v of on) n += v; return n * s * s / LOOKS.length; }, draw(T) {
    const on = new Uint8Array(LOOKS.length * N * N); LOOKS.forEach(([A, B], l) => { for (const t of T) { const [a, b, c] = t.map(p => [dot(p, A) / s + N / 2, dot(p, B) / s + N / 2]), D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (!D) continue;
      const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(N - 1, Math.ceil(Math.max(a[0], b[0], c[0]))), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(N - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) { const x = i + .5, y = j + .5, u = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / D, v = ((c[0] - b[0]) * (y - b[1]) - (c[1] - b[1]) * (x - b[0])) / D, w = ((a[0] - c[0]) * (y - c[1]) - (a[1] - c[1]) * (x - c[0])) / D; if (u >= 0 && v >= 0 && w >= 0) on[(l * N + i) * N + j] = 1; } } }); return on; }};
}
// The pieces of one of a gun's levels in metres about the model's middle: what hangs together by its corners, by part (0 the base, 1 the housing, 2 what is raised) and colour.
function pieces(C, id, far) {
  const a = C.REFERENCE_ASSETS[id], l = far ? a.lod : a, d = far ? C.decodeReferenceLod(id) : C.decodeReference(id), s = a.size, cut = [(l.traverseIndexStart || 0) / 3, (l.elevationIndexStart || 0) / 3], out = [];
  const code = v => Math.round(d.uv[v * 2] * 65535), key = v => [0, 1, 2].map(k => Math.round(d.pos[v * 3 + k] * 65532)).join('_') + '|' + code(v), point = v => [0, 1, 2].map(k => d.pos[v * 3 + k] * s[k]);
  for (let part = 0; part < 3; part++) {
    const up = new Map(), find = k => { while (up.get(k) !== k) { up.set(k, up.get(up.get(k))); k = up.get(k); } return k; }, list = [];
    for (let t = part ? cut[part - 1] : 0, end = part < 2 ? cut[part] : l.faces; t < end; t++) { const v = [0, 1, 2].map(k => d.idx[t * 3 + k]), q = v.map(key); for (const k of q) if (!up.has(k)) up.set(k, k); up.set(find(q[1]), find(q[0])); up.set(find(q[2]), find(q[0])); list.push([v, q[0]]); }
    const by = new Map(); for (const [v, k] of list) { const r = find(k), c = by.get(r) || {part, code: code(v[0]), T: []}; by.set(r, c); c.T.push(v.map(point)); } out.push(...by.values());
  }
  return out;
}
const tone = (a, code) => { const h = code ? a.palette[code - 1] : '#c8ccd0'; return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); };

// The triangles on either side of a plane across the axis k at v, those it goes through cut there.
function sides(T, k, v) {
  return [1, -1].map(sg => T.flatMap(t => { const Q = []; t.forEach((p, i) => { const q = t[(i + 1) % 3], a = (v - p[k]) * sg, b = (v - q[k]) * sg; if (a >= 0) Q.push(p); if (a * b < 0) Q.push(add(p, mul(sub(q, p), a / (a - b)))); }); return Q.slice(2).map((q, i) => [Q[0], Q[i + 1], q]); }));
}
// → {errorM, bodies: [{part, code, P, F}]}
const FAR = .25/* of the gun's greatest measure: one whose bodies stand farther off than this is made again with its hollow pieces in two (parted) */;
function coarse(C, id, share = SHARE, parted = false) {
  const a = C.REFERENCE_ASSETS[id], span = Math.max(...a.size), E = span * share, full = pieces(C, id, false), near = [0, 1, 2].map(part => nearTo(full.filter(c => c.part === part).flatMap(c => c.T), Math.max(span / 24, E * .5))), G = grid(span, 60), out = [];
  const bulge = (B, part) => { if (B.bulge === undefined) { B.bulge = 0; for (const p of sprinkle(B.T, E * .6)) { B.bulge = Math.max(B.bulge, near[part](p, E * 1.02)); if (B.bulge > E) break; } } return B.bulge; };
  const apart = (p, q) => len(sub(tone(a, p), tone(a, q))) > 75, most = m => [...m].sort((p, q) => q[1] - p[1])[0][0], measure = c => { c.B = simple(c.V, c.cover, E); c.size = c.B ? c.B.T.length : 99; return c; };
  const piece = (c, i) => { const P = c.T.flat(), on = G.draw(c.T), cover = G.area(on); return measure({id: String(i), part: c.part, T: c.T, V: corners(P), on, cover, colours: new Map([[c.code, cover]]), lo: [0, 1, 2].map(k => Math.min(...P.map(p => p[k]))), hi: [0, 1, 2].map(k => Math.max(...P.map(p => p[k])))}); }; let all = pieces(C, id, true).map(piece);
  // 2026-12-30 A wide rim with a narrow well below it: one convex body round both stands far outside of the well. It is cut across where the two halves fit best, and each half once more if need be.
  if (parted) for (let g = 0; g < 2; g++) all = all.flatMap(c => {
    if (!c.B || bulge(c.B, c.part) <= E) return [c]; let best = null, least = Infinity;
    for (let k = 0; k < 3; k++) for (let n = 1; n < 12; n++) { const v = c.lo[k] + (c.hi[k] - c.lo[k]) * n / 12, two = sides(c.T, k, v); if (two.some(T => T.length < 4)) continue;
      const B = two.map(T => { const V = corners(T.flat()), F = hull(V); return F && body(V, F); }); if (B.some(b => !b)) continue; const m = Math.max(...B.map(b => { let q = 0; for (const p of sprinkle(b.T, E)) q = Math.max(q, near[c.part](p, 9 * E)); return q; })); if (m < least - 1e-6) { least = m; best = two; } }
    return best ? best.map((T, i) => piece({part: c.part, code: [...c.colours][0][0], T}, c.id + 'ab'[i])) : [c];
  });
  // Two become one where few faces are lost by it: they touch or nearly do, their colours are alike or one shows little beside the other, and the hull round both is hardly larger in the picture than they are.
  const join = (p, q) => {
    const m = {id: p.id + '.' + q.id, part: p.part, colours: new Map(p.colours), lo: p.lo.map((v, k) => Math.min(v, q.lo[k])), hi: p.hi.map((v, k) => Math.max(v, q.hi[k]))}; for (const [k, v] of q.colours) m.colours.set(k, (m.colours.get(k) || 0) + v);
    const own = most(m.colours); let other = 0, sum = 0; for (const [k, v] of m.colours) { sum += v; if (apart(k, own)) other += v; } if (other > .12 * sum) return null;
    m.V = corners([...p.V, ...q.V]); m.on = p.on.slice(); for (let i = 0; i < m.on.length; i++) m.on[i] |= q.on[i]; m.cover = G.area(m.on); const F = hull(m.V); return F && body(m.V, F).seen <= 1.25 * m.cover ? measure(m) : null;
  };
  for (let part = 0; part < 3; part++) {
    let list = all.filter(c => c.part === part); const seen = new Map();
    for (;;) {
      const rows = []; for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const p = list[i], q = list[j]; if (Math.hypot(...[0, 1, 2].map(k => Math.max(0, p.lo[k] - q.hi[k], q.lo[k] - p.hi[k]))) > E) continue; const k = p.id + '|' + q.id; let m = seen.get(k); if (m === undefined) seen.set(k, m = join(p, q));
        if (!m?.B || m.bad || m.B.miss > E) continue; const gain = p.size + q.size - m.size - m.B.miss / E; if (gain > 0) rows.push([gain, p, q, m]); }
      rows.sort((x, y) => y[0] - x[0]); const hit = rows.find(r => { r[3].bad = bulge(r[3].B, part) > E; return !r[3].bad; }); if (!hit) break; list = list.filter(c => c !== hit[1] && c !== hit[2]); list.push(hit[3]);
    }
    list = list.filter(c => c.B && !list.some(o => o !== c && o.B && o.cover > c.cover && c.B.P.every(p => outside(o.B, p) <= 1e-6)))/* what lies within another is not seen */;
    for (const c of list) { const used = [...new Set(c.B.F.flat())]; out.push({part, code: most(c.colours), P: used.map(i => c.B.P[i]), F: c.B.F.map(f => f.map(i => used.indexOf(i)))}); }
  }
  // As they will be stored, so that the measure is of what is drawn.
  for (const b of out) b.P = b.P.map(p => p.map((v, k) => Math.round(v / a.size[k] * UNIT) / UNIT * a.size[k]));
  const errorM = Math.ceil(Math.max(E, a.lod.errorM/* never before the distant view */, stray(full, out, E * .5)) * 1e4) / 1e4;if (errorM >= FAR * span && !parted) { const q = coarse(C, id, share, true); if (q.errorM < errorM) return q; }
  return {errorM, bodies: out};
}
// How far the bodies and the full model stand apart: the greater of what any place on the one is from the other, each of the three parts by itself, for they turn apart (as one whole and at rest, a barrel's
// root within the housing counted for nothing: 23 of the 82 guns stood up to 1.8 times as far off as was stated). What lies within another body of its part is not seen. full: pieces(…); a part without a body: all of it.
function stray(full, bodies, step) {
  return Math.max(...[0, 1, 2].map(part => {
    const T = full.filter(c => c.part === part).flatMap(c => c.T), B = bodies.filter(b => b.part === part).map(b => body(b.P, b.F)); if (!T.length) return 0;
    const P = T.flat(), span = Math.max(...[0, 1, 2].map(k => P.reduce((m, p) => Math.max(m, p[k]), -Infinity) - P.reduce((m, p) => Math.min(m, p[k]), Infinity))), near = nearTo(T, span / 24); if (!B.length) return span; let m = 0;
    for (const p of sprinkle(T, step)) { let d = Infinity; for (const b of B) { d = Math.min(d, outside(b, p)); if (d <= m) break; } m = Math.max(m, d); }
    B.forEach((b, i) => { for (const p of sprinkle(b.T, step)) if (!B.some((o, j) => j !== i && o.planes.every(q => dot(q, p) - q[3] < -1e-6))) m = Math.max(m, near(p, 2 * span)); }); return m;
  }));
}

function pack(a, {errorM, bodies}) {
  const bytes = []; for (const b of bodies) { bytes.push(b.part, b.code, b.P.length, b.F.length); for (const p of b.P) p.forEach((v, k) => { const n = Math.round(v / a.size[k] * UNIT) & 65535; bytes.push(n & 255, n >> 8); }); for (const f of b.F) bytes.push(...f); }
  return {of: print(a), errorM, faces: bodies.reduce((n, b) => n + b.F.length, 0), data: Buffer.from(bytes).toString('base64')};
}
// Of which full model it was made.
const short = text => crypto.createHash('sha256').update(text).digest('hex').slice(0, 16), print = a => short(JSON.stringify([a.size, a.palette || null, a.data]));
// data/reference.js without the coarse models. Its print stands in the block: the figures kept on a device are known by it (js/engine.js, derivedModel), so that these models, which are for drawing alone, make none of them anew.
function models(root = ROOT) { const src = fs.readFileSync(path.join(root, 'data/reference.js'), 'utf8'), i = src.indexOf(BEGIN), j = src.indexOf(END); return i < 0 ? src.replace(/\n+$/, '\n') : src.slice(0, i).replace(/\n+$/, '\n') + src.slice(j + END.length).replace(/^\n+/, ''); }

function load(root = ROOT) { const c = vm.createContext({console, performance}); for (const f of ['data/reference.js', 'data/imperial2.js', 'js/core.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), c, {filename: f}); return vm.runInContext('({C: Core, D: YardReferenceData})', c); }
const guns = C => Object.keys(C.REFERENCE_ASSETS).filter(k => C.REFERENCE_ASSETS[k].lod && C.REFERENCE_ASSETS[k].paletteCodes).sort();
module.exports = {coarse, stray, pieces, pack, print, models, guns, load, hull, body, UNIT, SHARE};

if (require.main === module) (async () => {
  const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1] || ''; }, has = n => process.argv.includes(n), {C, D} = load(), all = guns(C);
  if (has('--check')) { const old = all.filter(k => D.coarse?.[k]?.of !== print(C.REFERENCE_ASSETS[k])), over = Object.keys(D.coarse || {}).filter(k => !all.includes(k)); if (D.models !== short(models())) old.push('the print of the models above'); if (old.length || over.length) { console.error('run scripts/build-turret-coarse.cjs --write: ' + [...old, ...over].join(', ')); process.exit(1); } console.log(all.length + ' coarse gun models belong to the models that are there'); return; }
  const list = arg('--only') ? arg('--only').split(',') : all, jobs = Math.max(1, +(arg('--jobs') || 1)), rows = {};
  if (has('--part')) { for (const id of list) process.stdout.write(JSON.stringify([id, pack(C.REFERENCE_ASSETS[id], coarse(C, id))]) + '\n'); return; }
  if (!arg('--out') && !has('--write')) { console.error('--out FILE, --write or --check'); process.exit(1); }
  const queue = list.slice(); await Promise.all(Array.from({length: jobs}, async () => { while (queue.length) { const some = queue.splice(0, 3); await new Promise((ok, no) => { const p = spawn(process.execPath, [__filename, '--part', '--only', some.join(',')], {stdio: ['ignore', 'pipe', 'inherit']}); let s = ''; p.stdout.on('data', x => { s += x; }); p.on('close', n => { if (n) return no(new Error(some + ': ' + n)); for (const l of s.trim().split('\n')) { const [id, r] = JSON.parse(l); rows[id] = r; const a = C.REFERENCE_ASSETS[id]; console.log(id.padEnd(28), 'faces', a.faces, a.lod.faces, r.faces, '  apart (m)', a.lod.errorM, r.errorM, '= ' + (100 * r.errorM / Math.max(...a.size)).toFixed(1) + ' %'); } ok(); }); }); } }));
  const line = 'YardReferenceData.coarse=' + JSON.stringify(Object.fromEntries(Object.keys(rows).sort().map(k => [k, rows[k]]))) + ';'; if (arg('--out')) fs.writeFileSync(arg('--out'), line + '\n');
  if (has('--write')) { if (list !== all) throw new Error('--write makes all of them'); const rest = models(); fs.writeFileSync(FILE, rest + '\n' + BEGIN + '\n// Generated by scripts/build-turret-coarse.cjs from the full models above; do not edit by hand. models: the print of this file without this block.\nYardReferenceData.models=' + JSON.stringify(short(rest)) + ';\n' + line + '\n' + END + '\n'); }
  const sum = f => list.reduce((n, k) => n + f(k), 0); console.log(list.length, 'guns, faces: near', sum(k => C.REFERENCE_ASSETS[k].faces), 'far', sum(k => C.REFERENCE_ASSETS[k].lod.faces), 'coarse', sum(k => rows[k].faces), ' block', line.length, 'bytes');
})().catch(e => { console.error(e); process.exit(1); });
