/* ============================================================
   gfx.js — small WebGL1 renderer for the smooth-hull shipyard.
   Lofted hull mesh with crease-aware normals, solid compartment
   meshes, tiling procedural panel textures, fittings with auto
   pedestals, decal hatches, section clipping, glow, lines.
   ============================================================ */
const Gfx = (() => {
'use strict';
const C = Core;
// 2026-12-17 (user「データだけ残ってるものも消して」「記録ごと消して」): a removed STL model has no record; a saved part that named one is drawn as if it had no model.
const meshAsset=id=>C.REFERENCE_ASSETS[id];
const THRUSTER_TINT=[96,196,236],THRUSTER_ALPHA=.38;
const isStructuralPart = p => typeof C.isStructuralPart === 'function' ? C.isStructuralPart(p) : p?.k === 'struct';

// ---------- matrices (column-major) ----------
const M4 = {
  persp(fovy, asp, n, f) {
    const t = 1 / Math.tan(fovy / 2), nf = 1 / (n - f);
    return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) * nf, -1, 0, 0, 2 * f * n * nf, 0]);
  },
  ortho(height,asp,n,f){const w=height*asp;return new Float32Array([2/w,0,0,0,0,2/height,0,0,0,0,-2/(f-n),0,0,0,-(f+n)/(f-n),1]);},
  lookAt(e, c, u) {
    let z0 = e[0] - c[0], z1 = e[1] - c[1], z2 = e[2] - c[2];
    let l = 1 / Math.hypot(z0, z1, z2); z0 *= l; z1 *= l; z2 *= l;
    let x0 = u[1] * z2 - u[2] * z1, x1 = u[2] * z0 - u[0] * z2, x2 = u[0] * z1 - u[1] * z0;
    l = Math.hypot(x0, x1, x2); if (l) { l = 1 / l; x0 *= l; x1 *= l; x2 *= l; }
    const y0 = z1 * x2 - z2 * x1, y1 = z2 * x0 - z0 * x2, y2 = z0 * x1 - z1 * x0;
    return new Float32Array([x0, y0, z0, 0, x1, y1, z1, 0, x2, y2, z2, 0,
      -(x0 * e[0] + x1 * e[1] + x2 * e[2]), -(y0 * e[0] + y1 * e[1] + y2 * e[2]), -(z0 * e[0] + z1 * e[1] + z2 * e[2]), 1]);
  },
  mul(a, b) {
    const o = new Float32Array(16);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      let s = 0; for (let k = 0; k < 4; k++) s += a[i + k * 4] * b[k + j * 4]; o[i + j * 4] = s;
    }
    return o;
  },
  inv(m) {
    const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
    const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return null; det = 1 / det;
    return new Float32Array([
      (a11 * b11 - a12 * b10 + a13 * b09) * det, (a02 * b10 - a01 * b11 - a03 * b09) * det, (a31 * b05 - a32 * b04 + a33 * b03) * det, (a22 * b04 - a21 * b05 - a23 * b03) * det,
      (a12 * b08 - a10 * b11 - a13 * b07) * det, (a00 * b11 - a02 * b08 + a03 * b07) * det, (a32 * b02 - a30 * b05 - a33 * b01) * det, (a20 * b05 - a22 * b02 + a23 * b01) * det,
      (a10 * b10 - a11 * b08 + a13 * b06) * det, (a01 * b08 - a00 * b10 - a03 * b06) * det, (a30 * b04 - a31 * b02 + a33 * b00) * det, (a21 * b02 - a20 * b04 - a23 * b00) * det,
      (a11 * b07 - a10 * b09 - a12 * b06) * det, (a00 * b09 - a01 * b07 + a02 * b06) * det, (a31 * b01 - a30 * b03 - a32 * b00) * det, (a20 * b03 - a21 * b01 + a22 * b00) * det]);
  },
  xf(m, v) {
    const x = v[0], y = v[1], z = v[2], w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w];
  },
};

// ---------- geometry buffer ----------
class Geo {
  constructor(cap) { this.cap = 0; this.icap = 0; this.n = 0; this.ni = 0; this.grow(cap || 4096, (cap || 4096) * 2); }
  grow(cap, icap) {
    if (cap > this.cap) {
      const p = new Float32Array(cap * 3), no = new Int8Array(cap * 3), uv = new Float32Array(cap * 2), c = new Uint8Array(cap * 4);
      if (this.cap) { p.set(this.pos.subarray(0, this.n * 3)); no.set(this.nor.subarray(0, this.n * 3)); uv.set(this.uv.subarray(0, this.n * 2)); c.set(this.col.subarray(0, this.n * 4)); }
      this.pos = p; this.nor = no; this.uv = uv; this.col = c; this.cap = cap;
    }
    if (icap > this.icap) {
      const ix = new Uint32Array(icap);
      if (this.icap) ix.set(this.idx.subarray(0, this.ni));
      this.idx = ix; this.icap = icap;
    }
  }
  room(v, ni) {
    const need = ni == null ? v * 2 : ni;
    if (this.n + v > this.cap || this.ni + need > this.icap) this.grow(Math.max(this.cap * 2, this.n + v + 1024), Math.max(this.icap * 2, this.ni + need + 2048));
  }
  v(x, y, z, nx, ny, nz, u, w, col, a) {
    const k = this.n++;
    this.pos[k * 3] = x; this.pos[k * 3 + 1] = y; this.pos[k * 3 + 2] = z;
    this.nor[k * 3] = nx * 127; this.nor[k * 3 + 1] = ny * 127; this.nor[k * 3 + 2] = nz * 127;
    this.uv[k * 2] = u; this.uv[k * 2 + 1] = w;
    this.col[k * 4] = col[0]; this.col[k * 4 + 1] = col[1]; this.col[k * 4 + 2] = col[2]; this.col[k * 4 + 3] = a == null ? 255 : a;
    return k;
  }
  tri(a, b, c) { this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c; }
}

// ---------- procedural tiling textures ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const sh = (v) => { const c = Math.round(Math.max(0, Math.min(255, v))); return `rgb(${c},${c},${c})`; };
function pair(W, H) {
  const a = document.createElement('canvas'), e = document.createElement('canvas');
  a.width = e.width = W; a.height = e.height = H || W;
  const g = a.getContext('2d'), ge = e.getContext('2d'); ge.fillStyle = '#000'; ge.fillRect(0, 0, W, H || W);
  return {a, e, g, ge};
}
function plates(g, R, S, cells, base, spread, depth) {
  const cell = S / cells;
  const plate = (x, y, w, h, d) => {
    if (d > 0 && w > 10 && h > 10 && R() < 0.6) {
      if (R() < 0.5) { const s = Math.round(w * (0.3 + R() * 0.4)); plate(x, y, s, h, d - 1); plate(x + s, y, w - s, h, d - 1); }
      else { const s = Math.round(h * (0.3 + R() * 0.4)); plate(x, y, w, s, d - 1); plate(x, y + s, w, h - s, d - 1); }
      return;
    }
    const v = base + (R() - 0.5) * spread;
    g.fillStyle = sh(v); g.fillRect(x, y, w, h);
    g.fillStyle = sh(v - 42); g.fillRect(x, y, w, 1); g.fillRect(x, y, 1, h);
    g.fillStyle = sh(v + 12); g.fillRect(x + 1, y + h - 1, w - 1, 1);
  };
  for (let i = 0; i < cells; i++) for (let j = 0; j < cells; j++) plate(i * cell, j * cell, cell, cell, depth);
}
// One seamless material atlas, built at renderer startup rather than while a
// design is edited. Shared, jittered cuts allow plates to join across a cell;
// the suppressed internal edges produce L-shaped and stepped interlocks.
function armorTexture() {
  const S=1024,N=24,R=rng(145141137),a=document.createElement('canvas');a.width=a.height=S;const g=a.getContext('2d'),owner=new Int16Array(N*N).fill(-1),groups=[],axis=()=>Array.from({length:N+1},(_,i)=>i===0?0:i===N?S:(i+(R()-.5)*.48)*S/N),X=axis(),Y=axis(),wrap=x=>(x+N)%N,at=(x,y)=>wrap(y)*N+wrap(x);
  const candidates=Array.from({length:N*N},(_,i)=>i);for(let i=candidates.length-1;i>0;i--){const j=Math.floor(R()*(i+1));[candidates[i],candidates[j]]=[candidates[j],candidates[i]];}
  const place=(x,y,w,h,notch)=>{const cells=[];for(let j=0;j<h;j++)for(let i=0;i<w;i++){if(notch&&i===w-1&&j===h-1)continue;if(owner[at(x+i,y+j)]>=0)return false;cells.push([wrap(x+i),wrap(y+j)]);}const id=groups.length;for(const [i,j]of cells)owner[at(i,j)]=id;groups.push({cells,tone:199+R()*18,step:R()>.58});return true;};
  for(const id of candidates){const x=id%N,y=Math.floor(id/N);if(owner[id]>=0)continue;for(let attempt=0;attempt<8;attempt++){const w=2+Math.floor(R()*4),h=1+Math.floor(R()*4);if(place(x,y,w,h,w>2&&h>1&&R()<.48))break;}}
  // Small gaps become short neighboring plates, never a second fine grid.
  for(const id of candidates)if(owner[id]<0){const x=id%N,y=Math.floor(id/N);if(!place(x,y,2,1,false)&&!place(x,y,1,2,false))place(x,y,1,1,false);}
  for(const q of groups){g.fillStyle=sh(q.tone);for(const [x,y]of q.cells)g.fillRect(X[x]-.2,Y[y]-.2,X[x+1]-X[x]+.4,Y[y+1]-Y[y]+.4);}
  // Hairline joints retain grey material rather than baking black cavities.
  // A few wider bright/dark pairs suggest overlapping armor lips.
  const edge=(a,b,q)=>{g.lineCap='butt';g.strokeStyle=sh(q.tone-35);g.lineWidth=q.step?1.6:1.05;g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke();if(q.step){g.strokeStyle=sh(Math.min(231,q.tone+13));g.lineWidth=1.25;g.beginPath();g.moveTo(a[0]+1.45,a[1]+1.45);g.lineTo(b[0]+1.45,b[1]+1.45);g.stroke();}};
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const id=owner[at(x,y)],q=groups[id];if(id!==owner[at(x-1,y)]){edge([X[x],Y[y]],[X[x],Y[y+1]],q);if(x===0)edge([S,Y[y]],[S,Y[y+1]],q);}if(id!==owner[at(x,y-1)]){edge([X[x],Y[y]],[X[x+1],Y[y]],q);if(y===0)edge([X[x],S],[X[x+1],S],q);}}
  for(const q of groups){if(q.cells.length<3||R()>.22)continue;const [i,j]=q.cells[Math.floor(R()*q.cells.length)],x=X[i]+(X[i+1]-X[i])*.23,y=Y[j]+(Y[j+1]-Y[j])*.24,w=8+R()*14,h=6+R()*11;g.fillStyle=sh(q.tone-5);g.fillRect(x,y,w,h);g.strokeStyle=sh(q.tone-25);g.lineWidth=.8;g.strokeRect(x,y,w,h);g.fillStyle=sh(q.tone+9);g.fillRect(x+.8,y+h-1,w-.8,.8);if(R()>.55){g.fillStyle=sh(q.tone-22);g.fillRect(x+w*.62,y+h*.3,1.2,h*.4);}}
  return {a,e:pair(2,2).e};
}
// One small deterministic, mipmapped atlas shared by all machinery bays.
// Grilles, conduits and cabinets are paint detail; no downloaded assets or
// per-device textures are required. Neutral greys retain the host paint hue.
function machineryTexture(){
 const S=256,p=pair(S),g=p.g,R=rng(73109);g.fillStyle=sh(175);g.fillRect(0,0,S,S);
 for(let row=0;row<4;row++)for(let col=0;col<8;col++){
  const x=col*32+3,y=row*64+5,w=22+R()*5,h=35+R()*17,tone=185+R()*35;
  g.fillStyle=sh(105);g.fillRect(x+2,y+3,w,h);g.fillStyle=sh(tone);g.fillRect(x,y,w,h);
  g.fillStyle=sh(tone+12);g.fillRect(x,y,w,1);g.fillStyle=sh(110);g.fillRect(x+w-2,y+2,2,h-2);
  if(R()<.65){g.fillStyle=sh(123);for(let k=5;k<h-4;k+=5)g.fillRect(x+4,y+k,w-8,2);}
  else {g.fillStyle=sh(151);g.fillRect(x+4,y+6,w-8,h*.4);g.fillStyle=sh(223);g.fillRect(x+5,y+h-7,4,2);}
  g.fillStyle=sh(125);g.fillRect(col*32,row*64+59,32,3);g.fillStyle=sh(206);g.fillRect(col*32,row*64+58,32,1);
 }
 return {a:p.a,e:pair(2,2).e};
}
function makeTextures() {
  const T = {}, R = rng(1977);
  T.armor=armorTexture();
  T.surface=machineryTexture();
  { // hull: 512 px = 96 m
    const S = 512, {a, e, g, ge} = pair(S);
    plates(g, R, S, 8, 206, 13, 3);
    for (let k = 0; k < 34; k++) { const w = 6 + R() * 30, h = 4 + R() * 12, x = R() * (S - w), y = R() * (S - h); g.fillStyle = sh(178 + R() * 22); g.fillRect(x, y, w, h); g.fillStyle = sh(150); g.fillRect(x, y + h - 1, w, 1); }
    for (let k = 0; k < 3; k++) { const y = (R() * S) | 0; g.fillStyle = sh(118); g.fillRect(0, y, S, 3); g.fillStyle = sh(232); g.fillRect(0, y + 3, S, 1); }
    // Skin is non-emissive plating. Windows are explicit, wall-mounted fittings.
    T.hull = {a, e};
  }
  { // superstructure: non-emissive armor seams and maintenance panels
    const S = 256, {a, e, g, ge} = pair(S);
    plates(g, R, S, 4, 213, 9, 3);
    T.struct = {a, e};
  }
  { // hangar interior
    const S = 256, {a, e, g, ge} = pair(S);
    g.fillStyle = '#3a4148'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#2b3137'; g.fillRect(12, 12, S - 24, S - 24);
    for (let k = 0; k < 5; k++) { const y = 30 + k * 46; g.fillStyle = '#5b636b'; g.fillRect(16, y, S - 32, 4); ge.fillStyle = 'rgba(200,226,255,0.6)'; ge.fillRect(16, y, S - 32, 3); }
    g.fillStyle = '#6b737b'; g.fillRect(0, 0, S, 3); g.fillRect(0, 0, 3, S); g.fillRect(0, S - 3, S, 3); g.fillRect(S - 3, 0, 3, S);
    T.hangar = {a, e};
  }
  { // open hatch: dark deck with guide lights (u along the strip)
    const S = 256, {a, e, g, ge} = pair(S);
    g.fillStyle = '#2a2f34'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#353b41'; for (let k = 0; k < 8; k++) g.fillRect(k * 32, 0, 1, S);
    for (const y of [10, S - 18]) for (let x = 6; x < S; x += 32) { g.fillStyle = '#c8902f'; g.fillRect(x, y, 10, 8); ge.fillStyle = 'rgba(255,176,60,1)'; ge.fillRect(x, y, 10, 8); }
    g.fillStyle = '#4c535a'; g.fillRect(0, S / 2 - 2, S, 4);
    T.hatch = {a, e};
  }
  { // ray-shielded aperture
    const S = 256, {a, e, g, ge} = pair(S);
    g.fillStyle = '#1c3a52'; g.fillRect(0, 0, S, S);
    const gr = ge.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, 'rgba(70,170,255,0.6)'); gr.addColorStop(0.5, 'rgba(120,214,255,0.9)'); gr.addColorStop(1, 'rgba(70,170,255,0.6)');
    ge.fillStyle = gr; ge.fillRect(0, 0, S, S);
    for (let k = 0; k < 16; k++) { ge.fillStyle = 'rgba(200,244,255,0.55)'; ge.fillRect(0, k * 16 + 4, S, 2); }
    T.ray = {a, e};
  }
  { // generator: banded vents
    const S = 256, {a, e, g, ge} = pair(S);
    g.fillStyle = sh(200); g.fillRect(0, 0, S, S);
    plates(g, R, S, 4, 200, 10, 1);
    for (const y of [40, 168]) { g.fillStyle = '#3b2c22'; g.fillRect(0, y, S, 28); g.fillStyle = sh(150); g.fillRect(0, y - 2, S, 2); g.fillRect(0, y + 28, S, 2); ge.fillStyle = 'rgba(255,128,36,0.9)'; for (let x = 0; x < S; x += 16) ge.fillRect(x + 3, y + 6, 10, 16); }
    T.gen = {a, e};
  }
  { // shield projector: grid
    const S = 256, {a, e, g, ge} = pair(S);
    g.fillStyle = sh(206); g.fillRect(0, 0, S, S);
    for (let k = 0; k < 8; k++) { g.fillStyle = sh(150); g.fillRect(k * 32, 0, 2, S); g.fillRect(0, k * 32, S, 2); ge.fillStyle = 'rgba(80,255,222,0.45)'; ge.fillRect(k * 32, 0, 2, S); ge.fillRect(0, k * 32, S, 2); }
    T.shield = {a, e};
  }
  { // hyperdrive: coils (v along the axis)
    const S = 256, {a, e, g, ge} = pair(S);
    g.fillStyle = sh(186); g.fillRect(0, 0, S, S);
    for (let k = 0; k < 8; k++) { const y = k * 32; g.fillStyle = sh(110); g.fillRect(0, y + 4, S, 16); ge.fillStyle = 'rgba(176,122,255,0.55)'; ge.fillRect(0, y + 8, S, 8); }
    T.hyper = {a, e};
  }
  { // nozzle disc
    const S = 256, {a, e, g, ge} = pair(S), c = S / 2;
    g.fillStyle = '#30363d'; g.fillRect(0, 0, S, S);
    const gg = g.createRadialGradient(c, c, 2, c, c, c * 0.92); gg.addColorStop(0, '#ffffff'); gg.addColorStop(0.55, '#a8d8ff'); gg.addColorStop(1, '#22344a');
    g.fillStyle = gg; g.beginPath(); g.arc(c, c, c * 0.86, 0, Math.PI * 2); g.fill();
    const ee = ge.createRadialGradient(c, c, 2, c, c, c * 0.9); ee.addColorStop(0, 'rgba(255,255,255,1)'); ee.addColorStop(0.4, 'rgba(170,225,255,1)'); ee.addColorStop(0.85, 'rgba(60,150,255,0.8)'); ee.addColorStop(1, 'rgba(20,60,140,0)');
    ge.fillStyle = ee; ge.beginPath(); ge.arc(c, c, c * 0.9, 0, Math.PI * 2); ge.fill();
    T.nozzle = {a, e};
  }
  { // fittings: left = light panels, right = window band
    const {a, e, g, ge} = pair(256, 128);
    g.fillStyle = sh(232); g.fillRect(0, 0, 128, 128);
    for (let k = 0; k < 8; k++) { g.fillStyle = sh(214); g.fillRect(8 + R() * 90, 8 + R() * 90, 10 + R() * 20, 6 + R() * 14); }
    g.fillStyle = '#e4e6e8'; g.fillRect(128, 0, 128, 128);
    g.fillStyle = '#2b3036'; g.fillRect(128, 40, 128, 48);
    for (let k = 0; k < 12; k++) { ge.fillStyle = 'rgba(160,215,255,0.95)'; ge.fillRect(134 + k * 10, 52, 6, 22); }
    T.fits = {a, e};
  }
  return T;
}
const UV_WHITE = [0.03, 0.03, 0.47, 0.97], UV_WINDOW = [0.53, 0.05, 0.97, 0.95];

// ---------- colours ----------
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const PAINT = hex('#c6cbd0'), STRUCT_PAINT = hex('#ced2d6'), STRUCT_DARK = [112, 124, 136], STRUCT_CIS = [166, 173, 182], WHEEL_TYRE = [58, 61, 66], WHEEL_HUB = [150, 156, 163];
// Armoured plating reads as smooth, slightly lighter panels (and steel blue in the coded view).
const PLATE_PAINT = [212, 216, 218], PLATE_DARK = [122, 134, 146], PLATE_CIS = [184, 191, 200], PLATE_CODED = [92, 128, 166];
// The Separatist fleet's light blue-grey plating (Separatist blue markings are
// structure bands; see CIS_PAINT in the core).
const HULL_CIS = [160, 167, 177], DETAIL_CIS = [122, 130, 142], PANEL_CIS = [146, 154, 166];
// Identification bands: the default navy, or the colour a structure names.
const BAND_PAINT = [55, 71, 111], bandColor = p => p.bandPaint ? hex(p.bandPaint) : BAND_PAINT;
const FC = {body: hex('#c3c8cd'), dark: hex('#3e444a'), barrel: hex('#878e95'), ring: hex('#9aa1a8'), glass: hex('#f2f4f6'), ped: hex('#a9b0b6')};
const WHITE = [255, 255, 255];

// ---------- hull loft ----------
// Deck seams are intersections with ship X/Z planes, keeping their plan-view
// directions fore-and-aft/transverse on slopes. Wall U is truly horizontal
// in the face; V remains absolute ship height, never a tilted local UV axis.
function hullUV(nx, ny, nz) {
  const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
  if (ay >= ax && ay >= az) return p => [p[0], p[2]];
  const l=Math.hypot(nx,nz)||1,ux=nz/l,uz=-nx/l;return p=>[p[0]*ux+p[2]*uz,p[1]];
}
// Vertex byte251 opts native armor into the ship-coordinate material. Other
// instruments in the same draw batch retain their original atlas and shading.
function hullTriangleMesh(g, T, col, scale=48,alpha=251) {
  const nt = Math.floor(T.length / 9); if (!nt) return; g.room(nt * 3, nt * 3);
  for (let i = 0; i < nt * 9; i += 9) {
    const a = [T[i], T[i + 1], T[i + 2]], b = [T[i + 3], T[i + 4], T[i + 5]], c = [T[i + 6], T[i + 7], T[i + 8]], n = C.cross(C.sub(b, a), C.sub(c, a)), l = Math.hypot(n[0], n[1], n[2]) || 1, uv = hullUV(n[0], n[1], n[2]), k = g.n;
    for (const p of [a, b, c]) { const q = uv(p); g.v(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, q[0] / scale, q[1] / scale, col, alpha); }
    g.tri(k, k + 1, k + 2);
  }
}
function hullQuad(g,points,normal,color,scale=48,alpha=251){const uv=hullUV(...normal);quad(g,points,normal,points.map(p=>uv(p).map(x=>x/scale)),color,alpha);}
function v3MeshHull(ship) {
  const g0 = C.hullGeo(ship), xs = g0.xs, secs = g0.secs, N = g0.N, S = xs.length;
  const P = (i, j) => [xs[i], secs[i].Y[j], secs[i].Z[j]];
  const Q = S - 1, FN = new Float32Array(Q * N * 3), FA = new Float32Array(Q * N);
  for (let i = 0; i < Q; i++) for (let j = 0; j < N; j++) {
    const j2 = (j + 1) % N, a = P(i, j), c = P(i + 1, j2), b = P(i + 1, j), d = P(i, j2);
    const e1 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], e2 = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    // quad normal from diagonals: (c-a) x (d-b) is outward for the CCW section order
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const l = Math.hypot(n[0], n[1], n[2]), k = (i * N + j) * 3;
    FA[i * N + j] = l / 2;
    if (l > 1e-9) { FN[k] = n[0] / l; FN[k + 1] = n[1] / l; FN[k + 2] = n[2] / l; }
  }
  const g = new Geo(Q * N * 4 + 4096), cosC = Math.cos(38 * Math.PI / 180), TS = 96;
  const vn = [0, 0, 0];
  const vnormal = (i, j, qi, qj) => {   // vertex (i,j) normal for quad (qi,qj)
    const kq = (qi * N + qj) * 3, nq0 = FN[kq], nq1 = FN[kq + 1], nq2 = FN[kq + 2];
    vn[0] = vn[1] = vn[2] = 0;
    for (const di of [-1, 0]) for (const dj of [-1, 0]) {
      const ii = i + di; if (ii < 0 || ii >= Q) continue;
      const jj = (j + dj + N) % N, k = (ii * N + jj) * 3, w = FA[ii * N + jj];
      if (w <= 1e-9) continue;
      if (FN[k] * nq0 + FN[k + 1] * nq1 + FN[k + 2] * nq2 < cosC) continue;
      vn[0] += FN[k] * w; vn[1] += FN[k + 1] * w; vn[2] += FN[k + 2] * w;
    }
    const l = Math.hypot(vn[0], vn[1], vn[2]);
    if (l < 1e-9) { vn[0] = nq0; vn[1] = nq1; vn[2] = nq2; } else { vn[0] /= l; vn[1] /= l; vn[2] /= l; }
    return vn;
  };
  for (let i = 0; i < Q; i++) for (let j = 0; j < N; j++) {
    if (FA[i * N + j] <= 1e-6) continue;
    const j2 = (j + 1) % N, base = g.n, kq = (i * N + j) * 3, uvOf = hullUV(FN[kq], FN[kq + 1], FN[kq + 2]);
    const corners = [[i, j], [i + 1, j], [i + 1, j2], [i, j2]];
    g.room(4);
    for (const [ci, cj] of corners) {
      const p = P(ci, cj), n = vnormal(ci, cj, i, j), uv = uvOf(p);
      g.v(p[0], p[1], p[2], n[0], n[1], n[2], uv[0] / TS, uv[1] / TS, PAINT, 251);
    }
    g.tri(base, base + 1, base + 2); g.tri(base, base + 2, base + 3);
  }
  // end caps
  for (const i of [0, S - 1]) {
    const s = secs[i]; if (s.area < 1e-3) continue;
    let cz = 0, cy = 0; for (let j = 0; j < N; j++) { cz += s.Z[j]; cy += s.Y[j]; } cz /= N; cy /= N;
    const nx = i === 0 ? -1 : 1, base = g.n;
    g.room(N + 1, N * 3);
    g.v(xs[i], cy, cz, nx, 0, 0, cz / TS, cy / TS, PAINT, 251);
    for (let j = 0; j < N; j++) g.v(xs[i], s.Y[j], s.Z[j], nx, 0, 0, s.Z[j] / TS, s.Y[j] / TS, PAINT, 251);
    for (let j = 0; j < N; j++) { const a = base + 1 + j, b = base + 1 + (j + 1) % N; if (i === 0) g.tri(base, a, b); else g.tri(base, b, a); }
  }
  return g;
}

// ---------- solid parts ----------
function quad(g, p, n, uv, col, a) {   // p: 4 corners CCW from outside
  g.room(4); const b = g.n;
  for (let k = 0; k < 4; k++) g.v(p[k][0], p[k][1], p[k][2], n[0], n[1], n[2], uv[k][0], uv[k][1], col, a);
  g.tri(b, b + 1, b + 2); g.tri(b, b + 2, b + 3);
}
// Reuse radial samples across repeated equipment. These are draw meshes only;
// Core retains the analytic dimensions used by volume, support and picking.
const ROUND_CIRCLES=new Map();
function roundCircle(segments){
 let circle=ROUND_CIRCLES.get(segments);if(!circle){circle=Array.from({length:segments+1},(_,i)=>{const a=i/segments*Math.PI*2;return [Math.cos(a),Math.sin(a)];});ROUND_CIRCLES.set(segments,circle);}return circle;
}
function radialSegments(radius){return radius>40?24:radius>8?16:12;}
function sphere(g, c, r, col, ru, rv) {
  const nl = r > 60 ? 16 : 12, nm = nl * 2, base = g.n, circle=roundCircle(nm);
  g.room((nl + 1) * (nm + 1), nl * nm * 6);
  for (let i = 0; i <= nl; i++) {
    const th = i / nl * Math.PI, st = i===0||i===nl?0:Math.sin(th), ct = Math.cos(th);
    for (let j = 0; j <= nm; j++) {
      const n = [st * circle[j][0], ct, st * circle[j][1]];
      g.v(c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r, n[0], n[1], n[2], j / nm * ru, i / nl * rv, col, 255);
    }
  }
  for (let i = 0; i < nl; i++) for (let j = 0; j < nm; j++) {
    const a = base + i * (nm + 1) + j, b = a + 1, d = a + nm + 1, cc = d + 1;
    if(i>0)g.tri(a, b, cc);if(i+1<nl)g.tri(a, cc, d);
  }
}
function boxSolid(g, lo, hi, col, us) {   // axis-aligned box; us = metres per texture repeat (0 = one per face)
  const [x0, y0, z0] = lo, [x1, y1, z1] = hi;
  const F = [
    [[[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0], [1, 2]],
    [[[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], [2, 1]],
    [[[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], [0, 1, 0], [2, 0]],
    [[[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], [0, 2]],
    [[[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], [0, 1]],
    [[[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]], [0, 0, -1], [1, 0]],
  ];
  for (const [p, n, ax] of F) {
    const uv = p.map(q => us ? [q[ax[0]] / us, q[ax[1]] / us] : [(q[ax[0]] - lo[ax[0]]) / (hi[ax[0]] - lo[ax[0]] || 1), (q[ax[1]] - lo[ax[1]]) / (hi[ax[1]] - lo[ax[1]] || 1)]);
    quad(g, p, n, uv, col, 255);
  }
}
function frustum(g, pt, col) {   // struct box with taper toward the top
  const b = C.structBox(pt), k = 1 - b.tp, cx = pt.c[0], cz = pt.c[2], TS = 48;
  const B = [[cx - b.l / 2, b.y0, cz - b.w / 2], [cx + b.l / 2, b.y0, cz - b.w / 2], [cx + b.l / 2, b.y0, cz + b.w / 2], [cx - b.l / 2, b.y0, cz + b.w / 2]];
  const T = [[cx - b.l / 2 * k, b.y1, cz - b.w / 2 * k], [cx + b.l / 2 * k, b.y1, cz - b.w / 2 * k], [cx + b.l / 2 * k, b.y1, cz + b.w / 2 * k], [cx - b.l / 2 * k, b.y1, cz + b.w / 2 * k]];
  const face = (p) => {
    const e1 = C.sub(p[1], p[0]), e2 = C.sub(p[3], p[0]), n = C.norm(C.cross(e1, e2));
    const u = C.norm(e1), uv = p.map(q => [C.dot(C.sub(q, p[0]), u) / TS, (q[1] - b.y0) / TS]);
    quad(g, p, n, uv, col, 255);
  };
  face([B[0], T[0], T[1], B[1]]);   // -z
  face([B[1], T[1], T[2], B[2]]);   // +x
  face([B[2], T[2], T[3], B[3]]);   // +z
  face([B[3], T[3], T[0], B[0]]);   // -x
  quad(g, [T[0], T[3], T[2], T[1]], [0, 1, 0], [T[0], T[3], T[2], T[1]].map(q => [q[0] / TS, q[2] / TS]), col, 255);
  quad(g, [B[0], B[1], B[2], B[3]], [0, -1, 0], [B[0], B[1], B[2], B[3]].map(q => [q[0] / TS, q[2] / TS]), col, 255);
}
function cylX(g, c, rad, l, col, ru, rv, caps) {   // cylinder along X; caps: {front:true, back:true}
  const seg = radialSegments(rad), x0 = c[0] - l / 2, x1 = c[0] + l / 2, base = g.n, circle=roundCircle(seg);
  g.room((seg + 1) * 2, seg * 6);
  for (let k = 0; k <= seg; k++) {
    const [cy,sz] = circle[k];
    g.v(x0, c[1] + cy * rad, c[2] + sz * rad, 0, cy, sz, k / seg * ru, 0, col, 255);
    g.v(x1, c[1] + cy * rad, c[2] + sz * rad, 0, cy, sz, k / seg * ru, rv, col, 255);
  }
  for (let k = 0; k < seg; k++) { const v00 = base + k * 2, v10 = v00 + 1, v01 = v00 + 2, v11 = v00 + 3; g.tri(v00, v01, v11); g.tri(v00, v11, v10); }
  for (const [x, sgn, on] of [[x1, 1, caps.front], [x0, -1, caps.back]]) {
    if (!on) continue;
    const tg = on === true ? g : on.g, cc = on === true ? col : on.col, b = tg.n;
    tg.room(seg + 2, seg * 3);
    tg.v(x, c[1], c[2], sgn, 0, 0, 0.5, 0.5, cc, 255);
    for (let k = 0; k <= seg; k++) { const [cy,sz]=circle[k];tg.v(x, c[1] + cy * rad, c[2] + sz * rad, sgn, 0, 0, 0.5 + 0.5 * cy, 0.5 + 0.5 * sz, cc, 255); }
    for (let k = 0; k < seg; k++) { if (sgn > 0) tg.tri(b, b + 1 + k, b + 2 + k); else tg.tri(b, b + 2 + k, b + 1 + k); }
  }
}
function engineVents(ship, pt) {
  const m = C.partDims(pt), ex = [pt.c[0] - m.l / 2 - m.rad * 0.25, pt.c[1], pt.c[2]];
  if (C.inEnv(ship, ex)) return false;
  for (const q of ship.parts) if (q !== pt && !C.isShapePart(q) && C.inPart(q, ex)) return false;
  return true;
}
function baseMeshParts(ship, opt) {
  const coded = opt.coded, out = {struct: new Geo(1024), gen: new Geo(4096), shield: new Geo(4096), hyper: new Geo(2048), engine: new Geo(2048), nozzle: new Geo(512), hangar: new Geo(2048)};
  const glow = [];
  const colOf = (k) => coded ? C.PARTS[k].col : (k === 'hangar' ? [210, 214, 218] : PAINT);
  for (const pt of ship.parts) {
    const k = pt.k;
    if (C.isShapeKind(k)) { triangleMesh(out.struct,C.structTriangles(pt),STRUCT_PAINT); continue; }
    if (k === 'gen') { if (C.capsulePart(pt)) triangleMesh(out.gen, C.capsuleTriangles(pt), coded ? [255, 214, 176] : PAINT); /* 2026-12-05 a reactor longer than wide is a capsule */ else sphere(out.gen, pt.c, pt.d / 2, coded ? [255, 214, 176] : PAINT, 8, 3); continue; }
    if (k === 'shield') { sphere(out.shield, pt.c, pt.d / 2, coded ? [190, 255, 244] : PAINT, 12, 6); continue; }
    if (k === 'hangar') { const h = pt.d / 2; boxSolid(out.hangar, [pt.c[0] - h, pt.c[1] - h, pt.c[2] - h], [pt.c[0] + h, pt.c[1] + h, pt.c[2] + h], colOf(k), 0); continue; }
    const m = C.partDims(pt);
    if (k === 'hyper') { cylX(out.hyper, pt.c, m.rad, m.l, coded ? [222, 206, 255] : PAINT, 6, 4, {front: true, back: true}); continue; }
    if (k === 'engine') {
      const vents = engineVents(ship, pt), body = coded ? C.PARTS.engine.col : PAINT;
      cylX(out.engine, pt.c, m.rad, m.l, body, Math.max(1, Math.round(m.rad * 2 * Math.PI / 96)), m.l / 96, {front: true, back: vents ? {g: out.nozzle, col: WHITE} : {g: out.engine, col: [70, 76, 84]}});
      // nozzle collar
      cylX(out.engine, [pt.c[0] - m.l / 2 - m.rad * 0.04, pt.c[1], pt.c[2]], m.rad * 1.04, m.rad * 0.08, [120, 128, 136], 1, 0.1, {front: false, back: false});
      if (vents) glow.push(pt.c[0] - m.l / 2 - m.rad * 0.35, pt.c[1], pt.c[2], m.rad * 2.8);
    }
  }
  return {g: out, glow};
}

// ---------- hatches (decals) ----------
function v3MeshHatches(ship) {
  const out = {open: new Geo(2048), ray: new Geo(2048)};
  for (const h of ship.hatches) {
    const gr = C.hatchGrid(ship, h), g = h.k === 'ray' ? out.ray : out.open, fr = C.hatchFrame(h);
    const at = (i, j) => gr.pts[i * gr.nw + j], nat = (i, j) => gr.nrm[i * gr.nw + j];
    for (let i = 0; i + 1 < gr.nl; i++) for (let j = 0; j + 1 < gr.nw; j++) {
      const ids = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], ps = ids.map(([a, b]) => at(a, b));
      if (ps.some(p => !p)) continue;
      const ns = ids.map(([a, b]) => nat(a, b));
      if (ns.some(n => C.dot(n, h.n) < 0.3)) continue;
      const off = ps.map((p, k) => C.add(p, C.mul(ns[k], 0.6)));
      // A shielded strip has no real opening: FS_RAY darkens the plating under it
      // (vertex alpha 128) and lights a rim from the distance to its border.
      const ray = h.k === 'ray', R = C.clamp(Math.min(fr.L, h.w) * .1, 2.5, 12);
      const uv = ids.map(([a, b]) => ray ? [Math.min(1, Math.min(Math.min(a, gr.nl - 1 - a) / (gr.nl - 1) * fr.L, Math.min(b, gr.nw - 1 - b) / (gr.nw - 1) * h.w) / R), 0] : [a / (gr.nl - 1) * fr.L / 40, b / (gr.nw - 1) * h.w / 40]);
      let face = C.cross(C.sub(off[1], off[0]), C.sub(off[3], off[0]));
      const order = C.dot(face, h.n) >= 0 ? [0, 1, 2, 3] : [0, 3, 2, 1];
      const nn = ns.reduce((a, b) => C.add(a, b), [0, 0, 0]), nu = C.norm(nn);
      quad(g, order.map(k => off[k]), nu, order.map(k => uv[k]), ray ? RAY_FIELD_COL : WHITE, ray ? 128 : 255);
    }
  }
  return out;
}

// ---------- fittings geometry (original designs, sized in metres) ----------
function mx(M, o, p) { return [o[0] + M[0] * p[0] + M[3] * p[1] + M[6] * p[2], o[1] + M[1] * p[0] + M[4] * p[1] + M[7] * p[2], o[2] + M[2] * p[0] + M[5] * p[1] + M[8] * p[2]]; }
function mv(M, n) { return [M[0] * n[0] + M[3] * n[1] + M[6] * n[2], M[1] * n[0] + M[4] * n[1] + M[7] * n[2], M[2] * n[0] + M[5] * n[1] + M[8] * n[2]]; }
// Turret pedestal below the mount origin: round (a flared drum) or trapezoid
// (a square frustum aligned with the hull axis). pr is the top radius.
function pedestal(g, M, o, ph, pr, shape, col, flare) {
  if (shape === 'trap') {
    const t = pr, b = pr * 1.35, P = (x, y, z) => mx(M, o, [x, y, z]);
    const top = [[-t, 0, -t], [t, 0, -t], [t, 0, t], [-t, 0, t]].map(q => P(...q)), bot = [[-b, -ph, -b], [b, -ph, -b], [b, -ph, b], [-b, -ph, b]].map(q => P(...q));
    const face = (ps) => { const n = C.norm(C.cross(C.sub(ps[1], ps[0]), C.sub(ps[2], ps[0]))); g.room(4, 6); const k = g.n; for (const q of ps) g.v(q[0], q[1], q[2], n[0], n[1], n[2], 0.25, 0.5, col, 240); g.tri(k, k + 1, k + 2); g.tri(k, k + 2, k + 3); };
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face([bot[i], bot[j], top[j], top[i]]); }
    face([top[3], top[2], top[1], top[0]]); face([bot[0], bot[1], bot[2], bot[3]]);
    return;
  }
  cyl(g, M, o, 0, -ph / 2, 0, pr * 1.18, pr, ph, 1, col, 12);
  if (ph > flare) cyl(g, M, o, 0, -ph * 0.8, 0, pr * 1.45, pr * 1.2, ph * 0.4, 1, col, 12);
}
// The automatic foundation follows the actual hull below the stationary
// turntable. Core also uses these triangles for bounds and support volume.
function turretSupportMesh(g, support) {
  const T = support?.triangles;
  if (!T?.length) return;
  g.room(T.length / 3, T.length / 3);
  for (let i = 0; i + 8 < T.length; i += 9) {
    const a = [T[i], T[i + 1], T[i + 2]], b = [T[i + 3], T[i + 4], T[i + 5]], c = [T[i + 6], T[i + 7], T[i + 8]], cross = C.cross(C.sub(b, a), C.sub(c, a));
    if (C.len(cross) < 1e-10) continue;
    const n = C.norm(cross), k = g.n;
    for (const p of [a, b, c]) g.v(p[0], p[1], p[2], n[0], n[1], n[2], 0.25, 0.5, FC.ped, 240);
    g.tri(k, k + 1, k + 2);
  }
}
const fitPedestalHeight = f => f.mountSupport ? (f.ped || 0) : (f.base || 0) + (f.ped || 0) - (f.low || 0);
function box(g, M, o, cx, cy, cz, sx, sy, sz, col, uvr) {
  const uv = uvr || UV_WHITE;
  const P = (x, y, z) => mx(M, o, [cx + x * sx / 2, cy + y * sy / 2, cz + z * sz / 2]);
  const quads = [
    [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1], [1, 0, 0]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, 0, 0]],
    [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1], [0, 1, 0]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [0, -1, 0]],
    [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1], [0, 0, 1]], [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1], [0, 0, -1]],
  ];
  const uvs = [[uv[0], uv[1]], [uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]]];
  for (const q of quads) {
    g.room(4); const n = mv(M, q[4]), b = g.n;
    for (let k = 0; k < 4; k++) { const p = P(q[k][0], q[k][1], q[k][2]); g.v(p[0], p[1], p[2], n[0], n[1], n[2], uvs[k][0], uvs[k][1], col, 240); }
    g.tri(b, b + 1, b + 2); g.tri(b, b + 2, b + 3);
  }
}
// wedge: box whose front-top edge is chamfered (local +X front); chamfer = fraction of length
function wedge(g, M, o, cx, cy, cz, sx, sy, sz, ch, col) {
  const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2, xc = x1 - sx * ch, yc = y0 + sy * 0.35;
  const pts = {a: [x0, y0, z0], b: [x1, y0, z0], c: [x1, yc, z0], d: [xc, y1, z0], e: [x0, y1, z0], A: [x0, y0, z1], B: [x1, y0, z1], Cc: [x1, yc, z1], D: [xc, y1, z1], E: [x0, y1, z1]};
  const T = (k) => mx(M, o, pts[k]);
  const face = (ks) => {
    const p = ks.map(T), n = C.norm(C.cross(C.sub(p[1], p[0]), C.sub(p[2], p[0])));
    g.room(p.length, (p.length - 2) * 3); const b = g.n;
    for (const q of p) g.v(q[0], q[1], q[2], n[0], n[1], n[2], 0.25, 0.5, col, 240);
    for (let k = 1; k + 1 < p.length; k++) g.tri(b, b + k, b + k + 1);
  };
  face(['a', 'e', 'd', 'c', 'b']);      // -z side (pentagon)
  face(['A', 'B', 'Cc', 'D', 'E']);     // +z side
  face(['e', 'E', 'D', 'd']);           // top
  face(['d', 'D', 'Cc', 'c']);          // chamfer
  face(['c', 'Cc', 'B', 'b']);          // front
  face(['a', 'b', 'B', 'A']);           // bottom
  face(['a', 'A', 'E', 'e']);           // back
}
// cylinder along local axis (0 = X, 1 = Y)
function cyl(g, M, o, cx, cy, cz, r0, r1, len, axis, col, seg) {
  if(!(len>0)||!(r0>0||r1>0))return;
  seg = seg || 12;
  const circle=roundCircle(seg),slope=(r0-r1)/len,pt=(k,along,r)=>{const [c,s]=circle[k];return axis===0?[cx+along,cy+c*r,cz+s*r]:[cx+c*r,cy+along,cz+s*r];},base=g.n;
  g.room((seg+1)*2+(r0>0?seg+2:0)+(r1>0?seg+2:0),seg*12);
  for(let k=0;k<=seg;k++){
    const [c,s]=circle[k],n=mv(M,C.norm(axis===0?[slope,c,s]:[c,slope,s]));
    for(const [along,r]of [[-len/2,r0],[len/2,r1]])g.v(...mx(M,o,pt(k,along,r)),...n,.25,.5,col,240);
  }
  for(let k=0;k<seg;k++){
    const a=base+k*2,b=a+1,c=a+2,d=a+3;
    if(axis===0){if(r1>0)g.tri(a,d,b);if(r0>0)g.tri(a,c,d);}else{if(r1>0)g.tri(a,b,d);if(r0>0)g.tri(a,d,c);}
  }
  // Separate cap rings retain the hard rim while sharing their fan vertices.
  for(const [along,r,sgn]of [[len/2,r1,1],[-len/2,r0,-1]]){
    if(!(r>0))continue;const cap=g.n,n=mv(M,axis===0?[sgn,0,0]:[0,sgn,0]);
    g.v(...mx(M,o,axis===0?[cx+along,cy,cz]:[cx,cy+along,cz]),...n,.25,.5,col,240);
    for(let k=0;k<=seg;k++)g.v(...mx(M,o,pt(k,along,r)),...n,.25,.5,col,240);
    for(let k=0;k<seg;k++)if((axis===0)===(sgn>0))g.tri(cap,cap+k+1,cap+k+2);else g.tri(cap,cap+k+2,cap+k+1);
  }
}
// Ion tubes have a thick root that visibly narrows toward the muzzle. The
// small collar surrounds an annulus, inner wall and recessed bore floor.
function ionBarrel(g,M,o,root,tip,y,z,nominal,col,seg=12){
 const length=tip-root,base=nominal*2.2,r=nominal*1.25,recess=Math.min(length*.24,Math.max(r*1.5,length*.035)),collar=tip-Math.min(length*.08,Math.max(r*.8,length*.06)),profile=[[root,0],[root,base],[root+length*.18,base],[collar,r],[collar,r*1.1],[tip,r*1.1],[tip,r*.66],[tip-recess,r*.66],[tip-recess,0]],rings=profile.map(([x,r])=>r?Array.from({length:seg},(_,i)=>mx(M,o,[x,y+r*Math.cos(i/seg*Math.PI*2),z+r*Math.sin(i/seg*Math.PI*2)])):[mx(M,o,[x,y,z])]);
 for(let k=1;k<rings.length;k++){const a=rings[k-1],b=rings[k];for(let i=0;i<seg;i++){const j=(i+1)%seg,ps=a.length===1?[a[0],b[j],b[i]]:b.length===1?[a[i],a[j],b[0]]:[a[i],a[j],b[j],b[i]],n=C.norm(C.cross(C.sub(ps[1],ps[0]),C.sub(ps[2],ps[0])));
  if(ps.length===4)quad(g,ps,n,[[UV_WHITE[0],UV_WHITE[1]],[UV_WHITE[2],UV_WHITE[1]],[UV_WHITE[2],UV_WHITE[3]],[UV_WHITE[0],UV_WHITE[3]]],col,240);else{g.room(3,3);const start=g.n;for(const p of ps)g.v(...p,...n,UV_WHITE[0],UV_WHITE[1],col,240);g.tri(start,start+1,start+2);}
 }}
}
// Dome in the fitting frame: a half-ellipsoid (radius r, height ry) on its base
// ring at (cx,cy,cz), closed underneath.
function domeL(g, M, o, cx, cy, cz, r, ry, col, seg, rings) {
  seg = seg || 12; rings = rings || 4;
  const circle=roundCircle(seg),base=g.n;
  g.room((rings+1)*(seg+1)+seg+1,(rings*2+1)*seg*3);
  for(let j=0;j<=rings;j++){
    const b=j/rings*Math.PI/2,cb=j===rings?0:Math.cos(b),sb=Math.sin(b);
    for(let i=0;i<=seg;i++){
      const [ca,sa]=circle[i],p=mx(M,o,[cx+ca*cb*r,cy+sb*ry,cz+sa*cb*r]),n=mv(M,C.norm([ca*cb/r,sb/ry,sa*cb/r]));
      g.v(...p,...n,.25,.5,col,240);
    }
  }
  for(let j=0;j<rings;j++)for(let i=0;i<seg;i++){const a=base+j*(seg+1)+i,b=a+seg+1;if(j+1<rings)g.tri(a,b,b+1);g.tri(a,b+1,a+1);}
  const c = mx(M, o, [cx, cy, cz]), dn = mv(M, [0, -1, 0]);g.room(seg + 1); const b = g.n;
  g.v(c[0], c[1], c[2], dn[0], dn[1], dn[2], 0.25, 0.5, col, 240);
  for (let i = 0; i < seg; i++) { const [ca,sa]=circle[i],p=mx(M,o,[cx+ca*r,cy,cz+sa*r]);g.v(...p,...dn,.25,.5,col,240); }
  for (let i = 0; i < seg; i++) g.tri(b, b + 1 + i, b + 1 + (i + 1) % seg);
}
// A frame pitched up by ang about the local Z axis at a local origin.
function subFrame(M, o, at, ang) {
  const c = Math.cos(ang), s = Math.sin(ang), x = mv(M, [c, s, 0]), y = mv(M, [-s, c, 0]), z = mv(M, [0, 0, 1]);
  return [[x[0], x[1], x[2], y[0], y[1], y[2], z[0], z[1], z[2]], mx(M, o, at)];
}
function frameM(f) { const fr = C.FITS[f.k].window ? C.windowFrame(f) : C.fitFrameOf(f); return [fr.fw[0], fr.fw[1], fr.fw[2], fr.up[0], fr.up[1], fr.up[2], fr.rt[0], fr.rt[1], fr.rt[2]]; }
let FIT_SKIP_BODY = null, FIT_SKIP_PED = null;
const embeddedSurfaceFit=f=>!!(f?.surfacePatch&&C.FITS[f.k]?.cat==='w'&&!C.FITS[f.k]?.exposedSurfaceTurret);
// Trench groups are compact weapon records. Their occupied charging rooms
// use the interior compartment pass; the guns have no exterior model.
const noModelFit=f=>C.isTrenchBatteryGroup?.(f)===true;
function surfaceRenderFits(ship){const derived=C.surfaceDerivedFits?.(ship);if(!derived?.length)return ship.fits||[];const ids=new Set(derived.map(f=>f.id));return [...(ship.fits||[]).filter(f=>!ids.has(f.id)),...derived];}
// A surface battery is an opening in its host wall. Its visible bore stays
// behind the shallow lip; the shared Core geometry owns the actual muzzle.
function surfaceBatteryMesh(g,f,ship){
 const p=C.surfaceBatteryGeometry?.(f);if(!p||f.float||f.surfaceUnplaced)return;
 if(p.vls){
  // A VLS belongs to the equipment face: six shallow deck hatches, with no
  // freestanding launcher body above the ship's silhouette.
  const rt=C.cross(p.u,p.normal),M=[...p.u,...p.normal,...rt],w=p.width,h=p.height,lip=p.lip,paint=surfaceHostPaint(ship,{host:f.surfacePatch.split(':')[0]});
  box(g,M,p.point,0,lip*.18,0,w,lip*.36,h,surfacePaintTone(paint,.86));
  for(const x of [-w/3,0,w/3])for(const z of [-h/4,h/4]){
   box(g,M,p.point,x,lip*.48,z,w*.29,lip*.20,h*.42,FC.ring);
   box(g,M,p.point,x,lip*.61,z,w*.25,lip*.10,h*.35,FC.dark);
   box(g,M,p.point,x,lip*.68,z,w*.014,lip*.025,h*.34,FC.ring);
  }
  return;
 }
 const {point,normal:n,u,v,width:w,height:h}=p,lip=Math.max(.025,C.dot(C.sub(p.mouth,point),n)),rim=Math.min(w*.08,h*.11,.18),back=Math.min(.018,lip*.30),paint=surfaceHostPaint(ship,{host:f.surfacePatch.split(':')[0]}),at=(x,y,z)=>C.add(point,C.add(C.add(C.mul(u,x),C.mul(v,y)),C.mul(n,z))),outer=[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]],inner=[[-w/2+rim,-h/2+rim],[w/2-rim,-h/2+rim],[w/2-rim,h/2-rim],[-w/2+rim,h/2-rim]];
 quad(g,inner.map(([x,y])=>at(x,y,back)),n,UV_WHITE,[15,20,26],255);
 for(let i=0;i<4;i++){const j=(i+1)%4,a=at(...outer[i],lip),b=at(...outer[j],lip),c=at(...inner[j],back),d=at(...inner[i],back),sn=C.norm(C.cross(C.sub(b,a),C.sub(d,a)));quad(g,[a,b,c,d],sn,UV_WHITE,surfacePaintTone(paint,.86),255);}
 const rows=p.barrels>4?2:1,per=Math.ceil(Math.min(16,p.barrels||1)/rows),iw=w-rim*2,ih=h-rim*2,r=Math.max(.025,Math.min(.13,iw/(per*3.1),ih/(rows*3.2)));
 for(let i=0;i<Math.min(16,p.barrels||1);i++){const x=(i%per-(per-1)/2)*iw/per*.86,y=(Math.floor(i/per)-(rows-1)/2)*ih/(rows+1);axisFrustum(g,at(x,y,back+.002),at(x,y,back+.008),r*1.30,r*1.30,[69,78,86],true,false,8);axisFrustum(g,at(x,y,back+.009),at(x,y,back+.011),r,r,[8,12,17],true,false,8);}
}
// Compact aircraft pods and repeated ship cells use the same Core descriptor,
// including their actual muzzles, launch direction and per-round range. Craft
// keep their selected stores instead of inheriting the ship-cell payload.
function craftLaunchers(model){
 const craft=!!C.isCraft(model),L=craft&&C.craftLoadout?C.craftLoadout(model):null,ld=L?.stations?.length?C.normalizeLoad(L.stations,L.load,L.load):[],out=[];
 for(const f of surfaceRenderFits(model)){const d=C.FITS[f.k];if(!d||f.float)continue;
  if(C.isConcussionLauncher(f)||d.assetLauncher/* 2026-12-17 the R24 launchers (one ship missile an opening) */){
   let launcher=C.missileLauncherSpec(f);if(!launcher)continue;
   const i=craft?(L?.stations||[]).findIndex(st=>C.isConcussionLauncher(st.fit)):-1;
   if(i>=0){const q=ld[i],o=C.ORDNANCE[q?.k];if(!o?.guided||!(q.n>0))continue;launcher={...launcher,tt:o.tt,ion:!!o.ion,kind:q.k,range:o.range,speed:o.speed,ammo:q.n,ammo0:q.n};}
   out.push(launcher);continue;
  }
  if(!craft||!d.store)continue;const i=(L?.stations||[]).findIndex(st=>st.fit===f.k),q=ld[i],o=C.ORDNANCE[q?.k];if(!o?.guided||!(q.n>0))continue;
  const fr=C.fitFrameOf(f);out.push({id:f.id,origin:C.add(C.fitOrigin(f),C.mul(fr.up,d.hm*.5)),axis:fr.fw,salvo:1,cycle:1.2,tt:o.tt,ion:!!o.ion,kind:q.k,range:o.range,speed:o.speed,ammo:q.n,ammo0:q.n});}
 return out;
}
function broadsideBatteryMesh(g,f){
 const p=C.broadsideBatteryGeometry?.(f);if(!p||f.float||f.surfaceUnplaced)return;
 const M=[...p.u,...p.normal,...p.v],o=p.point,L=p.width,W=p.height,h=p.depth,lip=p.lip,up=p.v[1]<0?-1:1;
 // Retain the casemate's armored wall frame, dark embrasure and short hood.
 // Guns stay inside the compartment; the window plane owns their emitters.
 box(g,M,o,0,h/2,0,L,h,W,FC.ring);
 box(g,M,o,0,h+lip/2,0,L*.70,lip,W*.58,[12,16,20]);
 box(g,M,o,0,h*.66,up*W*.36,L*.86,h*.68,W*.16,FC.body);
}
// 2026-12-18 #148 (user「ミサイルの内装のミサイルも傾けて配置して」) and #150 (the 5 × 40 m medium missile, user「艦内に残弾を並べる」): every round
// of an R24 launcher, laid along the hatch's launch axis: one loaded under each opening, the rest in the magazine below it inside the hull
// (C.assetLauncherRounds); seen through the see-through view and the open hatch.
function assetLauncherRoundsMesh(g,f,ship){
 /* 2026-12-18 #150: only the rounds that fit in the hull. The pick path (rayFit) meshes a stand-in {fits:[f],parts:[]} with no hull and a cache that
   is not keyed by the ship, so it cannot know which rounds are drawn: it meshes none and picks the launcher by its body. */
 if(!ship?.hull||!Array.isArray(ship.hatches))return;
 for(const q of C.assetLauncherCarriedRounds(ship,f)||[]){const ax=C.norm(C.sub(q.tip,q.base)),nose=C.sub(q.tip,C.mul(ax,q.radius*2.2));
  axisFrustum(g,q.base,nose,q.radius,q.radius,[168,174,180],true,false,16);axisFrustum(g,nose,q.tip,q.radius,q.radius*.12,[92,40,36],false,false,16);}
}
function concussionLauncherMesh(g,f){
 const p=C.launcherGeometry(f),[L,h,W]=p.bodySize,M=[...p.bodyFrame.fw,...p.bodyFrame.up,...p.bodyFrame.rt];
 if(p.shipLauncher){shipLauncherMesh(g,f,p);return;}
 // The body remains the aircraft's compact twin-mouth launch tube. Only the
 // hinge frame changes; supports stay in the fixed mounting frame.
 box(g,M,p.bodyCenter,0,0,0,L,h,W,FC.body);
 if(f.oneRound===true)cyl(g,M,p.bodyCenter,L*.49,0,0,W*.34,W*.34,L*.04,0,FC.dark,10);/* 2026-11-26 a launcher of one round has one mouth */else for(const z of [-W*.22,W*.22])cyl(g,M,p.bodyCenter,L*.49,0,z,W*.18,W*.18,L*.04,0,FC.dark,10);
 if(Math.abs(p.pitchDeg)>1e-9){
  const B=[...p.baseFrame.fw,...p.baseFrame.up,...p.baseFrame.rt],t=p.baseThickness,pivotY=C.dot(C.sub(p.pivot,p.baseOrigin),p.baseFrame.up),height=Math.max(0,pivotY-t);
  box(g,B,p.baseOrigin,0,t/2,0,L*.5,t,W*1.35,FC.ped);
  for(const z of [-W*.6,W*.6])box(g,B,p.baseOrigin,0,t+height/2,z,L*.16,height,W*.15,FC.ring);
  const axle=C.mul(p.baseFrame.rt,W*.675);axisFrustum(g,C.sub(p.pivot,axle),C.add(p.pivot,axle),W*.12,W*.12,FC.dark,true,false,12);
 }
}
// Repeated ship cells share a real open-front box. The dark rear panel and
// dividers lie behind the mouths; no solid front quad seals the launch path.
function shipLauncherMesh(g,f,p=C.launcherGeometry(f)){
 const [L,H,W]=p.bodySize,M=[...p.bodyFrame.fw,...p.bodyFrame.up,...p.bodyFrame.rt],o=p.bodyCenter,t=.035;
 box(g,M,o,-L/2+t/2,0,0,t,H,W,FC.body);
 box(g,M,o,-L/2+t+.008,0,0,.016,H-t*2,W-t*2,FC.dark);
 for(const sign of [-1,1]){box(g,M,o,0,sign*(H-t)/2,0,L,t,W,FC.body);box(g,M,o,0,0,sign*(W-t)/2,L,H-t*2,t,FC.body);}
 const rows=p.rows||1,cols=p.cols||1,ch=p.spaced?p.cellSize[1]:H/rows,cw=p.spaced?p.cellSize[2]:W/cols;
 if(p.spaced){
  // User instruction 2026-11-21「セル間隔と数、並び列は編集可能に」: spaced heavy cells; each cell has its own frame on the front face.
  // The plate fills only the gaps between the cells; the mouths stay open (no front quad seals the launch path, as above).
  const cs=p.colSpacing,rs=p.rowSpacing;
  for(let c=0;c<cols-1;c++)if(cs>cw)box(g,M,o,L/2+.002,0,(c+.5-(cols-1)/2)*cs,.01,H-t*2,cs-cw,FC.body);
  for(let r=0;r<rows-1;r++)if(rs>ch)for(let c=0;c<cols;c++)box(g,M,o,L/2+.002,(r+.5-(rows-1)/2)*rs,(c-(cols-1)/2)*cs,.01,rs-ch,cw,FC.body);
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const y=(r-(rows-1)/2)*p.rowSpacing,z=(c-(cols-1)/2)*p.colSpacing;
   for(const s of [-1,1]){box(g,M,o,L/2+.005,y+s*(ch-t)/2,z,.02,t,cw,FC.ring);box(g,M,o,L/2+.005,y,z+s*(cw-t)/2,.02,ch-t*2,t,FC.ring);}}
 }else{
 for(let i=1;i<rows;i++)box(g,M,o,0,-H/2+i*ch,0,L,t,W-t*2,FC.ring);
 for(let i=1;i<cols;i++)box(g,M,o,0,0,-W/2+i*cw,L,H-t*2,t,FC.ring);
 for(let r=0;r<=rows;r++)box(g,M,o,L/2+.005,C.clamp(-H/2+r*ch,-(H-t)/2,(H-t)/2),0,.02,t,W,FC.ring);
 for(let c=0;c<=cols;c++)box(g,M,o,L/2+.005,0,C.clamp(-W/2+c*cw,-(W-t)/2,(W-t)/2),.02,H-t*2,t,FC.ring);
 }
 // User instruction 2026-11-19「VLSの蓋はSTLどおり円形」: a heavy cell's launch mouth has a round cover, as the source model's tubes have.
 // 2026-11-21「VLSの蓋は描くだけではなく円柱型のパーツもつけて」(「表面に出る円柱の蓋」): the lid is the launcher's cylinder (C.launcherGeometry lids), standing out of the mouth.
 if(p.heavy){const fwd=p.bodyFrame.fw;if(p.lids)for(const l of p.lids){axisFrustum(g,l.base,l.top,l.radius,l.radius,FC.body,true,false,24);axisFrustum(g,C.add(l.top,C.mul(fwd,.002)),C.add(l.top,C.mul(fwd,.03)),l.radius*.82,l.radius*.82,FC.ring,true,false,24);}else{const r=Math.min(ch,cw)*.42;for(const m of p.muzzles)axisFrustum(g,C.add(m,C.mul(fwd,-.25)),C.add(m,C.mul(fwd,.05)),r,r,FC.dark,true,false,16);}}
 if(!p.embedded&&p.supportHeight>0&&p.baseThickness>0){
  const rt=p.bodyFrame.rt,fw=C.norm(C.cross(p.baseFrame.up,rt)),B=[...fw,...p.baseFrame.up,...rt],base=p.baseOrigin,th=p.baseThickness,pivotY=C.dot(C.sub(p.pivot,base),p.baseFrame.up),height=Math.max(0,pivotY-th);
  box(g,B,base,0,th/2,0,L*.5,th,W*1.35,FC.ped);
  for(const z of [-W*.6,W*.6])box(g,B,base,0,th+height/2,z,L*.16,height,W*.15,FC.ring);
  const axle=C.mul(rt,W*.675);axisFrustum(g,C.sub(p.pivot,axle),C.add(p.pivot,axle),W*.12,W*.12,FC.dark,true,false,12);
 }
}
// v21 Starfighter and small-craft weapons, in the fitting's frame (x to the bow, y up from the mount).
function craftWeaponMesh(g,f,ship){
 const d=C.fitSpec(f),M=frameM(f),o=C.fitOrigin(f),L=d.fm,W=d.wm,h=d.hm,k=f.k,B=FC.barrel,D=FC.dark,R=FC.ring,Bd=FC.body;
 if(C.isConcussionLauncher(f)){concussionLauncherMesh(g,f);return;}
 // v24 A fixed laser is a bare barrel (it may be sunk into the hull); no breech housing.
 if(k==='claser'||k==='claserL'||k==='claserH'){
  /* 2026-11-24 (user「航空レーザーは円柱部品で」): a straight cylinder of the gun's bore and length. */
  if(d.ionBoxM3>0){/* 2026-11-26 an ion gun's charging compartment (the SW-7a kind): a cylinder behind the barrel on the barrel's line (user「充電区画は円筒になるようにして」), 2.5 times as long as it is across (★ ours), of the compartment's volume, with a collar at each end */const dia=Math.cbrt(4*d.ionBoxM3/(2.5*Math.PI)),len=2.5*dia,r=dia/2,cx=-L*.4-len*.5;cyl(g,M,o,cx,h*.5,0,r,r,len,0,Bd,16);for(const q of [-.46,.46])cyl(g,M,o,cx+len*q,h*.5,0,r*1.06,r*1.06,len*.06,0,R,16);}
  const bore=d.gunRule?.boreM;if(bore>0){const rm=W*(d.laserTube&&d.fixed?.5/* 2026-11-26 the gun's body is the tube itself (bore ÷ 0.75 across) */:.42)/* the gun's own box (fitAABB) is 0.84 of its width: the drawn tube stays inside it, at any scale */,ro=Math.min(bore*(C.CRAFT_LASER_YIELD?.outerK||1/.75)/2,rm)/* 2026-11-25 (user「外径＝口径 ÷ 0.75で」): the bore is the inside diameter, the tube bore ÷ 0.75 across (it was bore ÷ 0.6, then the bore itself) */,rc=Math.min(rm,ro*1.3)/* the three collars, a little proud of the tube */,rb=Math.min(bore/2,ro*.9)/* the muzzle's hole: the bore */;
   /* 2026-12-27 a railcannon: two square rails with the slug's way open between them, held by frames, and a breech block; it stays inside the tube a laser of this bore has */
   if(d.gunMode==='rail'||d.gunMode==='howitzer'/* the same gun, fired another way */){const a=ro*.7,t=a*.62;for(const z of [-1,1])box(g,M,o,L*.03,h*.5,z*(a-t*.5),L*.94,a*1.7,t,B);for(const y of [-1,1])box(g,M,o,L*.02,h*.5+y*(a*.92),0,L*.9,a*.16,a*.9,D);const n=Math.max(4,Math.min(12,Math.round(L/Math.max(.2,bore*4))));for(let i=0;i<n;i++)box(g,M,o,-L*.36+L*.82*i/(n-1),h*.5,0,Math.min(L*.03,bore*.5),ro*1.38,ro*1.38,R);box(g,M,o,-L*.45,h*.5,0,L*.1,ro*1.46,ro*1.46,Bd)/* a little wider than the rails: their faces lay in one plane and flickered */;return;}
   /* a sustained beam: the tube, with a ring of lenses standing round the mouth */
   if(d.gunMode==='beam')for(let i=0;i<6;i++){const q=i*Math.PI/3,c=rc*.86;box(g,M,o,L*.44,h*.5+Math.sin(q)*c,Math.cos(q)*c,L*.09,ro*.24,ro*.24,R);}
   cyl(g,M,o,L*.065,h*.5,0,ro,ro,L*.93,0,B,10);for(const q of [-.3,.02,.24])cyl(g,M,o,L*q,h*.5,0,rc,rc,L*.05,0,R,10);cyl(g,M,o,L*.5,h*.5,0,rb,rb,L*.06,0,D,10);if(d.gunRule.nozzle==='track'){/* 2026-11-27 the tracking nozzle part: the user's X-wing nozzle (collar, suppressor, antenna) at this bore (C.trackNozzlePieces), drawn as the structures it was made of, carried into the gun's frame */const fr=C.fitFrameOf(f),lean=ship?C.trackNozzleLean(ship,f):0;for(const q of C.trackNozzlePieces(f,lean)){let T;try{T=C.structTriangles(q);}catch(e){continue;}if(!T?.length)continue;const W2=new Float32Array(T.length);for(let i=0;i<T.length;i+=3){const x=T[i],y=T[i+1],z=T[i+2];for(let a=0;a<3;a++)W2[i+a]=o[a]+fr.fw[a]*x+fr.up[a]*y+fr.rt[a]*z;}triangleMesh(g,W2,q.paint?hex(q.paint):R);}}return;}
  cyl(g,M,o,L*.065,h*.5,0,W*.34,W*.24,L*.93,0,B,8);for(const q of [-.3,.02,.24])cyl(g,M,o,L*q,h*.5,0,W*.42,W*.42,L*.05,0,R,8);cyl(g,M,o,L*.5,h*.5,0,W*.34,W*.34,L*.06,0,D,8);return;}
 if(k==='cion'){box(g,M,o,-L*.18,h*.5,0,L*.5,h,W,Bd);ionBarrel(g,M,o,-L*.03,L*.47,h*.5,0,W*.21,B);return;}
 if(k==='cturret'&&d.ionBoxM3>0){/* 2026-11-26 an ion turret's feed compartment under the mount (the SW-4 kind): an upright cylinder as tall as it is across (★ ours), of the compartment's volume */const dia=Math.cbrt(4*d.ionBoxM3/Math.PI),r=dia/2;cyl(g,M,o,0,-dia*.5,0,r,r,dia,1,Bd,16);}
 if(k==='cturret'){cyl(g,M,o,0,h*.15,0,W*.5,W*.46,h*.3,1,D,10);domeL(g,M,o,0,h*.3,0,W*.42,h*.5,Bd,12,3);for(const zz of [-W*.14,W*.14])cyl(g,M,o,L*.38,h*.55,zz,W*.06,W*.05,L*.6,0,B,6);return;}
 if(k==='ctorp'&&d.tube){/* 2026-11-26 the common launch tube: a cylinder, a collar at each end, the open mouth */const r=W*.5;cyl(g,M,o,0,h*.5,0,r*.92,r*.92,L,0,Bd,14);for(const q of [-.44,.44])cyl(g,M,o,L*q,h*.5,0,r,r,L*.08,0,R,14);cyl(g,M,o,L*.49,h*.5,0,r*.7,r*.7,L*.04,0,D,12);return;}
 if(k==='ctorp'){box(g,M,o,0,h*.5,0,L,h,W,Bd);cyl(g,M,o,L*.49,h*.5,0,W*.32,W*.32,L*.04,0,D,10);return;}
 if(k==='cbomb'){box(g,M,o,0,h*.5,0,L,h,W,D);box(g,M,o,0,h*.02,0,L*.92,h*.06,W*.9,R);box(g,M,o,0,h*.03,0,L*.02,h*.07,W*.92,D);return;}
 // v24 A wing pylon is the pylon alone: a slim streamlined blade. Its stores are chosen per squadron in the order
 // of battle and are not part of the design.
 if(k==='cpylon'){box(g,M,o,0,h*.5,0,L,h,W,Bd);box(g,M,o,L*.46,h*.5,0,L*.08,h*.7,W*.8,D);}
 // 2026-11-26 A ring bomb bay's drop device: a low housing on the wall with its chute's mouth.
 // After the TIE/sa's bomb-drop chute (user 2026-11-26「投下装置はTIE/SAの投下装置を参考に組んで」): a collar on the wall, a short round chute standing out of it,
 // its open mouth at the end, and two ribs bracing the chute to the collar. y is out of the wall (down, under a pod).
 if(k==='cdrop'){/* 2026-11-26 the bombs' way through the structure to the ring bay it serves (seen in the X-ray view) */const way=ship?C.bombChute?.(ship,f):null;if(way&&way.length>.02&&!way.blockedBy.length)axisFrustum(g,way.from,way.to,way.r,way.r,FC.dark,true,false,14);const r=W*.5;cyl(g,M,o,0,h*.09,0,r,r,h*.18,1,Bd,16);cyl(g,M,o,0,h*.56,0,r*.84,r*.8,h*.76,1,B,16);cyl(g,M,o,0,h*.93,0,r*.88,r*.88,h*.1,1,R,16);cyl(g,M,o,0,h*.985,0,r*.68,r*.68,h*.03,1,D,16);for(const x of [-1,1])box(g,M,o,x*r*.9,h*.3,0,r*.14,h*.5,r*.5,Bd);}
}
// 2026-11-22 Painted shapes and emblems (Core normalizeDecals). Each decal is the part of the hull's and the structures'
// solid surface inside its rectangle, facing its normal and within half its larger side of its plane, lifted a little
// off the surface (drawn with a polygon offset). The texture is a 4 × 4 atlas of 256-pixel slots, built on the
// interface thread (Renderer.setDecalImages): 0 a filled rectangle, 1 a circle, 2 a triangle, 3 onwards the player's
// images in the order of ship.decalImages. Shapes take their colour from the vertices; images are drawn as they are.
// Vertex byte 248 marks the decal material: the texture's alpha cuts the shape out.
const DECAL_ATLAS={grid:4,slot:256,shapes:{rect:0,circle:1,triangle:2},first:3};
function decalImagesKey(images){return Object.entries(images||{}).map(([k,v])=>k+':'+v.length+':'+v.slice(-24)).join('|');}
function decalSlot(ship,d){if(d.kind!=='image')return DECAL_ATLAS.shapes[d.kind]??0;const i=Object.keys(ship.decalImages||{}).indexOf(d.image);return i<0?0:DECAL_ATLAS.first+i;}
function decalSlotUV(slot,s,t){const g=DECAL_ATLAS.grid,inset=4/(DECAL_ATLAS.slot*g),x=slot%g,y=Math.floor(slot/g);return [(x+inset*g+s*(1-2*inset*g))/g,(y+inset*g+t*(1-2*inset*g))/g];}
function clipPolygonToRect(poly,hw,hh){
 // poly: [{p:[x,y,z],u,v}], clipped against |u|<=hw, |v|<=hh (Sutherland–Hodgman)
 let out=poly;for(const [key,lim,sign] of [['u',hw,1],['u',hw,-1],['v',hh,1],['v',hh,-1]]){if(!out.length)break;const inp=out;out=[];
  for(let i=0;i<inp.length;i++){const a=inp[i],b=inp[(i+1)%inp.length],da=lim-sign*a[key],db=lim-sign*b[key];
   if(da>=0)out.push(a);if((da>=0)!==(db>=0)){const t=da/(da-db);out.push({p:C.add(a.p,C.mul(C.sub(b.p,a.p),t)),u:a.u+(b.u-a.u)*t,v:a.v+(b.v-a.v)*t});}}}
 return out;
}
function decalSourceTriangles(ship){
 const out=[];if(!ship.hull?.assembly){const g=C.hullGeo(ship);if(g?.tris?.length)out.push({tris:g.tris,box:null});}
 for(const p of ship.parts||[])if(C.isShapePart(p)&&!p.plate){try{const T=C.structTriangles(p);if(T?.length)out.push({tris:T,box:C.partAABB(p),id:p.id});}catch{}}
 return out;
}
// 2026-12-27 The livery bands (Core normalizeLivery): cut out of the same surfaces as the decals, in the decals' mesh and material. They follow the
// ship's own outline: the bounds of its large surfaces along x and y, and its half width along x (the straight line over the notches of an edge).
// Small fittings (under 5 % of the length, round ones such as gun pods and tanks under 25 %), and what is much darker or lighter than the ship (windows, lamps) keep their colour.
function clipPolygonByPlane(poly,f){const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=f(a),db=f(b);if(da>=0)out.push(a);if((da>=0)!==(db>=0))out.push(C.add(a,C.mul(C.sub(b,a),da/(da-db))));}return out;}
function liverySources(ship,sources){
 const parts=new Map((ship.parts||[]).map(p=>[p.id,p])),box=T=>{const b=[1/0,1/0,1/0,-1/0,-1/0,-1/0];for(let i=0;i<T.length;i++){const k=i%3;if(T[i]<b[k])b[k]=T[i];if(T[i]>b[k+3])b[k+3]=T[i];}return b;};
 const all=sources.map(s=>({...s,box:box(s.tris)})),x0=Math.min(...all.map(s=>s.box[0])),x1=Math.max(...all.map(s=>s.box[3])),least=(x1-x0)*.05;
 const shade=c=>/^#[0-9a-f]{6}$/i.test(c||'')?hex(c).reduce((a,v)=>a+v,0)/765:0,big=all.map(s=>[shade(parts.get(s.id)?.paint)||.75,(s.box[3]-s.box[0])*(s.box[5]-s.box[2])]).sort((a,b)=>a[0]-b[0]);let half=big.reduce((a,q)=>a+q[1],0)/2;const mid=(big.find(q=>(half-=q[1])<=0)||[.75])[0];/* the ship's own shade: the middle one by the deck each part covers */
 return all.filter(s=>{const size=Math.max(s.box[3]-s.box[0],s.box[4]-s.box[1],s.box[5]-s.box[2]),p=parts.get(s.id),c=p?.paint;if(size<least||p&&C.isRoundPart(p)&&size<least*5)return false;return size>=least*5||!shade(c)||shade(c)>mid-.28&&shade(c)<mid+.2;});
}
function meshLivery(ship,g,sources,ranges){
 const l=C.normalizeLivery(ship.livery);if(!l||!sources.length)return g;const list=liverySources(ship,sources);if(!list.length)return g;
 const lo=k=>Math.min(...list.map(s=>s.box[k])),hi=k=>Math.max(...list.map(s=>s.box[k+3])),X0=lo(0),X1=hi(0),Y0=lo(1),Y1=hi(1),L=X1-X0,Wm=Math.max(1e-6,hi(2),-lo(2)),col=hex(l.color),lift=C.clamp(L*.00025,.02,.5),[u,v]=decalSlotUV(DECAL_ATLAS.shapes.rect,.5,.5);
 // half width at a station: the furthest point of a deck-side surface there
 const N=64,half=new Float64Array(N+1);for(const s of list){const T=s.tris;for(let i=0;i+8<T.length;i+=9){const a=Math.min(T[i],T[i+3],T[i+6]),b=Math.max(T[i],T[i+3],T[i+6]);for(let k=Math.max(0,Math.ceil((a-X0)/L*N-1e-6));k<=N&&X0+k/N*L<=b+1e-6;k++){const x=X0+k/N*L;for(let e=0;e<3;e++){const p=i+e*3,q=i+(e+1)%3*3,d=T[q]-T[p];if((T[p]-x)*(T[q]-x)>1e-9)continue;const t=Math.abs(d)<1e-9?0:C.clamp((x-T[p])/d,0,1);half[k]=Math.max(half[k],Math.abs(T[p+2]+(T[q+2]-T[p+2])*t),Math.abs(d)<1e-9?Math.abs(T[q+2]):0);}}}}
 const outline=(from,to)=>{const pts=[];for(let k=0;k<=N;k++)if(k/N>=from-1e-9&&k/N<=to+1e-9)pts.push([k/N,half[k]]);const at=t=>{const k=Math.min(N-1,Math.floor(t*N));return half[k]+(half[k+1]-half[k])*(t*N-k);};if(!pts.length||pts[0][0]>from+1e-6)pts.unshift([from,at(from)]);if(pts.at(-1)[0]<to-1e-6)pts.push([to,at(to)]);
  const h=[];for(const p of pts){while(h.length>1){const [a,b]=h.slice(-2);if((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])<0)break;h.pop();}h.push(p);}
  /* aft of the widest station the line runs straight on, so a band leaves over the stern instead of turning in along it */const top=h.reduce((i,p,k)=>p[1]>h[i][1]+1e-6?k:i,0);if(top>0&&top+1<h.length){const [a,b]=[h[top],h[top+1]],t=h[0][0];h.splice(0,top,[t,a[1]+(b[1]-a[1])/(b[0]-a[0])*(t-a[0])]);}return h;};
 const put=(s,tri,n,planes)=>{let poly=tri;for(const f of planes){poly=clipPolygonByPlane(poly,f);if(poly.length<3)return;}g.room(poly.length,(poly.length-2)*3);const base=g.n;for(const p of poly){const q=C.add(p,C.mul(n,lift));g.v(q[0],q[1],q[2],n[0],n[1],n[2],u,v,col,248);}for(let k=1;k+1<poly.length;k++)g.tri(base,base+k,base+k+1);};
 const cells=[];for(const m of l.marks){const a=X0+m.from*L,b=X0+m.to*L;
  if(m.k==='hoop')cells.push({a,b,ok:n=>Math.abs(n[0])<.8,planes:[]});
  else if(m.k==='side'){const y0=Y0+m.at*(Y1-Y0),y1=y0+m.w*(Y1-Y0);cells.push({a,b,ok:n=>Math.abs(n[2])>.45,planes:[p=>p[1]-y0,p=>y1-p[1]]});}
  else{const h=outline(m.from,m.to);for(let i=0;i+1<h.length;i++){const [t0,w0]=h[i],[t1,w1]=h[i+1],xa=X0+t0*L,xb=X0+t1*L,k=(w1-w0)/Math.max(1e-9,xb-xa),hw=x=>w0+k*(x-xa);
   if(m.k==='center')cells.push({a:xa,b:xb,ok:n=>n[1]>.35,planes:[p=>m.w*hw(p[0])-p[2],p=>p[2]+m.w*hw(p[0])]});
   else for(const s of [1,-1])cells.push({a:xa,b:xb,ok:n=>n[1]>.35,planes:[p=>hw(p[0])-m.at*Wm-s*p[2],p=>s*p[2]-hw(p[0])+(m.at+m.w)*Wm,p=>s*p[2]]});}}
 }
 for(const s of list){const from=g.ni,T=s.tris;for(let i=0;i+8<T.length;i+=9){const P=[[T[i],T[i+1],T[i+2]],[T[i+3],T[i+4],T[i+5]],[T[i+6],T[i+7],T[i+8]]],nn=C.cross(C.sub(P[1],P[0]),C.sub(P[2],P[0])),nl=C.len(nn);if(!(nl>1e-12))continue;const n=C.mul(nn,1/nl),x0=Math.min(P[0][0],P[1][0],P[2][0]),x1=Math.max(P[0][0],P[1][0],P[2][0]);
   for(const c of cells)if(x1>c.a&&x0<c.b&&c.ok(n))put(s,P,n,[p=>p[0]-c.a,p=>c.b-p[0],...c.planes]);}
  if(ranges&&s.id!=null&&g.ni>from)(ranges[s.id]||(ranges[s.id]=[])).push(['decals',from,g.ni-from]);}
 return g;
}
// ranges: takes the index spans of the shapes that lie on each part, {id:[['decals',start,count],…]} (a joint's parts carry them along).
function meshDecals(ship,sources,ranges){
 const g=new Geo(64),list=ship.decals||[];if(!list.length&&!ship.livery)return g;sources=sources||decalSourceTriangles(ship);if(ship.livery)meshLivery(ship,g,sources,ranges);/* the bands lie under the shapes and emblems */
 /* 2026-11-26 (user「塗るのに使った図形、画像を一つ一つ順番を入れ替えられるように」): the list's order is the stacking order. Each decal stands off the surface by its size as before; one that overlaps earlier ones stands a little above the highest of them, so a later decal is in front whatever the sizes (before, the larger decal was always the one on top). */
 const placed=[],liftOf=d=>{const own=Math.min(.4,Math.max(.02,.01*Math.max(d.w,d.h))),r=Math.hypot(d.w,d.h)/2;let under=0;for(const q of placed)if(C.len(C.sub(q.c,d.c))<q.r+r)under=Math.max(under,q.lift);const lift=under>0?Math.max(own,under+Math.max(.004,.1*own)):own;placed.push({c:d.c,r,lift});return lift;};
 for(const raw of list)for(const d of C.decalInstances(raw)){
  const f=C.decalFrame(d),hw=d.w/2,hh=d.h/2,depth=Math.max(hw,hh),lift=liftOf(d),slot=decalSlot(ship,d),col=d.kind==='image'?[255,255,255]:hex(d.color||'#ffffff'),r=Math.hypot(hw,hh)+depth;
  for(const src of sources){const from=g.ni;
   if(src.box&&[0,1,2].some(i=>d.c[i]+r<src.box[i]||d.c[i]-r>src.box[i+3]))continue;const T=src.tris;
   for(let i=0;i+8<T.length;i+=9){
    const P=[[T[i],T[i+1],T[i+2]],[T[i+3],T[i+4],T[i+5]],[T[i+6],T[i+7],T[i+8]]];
    let far=false;for(let k=0;k<3&&!far;k++){const lo=Math.min(P[0][k],P[1][k],P[2][k]),hi=Math.max(P[0][k],P[1][k],P[2][k]);far=hi<d.c[k]-r||lo>d.c[k]+r;}if(far)continue;/* the triangle's box, not its corners: a long hull triangle can cross the decal with every corner far away */
    const nn=C.cross(C.sub(P[1],P[0]),C.sub(P[2],P[0])),nl=C.len(nn);if(!(nl>1e-12))continue;const tn=C.mul(nn,1/nl);if(C.dot(tn,f.n)<.2)continue;
    const loc=P.map(q=>{const w=C.sub(q,d.c);return {p:q,u:C.dot(w,f.u),v:C.dot(w,f.v),h:C.dot(w,f.n)};});
    if(loc.every(q=>q.h>depth)||loc.every(q=>q.h<-depth)||loc.every(q=>q.u>hw)||loc.every(q=>q.u<-hw)||loc.every(q=>q.v>hh)||loc.every(q=>q.v<-hh))continue;
    const poly=clipPolygonToRect(loc,hw,hh);if(poly.length<3)continue;
    g.room(poly.length,(poly.length-2)*3);const base=g.n,[nx,ny,nz]=tn;
    for(const q of poly){const [s,t]=decalSlotUV(slot,q.u/d.w+.5,.5-q.v/d.h),pp=C.add(q.p,C.mul(tn,lift));g.v(pp[0],pp[1],pp[2],nx,ny,nz,s,t,col,248);}
    for(let k=1;k+1<poly.length;k++)g.tri(base,base+k,base+k+1);
   }
   if(ranges&&src.id!=null&&g.ni>from)(ranges[src.id]||(ranges[src.id]=[])).push(['decals',from,g.ni-from]);
  }
 }
 return g;
}
// 2026-11-22 A gun or an equipment part painted by the player (paint, '#rrggbb'): its vertices take the colour, keeping the model's own
// light and dark detail as a fraction of its brightest vertex. The alpha byte (the material flag) is kept.
function tintFitRange(g,start,f){
 if(!f?.paint||!/^#[0-9a-f]{6}$/i.test(f.paint)||g.ni<=start)return;const rgb=hex(f.paint),seen=new Set();let top=1;
 for(let i=start;i<g.ni;i++){const v=g.idx[i];if(seen.has(v)||g.col[v*4+3]===249)continue;seen.add(v);const c=g.col;top=Math.max(top,.3*c[v*4]+.59*c[v*4+1]+.11*c[v*4+2]);}
 for(const v of seen){const c=g.col,l=(.3*c[v*4]+.59*c[v*4+1]+.11*c[v*4+2])/top;for(let k=0;k<3;k++)c[v*4+k]=Math.max(0,Math.min(255,Math.round(rgb[k]*l)));}
}
// opt.rounds===false: without the rounds in an R24 launcher's magazine. Which rounds the hull carries needs the whole ship's inside, so the interface
// thread's preview leaves them to the Worker's mesh (2026-12-22, user「タイトル画面から動かなくなったので確認」: a Dreadnaught opened from the title
// answered nothing for 16-27 s while its preview measured them).
function meshFits(ship, filter, ranges, only, paintSource=false, opt=null) {
  const g = new Geo(paintSource?64:only?.length===1?128:8192), body = FC.body;
  const one = (f) => {
    if(noModelFit(f))return;
    if (!paintSource && !f.float && !FIT_SKIP_PED?.has(f.id)) turretSupportMesh(g, C.turretSupportGeometry?.(f));
    if(f.k==='broadsideBattery'){if(!FIT_SKIP_BODY?.has(f.id))broadsideBatteryMesh(g,f);return;}
    if(embeddedSurfaceFit(f)){surfaceBatteryMesh(g,f,ship);return;}
    // These small turrets share the authored guns' paint and texture pass. The
    // source-only call below still uses the same inexpensive procedural shape.
    if(!paintSource&&sharedProceduralTurret(f)){
      const d=C.fitSpec(f),ph=fitPedestalHeight(f);
      if(ph>0.3&&C.fitHasPedestal(f)&&!FIT_SKIP_PED?.has(f.id))pedestal(g,frameM(f),C.fitOrigin(f),ph,d.r*.72*(f.pedSize||1),f.pedShape,FC.ped,d.r*.8);
      return;
    }
    if(C.FITS[f.k].asset){
      // A manual pedestal sits above the automatic hull-following foundation.
      if(f.float)return;
      const d=C.fitSpec(f),ph=fitPedestalHeight(f);
      /* v27 a wall- or axis-mounted turret shows its manual support too (user report 2026-11-17) */if(!d.casemate&&ph>0.3&&C.fitHasPedestal(f)&&!FIT_SKIP_PED?.has(f.id))pedestal(g,frameM(f),C.fitOrigin(f),ph,d.r*.72*(f.pedSize||1),f.pedShape,FC.ped,d.r*.8);
      /* 2026-12-18 #148 (editor-fit-picking-performance): the launcher's missiles are not its body: they are drawn before it and whatever
         FIT_SKIP_BODY says, so picking (support mesh with the body skipped, then the body) sees the same triangles in the same order */
      if(C.FITS[f.k].assetLauncher&&opt?.rounds!==false)assetLauncherRoundsMesh(g,f,ship);
      if(plainFitAsset(f)&&!familyReferenceAsset(f)&&!FIT_SKIP_BODY?.has(f.id))appendPlainFit(g,f);
      return;
    }
    // Command pods are the bridge drum mesh, drawn with the model fittings.
    if(C.FITS[f.k].window)return;
    if(C.isConcussionLauncher(f)){if(!FIT_SKIP_BODY?.has(f.id))concussionLauncherMesh(g,f);return;}
    // v21 Craft weapons sit flush on their mount (no pedestal): barrels and launchers along the bow.
    if(C.FITS[f.k].craft){if(!FIT_SKIP_BODY?.has(f.id))craftWeaponMesh(g,f,ship);return;}
    const d = C.fitSpec(f), M = frameM(f), o = C.fitOrigin(f), L = d.fm, W = d.wm, h = d.hm, k = f.k;
    // pedestal from below the surface up to the mount
    const ph = fitPedestalHeight(f);
    if (ph > 0.3 && C.fitHasPedestal(f) && !FIT_SKIP_PED?.has(f.id)) pedestal(g, M, o, ph, d.r * (d.cat === 'b' ? 0.55 : 0.72) * (f.pedSize || 1), f.pedShape, FC.ped, d.r * 0.8);
    if (FIT_SKIP_BODY?.has(f.id)) return;
    if (d.cat === 'b') {
      const WIN = UV_WINDOW;
      if (k === 'brS') {
        wedge(g, M, o, 0, h * 0.25, 0, L, h * 0.5, W, 0.25, body);
        wedge(g, M, o, -L * 0.08, h * 0.68, 0, L * 0.7, h * 0.36, W * 0.72, 0.3, body);
        box(g, M, o, L * 0.25, h * 0.62, 0, L * 0.05, h * 0.12, W * 0.66, FC.glass, WIN);
        box(g, M, o, -L * 0.28, h * 0.95, 0, L * 0.06, h * 0.2, L * 0.06, FC.dark);
      } else if (k === 'brT') {
        wedge(g, M, o, 0, h * 0.07, 0, L, h * 0.14, W, 0.3, body);
        box(g, M, o, -L * 0.06, h * 0.42, 0, L * 0.56, h * 0.6, W * 0.46, body);
        box(g, M, o, -L * 0.12, h * 0.42, 0, L * 0.4, h * 0.56, W * 0.6, body);
        wedge(g, M, o, L * 0.02, h * 0.79, 0, L * 0.86, h * 0.14, W * 1.08, 0.18, body);
        box(g, M, o, L * 0.38, h * 0.79, 0, L * 0.08, h * 0.05, W * 1.0, FC.glass, WIN);
        box(g, M, o, -L * 0.22, h * 0.9, 0, L * 0.34, h * 0.08, W * 0.54, body);
        box(g, M, o, -L * 0.3, h * 0.99, 0, L * 0.04, h * 0.14, L * 0.04, FC.dark);
        cyl(g, M, o, -L * 0.1, h * 0.95, 0, W * 0.09, W * 0.13, h * 0.02, 1, FC.ring, 12);
      } else {
        wedge(g, M, o, 0, h * 0.09, 0, L, h * 0.18, W, 0.25, body);
        wedge(g, M, o, -L * 0.04, h * 0.3, 0, L * 0.84, h * 0.24, W * 0.8, 0.3, body);
        box(g, M, o, -L * 0.07, h * 0.54, 0, L * 0.62, h * 0.26, W * 0.56, body);
        wedge(g, M, o, L * 0.02, h * 0.76, 0, L * 0.86, h * 0.16, W * 0.98, 0.2, body);
        box(g, M, o, L * 0.39, h * 0.77, 0, L * 0.08, h * 0.06, W * 0.9, FC.glass, WIN);
        box(g, M, o, -L * 0.24, h * 0.9, 0, L * 0.28, h * 0.12, W * 0.4, body);
        box(g, M, o, -L * 0.32, h * 1.0, -W * 0.12, L * 0.03, h * 0.12, L * 0.03, FC.dark);
        box(g, M, o, -L * 0.32, h * 1.0, W * 0.12, L * 0.03, h * 0.18, L * 0.03, FC.dark);
      }
      return;
    }
    // Weapons after the turret kit: hexagonal bases, wedge housings with a
    // mantlet and sleeved barrels, ion domes with coiled barrels, angled
    // missile boxes, dish projectors and ball-mounted point defence.
    if (k === 'itl') {
      // v18 VLS: a flush armoured deck plate over the cells, two rows of hatches.
      if (C.missileMount(f) === 'vls') {
        box(g, M, o, 0, h * 0.2, 0, L * 0.94, h * 0.4, W * 0.94, FC.body);
        box(g, M, o, 0, h * 0.42, 0, L * 0.86, h * 0.06, W * 0.86, FC.ring);
        for (const a of [-0.31, -0.105, 0.105, 0.31]) for (const b of [-0.2, 0.2]) box(g, M, o, L * a, h * 0.5, W * b, L * 0.17, h * 0.1, W * 0.32, FC.dark);
        return;
      }
      cyl(g, M, o, 0, h * 0.3, 0, W * 0.34, W * 0.3, h * 0.6, 1, FC.dark, 8);
      const [Mp, op] = subFrame(M, o, [0, h * 0.95, 0], 0.32);
      box(g, Mp, op, 0, 0, 0, L * 0.78, h * 0.9, W * 0.82, FC.body);
      box(g, Mp, op, -L * 0.36, 0, 0, L * 0.1, h * 0.7, W * 0.6, FC.ring);
      for (const a of [-0.27, 0, 0.27]) for (const b of [-0.2, 0.2]) cyl(g, Mp, op, L * 0.4, h * b, W * a, W * 0.085, W * 0.085, L * 0.04, 0, FC.dark, 6);
      return;
    }
    if (k === 'pd') {
      cyl(g, M, o, 0, h * 0.12, 0, W * 0.44, W * 0.4, h * 0.24, 1, FC.dark, 6);
      domeL(g, M, o, 0, h * 0.24, 0, W * 0.33, h * 0.5, body, 10, 3);
      box(g, M, o, L * 0.12, h * 0.5, 0, L * 0.12, h * 0.2, W * 0.36, FC.dark);
      for (const z of [-0.1, 0.1]) cyl(g, M, o, L * 0.42, h * 0.52, W * z, W * 0.04, W * 0.032, L * 0.5, 0, FC.barrel, 6);
      return;
    }
    if (k === 'trc') {
      cyl(g, M, o, 0, h * 0.16, 0, W * 0.46, W * 0.42, h * 0.32, 1, FC.dark, 8);
      cyl(g, M, o, 0, h * 0.42, 0, W * 0.16, W * 0.2, h * 0.24, 1, FC.ring, 10);
      cyl(g, M, o, 0, h * 0.66, 0, W * 0.2, W * 0.5, h * 0.26, 1, body, 16);
      cyl(g, M, o, 0, h * 0.8, 0, W * 0.5, W * 0.46, h * 0.04, 1, FC.ring, 16);
      cyl(g, M, o, 0, h * 0.8, 0, W * 0.3, W * 0.28, h * 0.05, 1, FC.dark, 12);
      cyl(g, M, o, 0, h * 0.9, 0, W * 0.05, W * 0.03, h * 0.2, 1, FC.barrel, 6);
      return;
    }
    const nb = d.barrels || 2;
    if (d.casemate) {
      // A gun port in the wall: an armoured frame barely proud of the plating, a
      // dark embrasure under a short hood, a ball mantlet and twin barrels.
      const up = M[7] < 0 ? -1 : 1, br = Math.max(.22*C.weaponModelScale(f), W * .05), bl = h * .62, y0 = Math.min(1.2*C.weaponModelScale(f), h * .1);
      box(g, M, o, 0, y0 * .4, 0, L, y0 * .8, W, FC.ring);
      box(g, M, o, 0, y0 * .82, 0, L * .7, y0 * .1, W * .58, FC.dark);
      box(g, M, o, 0, y0 * 1.1, up * W * .36, L * .86, y0 * 1.2, W * .16, FC.body);
      cyl(g, M, o, 0, y0 * 1.1, 0, W * .25, W * .22, y0 * 1.4, 1, FC.body, 12);
      for (const xx of [-L * .15, L * .15]) {
        cyl(g, M, o, xx, y0 * 1.6 + bl / 2, 0, br, br * .85, bl, 1, FC.barrel, 8);
        cyl(g, M, o, xx, y0 * 1.6 + bl * .97, 0, br * 1.35, br * 1.35, bl * .06, 1, FC.ring, 8);
      }
      return;
    }
    if (k === 'ion' || k === 'ionL' || k === 'nk7') {
      cyl(g, M, o, 0, h * 0.09, 0, W * 0.5, W * 0.46, h * 0.18, 1, FC.dark, 6);
      cyl(g, M, o, 0, h * 0.2, 0, W * 0.4, W * 0.4, h * 0.06, 1, FC.ring, 12);
      domeL(g, M, o, -L * 0.04, h * 0.22, 0, W * 0.38, h * 0.66, body, 14, 4);
      for (const zz of [-W * 0.13, W * 0.13]) {
        if(k==='ionL')ionBarrel(g,M,o,L*.17,L*.79,h*.5,zz,W*.045,FC.barrel);
        else{cyl(g,M,o,L*.48,h*.5,zz,W*.055,W*.05,L*.62,0,FC.barrel,8);for(const q of [.3,.46,.62])cyl(g,M,o,L*q,h*.5,zz,W*.09,W*.09,L*.035,0,FC.ring,8);}
      }
      return;
    }
    // Turbolaser turrets. Many barrels (quad and up) sit in two rows.
    const big = d.r/C.weaponModelScale(f) > 14, hexBase = nb <= 3;
    cyl(g, M, o, 0, h * 0.07, 0, W * 0.5, W * 0.47, h * 0.14, 1, FC.dark, hexBase ? 6 : 10);
    cyl(g, M, o, 0, h * 0.17, 0, W * 0.41, W * 0.41, h * 0.07, 1, FC.ring, 12);
    wedge(g, M, o, -L * 0.07, h * 0.47, 0, L * 0.66, h * 0.54, W * (nb > 3 ? 0.72 : 0.8), 0.42, body);
    box(g, M, o, -L * 0.3, h * 0.8, 0, L * 0.18, h * 0.13, W * 0.34, body);
    if (big) for (const sg of [-1, 1]) box(g, M, o, -L * 0.12, h * 0.5, sg * W * 0.41, L * 0.34, h * 0.24, W * 0.04, FC.ring);
    const rows = nb > 3 ? 2 : 1, per = Math.ceil(nb / rows), sp = W * (nb > 3 ? 0.62 : 0.58) / Math.max(per, 2), br = Math.max(0.22*C.weaponModelScale(f), W * (nb > 3 ? 0.028 : nb > 2 ? 0.036 : 0.045)), bl = L * (nb > 3 ? 0.62 : 0.72);
    box(g, M, o, L * 0.27, h * 0.44, 0, L * 0.08, h * (rows > 1 ? 0.4 : 0.28), Math.min(W * 0.74, sp * per + br * 4), FC.dark);
    for (let q = 0; q < nb; q++) {
      const row = rows > 1 ? Math.floor(q / per) : 0, col = rows > 1 ? q % per : q, zz = (col - (per - 1) / 2) * sp, yy = rows > 1 ? h * (row ? 0.56 : 0.34) : h * 0.44;
      if (nb <= 3) cyl(g, M, o, L * 0.36, yy, zz, br * 1.6, br * 1.5, L * 0.12, 0, FC.ring, 8);
      cyl(g, M, o, L * 0.3 + bl / 2, yy, zz, br, br * 0.85, bl, 0, FC.barrel, nb > 3 ? 6 : 8);
      if (nb <= 3) cyl(g, M, o, L * 0.3 + bl * 0.97, yy, zz, br * 1.3, br * 1.3, bl * 0.06, 0, FC.ring, 8);
    }
  };
  for (const f of only||surfaceRenderFits(ship)) { if (filter && !filter(f)) continue; const before = g.ni; one(f); tintFitRange(g, before, f); if (ranges && g.ni > before) (ranges[f.id] || (ranges[f.id] = [])).push(['fits', before, g.ni - before]); }
  return g;
}

// Selection follows the exact visible weapon mesh, including its own broad
// bounds. Empty space in a ring or between barrels is not selectable. A small
// LRU invalidates immediately after a pose or load edit.
const FIT_RAY_CACHE=new Map(),FIT_RAY_BOUNDS=new WeakMap(),FIT_RAY_SOURCES=new WeakMap();
function fitRayColdBounds(f){
 const b=C.fitAABB(f),s=C.fitSpec(f);
 if(C.FITS[f.k].asset&&meshAsset(f.skinAsset||s.asset)){
  // The reference box already contains the complete articulated asset and
  // automatic foundation. Only its separate manual pedestal needs a union.
  const ph=fitPedestalHeight(f);
  if(!s.casemate&&ph>.3&&C.fitHasPedestal(f)){
   const fr=C.fitFrameOf(f),o=C.fitOrigin(f),r=s.r*.72*(f.pedSize||1)*1.45;
   for(const x of [-r,r])for(const y of [-ph,0])for(const z of [-r,r])for(let a=0;a<3;a++){const v=o[a]+fr.fw[a]*x+fr.up[a]*y+fr.rt[a]*z;b[a]=Math.min(b[a],v);b[a+3]=Math.max(b[a+3],v);}
  }
  const eps=Math.max(.01,...b.map(v=>Math.abs(v)*1e-7));return b.map((v,i)=>v+(i<3?-eps:eps));
 }
 const pad=Math.max(.1,(s.fm||0)+(s.wm||0)+(s.hm||0),f.width||0,f.height||0,2*(s.r||0)*Math.max(1,Math.abs(f.pedSize||1)))+Math.abs((f.base||0)+(f.ped||0))+Math.abs(f.low||0);
 return b.map((v,i)=>v+(i<3?-pad:pad));
}
function fitRayAssetMeshes(f,model){
 const spec=C.FITS[f.k],id=f.skinAsset||spec.asset,a=meshAsset(id);if(!spec.asset||!a||embeddedSurfaceFit(f))return null;
 // Picking needs indexed positions, never render normals, UVs or paint. Keep
 // the renderer's exact float positions and all separate support triangles.
 const body=FIT_SKIP_BODY,ped=FIT_SKIP_PED;let support;
 try{FIT_SKIP_BODY=new Set([f.id]);FIT_SKIP_PED=null;support=meshFits(model,null,null,[f]);}finally{FIT_SKIP_BODY=body;FIT_SKIP_PED=ped;}
 if(f.float)return [support];const raw=familyReferenceAsset(f)?turretRenderAsset(id)?.mesh:C.decodeReference(id);if(!raw)return [support];
 const point=plainFitAsset(f)||familyReferenceAsset(f)?fitReferenceTransform(f):v=>C.referenceFitPoint(f,v),pos=new Float32Array(raw.pos.length);
 for(let i=0;i<pos.length;i+=3)pos.set(point([raw.pos[i],raw.pos[i+1],raw.pos[i+2]]),i);
 return [support,{pos,idx:raw.idx,ni:raw.idx.length}];
}
// Core's box ray query reports entry surfaces; inside origins still need the exact mesh test.
const fitRayStartsInside=(o,b)=>o.every((v,a)=>v>=b[a]&&v<=b[a+3]);
function rayFit(o,d,f,maxT){
 if(!f||!C.FITS[f.k]||noModelFit(f)||maxT!=null&&maxT<=1e-6)return null;
 const key=JSON.stringify([f,C.fitSpec(f),f._store],(k,v)=>k.startsWith('_')?undefined:v);let known=FIT_RAY_BOUNDS.get(f);
 // Most pointer rays miss most weapons. Do not construct every visible mesh
 // merely to discover its bounds on the first hover over a large design.
 if(known?.key!==key){known={key,bounds:fitRayColdBounds(f)};FIT_RAY_BOUNDS.set(f,known);}
 if(!fitRayStartsInside(o,known.bounds)){const h=C.rayAABB(o,d,known.bounds);if(!h||maxT!=null&&h.t>=maxT)return null;}let item=FIT_RAY_CACHE.get(f);
 if(!item||item.key!==key){const model={fits:[f],parts:[],paint:'imperial'},source=FIT_RAY_SOURCES.get(f),skipBody=FIT_SKIP_BODY,skipPed=FIT_SKIP_PED;let meshes;
  if(source?.key===key)meshes=source.meshes;else{
   try{FIT_SKIP_BODY=FIT_SKIP_PED=null;meshes=fitRayAssetMeshes(f,model)||[meshFits(model,null,null,[f]),meshReferenceFits(model,null,[f])];}finally{FIT_SKIP_BODY=skipBody;FIT_SKIP_PED=skipPed;}
  }
  const T=new Float32Array(meshes.reduce((n,g)=>n+g.ni*3,0)),bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];let cursor=0;
  for(const g of meshes)for(let i=0;i<g.ni;i++){const k=g.idx[i]*3;for(let a=0;a<3;a++){const v=g.pos[k+a];T[cursor++]=v;bounds[a]=Math.min(bounds[a],v);bounds[a+3]=Math.max(bounds[a+3],v);}}
  item={key,T,bounds};FIT_RAY_BOUNDS.set(f,{key,bounds});FIT_RAY_CACHE.delete(f);FIT_RAY_CACHE.set(f,item);while(FIT_RAY_CACHE.size>48)FIT_RAY_CACHE.delete(FIT_RAY_CACHE.keys().next().value);
 }else{FIT_RAY_CACHE.delete(f);FIT_RAY_CACHE.set(f,item);}
 if(!item.T.length)return null;if(!fitRayStartsInside(o,item.bounds)){const h=C.rayAABB(o,d,item.bounds);if(!h||maxT!=null&&h.t>=maxT)return null;}return C.rayTris(item.T,o,d,maxT);
}

// ---------- WebGL ----------
const VS_MESH = `attribute vec3 aPos;attribute vec3 aNor;attribute vec2 aUv;attribute vec4 aCol;
uniform mat4 uVP;uniform vec3 uOff;uniform vec3 uCenter;uniform mat3 uRot;uniform vec3 uScl;uniform vec4 uStation;varying vec3 vN;varying vec2 vUv;varying vec4 vCol;varying vec3 vW;varying vec3 vS;varying vec3 vNS;varying vec3 vSD;
#ifdef WRECK
uniform vec4 uCellO;varying vec3 vQ;
#endif
void main(){
#ifdef WRECK
vQ=(aPos-uCellO.xyz)*uCellO.w;
#endif
vec3 a=aPos*uScl-uCenter;vec3 p=uRot*a+uOff;vW=p;vS=aPos;vN=uRot*aNor;vNS=aNor;vSD=uRot*(aPos-uStation.xyz);vUv=aUv;vCol=aCol;gl_Position=uVP*vec4(p,1.0);}`;
const FS_MESH = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uTex;uniform sampler2D uEmiTex;uniform sampler2D uArmorTex;uniform vec3 uL1;uniform vec3 uL2;uniform vec3 uC1;uniform vec3 uC2;
uniform vec3 uSky;uniform vec3 uGnd;uniform vec3 uEye;uniform float uAlpha;uniform float uEmi;uniform vec3 uClip;uniform vec3 uClipLo;uniform float uClipOn;uniform vec4 uSeam;uniform float uChar;uniform float uBack;uniform float uReference;uniform float uPaint;uniform float uRefHull;uniform float uHullLength;uniform float uFlash;uniform vec4 uEmiTint;
uniform vec3 uLightCol;uniform float uLightK;uniform float uPortK;uniform vec2 uPix;uniform float uSkinScale;uniform vec4 uBlast;uniform vec3 uBlastC;
uniform sampler2D uShadow;uniform mat4 uShM;uniform vec4 uShTile;uniform vec4 uShK;uniform vec2 uLook;uniform vec4 uStation;
// 2026-12-27 Where a unit still fighting was struck (up to 8 places): uBurn: the place in the model's own frame and how far the soot reaches; uBurnK: how black it is, how hot it still is.
uniform float uBurnN;uniform vec4 uBurn[8];uniform vec2 uBurnK[8];
varying vec3 vN;varying vec2 vUv;varying vec4 vCol;varying vec3 vW;varying vec3 vS;varying vec3 vNS;varying vec3 vSD;
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
#ifdef GL_FRAGMENT_PRECISION_HIGH
float sootHash(vec3 p){p=fract(p*0.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float sootNoise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
 return mix(mix(mix(sootHash(i),sootHash(i+vec3(1,0,0)),f.x),mix(sootHash(i+vec3(0,1,0)),sootHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(sootHash(i+vec3(0,0,1)),sootHash(i+vec3(1,0,1)),f.x),mix(sootHash(i+vec3(0,1,1)),sootHash(i+vec3(1,1,1)),f.x),f.y),f.z);}
// x: soot, y: glow. Each mark is thrown out in rays of uneven length from a blackened middle, broken up by patches.
vec2 burnt(vec3 p){vec2 o=vec2(0.0);for(int i=0;i<8;i++){vec4 b=uBurn[i];if(b.w<=0.0)continue;vec3 d=p-b.xyz;float q=length(d)/b.w;if(q>=1.0)continue;
 float ray=sootNoise(d/max(length(d),1e-4)*3.4+b.xyz*0.37+7.0),bit=sootNoise(d/b.w*7.0+b.xyz+19.0),e=q/(0.50+0.50*ray);
 o.x=max(o.x,uBurnK[i].x*(1.0-smoothstep(0.30,1.0,e+0.45*(bit-0.5))));o.y+=uBurnK[i].y*(1.0-smoothstep(0.02,0.26,q+0.24*(bit-0.5)));}return o;}
// How far this place runs across the picture while the shutter is open, against the unit the camera follows (uMove: the way it goes in that time, w: 0 it need not be looked at; uVPn, uVPo: the view now and then;
// uView: half the picture over the longest streak): kept in the picture's alpha for the last pass. 1: stands still; 2…241: one of 16 ways and 15 lengths; 0 is left for what is no unit.
uniform vec4 uMove;uniform mat4 uVPn;uniform mat4 uVPo;uniform vec2 uView;
float streak(){vec4 a=uVPn*vec4(vW,1.0),b=uVPo*vec4(vW-uMove.xyz,1.0);if(a.w<=0.0||b.w<=0.0)return 1.0/255.0;vec2 v=(a.xy/a.w-b.xy/b.w)*uView;float l=length(v);if(l<0.034)return 1.0/255.0;
 return (2.0+mod(floor(fract(atan(v.y,v.x)/3.14159265+1.0)*16.0+0.5),16.0)*15.0+floor(min(l,1.0)*14.0+0.5))/255.0;}
#endif
// The battle-station skin (paint 'station'; uStation: the sphere's centre and radius in the ship's frame). Rows of
// plating blocks run round the sphere between lighter lanes, nine degrees of latitude to a row, each row with its own
// count of blocks; a block is darker than the lanes and is divided again into panels. Windows light some blocks.
// The layout was written for this game after looking at a published model of the station (not copied from it).
// x: the tone of the surface (1 on a lane), y: window light. d: the direction from the centre, mpp: metres a pixel.
vec2 stationSkin(vec3 d,float mpp){
 float lat=asin(clamp(d.y,-1.0,1.0))*57.29578,al=abs(lat),lon=atan(d.z,d.x)*0.15915494+0.5,hemi=d.y<0.0?17.0:0.0;
 if(al>85.5)return vec2(0.87,0.0);
 float row=floor(al/9.0),fy=fract(al/9.0),h0=hash12(vec2(row+hemi,3.0));
 float n=max(4.0,floor((12.0+22.0*h0)*cos((row+0.5)*0.15708)));float u=lon*n,col=floor(u),fx=fract(u);
 vec2 id=vec2(col,row+hemi);float h1=hash12(id+vec2(5.0,11.0)),h2=hash12(id+vec2(23.0,7.0));
 float gx=0.05+0.10*h1,gy=0.07+0.05*h2;
 float inside=step(gx,fx)*step(fx,1.0-gx)*step(gy,fy)*step(fy,1.0-gy);if(h2>0.7&&abs(fy-0.5)<0.035)inside=0.0;
 float cell=uStation.w*0.05236,fine=1.0-smoothstep(cell*0.03,cell*0.25,mpp);
 vec2 sub=vec2(fx*(3.0+floor(h2*4.0)),fy*3.0),sid=floor(sub),sf=fract(sub);
 float tone=0.80+0.07*h1+fine*(hash12(sid+id*7.0)-0.5)*0.07-fine*(1.0-step(0.03,sf.x)*step(0.03,sf.y))*0.05;
 vec2 lg=vec2(fx,fy)*24.0,lid=floor(lg),lf=fract(lg);float lc=cell/8.0;
 float on=step(0.25,h1)*step(0.93,hash12(lid+id*13.0));
 float dot_=on*step(0.36,lf.x)*step(lf.x,0.64)*step(0.36,lf.y)*step(lf.y,0.64)*(1.0-smoothstep(lc*0.4,lc*1.6,mpp));
 float far=step(0.25,h1)*0.006*smoothstep(lc*0.4,lc*1.6,mpp);
 return vec2(mix(1.0,tone,inside),inside*(dot_+far));
}
vec2 plateFootprint(vec2 p){
#ifdef ARMOR_DERIVATIVES
 return max(abs(dFdx(p))+abs(dFdy(p)),vec2(0.0001));
#else
 float mpp=uPix.y>0.0?uPix.y:length(uEye-vW)*uPix.x;
 float facing=max(0.08,abs(dot(normalize(vN),normalize(uEye-vW))));
 return vec2(max(0.0001,mpp/facing));
#endif
}
vec3 filteredDeckPlate(vec3 fine,vec2 p){
 // Mipmaps integrate the actual interlocking outlines, including inspection
 // panels. A grazing footprint fades their contrast before aliasing can turn
 // the joints into a false diagonal network; the old grid never returns.
 vec2 fp=plateFootprint(p);vec3 armor=texture2D(uArmorTex,p/192.0).rgb;
 float contrast=1.0-smoothstep(3.5,16.0,max(fp.x,fp.y));
 return mix(vec3(0.815),armor,contrast);
}
// v20.2 The key light's shadow, from the ship's depth map seen from the light in the mesh's own
// frame (uShM), four texels blended for a clean edge; 1 lit, 0 shadowed. uShK: on, texel (atlas
// UV), depth bias, normal offset (m). The bias grows on faces turned away from the light.
float unpackD(vec4 v){return dot(v,(255.0/256.0)/vec4(16777216.0,65536.0,256.0,1.0));}
float shadowK(vec3 nl,float ndl){
 vec4 c=uShM*vec4(vS+nl*uShK.w,1.0);vec3 s=c.xyz*0.5+0.5;
 if(s.x<=0.0||s.y<=0.0||s.x>=1.0||s.y>=1.0||s.z>=1.0)return 1.0;
 float z=s.z-uShK.z*(1.0+min(4.0,sqrt(max(0.0,1.0-ndl*ndl))/max(ndl,0.05)));
 vec2 t=(uShTile.xy+s.xy*uShTile.zw)/uShK.y-0.5,f=fract(t),b=(floor(t)+0.5)*uShK.y;float e=uShK.y;
 float a0=step(z,unpackD(texture2D(uShadow,b))),a1=step(z,unpackD(texture2D(uShadow,b+vec2(e,0.0))));
 float a2=step(z,unpackD(texture2D(uShadow,b+vec2(0.0,e)))),a3=step(z,unpackD(texture2D(uShadow,b+vec2(e,e))));
 return mix(mix(a0,a1,f.x),mix(a2,a3,f.x),f.y);
}
// Ports on vertical walls (trenches, superstructure sides) in the ship's own
// frame: decks 8 m apart, ports 4 m apart, lit in clusters; unlit ports read as
// dark slots. Past the size of a pixel the ports give way to sparse lights kept
// a pixel or two wide, as distant ships look in the films. x: lit, y: dark slot.
vec2 shipLights(vec3 ns){
 float wall=1.0-smoothstep(0.28,0.42,abs(ns.y));if(wall<=0.0)return vec2(0.0);
 float u=abs(ns.z)>abs(ns.x)?vS.x:vS.z;float v=vS.y;float mpp=uPix.y>0.0?uPix.y:length(uEye-vW)*uPix.x;
 vec2 g=vec2(u/4.0,v/8.0);vec2 id=floor(g);vec2 f=fract(g);
 float blk=step(0.42,hash12(floor(vec2(u/28.0,v/24.0))+vec2(7.0,3.0)));
 float on=blk*step(0.55,hash12(id));
 float box=step(0.3,f.x)*step(f.x,0.7)*step(0.44,f.y)*step(f.y,0.56)*(1.0-smoothstep(0.35,1.1,mpp))*wall;
 vec2 G=vec2(u/34.0,v/16.0);vec2 ID=floor(G);float pb=step(0.8,hash12(ID+vec2(13.0,5.0)));vec2 ctr=(ID+vec2(0.5))*vec2(34.0,16.0);
 float r=max(1.0,mpp*1.15);float dd=length(vec2(u,v)-ctr);float far=pb*(1.0-smoothstep(r*0.45,r,dd))*smoothstep(0.5,1.6,mpp)*(1.0-smoothstep(7.0,12.0,mpp))*wall;
 return vec2(on*box*2.4+far*2.0,box*(1.0-on));
}
#ifdef WRECK
// 2026-12-25 A piece of a broken ship. The ship is parted into cells: a point belongs to the seed nearest to it once the place itself has been pushed about by noise, so that the two sides of a tear are the same line seen
// from either piece. All in shares of the ship's half length about its middle (uCellO). uCell: 1 where the tear runs through what is drawn (0: wholly inside), how far it wanders, how far its glow reaches, the time.
// uSeed0: this piece's own seed, w: how hot its edges are; uSeeds: the others, w: 1/(2 × the distance to ours), 0 for none. uEyeQ: the eye in the same measure, w: metres to one of it.
uniform vec4 uCell;uniform vec4 uSeed0;uniform vec4 uSeeds[7];uniform vec4 uEyeQ;varying vec3 vQ;
vec3 h33(vec3 p){p=fract(p*vec3(0.1031,0.1030,0.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
vec3 wn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
 return mix(mix(mix(h33(i),h33(i+vec3(1,0,0)),f.x),mix(h33(i+vec3(0,1,0)),h33(i+vec3(1,1,0)),f.x),f.y),mix(mix(h33(i+vec3(0,0,1)),h33(i+vec3(1,0,1)),f.x),mix(h33(i+vec3(0,1,1)),h33(i+vec3(1,1,1)),f.x),f.y),f.z)-0.5;}
// the long wander of the tear, its teeth, and the plates and frames it runs along; no longer than uCell.y in all
vec3 torn(vec3 q){return q+uCell.y*(1.05*wn(q*6.0+31.0)+0.42*wn(q*23.0+57.0)+0.40*(h33(floor(q*vec3(38.0,60.0,38.0))+91.0)-0.5));}
// how far inside this piece's cell a place is (the distance to the nearest plane midway to another seed)
float cellIn(vec3 q){float e=9.0;vec3 a=q-uSeed0.xyz;float a2=dot(a,a);for(int i=0;i<7;i++){vec4 s=uSeeds[i];if(s.w>0.0){vec3 b=q-s.xyz;e=min(e,(dot(b,b)-a2)*s.w);}}return e;}
// the colour of what glows, t: 1 white hot … 0 out
vec3 glowing(float t){return vec3(1.6*smoothstep(0.02,0.42,t),1.15*smoothstep(0.16,0.85,t),0.9*smoothstep(0.55,1.0,t));}
#ifdef GL_FRAGMENT_PRECISION_HIGH
// What stands behind a tear. The hull is a shell; its far wall, seen from inside, is painted with the decks and rooms that the cut through the cell's side lays open: the look from the eye enters the cell at E, and from
// there runs into the room behind it, to the first deck, bulkhead or frame. m: metres a pixel. Nothing (alpha 0) when the eye is in the cell itself, looking in at a hangar.
vec4 cutaway(vec3 q,float mpp){
 vec3 d=q-uEyeQ.xyz;float t0=0.0;for(int i=0;i<7;i++){vec4 s=uSeeds[i];if(s.w>0.0){vec3 a=uEyeQ.xyz-uSeed0.xyz,b=uEyeQ.xyz-s.xyz,a1=q-uSeed0.xyz,b1=q-s.xyz;float fe=(dot(b,b)-dot(a,a))*s.w,fq=(dot(b1,b1)-dot(a1,a1))*s.w;if(fe<0.0&&fq>fe)t0=max(t0,fe/(fe-fq));}}
 if(t0<=0.0||t0>=1.0)return vec4(0.0);
 vec3 E=uEyeQ.xyz+d*t0,M=E*uEyeQ.w,r=normalize(d);vec3 jog=(wn(E*23.0+57.0)+0.5*wn(E*61.0))*uCell.y*uEyeQ.w;M+=r*dot(jog,vec3(0.35));
 float H=8.0*exp2(ceil(log2(max(1.0,mpp*7.0/8.0))));vec3 S=vec3(3.0*H,H,2.0*H),g=M/S,f=fract(g),id=floor(g);/* decks 8 m apart, further where that is under seven pixels */
 vec3 t=(step(vec3(0.0),r)-f)*S/(sign(r)*max(abs(r),vec3(1e-4)));float D=min(t.x,min(t.y,t.z));
 float side=D==t.y?(r.y<0.0?0.9:0.45):0.65,h=h33(id+7.0).x,burn=step(0.90,h)*(0.6+0.4*sin(uCell.w*(3.0+5.0*h)+h*40.0));
 vec2 edge=min(f.yx,1.0-f.yx)*vec2(S.y,S.x)/max(vec2(0.055*H,0.10*H),vec2(0.75*mpp));float plate=1.0-min(smoothstep(0.6,1.4,edge.x),smoothstep(0.6,1.4,edge.y));/* the cut ends of decks and bulkheads */
 float dim=exp(-D/(1.6*H));vec3 room=vec3(0.030,0.027,0.026)*side*dim+glowing(0.45*uSeed0.w+0.22)*burn*uSeed0.w*side*dim;
 float hot=uSeed0.w*smoothstep(-0.12,0.34,wn(E*9.0+5.0).x+0.35*wn(E*31.0).y);return vec4(mix(room,vec3(0.055,0.050,0.047)*(0.6+0.4*side)+glowing(0.75*hot)*hot,plate),1.0);}
#endif
#endif
void main(){
if(uClipOn>0.5&&(vS.x>uClip.x||vS.y>uClip.y||vS.z>uClip.z||vS.x<uClipLo.x||vS.y<uClipLo.y||vS.z<uClipLo.z))discard;
#ifdef WRECK
float cellE=9.0;if(uCell.x>0.5){cellE=cellIn(torn(vQ));if(cellE<0.0)discard;}
#endif
vec3 n=normalize(vN),ns=normalize(vNS);vec2 materialUV=vUv;
bool equipmentPlain=vCol.a>248.5/255.0&&vCol.a<249.5/255.0;
bool equipmentTexture=vCol.a>249.5/255.0&&vCol.a<250.5/255.0;
bool armorSurface=vCol.a>250.5/255.0&&vCol.a<251.5/255.0;
bool plainSurface=vCol.a>251.5/255.0&&vCol.a<252.5/255.0;
// 247: equipment in the structures' skin (2026-12-17, user「白いところは構造物と同じスキンでそのまま色も変えられるように」).
// Equipment (247, 249, 250) never shows ports or lit windows (user「武装やレーダー系には窓を書かないようにして」).
bool equipmentSkin=vCol.a>246.5/255.0&&vCol.a<247.5/255.0;bool noWindow=equipmentPlain||equipmentTexture||equipmentSkin;
// Deck/sloped panels retain ship X/Z alignment. A wall uses a truly
// horizontal tangent and absolute height, consistently across triangles.
vec2 armorP=vS.xz;if(abs(ns.y)<abs(ns.x)||abs(ns.y)<abs(ns.z))armorP=vec2(dot(vS.xz,normalize(vec2(ns.z,-ns.x))),vS.y);
vec3 tx=texture2D(uTex,materialUV).rgb;float mask=max(max(texture2D(uEmiTex,materialUV).r,texture2D(uEmiTex,materialUV).g),texture2D(uEmiTex,materialUV).b);float lit=smoothstep(0.035,0.18,mask);if(uReference>0.5&&uReference<1.5)tx=mix(tx,vec3(0.48,0.50,0.51),lit);if(uReference>0.5){bool red=tx.r>tx.g*1.35&&tx.r>tx.b*1.25;if(uPaint<0.5&&red)tx=vec3(min(0.8,tx.r*1.3));if(uPaint>1.5)tx*=uReference>1.5?mix(0.62,1.0,lit):0.62;else if(uPaint>0.5&&uRefHull>0.5&&vS.x>uHullLength*.52&&abs(vS.z)<(uHullLength-vS.x)*.065&&n.y>.4)tx*=vec3(.7,.28,.31);}
if((uSkinScale>0.0&&armorSurface)||equipmentSkin)tx=filteredDeckPlate(tx,armorP);
// Vertex byte 254 marks non-habitable solar surfaces; their frame shares the same material flag.
bool solarSurface=vCol.a>253.5/255.0&&vCol.a<254.5/255.0;
bool surfacePort=vCol.a>252.5/255.0&&vCol.a<253.5/255.0;
if(surfacePort&&uPortK<=0.0)discard;
if(equipmentPlain||surfacePort)tx=vec3(1.0);
bool decalSurface=vCol.a>247.5/255.0&&vCol.a<248.5/255.0;if(decalSurface){vec4 dt=texture2D(uTex,vUv);if(dt.a<0.5)discard;tx=dt.rgb;}
vec3 vc=uReference>0.5&&!equipmentPlain&&!equipmentSkin?vCol.rgb*2.0:vCol.rgb;vec3 base=vc*vc*tx*tx;
vec2 soot=vec2(0.0);
#ifdef GL_FRAGMENT_PRECISION_HIGH
if(uBurnN>0.5){soot=burnt(vS);base=mix(base,base*0.05+vec3(0.0022,0.0019,0.0017),soot.x);}
#endif
// The station's outer skin (from 0.8% of the sphere's radius below it to 0.4% above it): the plating
// pattern, and the sphere's own normal in place of the facets'.
float stGlow=0.0;
if(uStation.w>0.0&&gl_FrontFacing){vec3 sp=vS-uStation.xyz;float sr=length(sp)/uStation.w,skin=smoothstep(0.9905,0.9935,sr)*(1.0-smoothstep(1.004,1.0045,sr));/* the hemispheres are half-ellipsoids up to 0.23% outside the sphere */
 if(skin>0.0){float mppS=uPix.y>0.0?uPix.y:length(uEye-vW)*uPix.x;vec2 st=stationSkin(sp/max(length(sp),1.0),mppS);base*=mix(1.0,st.x*st.x,skin);stGlow=st.y*skin;n=normalize(mix(n,normalize(vSD),skin));}
 // Below the skin, a face that looks outward (the dish, the trench floor) is ringed: bands of equal depth.
 else if(sr>0.84&&sr<0.9905&&dot(normalize(vNS),sp)>0.5*length(sp)){float rg=fract((sr-0.84)*70.0);base*=0.78+0.22*step(0.12,rg)*(0.9+0.1*step(0.5,fract((sr-0.84)*17.5)));}}float ao=equipmentPlain||equipmentTexture||equipmentSkin||solarSurface||surfacePort||armorSurface||plainSurface?1.0:vCol.a;
float ef=1.0;
if(!gl_FrontFacing){n=-n;ef=0.0;if(uBack<0.5){base=vec3(0.085,0.092,0.10);}else{base*=0.62;}}
vec3 amb=mix(uGnd,uSky,n.y*0.5+0.5)*ao;float d1=max(dot(n,uL1),0.0);float d2=max(dot(n,uL2),0.0);
float sh=1.0;if(uShK.x>0.5&&d1>0.0)sh=shadowK(normalize(vNS)*(gl_FrontFacing?1.0:-1.0),d1);d1*=sh;
vec3 V=normalize(uEye-vW);vec3 H=normalize(uL1+V);float sp=pow(max(dot(n,H),0.0),40.0)*0.22;
// 2026-12-27 In the sharp sun of space (uLook.x 2): a tighter, stronger glint, uneven from plate to plate, and far brighter where the light skims the hull toward the eye (Fresnel).
if(uLook.x>1.0){float nh=max(dot(n,H),0.0),lu=dot(tx,vec3(0.333)),f=1.0-max(dot(V,H),0.0),f2=f*f;sp=mix(sp,(0.50*pow(nh,110.0)+0.10*pow(nh,16.0))*(0.35+1.3*lu*lu)*(1.0+14.0*f2*f2*f)*step(0.001,d1),uLook.x-1.0);}
sp*=ao*ef*sh*(1.0-0.9*soot.x);
vec3 c=base*(amb+uC1*d1*(0.6+0.4*ao)+uC2*d2*ao)+uC1*sp;vec3 e=texture2D(uEmiTex,materialUV).rgb;if(uEmiTint.w>0.5){float l=dot(e,vec3(0.3,0.5,0.2));e=mix(uEmiTint.rgb*min(1.0,l*1.3),vec3(l),smoothstep(0.86,1.0,l)*0.7);}if(!noWindow)c+=e*e*uEmi*ef;
if(uLightK>0.0&&ef>0.5&&!solarSurface&&!noWindow){vec2 pl=shipLights(normalize(vNS));c*=1.0-0.5*pl.y;float lk=uLightK*pl.x*(1.0-soot.x);c=mix(c,uLightCol,clamp(lk,0.0,1.0))+uLightCol*(max(0.0,lk-1.0)*0.25);}
if(stGlow>0.0)c+=vec3(1.0,0.95,0.82)*stGlow*(1.0-min(1.0,d1*3.0))*0.9;
// Installed ports and thin-armor light points share one emissive mesh batch.
if(surfacePort&&ef>0.5)c+=vc*vc*uLightCol*uPortK*1.5;
// A wreck: plating scorched in patches, and the edges where it broke glowing hot.
if(uChar>0.0){float sc=hash12(floor(vS.xz/9.0))*0.5+hash12(floor(vS.xy/23.0+vec2(3.0)))*0.5;c*=1.0-uChar*(0.45+0.4*sc);}
if(uSeam.w>0.0){float sd=min(abs(vS.x-uSeam.x),abs(vS.x-uSeam.y)),g=uSeam.w*(1.0-smoothstep(0.0,uSeam.z,sd))*(0.75+0.25*hash12(floor(vS.yz/4.0)));c=c*(1.0-0.6*g)+vec3(1.0,0.42,0.12)*g*1.6;}
#ifdef WRECK
#ifdef GL_FRAGMENT_PRECISION_HIGH
if(!gl_FrontFacing&&uBack<0.5){vec4 cut=cutaway(vQ,uPix.y>0.0?uPix.y:length(uEye-vW)*uPix.x);c=mix(c*0.35,cut.rgb,cut.a);}
#endif
if(uChar>0.0){float so=smoothstep(-0.10,0.20,wn(vQ*3.1+7.0).x+0.55*wn(vQ*11.0+3.0).y);c*=1.0-uChar*(0.10+0.72*max(so,0.9*(1.0-smoothstep(0.0,0.13,cellE))));}/* soot in patches, and along the tears */
if(cellE<9.0){float w=uCell.z,k=wn(vQ*47.0).x+0.5,e=cellE/w-0.5*k;c*=0.12+0.88*smoothstep(0.2,3.2,e+1.2*k);float g=uSeed0.w*(1.0-smoothstep(0.0,1.0,e));c+=glowing(g*(0.75+0.5*k))*g*1.5;}
#endif
#ifdef GL_FRAGMENT_PRECISION_HIGH
if(uBlast.w>0.0){vec3 bl=uBlast.xyz-vW;float b2=dot(bl,bl);c+=base*uBlastC*(0.18+0.82*max(dot(n,bl)/sqrt(b2+1.0),0.0))*uBlast.w/(b2+0.06*uBlast.w);}/* 2026-12-25 the light of a blast: as strong as the sun at the distance √w */
#endif
c+=vec3(1.0,0.30,0.06)*min(soot.y,1.0)*0.7;
c=mix(c,vec3(0.72,0.86,1.0),clamp(uFlash,0.0,1.0));
// v20.2 The lit looks roll the highlights off like film (ACES fit) so a strong key light keeps its whites.
if(uLook.x>0.5){c*=uLook.y;c=(c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14);}
float alpha=uAlpha;
#ifdef GL_FRAGMENT_PRECISION_HIGH
if(uMove.w>0.5)alpha=streak();
#endif
gl_FragColor=vec4(sqrt(max(c,vec3(0.0))),alpha);}`;
// v20.2 The shadow pass: depth seen from the key light, packed into RGBA (WebGL 1 everywhere).
const VS_SHADOW = `attribute vec3 aPos;uniform mat4 uSM;varying float vZ;void main(){vec4 p=uSM*vec4(aPos,1.0);vZ=clamp(p.z*0.5+0.5,0.0,0.99999);gl_Position=p;}`;
const FS_SHADOW = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying float vZ;void main(){vec4 r=vec4(fract(vZ*vec3(16777216.0,65536.0,256.0)),vZ);r.yzw-=r.xyz*(1.0/256.0);gl_FragColor=r*(256.0/255.0);}`;
// Ray shields: premultiplied output blended with (ONE, ONE_MINUS_SRC_ALPHA). The
// field adds a blue-white glow with drifting filaments and only lightly tints
// what lies behind; the halo (vertex alpha 0) is purely additive; a legacy
// strip (alpha ~0.5) also darkens the plating so it reads as an opening.
const FS_RAY = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 uEye;uniform float uTime;uniform float uAlpha;uniform vec3 uClip;uniform float uClipOn;
varying vec3 vN;varying vec2 vUv;varying vec4 vCol;varying vec3 vW;varying vec3 vS;
float h3(vec3 p){p=fract(p*0.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){
 if(uClipOn>0.5&&(vS.x>uClip.x||vS.y>uClip.y||vS.z>uClip.z))discard;
 float e=1.0-clamp(vUv.x,0.0,1.0);
 float flick=0.93+0.07*sin(uTime*8.0+dot(vS,vec3(0.031,0.047,0.023)));
 if(vCol.a<0.25){float g=e*e*0.5+pow(e,7.0)*0.9;gl_FragColor=vec4(mix(vec3(0.30,0.56,1.0),vec3(0.84,0.95,1.0),e*e)*g*flick*uAlpha,0.0);return;}
 vec3 n=normalize(vN),V=normalize(uEye-vW);float fr=1.0-abs(dot(n,V));fr*=fr;
 vec3 q=vS*0.045;
 float a1=vn(q+vec3(0.0,uTime*0.35,uTime*0.2)),a2=vn(q*2.3+vec3(uTime*0.5,0.0,-uTime*0.3)+a1*1.7);
 float fil=pow(1.0-abs(a2*2.0-1.0),8.0);
 float band=0.5+0.5*sin(dot(vS,vec3(0.073,0.046,0.06))-uTime*2.2),scan=0.5+0.5*sin(dot(vS,vec3(0.61,0.43,0.52))+uTime*3.0);
 float rim=e*e*0.75+pow(e,9.0)*1.5;
 float I=(0.07+0.08*a1+0.24*fil+0.05*band+0.04*scan+0.25*fr+rim)*flick;
 vec3 c=mix(vec3(0.22,0.50,1.0),vec3(0.82,0.94,1.0),clamp(rim*0.7+fil*0.5,0.0,1.0))*I;
 float cover=vCol.a<0.75?0.86:0.06+0.06*a1;
 gl_FragColor=vec4(c*uAlpha,cover*uAlpha);}`;
const VS_LINE = `attribute vec3 aPos;attribute vec4 aCol;uniform mat4 uVP;uniform vec3 uOff;varying vec4 vC;
void main(){vC=aCol;gl_Position=uVP*vec4(aPos+uOff,1.0);}`;
const FS_LINE = `precision mediump float;varying vec4 vC;uniform float uA;void main(){gl_FragColor=vec4(vC.rgb,vC.a*uA);}`;
const VS_PT = `attribute vec3 aPos;attribute vec4 aCol;attribute float aSize;uniform mat4 uVP;uniform vec3 uOff;uniform float uScale;uniform float uMin;varying vec4 vC;
void main(){vC=aCol;vec4 p=uVP*vec4(aPos+uOff,1.0);gl_Position=p;gl_PointSize=uScale>0.0?max(uMin,aSize*uScale/max(p.w,0.001)):aSize*uMin;}`;
const FS_PT = `precision mediump float;varying vec4 vC;void main(){float d=length(gl_PointCoord-vec2(0.5))*2.0;float a=1.0-smoothstep(0.0,1.0,d);a*=a;gl_FragColor=vec4(vC.rgb*a*vC.a,1.0);}`;
// 2026-12-24 Bars of light (the bolts of a gun with a color of its own, and the glow on its muzzle): each a flat strip turned to the eye with round ends, even from end to end round a white-hot middle
// (.42 of its width) and laid over what is behind it, so that a red one stays red by day. aAt: the side (±1), the end (±1 beyond it, 0 along the bar), half the width; uPx: the least half width, as a share of the distance.
const VS_BAR = `attribute vec3 aPos;attribute vec3 aDir;attribute vec3 aAt;attribute vec4 aCol;uniform mat4 uVP;uniform vec3 uEye;uniform float uPx;varying vec2 vQ;varying vec4 vC;
void main(){vec3 e=aPos-uEye,s=cross(aDir,e);if(dot(s,s)<1e-8*dot(e,e))s=cross(e,vec3(0.31,0.94,0.14));vQ=aAt.xy;vC=aCol;gl_Position=uVP*vec4(aPos+(normalize(s)*aAt.x+normalize(cross(e,s))*aAt.y)*max(aAt.z,length(e)*uPx),1.0);}`;
const FS_BAR = `precision mediump float;varying vec2 vQ;varying vec4 vC;float g(float d){float a=1.0-smoothstep(0.0,1.0,d);return a*a;}
void main(){float d=length(vQ),o=g(d),c=g(d/0.42);gl_FragColor=vec4((vC.rgb*o+mix(vC.rgb,vec3(1.0),0.72)*c)*vC.a,min(1.0,o+c)*vC.a);}`;
// Column-major rotation about +Y matching the old yaw-only transform.
function yawMatrix(t){const c=Math.cos(t),s=Math.sin(t);return [c,0,s,0,1,0,-s,0,c];}
function mat3Mul(A,B){const o=new Array(9);for(let c=0;c<3;c++)for(let r=0;r<3;r++)o[c*3+r]=A[r]*B[c*3]+A[3+r]*B[c*3+1]+A[6+r]*B[c*3+2];return o;}
const MAT3_I=[1,0,0,0,1,0,0,0,1];
// Reject only a complete uploaded mesh outside one camera clip plane. These
// are rendering bounds, not replacement geometry for selection or physics.
// Use the vertex shader's exact scale/centre/rotation/translation order so
// fleet poses, moving turrets and mirrored previews keep their visible faces.
function meshOutsideView(renderer,mesh,matrix,scale){
 const b=mesh.bb,V=matrix?.VP;if(!b||b.length!==6||!V||V.length!==16||!b.every(Number.isFinite)||b.some((v,i)=>i<3&&v>b[i+3]))return false;
 const center=renderer.modelCenter||[0,0,0],R=renderer.modelRot||(renderer.modelYaw?yawMatrix(renderer.modelYaw):MAT3_I),off=renderer.off||[0,0,0],s=scale||[1,1,1];let outside=63;
 // Include terms before cancellation: GPU float32 arithmetic can differ from
 // CPU doubles when a large local coordinate is close to the model centre.
 const ax=Math.max(Math.abs(b[0]*s[0]),Math.abs(b[3]*s[0]))+Math.abs(center[0]),ay=Math.max(Math.abs(b[1]*s[1]),Math.abs(b[4]*s[1]))+Math.abs(center[1]),az=Math.max(Math.abs(b[2]*s[2]),Math.abs(b[5]*s[2]))+Math.abs(center[2]),
  wx=Math.abs(R[0])*ax+Math.abs(R[3])*ay+Math.abs(R[6])*az+Math.abs(off[0]),wy=Math.abs(R[1])*ax+Math.abs(R[4])*ay+Math.abs(R[7])*az+Math.abs(off[1]),wz=Math.abs(R[2])*ax+Math.abs(R[5])*ay+Math.abs(R[8])*az+Math.abs(off[2]),
  slack=1e-5*Math.max(1,...[0,1,2,3].map(i=>Math.abs(V[i])*wx+Math.abs(V[4+i])*wy+Math.abs(V[8+i])*wz+Math.abs(V[12+i])));
 if(!Number.isFinite(slack))return false;
 for(let corner=0;corner<8;corner++){
  const x=b[corner&1?3:0]*s[0]-center[0],y=b[corner&2?4:1]*s[1]-center[1],z=b[corner&4?5:2]*s[2]-center[2],
   px=R[0]*x+R[3]*y+R[6]*z+off[0],py=R[1]*x+R[4]*y+R[7]*z+off[1],pz=R[2]*x+R[5]*y+R[8]*z+off[2],
   cx=V[0]*px+V[4]*py+V[8]*pz+V[12],cy=V[1]*px+V[5]*py+V[9]*pz+V[13],cz=V[2]*px+V[6]*py+V[10]*pz+V[14],cw=V[3]*px+V[7]*py+V[11]*pz+V[15];
  if(!Number.isFinite(cx+cy+cz+cw))return false;
  outside&=(cx< -cw-slack?1:0)|(cx>cw+slack?2:0)|(cy< -cw-slack?4:0)|(cy>cw+slack?8:0)|(cz< -cw-slack?16:0)|(cz>cw+slack?32:0);
  if(!outside)return false;
 }
 return true;
}
// Coruscant for the trial flights: an analytic ecumenopolis sphere drawn per
// pixel behind the ship. Lengths are in planet radii to keep float precision.
const FS_PLANET = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform float uVeil;uniform mat4 uInv;uniform vec3 uEye;uniform vec3 uPC;uniform float uR;uniform vec3 uSun;uniform vec3 uSunCol;uniform float uPix;uniform float uKind;uniform vec3 uAxis;uniform vec2 uRing;uniform vec4 uLook;uniform vec4 uStar;uniform vec3 uStarCol;uniform sampler2D uCorDay;uniform sampler2D uCorAux;uniform float uCorOn;varying vec2 vP;
float h3(vec3 p){p=fract(p*0.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 x){float a=0.5,s=0.0;for(int i=0;i<5;i++){s+=a*vn(x);x*=2.03;a*=0.5;}return s;}
// Distance along the surface to a lattice of planes; the family nearly
// parallel to the ground is suppressed so the grid reads as streets.
float lines(vec3 q,vec3 n,float cell,float width,float foot){vec3 g=(0.5-abs(fract(q/cell)-0.5))*cell/sqrt(max(vec3(1e-4),1.0-n*n));float d=min(min(g.x,g.y),g.z);float w=max(width,foot*0.7);return (1.0-smoothstep(w*0.5,w,d))*clamp(width/w,0.0,1.0);}
// Lit or dark city blocks; below a pixel they average to their mean.
float blocks(vec3 q,vec3 n,float cell,float foot){vec3 id=floor(q/cell);float lit=smoothstep(0.5,0.95,h3(id+vec3(cell*0.013)));
 vec3 g=(0.5-abs(fract(q/cell)-0.5))*cell/sqrt(max(vec3(1e-4),1.0-n*n));float d=min(min(g.x,g.y),g.z),gap=smoothstep(cell*0.035,cell*0.075,d);
 return mix(0.2,lit*mix(0.5,1.0,gap),1.0-smoothstep(cell*0.3,cell*1.2,foot));}
// Coruscant: city blocks, arterial lanes and lit streets over the whole globe.
// The supplied Coruscant surface: equirectangular about the planet's axis, sampled with the seam kept off the
// texture's wrap (derivatives pick the continuous longitude where they are available).
void corTex(vec3 n,out vec3 day,out vec3 aux){
 vec3 a=normalize(uAxis),e1=normalize(abs(a.y)<0.99?cross(a,vec3(0.0,1.0,0.0)):cross(a,vec3(1.0,0.0,0.0))),e2=cross(a,e1);
 float u=atan(dot(n,e2),dot(n,e1))/6.2831853+0.5,v=0.5-asin(clamp(dot(n,a),-1.0,1.0))/3.14159265;
#ifdef PDERIV
 float u2=fract(u+0.5)-0.5;if(fwidth(u2)<fwidth(u))u=u2;
#endif
 day=texture2D(uCorDay,vec2(u,v)).rgb;aux=texture2D(uCorAux,vec2(u,v)).rgb;}
vec3 coruscant(vec3 n,float view,float foot,float sun,float day,float night){
 vec3 q=n*uR;
 mat3 R1=mat3(0.819,0.0,0.574,0.0,1.0,0.0,-0.574,0.0,0.819),R2=mat3(0.966,0.0,-0.259,0.0,1.0,0.0,0.259,0.0,0.966);
 vec3 q1=R1*q,n1=R1*n,q2=R2*q,n2=R2*n;
 float region=fbm(n*6.0+3.1),dens=fbm(n*30.0);
 float cluster=mix(0.5,vn(n*260.0)*0.6+vn(n*900.0+1.7)*0.4,1.0-smoothstep(2500.0,9000.0,foot));
 float density=(0.30+0.95*smoothstep(0.28,0.72,dens))*(0.55+0.7*region)*(0.3+1.4*smoothstep(0.25,0.8,cluster));
 float b1=blocks(q1,n1,2600.0,foot),b2=blocks(q1+vec3(311.0),n1,640.0,foot),b3=blocks(q2+vec3(57.0),n2,170.0,foot);
 float arter=lines(q2,n2,7000.0,140.0,foot)*mix(0.35,1.0,step(0.4,h3(floor(q2/7000.0)+vec3(5.0)))),street=lines(q1,n1,1300.0,26.0,foot);
 float lit=density*(0.55*b1+0.4*b2+0.3*b3)+arter*1.5+street*0.45*density;
 vec3 warm=mix(vec3(1.0,0.56,0.20),vec3(1.0,0.84,0.58),h3(floor(q1/2600.0)+vec3(7.0)));
 vec3 lightc=warm*lit;
 vec3 dayc=mix(vec3(0.30,0.31,0.33),vec3(0.56,0.54,0.50),0.35*b1+0.35*b2+0.3*b3)*(0.8+0.3*region);
 dayc*=1.0-0.45*arter-0.25*street;
 if(uCorOn>0.5){vec3 td,ta;corTex(n,td,ta);
  // From orbit the supplied surface shows; close in, the city grid keeps its own detail, tinted by it.
  float near=1.0-smoothstep(1500.0,9000.0,foot);vec3 tl=vec3(1.0,0.66,0.32)*ta.r*1.7;
  vec3 texc=td*(vec3(0.05)+uSunCol*(1.05*max(0.0,sun)))*day+tl*night+tl*0.05*day;
  vec3 proc=dayc*(vec3(0.05)+uSunCol*(1.05*max(0.0,sun)))*day*(0.5+1.4*dot(td,vec3(0.333)))+lightc*night*0.95*(0.25+2.5*ta.r);
  vec3 col=mix(texc,proc,near*0.7);
  vec3 cc=vec3(0.86,0.85,0.83)*(vec3(0.04)+uSunCol*max(0.0,sun))*(0.15+0.85*day);return mix(col,cc,ta.g*0.85);}
 return dayc*(vec3(0.05)+uSunCol*(1.05*max(0.0,sun)))*day+lightc*night*0.95+lightc*0.08*day;}
// Kuat: oceans, green and ochre continents, ice caps and cloud bands; the
// shipyard cities light the coasts at night.
vec3 kuat(vec3 n,float view,float foot,float sun,float day,float night,vec3 rd,vec3 sd,float wet,float cityK){
 float lat=abs(dot(n,uAxis)),cont=fbm(n*2.6+vec3(1.7)+sd)+0.32*fbm(n*8.0+vec3(4.0)+sd),land=smoothstep(0.5+wet,0.53+wet,cont),coast=smoothstep(0.47+wet,0.5+wet,cont)*(1.0-land);
 float ice=smoothstep(0.80,0.88,lat+0.06*fbm(n*11.0));
 vec3 ocean=mix(vec3(0.015,0.05,0.13),vec3(0.03,0.11,0.22),fbm(n*18.0)+coast*0.6);
 vec3 ground=mix(vec3(0.06,0.15,0.06),vec3(0.30,0.26,0.14),smoothstep(0.45,0.75,fbm(n*9.0+vec3(2.0))));
 vec3 g=mix(ocean,ground,land);g=mix(g,vec3(0.82,0.86,0.9),ice);
 float cl=smoothstep(0.52-wet,0.78-wet,fbm(n*6.0+vec3(0.0,3.0,1.0)+sd)+0.25*fbm(n*22.0));
 vec3 refl=reflect(rd,n);float spec=pow(max(0.0,dot(refl,uSun)),40.0)*(1.0-land)*(1.0-cl)*0.8;
 vec3 dayc=mix(g,vec3(0.92,0.94,0.97),cl*0.85)*(vec3(0.04)+uSunCol*(1.1*max(0.0,sun)))+uSunCol*vec3(1.0,0.95,0.85)*spec*day;
 float city=(land+coast*1.5)*(1.0-ice)*smoothstep(0.55,0.9,vn(n*140.0))*mix(0.35,1.0,smoothstep(0.6,0.9,vn(n*420.0)))*(1.0-cl*0.7);
 return dayc*day+vec3(1.0,0.72,0.42)*city*night*0.9*cityK;}
// The lamps of Kuat's night side (2026-12-25, user「クアットの造船リングや都市地形も」, after a picture): grains of gold in clusters, and here and there a town whose rings and ways are seen, round or six-cornered. A pattern: the towns one comes down to (TOWN) are not the same ones.
float kh(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float kuatLamps(vec3 n,float foot,float land){
 vec3 a=abs(n);vec2 f=a.x>a.y&&a.x>a.z?n.yz/n.x:a.y>a.z?n.zx/n.y:n.xy/n.z;float face=a.x>a.y&&a.x>a.z?1.0+step(0.0,n.x):a.y>a.z?3.0+step(0.0,n.y):5.0+step(0.0,n.z);vec2 g=f*7.0,c=floor(g);float s=0.0;
 for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){vec2 k=c+vec2(float(i),float(j)),w=k+face*17.0;float r1=kh(w);if(r1>0.22)continue;vec2 q=g-k-0.5-0.35*vec2(kh(w+3.1)-0.5,kh(w+7.7)-0.5);float R=0.20+0.26*kh(w+1.3),l=length(q),o=l,t=kh(w+5.9)*1.05,cs=cos(t),sn=sin(t);if(l>R*1.5)continue;vec2 p=vec2(cs*q.x+sn*q.y,cs*q.y-sn*q.x),b=abs(p);if(kh(w+9.3)<0.5)o=max(b.x,b.x*0.5+b.y*0.866);o/=R;
  float e=max(0.022,foot*7.0*1.2/R),line=0.0;for(int m=1;m<4;m++){float x=abs(o-float(m)*0.33);line=max(line,(1.0-smoothstep(e*0.4,e,x))*0.022/e);}float ray=min(b.x,min(abs(p.x*0.5-p.y*0.866),abs(p.x*0.5+p.y*0.866)))/R;line=max(line,(1.0-smoothstep(e*0.3,e*0.8,ray))*0.7*0.022/e*step(o,1.0));s+=line*1.9+0.16*(1.0-smoothstep(0.5,1.1,o))*step(0.45,vn(n*900.0))+0.5*exp(-o*o*30.0);}
 float l=clamp(log2(0.42/max(foot,1e-6)),4.0,10.6),k=exp2(floor(l)),fine=mix(smoothstep(0.60,0.82,vn(n*k+k)),smoothstep(0.60,0.82,vn(n*k*2.0+k*2.0)),fract(l));/* grains as fine as the picture shows them, from any height */
 float mass=smoothstep(0.50,0.78,vn(n*47.0+vec3(3.0))*0.62+vn(n*171.0+vec3(1.0))*0.38);return (s*(0.35+0.9*fine)+mass*(0.10+2.3*fine)+0.35*fine*smoothstep(0.80,0.95,fine)*smoothstep(0.35,0.6,vn(n*19.0)))*land;}
// A gas giant: cloud bands by latitude, sheared into eddies, with pale storms.
vec3 gasGiant(vec3 n,float sun){
 float lat=dot(n,uAxis),warp=fbm(n*3.0+vec3(2.0))-0.5;
 float b=lat*7.0+warp*1.6+0.35*fbm(n*vec3(9.0,2.0,9.0)+vec3(4.0));
 float band=0.5+0.5*sin(b*6.2831853),fine=fbm(vec3(b*6.0,n.x*3.0+n.z*3.0,warp*4.0));
 vec3 col=mix(vec3(0.50,0.32,0.20),vec3(0.82,0.66,0.46),band);col=mix(col,vec3(0.93,0.88,0.76),smoothstep(0.55,0.85,fine)*0.6);
 float storm=smoothstep(0.82,0.9,fbm(n*5.0+vec3(9.0,1.0,4.0)));col=mix(col,vec3(0.95,0.9,0.82),storm*0.7);
 return col*(vec3(0.02)+uSunCol*(1.05*max(0.0,sun)));}
// An ice world: snowfields, blue-grey pressure ridges and cracks, thin cloud.
vec3 iceWorld(vec3 n,float sun,float day,vec3 rd){
 float f=fbm(n*5.0+vec3(3.0)),cr=1.0-smoothstep(0.0,0.03,abs(fbm(n*14.0+vec3(2.0))-0.5));
 vec3 g=mix(vec3(0.70,0.78,0.86),vec3(0.93,0.96,1.0),smoothstep(0.35,0.7,f));g=mix(g,vec3(0.34,0.46,0.6),cr*0.65);
 float cl=smoothstep(0.62,0.86,fbm(n*7.0+vec3(5.0,1.0,2.0)));g=mix(g,vec3(0.97),cl*0.55);
 vec3 refl=reflect(rd,n);float spec=pow(max(0.0,dot(refl,uSun)),30.0)*(0.3+0.5*uLook.y)*(1.0-cl);
 g=mix(g,g*vec3(0.78,0.95,1.18)+vec3(0.0,0.03,0.06),uLook.y);
 float city=uLook.z*smoothstep(0.6,0.9,vn(n*150.0))*mix(0.3,1.0,smoothstep(0.6,0.9,vn(n*430.0)))*(1.0-cl*0.6);
 return g*(vec3(0.03)+uSunCol*max(0.0,sun))+uSunCol*spec*day+vec3(0.75,0.85,1.0)*city*(1.0-day)*0.8;}
// A barren world: dust plains, dark basalt and the rims of craters.
vec3 barren(vec3 n,float sun){
 float f=fbm(n*4.0+vec3(7.0)),m=fbm(n*11.0+vec3(1.0,9.0,3.0));
 vec3 g=mix(vec3(0.40,0.28,0.19),vec3(0.70,0.55,0.38),smoothstep(0.3,0.75,f));g=mix(g,vec3(0.20,0.17,0.15),smoothstep(0.6,0.74,m));
 vec3 q=n*16.0,fr=fract(q)-0.5;float h=h3(floor(q)),r=length(fr)*2.0,ring=step(0.62,h)*smoothstep(0.5,0.68,r)*(1.0-smoothstep(0.68,0.86,r));g*=1.0+0.4*ring-0.25*step(0.62,h)*(1.0-smoothstep(0.0,0.5,r));
 float gy=dot(g,vec3(0.33));g=uLook.y<0.5?g:uLook.y<1.5?vec3(gy)*vec3(0.95,0.97,1.02):uLook.y<2.5?vec3(gy)*vec3(0.5,0.5,0.56):g*vec3(1.25,0.62,0.55);
 return g*(vec3(0.03)+uSunCol*(1.05*max(0.0,sun)));}
// v22 A desert: dune fields and mesas (palette in uLook.y: tan, pale, red, white salt over red soil).
vec3 desert(vec3 n,float sun,float day){
 vec3 sd=vec3(uLook.x*1.7,uLook.x*2.3,uLook.x*0.9);float p=uLook.y;
 float f=fbm(n*3.5+sd),d2=fbm(n*16.0+sd*2.0),dune=0.5+0.5*sin(dot(n,vec3(37.0,11.0,23.0))+d2*9.0);
 vec3 a=p<0.5?vec3(0.80,0.64,0.42):p<1.5?vec3(0.72,0.68,0.60):p<2.5?vec3(0.74,0.42,0.25):vec3(0.94,0.94,0.96);
 vec3 b=p<0.5?vec3(0.56,0.41,0.25):p<1.5?vec3(0.48,0.45,0.40):p<2.5?vec3(0.46,0.22,0.14):vec3(0.66,0.20,0.14);
 vec3 g=mix(b,a,p>2.5?smoothstep(0.27,0.34,f):smoothstep(0.3,0.7,f));g*=0.88+0.12*dune;
 float mesa=smoothstep(0.62,0.7,fbm(n*7.0+sd+vec3(3.0)));g=mix(g,b*0.72,mesa*0.6);
 float cl=smoothstep(0.72,0.9,fbm(n*6.0+vec3(1.0,4.0,2.0)+sd))*uLook.z;g=mix(g,vec3(0.95),cl);
 return g*(vec3(0.03)+uSunCol*(1.05*max(0.0,sun)));}
// v22 An ocean world: open sea with shallow shelves, islands (uLook.y) and storm cloud (uLook.z).
vec3 oceanWorld(vec3 n,float sun,float day,vec3 rd){
 vec3 sd=vec3(uLook.x*1.3,uLook.x*0.7,uLook.x*2.1);
 float cont=fbm(n*3.0+sd)+0.35*fbm(n*11.0+sd),th=0.8-0.28*uLook.y,land=smoothstep(th,th+0.02,cont),shelf=smoothstep(th-0.08,th,cont)*(1.0-land);
 vec3 sea=mix(vec3(0.01,0.05,0.14),vec3(0.03,0.13,0.26),fbm(n*14.0+sd));sea=mix(sea,vec3(0.10,0.42,0.48),shelf*0.8);
 vec3 g=mix(sea,mix(vec3(0.16,0.30,0.10),vec3(0.70,0.66,0.50),smoothstep(0.0,0.02,th+0.02-cont)),land);
 float cl=smoothstep(0.6-0.22*uLook.z,0.82-0.2*uLook.z,fbm(n*5.0+vec3(2.0,0.0,5.0)+sd)+0.25*fbm(n*19.0));
 vec3 refl=reflect(rd,n);float spec=pow(max(0.0,dot(refl,uSun)),50.0)*(1.0-land)*(1.0-cl)*0.9;
 return mix(g,vec3(0.90,0.92,0.95),cl*0.9)*(vec3(0.04)+uSunCol*(1.1*max(0.0,sun)))+uSunCol*vec3(1.0,0.95,0.85)*spec*day;}
// v22 Forest, jungle, swamp or a dark world (uLook.y), with lakes and cloud (uLook.z).
vec3 forest(vec3 n,float sun,float day,vec3 rd){
 vec3 sd=vec3(uLook.x*1.1,uLook.x*2.7,uLook.x*1.9);float v=uLook.y;
 float f=fbm(n*4.0+sd),m=fbm(n*13.0+sd*1.3),cont=fbm(n*2.2+sd)+0.3*fbm(n*7.0+sd);
 vec3 c1=v<0.5?vec3(0.05,0.17,0.06):v<1.5?vec3(0.09,0.24,0.05):v<2.5?vec3(0.11,0.14,0.07):vec3(0.04,0.05,0.10);
 vec3 c2=v<0.5?vec3(0.17,0.28,0.11):v<1.5?vec3(0.30,0.40,0.10):v<2.5?vec3(0.24,0.23,0.12):vec3(0.10,0.10,0.18);
 vec3 g=mix(c1,c2,smoothstep(0.35,0.75,f));
 if(v>0.5&&v<1.5)g=mix(g,vec3(0.45,0.26,0.34),smoothstep(0.7,0.8,m)*0.45);
 float water=1.0-smoothstep(0.3,0.33,cont);vec3 wc=v>1.5&&v<2.5?vec3(0.06,0.08,0.05):vec3(0.02,0.07,0.14);g=mix(g,wc,water);
 float swamp=v>1.5&&v<2.5?1.0:0.0;
 float cl=smoothstep(0.58-0.16*swamp-0.12*uLook.z,0.82,fbm(n*6.0+vec3(0.0,3.0,1.0)+sd)+0.2*fbm(n*20.0));
 vec3 refl=reflect(rd,n);float spec=pow(max(0.0,dot(refl,uSun)),40.0)*water*(1.0-cl)*0.6;
 vec3 cloud=swamp>0.5?vec3(0.68,0.72,0.64):vec3(0.92,0.94,0.96);
 vec3 dayc=mix(g,cloud,cl*0.85)*(vec3(0.04)+uSunCol*(1.1*max(0.0,sun)))+uSunCol*vec3(1.0,0.95,0.85)*spec*day;
 float glow=v>2.5?smoothstep(0.62,0.9,vn(n*300.0))*(1.0-cl):0.0;
 return dayc*day+vec3(0.25,0.55,0.95)*glow*(1.0-day)*0.6;}
// v22 A volcanic world: dark crust and ash, rivers of lava glowing by day and night (uLook.y: how much).
vec3 lava(vec3 n,float sun,float day){
 vec3 sd=vec3(uLook.x*1.9,uLook.x*1.1,uLook.x*2.3);
 float f=fbm(n*5.0+sd),r=abs(fbm(n*9.0+sd*1.5)-0.5),w=0.03+0.03*uLook.y,flow=(1.0-smoothstep(0.0,w,r))*smoothstep(0.35,0.55,f);
 vec3 rock=mix(vec3(0.07,0.06,0.06),vec3(0.20,0.17,0.15),fbm(n*14.0+sd));
 float ash=smoothstep(0.7,0.88,fbm(n*6.0+vec3(4.0,1.0,2.0)+sd));vec3 g=mix(rock,vec3(0.35,0.32,0.30),ash*0.6);
 vec3 hot=mix(vec3(1.0,0.22,0.03),vec3(1.0,0.72,0.2),1.0-smoothstep(0.0,w*0.5,r))*flow;
 return g*(vec3(0.03)+uSunCol*max(0.0,sun))+hot*(0.55+0.45*(1.0-day));}
// The colour of each kind of world's air, and how much of it there is.
vec3 airCol(){return uKind<0.5?vec3(0.30,0.52,1.0):uKind<2.5?vec3(0.35,0.62,1.0):uKind<3.5?vec3(0.86,0.66,0.42):uKind<4.5?vec3(0.62,0.80,1.0):uKind<5.5?vec3(0.82,0.52,0.30):uKind<6.5?vec3(0.88,0.72,0.52):uKind<7.5?vec3(0.34,0.60,1.0):uKind<8.5?(uLook.y>1.5&&uLook.y<2.5?vec3(0.55,0.68,0.52):vec3(0.40,0.66,0.98)):vec3(0.95,0.45,0.22);}
float airK(){return uKind>8.5?0.55:uKind>7.5?1.0:uKind>6.5?1.0:uKind>5.5?0.65:uKind>4.5?0.35:uKind>3.5?0.75:1.0;}
// The orbital shipyard ring lies in the equatorial plane: three tracks of
// docks and trusswork, ribbed by segment joints, lit by the sun and by dock lights.
vec4 ring(vec3 rp,float dist){
 float r=length(rp),u=(r-uRing.x)/(uRing.y-uRing.x);
 vec3 e1=normalize(abs(uAxis.x)<0.9?cross(uAxis,vec3(1.0,0.0,0.0)):cross(uAxis,vec3(0.0,1.0,0.0))),e2=cross(uAxis,e1);
 float ang=atan(dot(rp,e2),dot(rp,e1)),foot=dist*uR*uPix,segL=6.2831853*r*uR/180.0;
 float seg=fract(ang*180.0/6.2831853),joint=mix(1.0,smoothstep(0.0,0.03,seg)*smoothstep(1.0,0.97,seg),1.0-smoothstep(segL*0.04,segL*0.2,foot));
 float track=smoothstep(0.03,0.06,u)*(1.0-smoothstep(0.27,0.3,u))+smoothstep(0.36,0.39,u)*(1.0-smoothstep(0.61,0.64,u))+smoothstep(0.7,0.73,u)*(1.0-smoothstep(0.94,0.97,u));
 float brace=1.0-step(0.08,abs(fract(ang*1800.0/6.2831853+u*4.0)-0.5))*(1.0-smoothstep(segL*0.02,segL*0.1,foot));
 float a=clamp(track*joint*(0.75+0.25*brace)+0.12*(1.0-track)*step(0.03,u)*step(u,0.97),0.0,1.0);
 bool shadow=dot(rp,uSun)<0.0&&length(rp-uSun*dot(rp,uSun))<1.0;
 float lit=(shadow?0.04:0.25+0.75*abs(dot(uAxis,uSun)))*(0.85+0.3*vn(vec3(ang*400.0,u*20.0,0.0)));
 vec3 metal=mix(vec3(0.42,0.44,0.47),vec3(0.62,0.62,0.6),step(0.5,h3(vec3(floor(ang*720.0/6.2831853),floor(u*6.0),3.0))));
 float dots=step(0.93,h3(vec3(floor(ang*9000.0/6.2831853),floor(u*30.0),1.0)))*track*(1.0-smoothstep(segL*0.01,segL*0.05,foot))+track*0.06;
 return vec4(metal*lit*uSunCol+vec3(1.0,0.82,0.55)*dots*(shadow?1.0:0.35),a);}
// 2026-12-28 (user「惑星の外観とバイオームを連動させて」; docs/planet-biomes-2026-12-28.md) The picture of a world that has a map (Core World): the same sums as World.feel and World.near, pixel by pixel, so what is seen from orbit is the country one comes down in (landAt). uWs: the level of the sea, the size of
// the continents, how cold the poles are, from where on a city stands; uWo: where in the noise it lies; uWz: the warmth, wet and ruggedness of each country and its bias; uWa, uWb, uWr: its two colours and its rock, and in w whether lava flows, craters lie, plants shine there; uWc: cloud, the sea (0 water, 1 ice, 2 lava), the lamps of its cities, whether they are Kuat's; uWh: the colour of its clouds.
#if PK==10
uniform vec4 uWs;uniform vec3 uWo[5];uniform vec4 uWz[6];uniform vec4 uWa[6];uniform vec4 uWb[6];uniform vec4 uWr[6];uniform vec4 uWc;uniform vec3 uWh;
// (34 x + 1) x, what is left of it by 289: x is brought under 289 first, and a quotient that a 32-bit float rounds to the next whole number is put right after.
vec4 pm(vec4 x){x-=289.0*step(288.5,x);x=(34.0*x+1.0)*x;x-=floor(x/289.0)*289.0;x-=289.0*step(288.5,x);return x+289.0*step(0.5,-x);}
float w3(vec3 x){vec3 i=floor(x),f=x-i;f=f*f*(3.0-2.0*f);i-=floor((i+0.5)/289.0)*289.0;vec4 a=pm(vec4(i.x,i.x,i.x+1.0,i.x+1.0)),k=pm(a+vec4(i.y,i.y+1.0,i.y,i.y+1.0)),z=mix(pm(k+i.z),pm(k+i.z+1.0),f.z);vec2 y=mix(z.xz,z.yw,f.y);return mix(y.x,y.y,f.x)/288.0;}
// Each octave twice as fine as the one before and turned, so that the squares of the noise do not show.
vec3 turn(vec3 x){return vec3(2.0*x.x-x.y+2.0*x.z,2.0*x.x+2.0*x.y-x.z,2.0*x.y+2.0*x.z-x.x)*(2.0/3.0)+vec3(17.0,31.0,53.0);}
// Octaves finer than the picture count as their mean.
float ws(vec3 x,int c,float foot,float f){float s=0.0,a=0.5;for(int i=0;i<4;i++){if(i>=c)break;float k=smoothstep(0.35,1.0,foot*f);s+=a*(k<1.0?mix(w3(x),0.5,k):0.5);x=turn(x);a*=0.5;f*=2.0;}return s;}
vec3 world(vec3 n,float foot,float sun,float day,float night,vec3 rd){
 float fr=foot/uR,lat=dot(n,uAxis),e0=0.0,e1=0.0,a=0.5,f=uWs.y;vec3 x=n*f+uWo[0];
 for(int i=0;i<9;i++){float k=smoothstep(0.35,1.0,fr*f),v=(k<1.0?mix(w3(x),0.5,k):0.5);if(i<5)e0+=a*v;else e1+=a*(v-0.5);x=turn(x);a*=0.5;f*=2.0;}
 float e=e0+e1-uWs.x,up=max(0.0,e0-max(uWs.x,0.3)),t=1.0-lat*lat*uWs.z+(ws(n*2.3+uWo[1],3,fr,2.3)-0.4375)*0.45-up*0.4+e1*2.0,m=0.5+(ws(n*2.9+uWo[2],4,fr,2.9)-0.46875)*2.2+e1*5.0,r=0.5+(ws(n*6.1+uWo[3],4,fr,6.1)-0.46875)*2.4-e1*5.0;
 float d[6];float q=1e9,all=0.0;for(int i=0;i<6;i++){vec4 z=uWz[i];vec3 o=vec3(t,m,r)-z.xyz;d[i]=dot(o*o,vec3(1.6,1.0,0.8))-z.w;q=min(q,d[i]);}
 vec4 ca=vec4(0.0),cb=ca,cr=ca;for(int i=0;i<6;i++){float w=max(0.0,1.0-(d[i]-q)/0.10);w*=w;all+=w;ca+=uWa[i]*w;cb+=uWb[i]*w;cr+=uWr[i]*w;}ca/=all;cb/=all;cr/=all;
 float land=smoothstep(-0.0015,0.0015+fr*0.3,e),mott=fbm(n*21.0+uWo[4]),fine=mix(vn(n*170.0),0.5,smoothstep(0.0015,0.004,fr))*0.55+mix(vn(n*520.0+vec3(5.0)),0.5,smoothstep(0.0005,0.0014,fr))*0.45;
 vec3 rq=n*52.0+uWo[3]+0.9*(vec3(mott,fine,e*9.0)-0.5);float ridge=1.0-abs((vn(rq)*0.6+mix(vn(rq*2.7),0.5,smoothstep(0.0018,0.005,fr))*0.4)*2.4-1.2);ridge=mix(clamp(ridge,0.0,1.0),0.6,smoothstep(0.005,0.013,fr));float high=smoothstep(0.70,1.20,r+0.22*ridge);
 vec3 g=mix(ca.rgb,cb.rgb,smoothstep(0.34,0.66,mott))*(0.72+0.42*fine);g=mix(g,cr.rgb*(0.55+0.85*ridge),high*0.75);
 // Snow on what is high and cold, dunes as a grain, craters, cracks in the ice.
 if(uWs.x>0.0&&uWc.y<1.5)g=mix(g,vec3(0.86,0.89,0.93),smoothstep(0.80,1.30,high*(0.45+0.55*ridge)+(0.55-t)*1.3)*smoothstep(0.80,0.50,t));
 if(cb.a>0.01){vec3 p=n*16.0,c=fract(p)-0.5;float h=h3(floor(p)),l=length(c)*2.0,rim=step(0.62,h)*smoothstep(0.5,0.68,l)*(1.0-smoothstep(0.68,0.86,l));g*=1.0+cb.a*(0.4*rim-0.25*step(0.62,h)*(1.0-smoothstep(0.0,0.5,l)));}
 if(uWc.y>0.5&&uWc.y<1.5)g=mix(g,vec3(0.34,0.46,0.6),(1.0-smoothstep(0.0,0.03,abs(fbm(n*14.0+uWo[2])-0.5)))*0.45*smoothstep(0.5,0.2,high));
 float cv=uWs.w<9.0?0.62*w3(n*23.0+uWo[4])+0.38*w3(n*71.0+uWo[4]):0.0,town=uWs.w<9.0?smoothstep(uWs.w-0.03,uWs.w+0.03,cv)*land:0.0;
 if(town>0.0)g=mix(g,mix(vec3(0.24,0.24,0.25),vec3(0.42,0.40,0.37),fine)*(0.8+0.4*vn(n*1300.0)),town*0.62);
 vec3 sea=mix(vec3(0.012,0.045,0.12),vec3(0.03,0.11,0.22),clamp(0.5+e*4.0+0.4*mott,0.0,1.0));sea=mix(sea,vec3(0.07,0.30,0.36),smoothstep(-0.022,0.0,e)*0.75);
 if(uWc.y>0.5)sea=uWc.y<1.5?vec3(0.40,0.60,0.72)*(0.8+0.4*mott):vec3(0.05,0.03,0.025);g=mix(sea,g,land);
 float c0=0.74-0.36*uWc.x,cl=uWc.x>0.0?smoothstep(c0,c0+0.26,fbm(n*6.0+uWo[1])+0.25*fbm(n*22.0+uWo[2])):0.0;
 vec3 refl=reflect(rd,n);float spec=pow(max(0.0,dot(refl,uSun)),40.0)*(1.0-land)*(1.0-cl)*(uWc.y>0.5?uWc.y<1.5?0.3:0.0:0.8);
 vec3 lit=mix(g,uWh,cl*0.85)*(vec3(0.035)+uSunCol*(1.1*max(0.0,sun)))*day+uSunCol*vec3(1.0,0.95,0.85)*spec*day;
 if(night>0.0){lit+=vec3(1.0,0.72,0.42)*town*smoothstep(0.45,0.8,vn(n*420.0))*(0.35+0.65*step(0.5,fine))*night*(1.0-0.7*cl)*uWc.z;if(cr.a>0.01)lit+=vec3(0.25,0.55,0.95)*cr.a*land*smoothstep(0.62,0.9,vn(n*300.0))*(1.0-cl)*night*0.6;
  if(uWc.w>0.5)lit+=vec3(1.0,0.66,0.26)*kuatLamps(n,fr,smoothstep(0.0,0.02,e)*smoothstep(0.1,0.3,t))*night*(1.0-0.6*cl);}
 if(ca.a>0.01||uWc.y>1.5){float flow=abs(fbm(n*9.0+uWo[2])-0.5),w=0.045,on=max(ca.a*land*(1.0-smoothstep(0.0,w,flow))*smoothstep(0.35,0.6,mott),(1.0-land)*(uWc.y>1.5?mix(0.25,1.0,smoothstep(0.45,0.62,fine*0.6+mott*0.5)):0.0));lit+=mix(vec3(1.0,0.22,0.03),vec3(1.0,0.72,0.2),1.0-smoothstep(0.0,w*0.5,flow))*on*(0.55+0.45*night)*(1.0-0.6*cl);}
 return lit;}
#endif
// Where ships have burnt the ground from orbit (World.burntAt; planet.scars): uSc: where and how far (in radii), uSd: how deep, how hot it still is; uSa: the share of the whole globe that is molten, and how hot. The clouds over it are gone.
#ifdef SCARS
uniform vec4 uSc[SCARS];uniform vec2 uSd[SCARS];uniform vec2 uSa;
vec3 scars(vec3 n,vec3 col,float sun,float day){float b=0.0,h=0.0,w=fbm(n*90.0),v=vn(n*700.0);
 for(int i=0;i<SCARS;i++){vec4 s=uSc[i];if(s.w<=0.0)continue;float l=length(n-s.xyz)/s.w;if(l>1.3)continue;float k=uSd[i].x*(1.0-smoothstep(0.80,1.05,l+0.35*(w-0.47)));b=max(b,k);h=max(h,k*uSd[i].y*smoothstep(1.0,0.1,l));}
 if(uSa.x>0.0){float k=smoothstep(1.0-uSa.x-0.03,1.0-uSa.x+0.03,clamp(0.5+(fbm(n*4.3+vec3(9.0))-0.47)*2.6,0.0,1.0));b=max(b,k);h=max(h,k*uSa.y);}
 vec3 g=mix(vec3(0.035,0.031,0.03),vec3(0.13,0.11,0.10),w*0.6+v*0.4)*(vec3(0.03)+uSunCol*max(0.0,sun))*day;return mix(col,g+vec3(1.0,0.30,0.05)*h*smoothstep(0.35,0.70,w*0.7+v*0.4)*1.6,b);}
#endif
#ifdef PNEAR
// 2026-12-27 What is seen of the world from low over it, through the mouth of a shield gate (drawPlanet, near): coasts, relief and small cloud a few kilometres across, which the globe's own pattern does not hold. Only in a picture with a planetary shield; gone where a pixel is as wide as they are.
vec3 closeUp(vec3 n,vec3 col,float foot,float sun,float day){
 float k=1.0-smoothstep(500.0,3000.0,foot);if(k<=0.0)return col;
 vec3 q=n*uR/PNEAR,w=vec3(vn(q*0.7),vn(q*0.7+vec3(7.3)),vn(q*0.7+vec3(13.1)))-0.5,lit=vec3(0.04)+uSunCol*(1.1*max(0.0,sun));lit*=day;
 vec3 s=q*0.55+w*0.9;float land=0.55*vn(s)+0.28*vn(s*2.3+vec3(3.1))+0.17*vn(s*5.1+vec3(8.7)),hill=0.6*vn(q*3.1+w*2.0)+0.4*vn(q*7.3+vec3(5.0));
 vec3 g=col*(0.62+0.76*hill);
#if PK==1||PK==2||PK==7||PK==8
 float t=mix(0.27,0.60,smoothstep(0.42,0.80,vn(q*0.16+vec3(31.0)))),sea=smoothstep(t,t+0.012,land),shelf=1.0-smoothstep(t+0.01,t+0.09,land);g=mix(g,mix(vec3(0.020,0.155,0.280),vec3(0.07,0.40,0.42),shelf*shelf)*lit*(0.8+0.4*hill),sea);
#endif
#if PK!=5&&PK!=9
 vec3 c=q*1.15+w*2.3+vec3(21.0);float cl=0.5*vn(c)+0.27*vn(c*2.1+vec3(1.7))+0.15*vn(c*4.4+vec3(6.1))+0.08*vn(c*9.0);float e=mix(0.60,0.40,smoothstep(0.30,0.75,vn(q*0.21+w*0.5+vec3(17.0))));cl=smoothstep(e,e+0.22,cl);
#if PK==10
 cl*=smoothstep(0.02,0.3,uWc.x);
#endif
 g=mix(g,vec3(1.30,1.36,1.42)*lit*(0.70+0.30*cl),cl*0.92);
#endif
 return mix(col,g,k);}
#endif
void main(){
 vec4 a=uInv*vec4(vP,-1.0,1.0),b=uInv*vec4(vP,1.0,1.0);vec3 rd=normalize(b.xyz/b.w-a.xyz/a.w);
 vec3 o=(uEye-uPC)/uR;float B=dot(o,rd),Cc=dot(o,o)-1.0,h=B*B-Cc;
 bool hit=h>=0.0&&B<=0.0;float tp=hit?-B-sqrt(h):1e9;
 vec4 base;
 if(!hit){float limb=B>0.0?length(o):sqrt(max(0.0,dot(o,o)-B*B));vec3 starGlow=vec3(0.0);float starAlpha=0.0;
  // A system star seen as a disc (the red dwarf Anza at Abregado): uStar = its direction and the cosine of its
  // angular radius, uStarCol its colour. Its surface churns in slow cells and darkens toward the limb.
  if(uStar.w>0.0){float sd=dot(rd,uStar.xyz),a0=acos(clamp(uStar.w,-1.0,1.0)),a=acos(clamp(sd,-1.0,1.0));
   if(a<a0){vec3 t=normalize(cross(uStar.xyz,abs(uStar.y)<0.9?vec3(0,1,0):vec3(1,0,0))),b2=cross(uStar.xyz,t);vec2 q=vec2(dot(rd,t),dot(rd,b2))/max(1e-4,sin(a0));float mu=sqrt(max(0.0,1.0-dot(q,q)));
    vec3 sp=vec3(q*2.4,mu*2.4);float f1=fbm(sp*1.1+vec3(1.7)),f2=fbm(sp*2.6+vec3(f1*2.2,f1,0.4)),f3=fbm(sp*6.0+vec3(f2*2.5));
    vec3 sc=uStarCol*mix(0.42,1.0,smoothstep(0.25,0.8,f2))*(0.62+0.45*f1+0.2*f3)*pow(mu,0.45);gl_FragColor=vec4(1.0-exp(-sc*1.7),1.0);return;}
   float g=exp(-(a-a0)/max(1e-3,a0*0.32));starGlow=uStarCol*g*0.9;starAlpha=g*0.8;}vec3 cp=B>0.0?o:o-rd*B;float glow=exp(-max(0.0,limb-1.0)*110.0)*smoothstep(-0.35,0.35,dot(normalize(cp),uSun)+0.2);
  float sd=dot(rd,uSun),disc=uStar.w>0.0?0.0:smoothstep(0.99990,0.99996,sd)*3.0+pow(max(0.0,sd),900.0)*0.6+pow(max(0.0,sd),60.0)*0.12;
  vec3 air=airCol();glow*=airK();
  vec3 c=(air*glow+vec3(1.0,0.86,0.66)*glow*pow(max(0.0,sd),6.0)+vec3(1.0,0.95,0.86)*disc)*uSunCol+starGlow;base=vec4(c,clamp(max(max(glow*0.9,disc),starAlpha),0.0,1.0));}
 else{
  vec3 n=normalize(o+rd*tp);float dist=tp*uR,view=clamp(-dot(rd,n),0.0,1.0);
  float foot=dist*uPix/max(0.12,view);
  float sun=dot(n,uSun),day=smoothstep(-0.08,0.18,sun),night=1.0-smoothstep(-0.12,0.06,sun);
  bool own=uLook.w>0.5;
  // v22 one program per kind of world (PK), so a pixel only ever runs its own world's noise
#if PK==0
  vec3 col=coruscant(n,view,foot,sun,day,night);
#elif PK==1
  vec3 col=kuat(n,view,foot,sun,day,night,rd,vec3(0.0),0.0,0.35);if(night>0.0){float ct=fbm(n*2.6+vec3(1.7))+0.32*fbm(n*8.0+vec3(4.0)),la=smoothstep(0.49,0.52,ct)*(1.0-smoothstep(0.78,0.86,abs(dot(n,uAxis)))),cl=smoothstep(0.52,0.78,fbm(n*6.0+vec3(0.0,3.0,1.0))+0.25*fbm(n*22.0));col+=vec3(1.0,0.66,0.26)*kuatLamps(n,foot/uR,la)*night*(1.0-0.6*cl);}
#elif PK==2
  vec3 col=kuat(n,view,foot,sun,day,night,rd,own?vec3(1.0+uLook.x*5.3,3.0+uLook.x*2.1,2.0+uLook.x*7.7):vec3(5.3,2.1,7.7),own?uLook.y:0.03,own?uLook.z:1.0);
#elif PK==3
  vec3 col=gasGiant(n,sun);
#elif PK==4
  vec3 col=iceWorld(n,sun,day,rd);
#elif PK==6
  vec3 col=desert(n,sun,day);
#elif PK==7
  vec3 col=oceanWorld(n,sun,day,rd);
#elif PK==8
  vec3 col=forest(n,sun,day,rd);
#elif PK==9
  vec3 col=lava(n,sun,day);
#elif PK==10
  vec3 col=world(n,foot,sun,day,night,rd);
#else
  vec3 col=barren(n,sun);
#endif
#ifdef PNEAR
  col=closeUp(n,col,foot,sun,day);
#endif
#ifdef SCARS
  col=scars(n,col,sun,day);
#endif
  float haze=pow(1.0-view,3.0);
  vec3 air=mix(vec3(0.05,0.07,0.13),airCol()*uSunCol*0.95,day);col=mix(col,air,haze*0.75*airK());
  col=1.0-exp(-col*1.25);
  base=vec4(col,1.0);}
 if(uRing.y>0.0){float dn=dot(rd,uAxis);if(abs(dn)>1e-6){float tr=-dot(o,uAxis)/dn;vec3 rp=o+rd*tr;float r=length(rp);
  if(tr>0.0&&tr<tp&&r>uRing.x&&r<uRing.y){vec4 rc=ring(rp,tr);float al=rc.a+base.a*(1.0-rc.a);vec3 pre=rc.rgb*rc.a+base.rgb*base.a*(1.0-rc.a);base=vec4(al>0.0?pre/al:vec3(0.0),al);}}}
 gl_FragColor=uVeil>0.0?vec4(base.rgb*base.a*uVeil,1.0):base;}`;
// 2026-12-22 #181 (user「車両の試験は地上で行って。」) The ground near the eye in a vehicle's trial, with the day's sky over it. It covers the
// planet of FS_PLANET near the ground and gives way to it as the eye climbs (the air thins at FS_PLANET's own rate). The planet's centre is some 6,000 km away, too far for a 32-bit float to tell a metre: the height of
// the eye (uH) and the vertical (uUp) come worked out from the renderer, and the distance to the surface follows from them. The plates of the
// city's deck lie on squares of 8, 64 and 512 m, laid out by the place on the ground (uOff, the eye's, within the 4,096 m they repeat in), so
// they pass by as the vehicle moves. The shadows are the vehicles' own maps (shadowFleet).
const GROUND_SHADOWS = 5, GROUND_PERIOD = 4096;
// 2026-12-25 The worlds seen from low down, by the kind of planet (FS_PLANET's PK) ★ all of it: the haze over the horizon, the sky overhead, the two colours of the ground, the water and how much of the ground it takes (0 none), what glows.
// Coruscant's is the deck of the vehicles' trial, as it was.
const CITY_GLOW = [.085, .062, .055]/* what the lamps give the air over the city at night */, GROUND_FAR = 262144, WORLD_GROUND = [
  {city: 1}/* mist: the way (m) over which the haze low over the ground leaves a third to be seen ★ */, {mist: 17000, g: [[.17, .25, .11], [.33, .33, .19]], sea: [.05, .17, .27, .44]}, {mist: 17000, g: [[.18, .27, .11], [.36, .34, .20]], sea: [.05, .17, .28, .47]},
  {g: [[.86, .72, .55], [.66, .46, .33]], haze: [.90, .75, .57], zen: [.42, .36, .46]}, {mist: 19000, g: [[.84, .89, .95], [.60, .70, .81]], haze: [.78, .86, .94], zen: [.22, .40, .72]},
  {mist: 21000, g: [[.42, .36, .31], [.26, .23, .21]], haze: [.60, .54, .48], zen: [.27, .27, .33]}, {mist: 17000, g: [[.80, .64, .42], [.60, .42, .27]], haze: [.87, .77, .61], zen: [.28, .43, .68]},
  {mist: 17000, g: [[.24, .30, .16], [.62, .56, .40]], sea: [.04, .16, .26, .70]}, {mist: 13000, g: [[.09, .20, .07], [.19, .27, .11]], sea: [.05, .14, .18, .33], haze: [.62, .74, .78]}, {mist: 11000, g: [[.09, .07, .07], [.21, .15, .12]], haze: [.46, .24, .16], zen: [.20, .10, .10], lava: 1}];
// ---------- The city of a world that is nothing else (Coruscant) ----------
// User 2026-12-25「コルサントは地表を覆うビル群や交通の光点を自動生成できるようにして」, with six pictures (night, dusk and day). ★ all sizes and shares.
// Nothing is stored: what stands on a square of 1,024 m follows from the square's two numbers alone, so a place always has the same buildings.
// u, v: metres along the two ways of the map (app trialChart); square (i, j) has its middle at ((i + .5)·1024, (j + .5)·1024), avenues run along its edges.
// A square's blocks are one of eight plans, turned and raised; towers stand in them, many and high in the districts' middles; now and then a great dome takes a whole square.
const CITY = Object.freeze({cell: 1024, street: 46/* half an avenue, m */, plans: 8, low: 8000/* m: the blocks are models this far off, beyond it the ground's picture */, reach: 32000/* m: the highest towers */, roof: 120/* m: about the height of the blocks */, top: 3200/* m: nothing is higher */, line: 12288/* m: the length of a stream of traffic before it repeats */});
const cityRand = (i, j, k) => C.placeRand(i, j, k);/* 2026-12-27 in Core: the districts of a great hull are laid out by it too */
const cityField = (x, y, k) => { const i = Math.floor(x), j = Math.floor(y), s = t => t * t * (3 - 2 * t), a = s(x - i), b = s(y - j), r = (p, q) => cityRand(i + p, j + q, k); return (r(0, 0) * (1 - a) + r(1, 0) * a) * (1 - b) + (r(0, 1) * (1 - a) + r(1, 1) * a) * b; };
// 0 the plain of blocks … 1 the middle of a district of towers.
const cityCore = (i, j) => Math.max(0, Math.min(1, (cityField(i / 9, j / 9, 71) * .7 + cityField(i / 3.1, j / 3.1, 72) * .3 - .47) / .2));
// One plan: the square between the avenues cut in two again and again, with a lane at each cut. → [{x0, z0, x1, z1, h, top: [boxes on the roof]}], metres from the middle.
const cityPlans = [];
function cityPlan(k) {
  if (cityPlans[k]) return cityPlans[k]; let n = 0; const r = () => cityRand(k, n++, 5), lots = [], S = CITY.cell / 2 - CITY.street;
  const cut = (x0, z0, x1, z1) => { const w = x1 - x0, d = z1 - z0, big = Math.max(w, d);
    if (big < 95 || big < 230 && r() < .32 && Math.min(w, d) > 55) { const h = 28 + 190 * Math.pow(r(), 1.9), q = {x0, z0, x1, z1, h, top: []};
      for (let i = r() < .75 ? 1 + Math.floor(r() * 2.4) : 0; i > 0; i--) { const a = w * (.18 + .4 * r()), b = d * (.18 + .4 * r()), x = x0 + 4 + (w - a - 8) * r(), z = z0 + 4 + (d - b - 8) * r(); q.top.push({x0: x, z0: z, x1: x + a, z1: z + b, h: h + 7 + 34 * r() ** 2}); }
      lots.push(q); return; }
    const c = .36 + .28 * r(), g = big > 500 ? 13 : 7; if (w > d) { const x = x0 + w * c; cut(x0, z0, x - g, z1); cut(x + g, z0, x1, z1); } else { const z = z0 + d * c; cut(x0, z0, x1, z - g); cut(x0, z + g, x1, z1); } };
  cut(-S, -S, S, S); return cityPlans[k] = lots;
}
// The kinds of towers. ratio: height ÷ width; flat: depth ÷ width. hold: what is solid of it, as it is drawn (cityMesh): [up to this share of the height, half its width and half its depth as shares of the tower's, round?, from this share up, its middle].
const cityStack = (round, l) => l.map(([y, x, z = x]) => [y, x, z, round]), cityPosts = (l, y, x, round) => l.map(([a, b]) => [y, x, x, round, 0, a, b]), CITY_CORNERS = [[.42, .42], [.42, -.42], [-.42, .42], [-.42, -.42]];
const CITY_TOWERS = [
  {name: 'step', ratio: [5, 7.5], flat: 1, hold: [...cityStack(false, [[.28, .5], [.5, .424], [.71, .332], [.84, .233], [.9, .09], [1, .012]]), ...cityPosts(CITY_CORNERS, .45, .125, true)]},
  {name: 'bullet', ratio: [5.5, 8], flat: .72, hold: cityStack(true, [[.62, .5], [.72, .492], [.81, .462], [.89, .41], [.95, .325], [.985, .22], [1, .1]])},
  {name: 'needle', ratio: [11, 17], flat: 1, hold: [...cityStack(true, [[.06, .485], [.12, .455], [.3, .28], [.49, .252], [.62, .15], [.75, .128], [.88, .043], [1, .034]]), ...cityPosts([[.34, 0], [0, .34], [-.34, 0], [0, -.34]], .24, .05, false)]},
  {name: 'stack', ratio: [5, 7], flat: .85, hold: [[.3, .46, .4], [.48, .37, .33, false, .3, .05, 0], [.66, .45, .31, false, .48, -.04, .03], [.82, .31, .3, false, .66, .03, 0], [1, .25, .2, false, .82, .1, 0]]},
  {name: 'flute', ratio: [5.5, 8], flat: 1, hold: cityStack(true, [[.54, .49], [.6, .43], [.75, .385], [.82, .28], [.89, .24], [.95, .12], [1, .015]])},
  {name: 'arch', ratio: [2.2, 3.2], flat: .36, hold: cityStack(false, [[.55, .5], [.64, .495, .5], [.73, .475, .5], [.81, .43, .5], [.88, .37, .5], [.94, .29, .5], [.98, .2, .5], [1, .1, .5]])},
  {name: 'dome', ratio: [.3, .3], flat: 1, hold: cityStack(true, [[.42, .5], [.55, .475], [.67, .455], [.77, .41], [.86, .345], [.92, .26], [.96, .15], [1, .055]])},
  {name: 'dish', ratio: [.42, .42], flat: 1, hold: [...cityStack(true, [[.15, .345], [.38, .318]]), [.44, .37, .37, true, .38], [.5, .465, .465, true, .44], [.64, .5, .5, true, .5], ...cityStack(true, [[.76, .485], [.86, .43], [.93, .335], [.98, .215], [1, .1]]).map(h => [...h, .6])]}];
// ---------- Towns on a world with land (Kuat) ----------
// User 2026-12-25「クアットの造船リングや都市地形も」, with a picture of the planet: clusters of lamps, some of them round or six-cornered. ★ all sizes and shares.
// In most of the fields of 26 km stands a town, where a place is found that is dry and gentle: its ground is levelled (landAt), a river that goes through it keeps its bed between embankments with no blocks near it, and on it stand the city's blocks and towers, lower and the higher towards its middle. Heights in a town are over its own ground (cityBase).
// cityLand: 0 while the city's functions speak of a world that is all city, else the kind of world whose towns they speak of (cityWorld; the flight and the renderer say it before they ask).
const TOWN = Object.freeze({cell: 26000, share: .8, least: 2300, most: 7400, rim: 1.3/* its levelled ground goes over into the land by here, in radii */, edge: 780/* m: no square's middle is nearer to the edge */, tries: 9, see: 30000}), townsKept = new Map(), squaresKept = new Map(); let cityLand = 0, towns = townsKept, townSquares = squaresKept/* of the land in use (landUse) */;
function cityWorld(kind) { const k = LAND.kinds[kind]?.towns ? kind : 0; if (k !== cityLand) { cityLand = k; townSquares.clear(); } return kind === 0 || k > 0; }
// The town of a field, or null.
function townIn(kind, i, j) {
  const key = (kind * 65536 + i + 32768) * 65536 + j + 32768, was = towns.get(key); if (was !== undefined) return was; if (towns.size > 6000) towns.clear(); let t = null; const r = k => cityRand(i, j, 700 + k);
  if (LAND.kinds[kind]?.towns && r(0) < TOWN.share) for (let n = 0; n < TOWN.tries && !t; n++) { const R = TOWN.least + (TOWN.most - TOWN.least) * Math.pow(r(1 + n * 4), 1.4) * (1 - n / TOWN.tries * .75)/* a smaller one where a large one finds no room */, free = TOWN.cell / 2 - R * TOWN.rim, u = (i + .5) * TOWN.cell + (r(2 + n * 4) * 2 - 1) * free, v = (j + .5) * TOWN.cell + (r(3 + n * 4) * 2 - 1) * free; let lo = Infinity, hi = -Infinity, sum = 0, ok = true, k = 0;
    for (; k < 37 && ok; k++) { const a = k * 2.399963, d = R * 1.22 * Math.sqrt(k / 36), h = landAt(kind, u + Math.cos(a) * d, v + Math.sin(a) * d, 400, true); lo = Math.min(lo, h); hi = Math.max(hi, h); sum += h; ok = h > 4 && h < 900 && hi - lo < 420; }
    if (ok) t = {key, u, v, r: R, level: Math.max(8, Math.round(sum / k)), six: r(50) < .45 ? 1 : 0, a: r(51) * Math.PI / 3, seed: r(52)}; }
  towns.set(key, t); return t;
}
// How far a place is from the middle of a town (m); the edge of a six-cornered one is as far at its corners as on its sides.
const townOut = (t, u, v) => { const x = u - t.u, z = v - t.v; if (!t.six) return Math.hypot(x, z); const c = Math.cos(t.a), s = Math.sin(t.a), p = Math.abs(c * x + s * z), q = Math.abs(c * z - s * x); return Math.max(p, p * .5 + q * .8660254) / .9; };
// The town whose ground a place is on, or null; and the height of the street there.
const townAt = (kind, u, v) => { const t = townIn(kind, Math.floor(u / TOWN.cell), Math.floor(v / TOWN.cell)); return t && Math.hypot(u - t.u, v - t.v) < t.r * TOWN.rim ? t : null; };
const cityBase = (u, v) => cityLand && townAt(cityLand, u, v)?.level || 0;
function townSquare(i, j) {
  const key = i * 1048576 + j, was = townSquares.get(key); if (was) return was; if (townSquares.size > 24000) townSquares.clear(); const x = (i + .5) * CITY.cell, z = (j + .5) * CITY.cell, t = townAt(cityLand, x, z), out = t ? townOut(t, x, z) : Infinity;
  let dry = out < t?.r - TOWN.edge; if (dry) { landAt(cityLand, x, z, 400, true); dry = landAt.shore > 640; const s = CITY.cell / 5; for (let k = landAt.shore > 2400 ? 25 : 0; k < 25 && dry; k++) { landAt(cityLand, x + (k % 5 - 2) * s, z + (Math.floor(k / 5) - 2) * s, 400, true); dry = landAt.shore > 150; }/* the middle's distance is worked out from the slope there, and misses a bend (never one from beyond 1.2 km: 469 towns) */ }
  if (!dry) { const q = {i, j, key, bare: true, core: 0, plan: 0, turn: 0, rise: 0, seed: 0, dome: false, towers: []}; townSquares.set(key, q); return q; }
  const r = k => cityRand(i, j, k), core = Math.max(0, 1 - out / (t.r * .62)) * (.45 + .55 * t.r / TOWN.most), q = {i, j, key, town: t, core, plan: Math.floor(r(1) * CITY.plans), turn: Math.floor(r(2) * 4), rise: .16 + .16 * r(3) + .5 * core, seed: r(4), dome: r(5) < .03, towers: []};
  const add = (kind, h, k) => { const T = CITY_TOWERS[kind], w = Math.min(300, h / (T.ratio[0] + (T.ratio[1] - T.ratio[0]) * r(k))), free = CITY.cell / 2 - CITY.street - w * .55; q.towers.push({kind, u: x + (r(k + 1) * 2 - 1) * free, v: z + (r(k + 2) * 2 - 1) * free, w, d: w * T.flat, h, a: kind === 5 || r(k + 3) < .5 ? Math.floor(r(k + 4) * 4) * Math.PI / 2 : r(k + 4) * 6.283, seed: r(k + 5)}); };
  if (q.dome) { const dish = r(6) < .5, w = 620 + 200 * r(7), T = CITY_TOWERS[dish ? 7 : 6]; q.towers.push({kind: dish ? 7 : 6, u: x, v: z, w, d: w, h: w * T.ratio[0], a: 0, seed: r(8)}); }
  else { const n = Math.floor(core * 2.6 + r(9) * .9); for (let k = 0; k < n; k++) { const c = r(20 + k * 10), kind = c < .22 ? 0 : c < .4 ? 1 : c < .56 ? 2 : c < .76 ? 3 : c < .95 ? 4 : 5, tall = r(21 + k * 10); add(kind, kind === 5 ? 110 + 120 * tall : (110 + 260 * Math.pow(tall, 1.6)) * (1 + 1.6 * core * r(22 + k * 10)), 23 + k * 10); } }
  townSquares.set(key, q); return q;
}
const citySquares = new Map();
function citySquare(i, j) {
  if (cityLand) return townSquare(i, j);
  const key = i * 1048576 + j, was = citySquares.get(key); if (was) return was; if (citySquares.size > 24000) citySquares.clear();
  const r = k => cityRand(i, j, k), core = cityCore(i, j), q = {i, j, key, core, plan: Math.floor(r(1) * CITY.plans), turn: Math.floor(r(2) * 4), rise: .7 + .55 * r(3) + .45 * core, seed: r(4), dome: r(5) < .014, towers: []}, x = (i + .5) * CITY.cell, z = (j + .5) * CITY.cell;
  const add = (kind, h, k) => { const t = CITY_TOWERS[kind], w = Math.min(430, h / (t.ratio[0] + (t.ratio[1] - t.ratio[0]) * r(k))), free = CITY.cell / 2 - CITY.street - w * .55; q.towers.push({kind, u: x + (r(k + 1) * 2 - 1) * free, v: z + (r(k + 2) * 2 - 1) * free, w, d: w * t.flat, h, a: kind === 5 || r(k + 3) < .5 ? Math.floor(r(k + 4) * 4) * Math.PI / 2 : r(k + 4) * 6.283, seed: r(k + 5)}); };
  if (q.dome) { const dish = r(6) < .5, w = 780 + 120 * r(7), t = CITY_TOWERS[dish ? 7 : 6]; q.towers.push({kind: dish ? 7 : 6, u: x, v: z, w, d: w, h: w * t.ratio[0], a: 0, seed: r(8)}); }
  else { const n = Math.floor(core * 3.2 + r(9) * (1.1 + core * 1.4)); for (let k = 0; k < n; k++) { const c = r(20 + k * 10), kind = c < .24 ? 0 : c < .46 ? 1 : c < .64 ? 2 : c < .76 ? 3 : c < .93 ? 4 : 5, tall = r(21 + k * 10); add(kind, kind === 5 ? 320 + 420 * tall : (360 + 900 * Math.pow(tall, 1.6)) * (1 + 1.5 * core * r(22 + k * 10)), 23 + k * 10); } }
  citySquares.set(key, q); return q;
}
// clear {u, v, r}: a round field where nothing is built (the vehicles' trial).
const cityOpen = (i, j, clear, ruins) => !!clear && Math.hypot((i + .5) * CITY.cell - clear.u, (j + .5) * CITY.cell - clear.v) < clear.r + CITY.cell * .72 || !!ruins && ruins.bare.has(i * 1048576 + j)/* what was cleared by a great shot */ || cityLand > 0 && !!townSquare(i, j).bare;
const cityTurn = (k, a, b) => k === 0 ? [a, b] : k === 1 ? [b, -a] : k === 2 ? [-a, -b] : [-b, a];
// What is solid on a square: boxes {u0, v0, u1, v1, top}, and of a tower turned boxes and round ones {u, v, c, s: its turn, a, b: half its width and depth, r: about half its width, low, top}; id: the building it belongs to (cityThings). ruins: without what was shot away.
function citySolids(q, ruins) {
  const e = ruins?.squares.get(q.key); if (e) return e.solids || (e.solids = citySolids(q).filter(s => !(e.cut.get(s.id) <= (s.low || 0))).map(s => e.cut.get(s.id) < s.top ? {...s, top: e.cut.get(s.id)} : s));
  if (q.solids) return q.solids; const s = [], x = (q.i + .5) * CITY.cell, z = (q.j + .5) * CITY.cell, turn = (a, b) => cityTurn(q.turn, a, b);
  if (!q.dome) for (const [id, l] of cityPlan(q.plan).entries()) for (const b of [l, ...l.top]) { const p = turn(b.x0, b.z0), o = turn(b.x1, b.z1); s.push({id, u0: x + Math.min(p[0], o[0]), v0: z + Math.min(p[1], o[1]), u1: x + Math.max(p[0], o[0]), v1: z + Math.max(p[1], o[1]), top: b.h * q.rise}); }
  for (const [k, t] of q.towers.entries()) { const c = Math.cos(t.a), n = Math.sin(t.a); for (const [y, a, b, round, low = 0, px = 0, pz = 0] of CITY_TOWERS[t.kind].hold) { const mx = px * t.w, mz = pz * t.d; s.push({id: 1000 + k, u: t.u + c * mx + n * mz, v: t.v + c * mz - n * mx, c, s: n, a: a * t.w, b: b * t.d, round: !!round, r: (a * t.w + b * t.d) / 2, top: y * t.h, low: low * t.h}); } }
  return q.solids = s;
}
// How far a round body (radius r) at u, v stands in one solid body, over the ground: d (below 0: that far from it), and the way out x, z. The one measure of the push, of the ramming and of the holes that shots leave.
const citySide = {d: 0, x: 1, z: 0};
// Too far away, at a glance.
const cityFar = (s, u, v, r) => s.r ? Math.abs(u - s.u) > r + s.a + s.b || Math.abs(v - s.v) > r + s.a + s.b : u + r < s.u0 || u - r > s.u1 || v + r < s.v0 || v - r > s.v1;
function cityInto(s, u, v, r) {
  let d, x, z; if (s.r) { const e = u - s.u, f = v - s.v, p = s.c * e - s.s * f, q = s.s * e + s.c * f; let m, n;
    if (s.round) { const k = Math.hypot(p / s.a, q / s.b) || 1e-6, l = Math.hypot(p, q); d = r + (l > 1e-6 ? (1 - k) / k * l : Math.min(s.a, s.b)); m = p / s.a ** 2; n = q / s.b ** 2; const g = Math.hypot(m, n) || 1; m = g > 1e-12 && l > 1e-6 ? m / g : 1; n = l > 1e-6 ? n / g : 0; }
    else { const cp = Math.max(-s.a, Math.min(p, s.a)), cq = Math.max(-s.b, Math.min(q, s.b)), l = Math.hypot(p - cp, q - cq); if (l > 0) { d = r - l; m = (p - cp) / l; n = (q - cq) / l; } else { const ip = s.a - Math.abs(p), iq = s.b - Math.abs(q); if (ip < iq) { d = r + ip; m = p < 0 ? -1 : 1; n = 0; } else { d = r + iq; m = 0; n = q < 0 ? -1 : 1; } } }
    x = s.c * m + s.s * n; z = s.c * n - s.s * m; }
  else { const cu = Math.max(s.u0, Math.min(u, s.u1)), cv = Math.max(s.v0, Math.min(v, s.v1)); x = u - cu; z = v - cv; const l = Math.hypot(x, z);
    if (l > 0) { d = r - l; x /= l; z /= l; } else { const e = [u - s.u0, s.u1 - u, v - s.v0, s.v1 - v], k = e.indexOf(Math.min(...e)); d = r + e[k]; x = [-1, 1, 0, 0][k]; z = [0, 0, -1, 1][k]; } }
  citySide.d = d; citySide.x = x; citySide.z = z; return citySide;
}
// How a round body (radius r, its lowest point y over the street) gets out of what it stands in, the shortest way: [du, dv, dy], or null when it is free. through: buildings (key + id) it is driving through.
function cityPush(u, v, r, y, clear, ruins, through) {
  if (!(y < CITY.top)) return null; const C1 = CITY.cell, out = [0, 0, 0]; let any = false;
  for (let n = 0; n < 4; n++) { const U = u + out[0], V = v + out[1], Y = y + out[2]; let best = null;
    for (let i = Math.floor((U - r) / C1); i <= Math.floor((U + r) / C1); i++) for (let j = Math.floor((V - r) / C1); j <= Math.floor((V + r) / C1); j++) if (!cityOpen(i, j, clear, ruins)) for (const s of citySolids(citySquare(i, j), ruins)) {
      const up = s.top - Y; if (!(up > 0) || cityFar(s, U, V, r) || through?.size && through.has((i * 1048576 + j) + '/' + s.id)) continue; if (s.low && Y + r < s.low) continue;
      const {d, x, z} = cityInto(s, U, V, r); if (!(d > 0)) continue; const k = Math.min(up, d); if (!best || k > best.k) best = {k, up, d, x, z}; }
    if (!best) break; any = true; if (best.up <= best.d) out[2] += best.up + .01; else { out[0] += best.x * (best.d + .01); out[1] += best.z * (best.d + .01); } }
  return any ? out : null;
}
// Where a straight path [u, v, height] → [u, v, height] first enters a building: its share of the way, or null. Square by square, body by body.
function cityStruck(a, b, clear, ruins) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], C1 = CITY.cell; let t0 = 0, t1 = 1; if (Math.min(a[2], b[2]) > CITY.top) return null; if (a[2] > CITY.top) t0 = (CITY.top - a[2]) / d[2]; else if (b[2] > CITY.top) t1 = (CITY.top - a[2]) / d[2];
  const slab = (p, v, lo, hi, w) => { if (Math.abs(v) < 1e-12) return p >= lo && p <= hi; let x = (lo - p) / v, y = (hi - p) / v; if (x > y) [x, y] = [y, x]; if (x > w[0]) w[0] = x; if (y < w[1]) w[1] = y; return w[0] <= w[1]; }, w = [0, 0]; let i = Math.floor((a[0] + d[0] * t0) / C1), j = Math.floor((a[1] + d[1] * t0) / C1), t = t0;
  for (let n = 0; n < 400; n++) { const ti = d[0] > 0 ? ((i + 1) * C1 - a[0]) / d[0] : d[0] < 0 ? (i * C1 - a[0]) / d[0] : Infinity, tj = d[1] > 0 ? ((j + 1) * C1 - a[1]) / d[1] : d[1] < 0 ? (j * C1 - a[1]) / d[1] : Infinity, end = Math.min(t1, ti, tj); let best = null;
    if (!cityOpen(i, j, clear, ruins)) for (const s of citySolids(citySquare(i, j), ruins)) { w[0] = t; w[1] = end; if (!slab(a[2], d[2], s.low || -1e9, s.top, w)) continue;
      if (!s.r) { if (!slab(a[0], d[0], s.u0, s.u1, w) || !slab(a[1], d[1], s.v0, s.v1, w)) continue; }
      else { const e = a[0] - s.u, f = a[1] - s.v, p = s.c * e - s.s * f, q = s.s * e + s.c * f, g = s.c * d[0] - s.s * d[1], h = s.s * d[0] + s.c * d[1]; if (!s.round) { if (!slab(p, g, -s.a, s.a, w) || !slab(q, h, -s.b, s.b, w)) continue; }
        else { const A = (g / s.a) ** 2 + (h / s.b) ** 2, B = p * g / s.a ** 2 + q * h / s.b ** 2, D = (p / s.a) ** 2 + (q / s.b) ** 2 - 1; if (A < 1e-20) { if (D > 0) continue; } else { const k = B * B - A * D; if (k < 0) continue; w[0] = Math.max(w[0], (-B - Math.sqrt(k)) / A); w[1] = Math.min(w[1], (-B + Math.sqrt(k)) / A); if (w[0] > w[1]) continue; } } }
      if (best == null || w[0] < best) best = w[0]; }
    if (best != null) return best; if (end >= t1) return null; t = end; if (ti <= tj) i += d[0] > 0 ? 1 : -1; if (tj <= ti) j += d[1] > 0 ? 1 : -1; }
  return null;
}
// The same with heights over the planet's radius, however far the way goes: through the towns one after the other, each with the height of its own streets.
function cityLine(a, b, clear, ruins) {
  if (!cityLand) return cityStruck(a, b, clear, ruins); const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], S = TOWN.cell, at = (t, l) => [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t - l]; let i = Math.floor(a[0] / S), j = Math.floor(a[1] / S), t = 0;
  for (let n = 0; n < 40; n++) { const ti = d[0] > 0 ? ((i + 1) * S - a[0]) / d[0] : d[0] < 0 ? (i * S - a[0]) / d[0] : Infinity, tj = d[1] > 0 ? ((j + 1) * S - a[1]) / d[1] : d[1] < 0 ? (j * S - a[1]) / d[1] : Infinity, end = Math.min(1, ti, tj), T = townIn(cityLand, i, j);
    if (T && end > t) { const k = cityStruck(at(t, T.level), at(end, T.level), clear, ruins); if (k != null) return t + (end - t) * k; } if (end >= 1) return null; t = end; if (ti <= tj) i += d[0] > 0 ? 1 : -1; if (tj <= ti) j += d[1] > 0 ? 1 : -1; }
  return null;
}
// The height of what stands at a place of the city (m over the street), 0 in the open.
function cityRoof(u, v, clear, ruins) { const i = Math.floor(u / CITY.cell), j = Math.floor(v / CITY.cell); let top = 0; if (cityOpen(i, j, clear, ruins)) return 0; for (const s of citySolids(citySquare(i, j), ruins)) { if (s.top <= top) continue; if (!s.r ? u < s.u0 || u > s.u1 || v < s.v0 || v > s.v1 : (() => { const e = u - s.u, f = v - s.v, p = (s.c * e - s.s * f) / s.a, q = (s.s * e + s.c * f) / s.b; return s.round ? p * p + q * q > 1 : Math.abs(p) > 1 || Math.abs(q) > 1; })()) continue; top = s.top; } return top; }
// ---------- What is shot away of the city ----------
// User 2026-12-25「ビルは衝突判定を入れて、可能であれば破壊表現があるといいかも」. ★ every value here.
// A shot is spent in the building it strikes: a kiloton for each tonne, as inside a hull (Core PEN). A building weighs rho t for each m³ of its room; the hole is ∛kt m wide (ours: in plating it has a thousandth of that area, #170) and so 4·∛kt m deep. A warhead bursts: the same tonnes, in a ball.
// What is gone is counted storey by storey (bands of `band` m). Where more than `share` of a storey is gone, what stands on it comes down: over the side when it is the smaller part of the building, down through it when it is the greater. strength (Pa): what
// a hull that drives into the walls must overcome. raze: a hole of this radius (m) and more clears the ground: nothing in it is left standing. own: that many damaged buildings are drawn with their wounds.
// Nothing of it is stored with a design or a voyage: `ruins` lives as long as the map of the flight (app trial.ruins). squares: by the square's key, {cut: what is left of the height of a building (m), hurt: by the storey, own: its wounds}.
const RUIN = Object.freeze({rho: .25, share: .4, band: 8, strength: 5e6, raze: 240, most: 12000, own: 60, falls: 60, wounds: 5, fields: 4, heaps: 300, pull: 7});
// fields: the last cleared; burns: all of them (the picture shows the `fields` nearest: cityBurns); bare: the squares with nothing left on them.
const cityRuins = () => ({squares: new Map(), fields: [], burns: [], bare: new Set(), falls: [], own: [], heaps: [], n: 0});
// The cleared fields that are drawn from a place: the nearest by their edge.
const cityBurns = (ruins, u, v) => !ruins ? [] : ruins.burns.length <= RUIN.fields ? ruins.burns : ruins.burns.map(f => [Math.hypot(f.u - u, f.v - v) - f.r, f]).sort((a, b) => a[0] - b[0]).slice(0, RUIN.fields).map(q => q[1]);
// The buildings of a square: middle u, v, width, depth, h the height of the walls, all: with what stands on the roof.
function cityThings(q) {
  if (q.things) return q.things; const x = (q.i + .5) * CITY.cell, z = (q.j + .5) * CITY.cell, l = [];
  if (!q.dome) cityPlan(q.plan).forEach((p, id) => { const a = (p.x0 + p.x1) / 2, b = (p.z0 + p.z1) / 2, w = p.x1 - p.x0, d = p.z1 - p.z0, [u, v] = cityTurn(q.turn, a, b), odd = q.turn % 2 === 1; l.push({q, id, u: x + u, v: z + v, w: odd ? d : w, d: odd ? w : d, h: p.h * q.rise, all: Math.max(p.h, ...p.top.map(t => t.h)) * q.rise}); });
  q.towers.forEach((t, k) => l.push({q, id: 1000 + k, u: t.u, v: t.v, w: t.w, d: t.d, h: t.h, all: t.h, tower: t})); return q.things = l;
}
// Half the width of a tower at the height y; the area of a storey there.
const cityHalf = (T, y) => { let w = 0; for (const [k, a, b, , low = 0, px = 0, pz = 0] of CITY_TOWERS[T.tower.kind].hold) if (y <= k * T.h && y >= low * T.h && Math.abs(px) + Math.abs(pz) < .2) { const l = (a * T.w + b * T.d) / 2; if (!w || l < w) w = Math.max(l, 0); if (!low) break; } return w; };
const cityStorey = (T, y) => T.tower ? Math.max(20, Math.PI * cityHalf(T, y) ** 2) : T.w * T.d * (y < T.h ? 1 : .2);
const cityRuinOf = (ruins, q) => { let e = ruins.squares.get(q.key); if (!e) ruins.squares.set(q.key, e = {q, cut: new Map(), hurt: new Map(), own: new Map(), solids: null}); return e; };
const cityHeight = (ruins, T) => ruins?.squares.get(T.q.key)?.cut.get(T.id) ?? T.all;
const cityCut = (ruins, T, y) => { const e = cityRuinOf(ruins, T.q); e.cut.set(T.id, y); e.solids = null; return e; };
// A building drawn by itself from now on, with its wounds [u, v, y, r, when]; the oldest without a cut give way.
function cityOwn(ruins, T, wound) {
  const e = cityRuinOf(ruins, T.q); let o = e.own.get(T.id); if (!o) { e.own.set(T.id, o = {T, wounds: [], t: 0, cut: e.cut.get(T.id) ?? null/* what is down stays down */}); ruins.own.push(o); ruins.n++; o.at = ruins.n; if (ruins.own.length > RUIN.own) { let k = ruins.own.findIndex(x => x.cut == null && x !== o); if (k < 0) { const down = new Set(ruins.falls.map(f => f.o)); ruins.own.forEach((x, i) => { if (x !== o && !down.has(x) && (k < 0 || x.cut < ruins.own[k].cut)) k = i; }); }/* else the lowest stump; never one that is coming down */ if (k >= 0) { const x = ruins.own.splice(k, 1)[0]; cityRuinOf(ruins, x.T.q).own.delete(x.T.id); if (x.cut != null) cityHeap(ruins, x.T); } } }
  if (wound) { const near = o.wounds.find(w => Math.hypot(w[0] - wound[0], w[1] - wound[1], w[2] - wound[2]) < (w[3] + wound[3]) * .5); if (near) { near[3] = Math.cbrt(Math.pow(near[3], 3) + Math.pow(wound[3], 3)); near[4] = wound[4]; } else { o.wounds.push(wound); if (o.wounds.length > RUIN.wounds) o.wounds.splice(o.wounds.reduce((b, w, i, l) => w[3] < l[b][3] ? i : b, 0), 1); } }
  return o;
}
// What is left of a building at its foot: a heap, and nothing solid higher than it.
const cityHeapOf = T => Math.min(26, 3 + T.all * .035);
// It lies in rubble already, or is gone: nothing more to break.
const cityDown = (ruins, T) => { const y = ruins?.squares.get(T.q.key)?.cut.get(T.id); return y != null && y <= cityHeapOf(T) * .5 + .01; };
function cityHeap(ruins, T) { const h = cityHeapOf(T); cityCut(ruins, T, h * .5); ruins.heaps.push({u: T.u, v: T.v, w: T.w * 1.25, d: T.d * 1.25, h, a: T.tower?.a || 0, seed: cityRand(T.q.i, T.q.j, T.id)}); if (ruins.heaps.length > RUIN.heaps) ruins.heaps.shift(); ruins.n++; }
// A building breaks at the height y. way: where the blow went. → its fall, or null when there is nothing to fall.
function cityFell(ruins, T, y, way = [0, 0, 0]) {
  const top = cityHeight(ruins, T); y = Math.max(0, y); if (top - y < 3 || top < cityHeapOf(T) * .5 + 1/* a heap already */ || ruins.falls.some(f => f.T.id === T.id && f.T.q.key === T.q.key)) return null;
  const l = Math.hypot(way[0], way[1]), a = cityRand(T.q.i, T.q.j, T.id + 40) * 6.283, lean = l > .05 ? [-way[0] / l, -way[1] / l] : [Math.cos(a), Math.sin(a)], high = y > top * .5, over = high && top - y > 12, o = cityOwn(ruins, T);
  // A little off the top is just gone; and with very many on their way down the next are gone at once.
  if (high && !over || ruins.falls.length >= RUIN.falls) { if (high) { o.cut = y; cityCut(ruins, T, y); ruins.n++; } else { cityHeap(ruins, T); cityRuinOf(ruins, T.q).own.delete(T.id); ruins.own.splice(ruins.own.indexOf(o), 1); } return null; }
  const f = {T, o, from: y, top, over, lean, low: over ? y : Math.min(y, cityHeapOf(T) * .5), t: 0, drop: 0, tilt: over ? .1 : 0, spin: over ? .06 : 0, side: 0, vy: 0, vx: 0, free: false, puff: 0, half: T.tower ? cityHalf(T, y) : Math.abs(lean[0]) * T.w / 2 + Math.abs(lean[1]) * T.d / 2};
  o.cut = y; cityCut(ruins, T, over ? y : top); ruins.falls.push(f); return f;
}
// How far a place is from the walls of a tower (below 0: inside), by the bodies it is felt by (citySolids) that reach within r of its height.
function cityOff(ruins, T, p, r) { let off = Infinity; for (const s of citySolids(T.q, ruins)) if (s.id === T.id && p[2] - r <= s.top && p[2] + r >= (s.low || 0)) off = Math.min(off, -cityInto(s, p[0], p[1], 0).d); return off; }
// A shot of kt kilotons at [u, v, height], flying along `way` (a unit vector on the same axes). → {s: how wide the hole is, deep, hurt: how many buildings it touched, falls, field: the round field it cleared}
function cityHit(ruins, at, way, kt, war, now = 0, clear) {
  if (!(kt > 0) || cityLand && !townAt(cityLand, at[0], at[1])/* in the open country */) return null; const s = war ? 2 * Math.cbrt(.75 * kt / (Math.PI * RUIN.rho)) : Math.cbrt(kt), deep = war ? s / 2 : s / RUIN.rho, out = {s, deep, hurt: 0, falls: [], field: null}, C1 = CITY.cell;
  if (s / 2 >= RUIN.raze) { const f = {u: at[0], v: at[1], r: Math.min(RUIN.most, s / 2), t: now}, old = ruins.burns.find(o => Math.hypot(o.u - f.u, o.v - f.v) + f.r <= o.r * 1.06);/* a shot into what is cleared already: the field glows anew, no other is made */ if (old) { old.t = now; return out; } /* its buildings are gone also when the field is no longer on the short list */
    for (let i = Math.floor((f.u - f.r) / C1); i <= Math.floor((f.u + f.r) / C1); i++) for (let j = Math.floor((f.v - f.r) / C1); j <= Math.floor((f.v + f.r) / C1); j++) { if (cityOpen(i, j, clear, ruins)) continue; const all = Math.hypot((i + .5) * C1 - f.u, (j + .5) * C1 - f.v) < f.r - C1 * .72; if (all) { const key = i * 1048576 + j; ruins.bare.add(key); if (ruins.squares.delete(key)) ruins.own = ruins.own.filter(o => o.T.q.key !== key); } else for (const T of cityThings(citySquare(i, j))) if (Math.hypot(T.u - f.u, T.v - f.v) < f.r) { const e = cityCut(ruins, T, 0), o = e.own.get(T.id); if (o) { e.own.delete(T.id); ruins.own.splice(ruins.own.indexOf(o), 1); } } }
    ruins.burns = ruins.burns.filter(o => Math.hypot(o.u - f.u, o.v - f.v) + o.r > f.r); ruins.burns.push(f); ruins.fields.push(f); if (ruins.fields.length > RUIN.fields) ruins.fields.shift(); ruins.falls = ruins.falls.filter(x => Math.hypot(x.T.u - f.u, x.T.v - f.v) >= f.r); ruins.heaps = ruins.heaps.filter(x => Math.hypot(x.u - f.u, x.v - f.v) >= f.r); ruins.n++; out.field = f; return out; }
  const n = Math.max(1, Math.min(40, Math.ceil(deep / Math.max(2, s / 2)))), step = deep / n, got = new Map();
  for (let k = 0; k < n; k++) { const p = [0, 1, 2].map(i => at[i] + way[i] * (k + .5) * step); if (p[2] < -s / 2) break; if (p[2] - s / 2 > CITY.top) continue;
    for (let i = Math.floor((p[0] - s / 2) / C1); i <= Math.floor((p[0] + s / 2) / C1); i++) for (let j = Math.floor((p[1] - s / 2) / C1); j <= Math.floor((p[1] + s / 2) / C1); j++) { if (cityOpen(i, j, clear, ruins)) continue;
      for (const T of cityThings(citySquare(i, j))) { const top = cityHeight(ruins, T); if (p[2] - s / 2 > top || cityDown(ruins, T)) continue; const off = T.tower ? cityOff(ruins, T, p, s / 2) : Math.hypot(Math.max(0, Math.abs(p[0] - T.u) - T.w / 2), Math.max(0, Math.abs(p[1] - T.v) - T.d / 2)) || -Math.min(T.w / 2 - Math.abs(p[0] - T.u), T.d / 2 - Math.abs(p[1] - T.v)); if (off >= s / 2) continue;
        let g = got.get(T); if (!g) got.set(T, g = {p, bands: new Map()}); const area = step * Math.min(s, s / 2 - off); for (let b = Math.max(0, Math.floor((p[2] - s / 2) / RUIN.band)); b <= Math.floor(Math.min(top, p[2] + s / 2) / RUIN.band); b++) g.bands.set(b, (g.bands.get(b) || 0) + area); } } }
  for (const [T, g] of got) { out.hurt++; cityOwn(ruins, T, [g.p[0] - way[0] * step / 2, g.p[1] - way[1] * step / 2, g.p[2], Math.max(1.6, s * .75), now]); const f = cityHurt(ruins, T, g.bands, way); if (f) out.falls.push(f); }
  return out;
}
// bands: storey → m² that are gone.
function cityHurt(ruins, T, bands, way) {
  const e = cityRuinOf(ruins, T.q); let h = e.hurt.get(T.id), low = Infinity; if (!h) e.hurt.set(T.id, h = new Map());
  for (const [b, area] of bands) { const k = (h.get(b) || 0) + area / cityStorey(T, (b + .5) * RUIN.band); h.set(b, k); if (k >= RUIN.share) low = Math.min(low, b); }
  return low < Infinity ? cityFell(ruins, T, low * RUIN.band, way) : null;
}
// The buildings a round body (radius r, from y to y + h over the street) stands in. → [{T, n: the way out of it [du, dv, dy], the shorter of over the roof and back from the wall, volume: m³ of the building that are in its way along that, top: of what it touches}]
// Felt by the same bodies as the push (citySolids); of a building the one it stands in the deepest.
function cityTouch(u, v, r, y, h, clear, ruins) {
  const l = []; if (!(y < CITY.top)) return l; const C1 = CITY.cell;
  for (let i = Math.floor((u - r) / C1); i <= Math.floor((u + r) / C1); i++) for (let j = Math.floor((v - r) / C1); j <= Math.floor((v + r) / C1); j++) if (!cityOpen(i, j, clear, ruins)) { const q = citySquare(i, j), got = new Map();
    for (const s of citySolids(q, ruins)) { const up = s.top - y, low = s.low || 0; if (!(up > 0) || y + h < low || cityFar(s, u, v, r)) continue; const {d, x, z} = cityInto(s, u, v, r); if (!(d > 0)) continue; const k = Math.min(up, d), was = got.get(s.id); if (was && was.k >= k) continue;
      const w = s.r ? 2 * s.a : s.u1 - s.u0, e = s.r ? 2 * s.b : s.v1 - s.v0, a = Math.min(2 * r, Math.min(w, e)); got.set(s.id, {k, n: up <= d ? [0, 0, 1] : [x, z, 0], top: s.top, volume: up <= d ? a * Math.min(2 * r, Math.max(w, e)) * (s.top - low) : a * Math.max(w, e) * Math.min(h, up, s.top - low)}); }
    if (got.size) for (const T of cityThings(q)) { const g = got.get(T.id); if (g) l.push({T, n: g.n, volume: g.volume, top: g.top}); } }
  return l;
}
// One step of everything that is coming down. → [{k: 'dust' | 'crash', u, v, y, r}] for the clouds of it.
function cityFallStep(ruins, dt) {
  const out = []; if (!ruins?.falls.length) return out; const more = [];
  for (const f of ruins.falls) { const T = f.T, part = f.top - f.from; f.t += dt; f.puff -= dt; let done = false;
    if (f.over) { const g = 9.8; if (!f.free) { f.spin += 1.5 * g / Math.max(10, part) * Math.sin(f.tilt) * dt; f.tilt += f.spin * dt; if (f.tilt > .95) { f.free = true; f.vx = f.spin * part * .3; } } else { f.tilt += f.spin * dt; f.vy += g * dt; f.drop += f.vy * dt; f.side += f.vx * dt; }
      const low = f.from - f.drop + Math.min(0, part * Math.cos(f.tilt)) - T.w * .3 * Math.abs(Math.sin(f.tilt)); if (low < 0 || f.t > 60) { done = true; const reach = f.half + f.side + part * .5 * Math.sin(Math.min(2.4, f.tilt)), u = T.u + f.lean[0] * reach, v = T.v + f.lean[1] * reach; out.push({k: 'crash', u, v, y: 0, r: Math.max(T.w * .6, part * .45)});
        // What it falls on is crushed, unless it is a tower.
        for (const q of cityTouch(u, v, Math.max(T.w * .4, part * .3), 0, 40, null, ruins)) if (!q.T.tower && q.T !== T) more.push([q.T, cityHeight(ruins, q.T) * .3]); ruins.heaps.push({u, v, w: part * .9 + T.w * .3, d: T.w * .9 + part * .3, h: Math.min(24, 4 + T.w * .1), a: -Math.atan2(f.lean[1], f.lean[0]), seed: cityRand(T.q.i, T.q.j, T.id + 9)}); ruins.n++; } }
    else { f.drop = RUIN.pull * f.t * f.t / 2; f.tilt = Math.min(.12, .012 * f.t * f.t); f.o.cut = Math.max(f.low, f.from - f.drop); cityCut(ruins, T, Math.max(f.low, f.top - f.drop)); if (f.drop > f.top - f.low) { done = true; cityHeap(ruins, T); f.o.cut = 0; out.push({k: 'crash', u: T.u, v: T.v, y: 0, r: T.w * .8}); } }
    if (f.puff <= 0) { f.puff = .22 * (f.over ? 1 + f.t * f.t * .5 : 1)/* thinner once the top is on its way */; out.push({k: 'dust', u: T.u, v: T.v, y: f.over ? f.from : Math.max(4, f.from - f.drop), r: T.w * .5}); } f.done = done; }
  ruins.falls = ruins.falls.filter(f => !f.done); while (ruins.heaps.length > RUIN.heaps) ruins.heaps.shift(); for (const o of ruins.own.filter(o => o.cut === 0)) { cityRuinOf(ruins, o.T.q).own.delete(o.T.id); ruins.own.splice(ruins.own.indexOf(o), 1); ruins.n++; } for (const [T, y] of more) cityFell(ruins, T, y); return out;
}
// The models. A vertex: place 3 (a tower's within ±.5 across and 0 … 1 up, a plan's in metres), normal 3, the way along the wall, what it is (0 wall, 1 roof, 2 a lit band, 3 a red lamp, 4 rubble). pick: of a plan only these lots.
function cityMesh(kind, fine, pick) {
  const V = [], tri = (a, b, c) => V.push(...a, ...b, ...c), quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  const box = (x0, z0, x1, z1, y0, y1, k = 0) => { let s = 0; for (const [ax, az, bx, bz, nx, nz] of [[x0, z1, x1, z1, 0, 1], [x1, z1, x1, z0, 1, 0], [x1, z0, x0, z0, 0, -1], [x0, z0, x0, z1, -1, 0]]) { const l = Math.hypot(bx - ax, bz - az), v = (x, y, z, t) => [x, y, z, nx, 0, nz, t, k]; quad(v(ax, y0, az, s), v(bx, y0, bz, s + l), v(bx, y1, bz, s + l), v(ax, y1, az, s)); s += l; }
    const t = (x, z) => [x, y1, z, 0, 1, 0, 0, k || 1]; quad(t(x0, z1), t(x1, z1), t(x1, z0), t(x0, z0)); };
  // A body of revolution: rows [radius, height, what]; n sides, round or with edges; flat: its depth.
  const lathe = (rows, n, round, {flat = 1, cx = 0, cz = 0, start = 0} = {}) => { for (let i = 0; i + 1 < rows.length; i++) { const [r0, y0, w = 0] = rows[i], [r1, y1] = rows[i + 1], dy = y1 - y0, dr = r0 - r1, l = Math.hypot(dy, dr * .2) || 1, cap = Math.abs(dy) < 1e-6;
    for (let j = 0; j < n; j++) { const a = start + j / n * 2 * Math.PI, b = start + (j + 1) / n * 2 * Math.PI, m = (a + b) / 2, v = (r, y, t, s) => { const e = round ? t : m; return [cx + r * Math.cos(t), y, cz + r * Math.sin(t) * flat, ...(cap ? [0, 1, 0] : [Math.cos(e) * dy / l, dr * .2 / l, Math.sin(e) * dy / l]), s, cap ? 1 : w]; }, k = 2 * Math.PI * Math.max(r0, .02);
      const A = v(r0, y0, a, j / n * k), B = v(r0, y0, b, (j + 1) / n * k), C1 = v(r1, y1, b, (j + 1) / n * k), D = v(r1, y1, a, j / n * k); if (r1 > 0) quad(B, A, D, C1); else tri(B, A, D); } } };
  const arc = (r, y0, y1, n, e = 1) => Array.from({length: n + 1}, (_, i) => { const t = i / n * Math.PI / 2; return [i === n ? 0 : r * Math.pow(Math.cos(t), e), y0 + (y1 - y0) * Math.sin(t)]; }), N = (a, b) => fine ? a : b;
  if (kind >= 100) for (const [id, l] of cityPlan(kind - 100).entries()) { if (pick && !pick(id)) continue; box(l.x0, l.z0, l.x1, l.z1, 0, l.h); if (fine) for (const t of l.top) box(t.x0, t.z0, t.x1, t.z1, l.h - .5, t.h); }
  else if (kind === 0) { lathe([[.707, 0], [.707, .28], [.6, .28], [.6, .5], [.47, .5], [.47, .7], [.33, .72], [.33, .83], [.14, .85], [.1, .9], [.02, .91], [.012, 1]], 4, false, {start: Math.PI / 4}); if (fine) for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { lathe([[.13, 0], [.13, .4], ...arc(.13, .4, .46, 3)], 8, true, {cx: x * .42, cz: z * .42}); box(x * .3 - .015, z * .425 - .01, x * .3 + .015, z * .425 + .01, .1, .49, 2); } }
  else if (kind === 1) { lathe([[.5, 0], [.5, .62], ...arc(.5, .62, 1, N(7, 3), .8)], N(18, 7), true); if (fine) for (const s of [1, -1]) { box(-.035, s * .5 - .012, .035, s * .5 + .012, .06, .8, 2); box(s * .5 - .012, -.03, s * .5 + .012, .03, .12, .7, 2); } }
  else if (kind === 2) { lathe([[.5, 0], [.46, .11], [.3, .13], [.24, .48], [.16, .5], [.12, .74], [.05, .76], [.03, 1]], N(10, 5), true); if (fine) { lathe([[.2, .5, 2], [.2, .515], [.13, .52]], 10, true); for (let i = 0; i < 4; i++) box(Math.cos(i * 1.571) * .34 - .05, Math.sin(i * 1.571) * .34 - .05, Math.cos(i * 1.571) * .34 + .05, Math.sin(i * 1.571) * .34 + .05, 0, .3 - .05 * i); } }
  else if (kind === 3) { for (const [x, z, w, d, a, b] of [[0, 0, .92, .8, 0, .3], [.05, 0, .74, .66, .3, .48], [-.04, .03, .9, .62, .48, .66], [.03, 0, .62, .6, .66, .82], [.1, 0, .5, .4, .82, 1]]) box(x - w / 2, z - d / 2, x + w / 2, z + d / 2, a, b); if (fine) { box(-.5, -.12, -.44, .12, 0, .44); box(.4, -.2, .5, .2, .1, .4); box(-.3, .4, -.27, .42, .05, .3, 2); box(.2, .4, .23, .42, .05, .3, 2); } }
  else if (kind === 4) { lathe([[.46, 0], [.46, .54], [.4, .56], [.4, .74], [.3, .76], [.28, .88], [.14, .91], [.1, .95], [.02, .955], [.012, 1]], N(12, 6), false); if (fine) for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; lathe([[.085, 0], [.085, .5 + .08 * (i % 2)], ...arc(.085, .5 + .08 * (i % 2), .55 + .08 * (i % 2), 2)], 6, true, {cx: Math.cos(a) * .44, cz: Math.sin(a) * .44}); if (i % 2) box(Math.cos(a) * .31 - .012, Math.sin(a) * .31 - .012, Math.cos(a) * .31 + .012, Math.sin(a) * .31 + .012, .56, .88, 2); } }
  else if (kind === 5) { const n = N(14, 6), O = [[.5, 0], [.5, .55]]; for (let i = 1; i < n; i++) { const t = i / n * Math.PI; O.push([.5 * Math.cos(t), .55 + .45 * Math.sin(t)]); } O.push([-.5, .55], [-.5, 0]); const z = .5; let s = 0;
    for (let i = 0; i + 1 < O.length; i++) { const [x0, y0] = O[i], [x1, y1] = O[i + 1], l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (y1 - y0) / l, ny = (x0 - x1) / l, v = (x, y, q) => [x, y, q, nx, ny, 0, q, 0]; quad(v(x0, y0, z), v(x0, y0, -z), v(x1, y1, -z), v(x1, y1, z)); }
    for (const f of [1, -1]) for (let i = 1; i + 1 < O.length; i++) { const v = p => [p[0], p[1], z * f, 0, 0, f, p[0] + .5, 0], a = v(O[0]), b = v(O[i]), c = v(O[i + 1]); f > 0 ? tri(a, b, c) : tri(a, c, b); }
    if (fine) for (const f of [1, -1]) { const q = f * z, w = .2, P = [[w, .02], [w, .4]]; for (let i = 1; i < 8; i++) { const t = i / 8 * Math.PI; P.push([w * Math.cos(t), .4 + .22 * Math.sin(t)]); } P.push([-w, .4], [-w, .02]); for (let i = 1; i + 1 < P.length; i++) { const v = p => [p[0], p[1], q + f * .006, 0, 0, f, p[0] + .5, 2], a = v(P[0]), b = v(P[i]), c = v(P[i + 1]); f > 0 ? tri(a, b, c) : tri(a, c, b); } } }
  else if (kind === 6) { lathe([[.5, 0], [.5, .42], [.475, .43, 2], [.475, .47], ...arc(.475, .47, .97, N(8, 4), .9)], N(36, 14), true); if (fine) lathe([[.06, .95], [.06, .99], [.05, 1], [0, 1]], 10, true); }
  else if (kind === 8) { const N8 = N(16, 9), at = (i, j) => { if (!i) return [0, 1, 0]; const a = j % N8 / N8 * 6.2832 + i * .3, k = i / 5; return [Math.cos(a) * k * (.44 + .06 * cityRand(i, j % N8, 81)), i === 5 ? 0 : Math.pow((1 - k), .8) * (.55 + .7 * cityRand(i, j % N8, 82)), Math.sin(a) * k * (.44 + .06 * cityRand(i, j % N8, 81))]; };// a heap of rubble, every face flat
    const face = (a, b, c) => { const p = b.map((x, i) => x - a[i]), q = c.map((x, i) => x - a[i]), n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], l = Math.hypot(...n) || 1, v = x => [...x, n[0] / l, n[1] / l, n[2] / l, x[0], 4]; tri(v(a), v(b), v(c)); };
    for (let i = 0; i < 5; i++) for (let j = 0; j < N8; j++) { const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j + 1), d = at(i + 1, j); face(a, c, d); if (i) face(a, b, c); } }
  else { lathe([[.36, 0], [.3, .3], [.32, .34, 2], [.32, .38], [.5, .5], [.5, .6, 2], [.495, .64], ...arc(.495, .64, 1, N(8, 4), .9)], N(36, 14), true); }
  if (kind < 6 && kind !== 5) box(-.013, -.013, .013, .013, .985, 1.004, 3);
  return new Float32Array(V);
}
// ---------- The shipyard ring of Kuat ----------
// User 2026-12-25「クアットの造船リングや都市地形も」, with two pictures (the ring about the planet; a stretch of it from near by). ★ all sizes and shares.
// Nothing is stored: the ring is cut into stretches of about 109 km, and what stands in a stretch follows from its number; what stands on a face of it, from the face's and the square's. What is drawn is what a hull or a round meets.
// In a stretch's own frame x runs along the ring, y along the planet's axis, z outward; its middle lies on the circle of radius r0.
// rail: the two great beams (z); fit, fine: the squares (m) on which fittings stand; reach, close: how far off they are drawn; near: stretches to each side that are models in the ships' own picture, the rest is drawn behind them; from: nearer than this (m) to the ring there are such.
const YARD = Object.freeze({long: 109000, wide: 114000, high: 52000, rail: [-68000, 60000], fit: 2048, fine: 512, reach: 26000, close: 5000, near: 3, from: 4.2e5, far: 7.5e5, tall: 1600/* no fitting is higher */, over: 13000/* no body stands farther out over the end of its stretch */});
// The shapes: planes n·p ≤ d of a body in the cube −1 … 1, its own way up +y. 0 box, 1 blunt pyramid, 2 ramp, 3 drum, 4 a hull on the stocks.
const YARD_TOP = .62, YARD_SHAPES = (() => { const box = [[1, 0, 0, 1], [-1, 0, 0, 1], [0, 1, 0, 1], [0, -1, 0, 1], [0, 0, 1, 1], [0, 0, -1, 1]], s = (1 - YARD_TOP) / 2, m = 1 - s;
  return [box, [[1, s, 0, m], [-1, s, 0, m], [0, 1, 0, 1], [0, -1, 0, 1], [0, s, 1, m], [0, s, -1, m]], [[1, 0, 0, 1], [-1, 0, 0, 1], [0, 1, 0, 1], [0, -1, 0, 1], [0, 0, -1, 1], [0, .5, 1, .5]],
    [...Array.from({length: 10}, (_, i) => [Math.cos(i * Math.PI / 5), 0, Math.sin(i * Math.PI / 5), Math.cos(Math.PI / 10)]), [0, 1, 0, 1], [0, -1, 0, 1]], [[1, 0, .5, .5], [-1, 0, .5, .5], [0, 1, .42, .58], [0, -1, .42, .58], [0, 0, -1, 1]]]; })();
// The ways a body can stand: 0 +y, 1 −y, 2 +z, 3 −z, 4 +x, 5 −x. Its own (x, y, z) → the stretch's, turns only.
const yardTurn = (d, x, y, z) => d === 0 ? [x, y, z] : d === 1 ? [x, -y, -z] : d === 2 ? [x, -z, y] : d === 3 ? [x, z, -y] : d === 4 ? [y, -x, z] : [-y, x, z];
let yardNow = null;
// planet: {radius, axis, yard: the radius of the ring in planet radii, port: whether two of its docks are the harbour and the yard of YARD_PORT ('peace', 'war'), portHeld: the ships at its berths}
function yardOf(planet) {
  if (!(planet?.yard > 1) || !(planet.radius > 0)) return null; const R = planet.radius, r0 = R * planet.yard; if (yardNow && yardNow.R === R && yardNow.r0 === r0 && yardNow.axis === planet.axis && yardNow.mode === (planet.port || '') && yardNow.held === (planet.port ? planet.portHeld || null : null)) return yardNow;/* asked for every round on its way */ const a = planet.axis || [0, 1, 0], key = [R, r0, ...a, planet.port || '', planet.port ? planet.portHeld?.length || 0 : 0].join(); if (yardNow?.key === key) { yardNow.axis = planet.axis; yardNow.held = planet.port ? planet.portHeld || null : null; return yardNow; }
  const l = Math.hypot(...a), y = a.map(v => v / l), e = Math.abs(y[0]) < .9 ? [1, 0, 0] : [0, 0, 1], d = e[0] * y[0] + e[1] * y[1] + e[2] * y[2], q = e.map((v, i) => v - y[i] * d), m = Math.hypot(...q), e1 = q.map(v => v / m), e2 = [y[1] * e1[2] - y[2] * e1[1], y[2] * e1[0] - y[0] * e1[2], y[0] * e1[1] - y[1] * e1[0]], n = Math.max(12, Math.round(2 * Math.PI * r0 / YARD.long));
  return yardNow = {key, R, r0, n, mode: planet.port || '', held: planet.port ? planet.portHeld || null : null, axis: planet.axis, L: 2 * Math.PI * r0 / n, y, e1, e2, parts: [], fits: new Map()};
}
// The frame of stretch i: [x, y, z] ways about the planet's centre, its middle at z·r0.
function yardFrame(Y, i) { const f = i * 2 * Math.PI / Y.n, c = Math.cos(f), s = Math.sin(f), z = [0, 1, 2].map(k => Y.e1[k] * c + Y.e2[k] * s), x = [0, 1, 2].map(k => Y.e2[k] * c - Y.e1[k] * s); return [x, Y.y, z]; }
const yardDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const yardIndex = (Y, p) => { const f = Math.atan2(yardDot(p, Y.e2), yardDot(p, Y.e1)); return ((Math.round(f / (2 * Math.PI) * Y.n) % Y.n) + Y.n) % Y.n; };
const yardIn = (Y, i, p) => { const F = yardFrame(Y, i); return [yardDot(p, F[0]), yardDot(p, F[1]), yardDot(p, F[2]) - Y.r0]; };
const yardOut = (Y, i, q) => { const F = yardFrame(Y, i), z = q[2] + Y.r0; return [0, 1, 2].map(k => F[0][k] * q[0] + F[1][k] * q[1] + F[2][k] * z); };
// How far a place is from the band the ring fills (0 in it).
function yardOff(Y, p) { const y = yardDot(p, Y.y), r = Math.sqrt(Math.max(0, yardDot(p, p) - y * y)) - Y.r0; return Math.hypot(Math.max(0, Math.abs(y) - YARD.high), Math.max(0, Math.abs(r) - YARD.wide)); }
// ---------- the naval harbour and the yard in the ring ----------
// 2026-12-28 (user「普通に宇宙空間に存在する一大造船所に併設された軍用港」「内部に今の宇宙港と同じようなもので上に積み重なったものにして」「工廠はもっとリング型のクレーンなどが取り付けられた造船台が並んでる感じ」「この形で作る」; docs/kuat-ring-berths-2026-12-28.md)
// Where the campaign has its home, two docks of one stretch are built otherwise (planet.port: 'peace' or 'war', the ships that lie there). Every other scene of the planet has the ring as it was.
// The harbour: the four blue mouths side by side are shield gates; behind them a room, a hexagon seen from above, with the tower of berths in its middle (its tiers are designs, Rts.RING_PORT: drawn and met as ships are). The yard: a hall of its own, 27.6 km along the ring, with slipways under ring cranes.
// All figures in m about the middle of the harbour's mouths: x along the ring, y the ring's axis, z outward (inside below 0). Rts.RING has those that ships under orders go by; tests/kuat-ring-berths-2026-12-28.cjs holds the two together.
const YARD_PORT = Object.freeze({hub: 4, dock: 2, yard: 3, x: 13952.14, y: -251.84, lip: 86033.13, mouths: [-8457.21, -2819.07, 2819.07, 8457.21], half: 2608.92, high: 2093.26, hall: 4000, front: 6500, end: 21400, wall: 350,
  room: Object.freeze({z: -13700, r: 7200/* to its sides */, high: 4400}), tiers: Object.freeze([[2841, 18, 600], [2224, 18, 600], [1641, 18, 600], [916, 18, 1000], [-844, 18, 1000], [-1724, 18, 1000], [-2604, 18, 1000], [5680, 9, 1350], [-5900, 9, 1350]].map(Object.freeze)), near: 7e4/* m: nearer than this to it the small bodies of it are drawn */,
  works: Object.freeze({x: 27600, y: -880, z: -700, half: 9350, high: 3050, deep: 16000})});
// The hulls that lie at its berths and on its slipways, far simpler than the designs they are taken from (tools: docs/kuat-ring-berths-2026-12-28.md): length, width, height (m); for each of 18 stations from the stern the half width, then the upper and the lower side at YARD_HULL_AT of it, two characters a figure.
const YARD_HULL_AT = [0, .07, .16, .35, .65, .985], YARD_HULLS = Object.freeze({arquitens_546: [400, 164, 82, '8vhJf1aaaaa7ZxLLMfR6R6RZSk_wkHkHekgQhlZYI9JwNYNYKwS9_Op_p_fXgQhXbFI9JvM6M6K9RQqFq5q5oXgNfNaQKsKsKsNNOHTIi2sLsLqSk5f9e5J1J1J1J1L_NCi1rtvavarWf9a0IHIHIHIHL_Qv1O9A9A6161kca0CoEOEOG-MHQu_-6t6tv1oajxZlDVDVETEJO3Sw79tQtArvnQltYzDeDeE7GML3Q46Xq3qupelujTWAFrEjGxHLNyTNwIoeoenVjthnZpH8H8JcJkOYRnp9mImIlLhdgMZtKaI-MgLXPuRnj4jzjzi2hycOaAM5M5OlNJQuRnfThjihgigibZWvOKNZQGO7RlVlYFfififietauepO6O6PYQiRVRnSiZxZxZxZxZ4WmRYRYRYRYQuTuMCY9Y9Y9Y9YsYiRaRaRaRaRaRnFYXkXkXkXkXkXSSSSSSSSSSSSk'], dreadnaught_vwing: [600, 136, 144, '19rqrqrqrqrqpwbZbZbZbZbZdT8f9B9B9H9H72h5dELGKkKkK9gc8f8U8U8U8p7Dh5GSGSGSG7I-gc8f7M7M7Y7Y5-h0HHHHHHHxI8gc8f57576I6I4xiZImImImJTJGgb204I4I4P4P18jfLhLhLhLoLniByryoyoyoyoyPyPPHPHPHPHUsUs4LzUzUzU01vgp1OWOWOWOWLMPX_N1E1Ezzz5qJiINxNxNxNxQzdm5b0O0O0O0Oyuu8HhHhHhHhR9qW1g0i0i0i090i0iLILILILILqLq56040404060zaaLHLHLHLHOOY60a0-0-1E1E1EkILHLHLHLHLjgezu1C1C1C1R1CkmL-L-L-L-XzgexD0g0g0m0m0mkBVAVAVASbY9ger5yCyCyCyCyCkdVAVAVAWdZbgejku5u5u5vAvAi3UXUXWgWgZTgea-lelelelelehrfTfTfTfTfTge'], victory: [906, 718, 325, 'fvbwa4ZCZCaYVVKkLdNSNSL8Q-9El_lWg_eLZuUxAeBqDMGcLkRS-v4O4Z4FftYiUsByC-EgHuM1RP6q3P3B2vcaYRaMDBEGE8IbNDLw3N3N2-2veoX6aKEQFPF8JMNaLyzw2S16k2eFXuaIEBEzG7J-N0L00Albkzh6dRVWVWE8F4IFLEQlQlteitffeqc7WkVfHsIeJeLlO6QdfqfVe4bTZxXXUqIyJXKGLrOKQ7cPdOa-aWZOW8UnJjKFKxMAOfRBYvaTZ5ZXYQWgUiPvP1LZMsOwRDSbZZZFYtYFWlVILMLjMBM1OhQPO6YiYTX-XgWfVEMIMbMzNbOoQOOaXsXcXIWmVjUSNENWNuOYPmREK8W1WpWbWAVPUTOAONOfO_P6RDHdV-V2VsVbUzUNO7PFPSPmQZRJD-VBU9U4UsUbUGP5P_QFQUQrREBlS0S0S0S0S0S0SuSuSuSuSuSu'], acclamator: [752, 460, 183, 'B9a6a6a6a6apZGFzFzFzFzGCHGDDd7d7d7d7daZeEjEjEjEjGWHDEBhRhRhRhRgycsDwDwDwDwFSGYU4kpkpkgW7W9PJC-C-EpJ0D3KCat8_n5n5auauU3CBCBDZEwEwQ6_9_IxPtSrYjUexAAAAAXDjQ2Wu___182tSrglPepAAAAACAtNRWm__-ntHtqrpmlehAAAAAgAtMmWf-3slslsln3k8eWALALAwAtMmWT4yqmqmrDm0jBetBzBzBzLxLxVDyTpTpnpTl9j9etDWDWDWDWFCUyrdo6pFo6juf3dAFDFDFDEpFEUIk_iRiRiGhHeAc6G1G1G1F6F6T3ehh-h-hZfrdIc0JrJrJVIqJUUPYDhVhVgpeWcnctL5L5LuLcM2U2RlgjgjgBd_czcnO4O4PdPITjVZLHfdfdfddlc0cgTFTFTFTLU3VgFHeJeJeJeCcRbpVIVIVIVIVjWW'], venator: [1138, 572, 285, 'FMStStStStStQzJCJCJCLEPiPiTebYbYbYbYOwLoEbEbP_P_EaHif-dadadaZNZNN8BzDHIlEBEBKI_WkojjcMZoVlPEBzHzAzGpHUNa-_r-8G8Ga7VlREBUCABCDgHTLxxCtl7N-JawXGTTBUBxA1C3GFJrjEpdpA6qcaY7V8BzBzBzCHElHUepkEjwc4b_bHWhBSBSBSB8ERG4haeaeRb0braZVAJ_J_J_CfFQIWqPbAa9a9ZiVeQ7KFKFKFEZH9L7mWaGaEaEY1VFQ6DgDmEbGKI5L9idZNZKZKYHUtQ5EgEgFTG1JQL-ekYTYRYRXZUUQ4FgFgGCHhJoMAaqXaXXXXWrT7Q3GlGlHDIMJ_MAWxWhWeWeV-TjQ2HmHmH7I3KWMAS4VnVkVkVRTLQ1IlIlIrJkKvMDO_UuUrUrUmS0Q0JpJpJpKRLHMDKAT6T3T3T3SsQ1KkKkKkK3LcME'], imperial2: [1600, 975, 469, 'DiiqimiiiYiJh4AGAJAOAYAnA4ixzhzjljfIczaNA6BdCJDoF8Ij_Y4mtzsjg_XwTBBBB_DPGwLAPv7U_e6S5Yj3YYTAB6C1E1HWLUPw3Qs6rnqhjRYDS_C0DrFmH7LoPwzLruqgp9irXuS_ApA3DCIhL8PxvHoEnVmZiEWfS-EoFWHHJHLWPyrDhUgpgSeAW3S9FiGMH3JsMlPzm_gafzavZHXTS8Q_Q_Q_KSM5P0i7ehaqZ-YgWNS8QPQ_Q_K3NNP0eEalaIYoXXVVTFIdI7JhLZNaPqXqZrZUY2X2VYTnJ8KUKDLyNYPJTmYKX3XeWqVDTlK2LKLjMYNtPLSqXQW-WmV0UTS6LwMDMaNNOdP2OmWyWjWRU9T-S4MqM4NLNzOyP4KhVUVaVNUYTrS5NkNuN8OYPFP3GdUZUMUcTxTVS2OeOkOsO-PaP6CXTeTcTYTPTDS0PRPUPYPgPtP7'], secutor: [2200, 1850, 414, '_LW9W9W9W9W9W9SkSkSkSkSkSk9RfkfkfkfkevW-S3S3S3S3NzSk5qs-r0pjlRevW-BDBDFAHnLvSk2EuLrKpkk-epW-CICzEbHwLoSkydrRqHokkQeOW8DLCKEtH5LgSnu2rdqunFjWewW4DdCKE_IOMFSqrPr9uDo7h7dpW2DvEdFRIhMESrnptGvQndgpcuWzC-ErFiIjMOSrkCzg91y5frb2WzEyFYF0JNXWSsgbyG9hwQhIbWWyGIGyGGJ3VWSuc0sPp-jFd3agWvHbH6GYM2VWSwZNi4jbe1c8aWWoIOJJL5NfVGSzVnghghdocBZgWsJuKFLcM0QYSySAePePcZbFY_WqLJLcN2MrPCS0OZb-brbZaGYpWhM4NHO1PxRQS6KyabaNZ3ZVZNWnOUOfPwQfQjS6HLY2YtYfYBXSWeQTQcQsRNSCS9CSYXYXYXYXYXV4OYOaOfO8RTU7'], container_transport: [464, 209, 105, '8B101010101010DoDoDoDoDoDo_R414AvrgikHdJAYBcJwTTO3V1__5k5auGggkVgMAeAYJ2ThPASn-O4A0wyzkViqdXBcErGoTGQVVomDyzyrx7t2fYdsGSGlHhLmSwVWVOuDuDt6sep7ioLZLZLfM6OrffVOsUsososoqnioOtOtOtOkOkffWtsbstststqlgqOkOkOkOzPDbCvKsesysypAiedaT5T5T5T5YxWw9HtEtEswhFemZvNhN7KpKpNhVa9HsUsUr3hLenZvKpLCKpKpQaVa9HsQsosNg_ehZvNhN7KpKpNhVa7XsBsUruhHe3aiQaQsQaQaNxUAmQtttdrvo_gqY0ODODQsTaT_UAPRp2qGqGqGoShqNmNmNmOoRUT5MwpkpkpkpInojLQIQIQIQNRGSKMwnnnnnhnBkmjLSiSiSiSoTgcqIijqjqjqkZjqiRefefefgceuhi']});
// The yard's further shapes, after YARD_SHAPES: 5 a hoop (its axis +y), 6 a ring crane (its axis +z), 7 and 8 its arms, then the hulls: finished, half plated, in frame, the keel alone. z ahead.
const YARD_HULL_KEYS = Object.keys(YARD_HULLS), YARD_STAGES = ['', 'plated', 'frame', 'keel'], YARD_FORMS = YARD_SHAPES.length + 4, yardHullForm = (key, stage = 0) => YARD_FORMS + YARD_HULL_KEYS.indexOf(key) * 4 + stage, YARD_FORM_COUNT = YARD_FORMS + YARD_HULL_KEYS.length * 4;
const yardHullOf = s => s >= YARD_FORMS ? {key: YARD_HULL_KEYS[(s - YARD_FORMS) >> 2], stage: (s - YARD_FORMS) & 3} : null;
const YARD_KEEL = [[1, 0, .5, .5], [-1, 0, .5, .5], [0, 1, 0, .5], [0, -1, 0, .9], [0, 0, -1, 1]], yardShapePlanes = s => YARD_SHAPES[s] || YARD_KEEL;
function yardForm(s) {
  const out = [], face = (...v) => { const e = v[1].map((x, k) => x - v[0][k]), f = v[2].map((x, k) => x - v[0][k]); let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n); if (l < 1e-12 && v[3]) { const g = v[3].map((x, k) => x - v[0][k]); n = [f[1] * g[2] - f[2] * g[1], f[2] * g[0] - f[0] * g[2], f[0] * g[1] - f[1] * g[0]]; l = Math.hypot(...n); } if (l < 1e-12) return; for (let k = 2; k < v.length; k++) for (const p of [v[0], v[k - 1], v[k]]) out.push(...p, n[0] / l, n[1] / l, n[2] / l); };
  const box = (x0, x1, y0, y1, z0, z1, turn = p => p) => { const P = (a, b, c) => turn([a ? x1 : x0, b ? y1 : y0, c ? z1 : z0]); face(P(0, 1, 0), P(0, 1, 1), P(1, 1, 1), P(1, 1, 0)); face(P(0, 0, 0), P(1, 0, 0), P(1, 0, 1), P(0, 0, 1)); face(P(0, 0, 1), P(1, 0, 1), P(1, 1, 1), P(0, 1, 1)); face(P(0, 0, 0), P(0, 1, 0), P(1, 1, 0), P(1, 0, 0)); face(P(1, 0, 0), P(1, 1, 0), P(1, 1, 1), P(1, 0, 1)); face(P(0, 0, 0), P(0, 0, 1), P(0, 1, 1), P(0, 1, 0)); };
  // a hoop about z from r0 to r1, z0 to z1
  const hoop = (r0, r1, z0, z1, n) => { for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n, b = (i + 1) * 2 * Math.PI / n, p = (r, t, z) => [Math.cos(t) * r, Math.sin(t) * r, z]; face(p(r1, a, z0), p(r1, b, z0), p(r1, b, z1), p(r1, a, z1)); face(p(r0, b, z0), p(r0, a, z0), p(r0, a, z1), p(r0, b, z1)); face(p(r0, a, z1), p(r1, a, z1), p(r1, b, z1), p(r0, b, z1)); face(p(r0, b, z0), p(r1, b, z0), p(r1, a, z0), p(r0, a, z0)); } }, roll = (a, c = Math.cos(a), v = Math.sin(a)) => ([x, y, z]) => [x * c - y * v, x * v + y * c, z];
  const k = s - YARD_SHAPES.length; if (k === 0) { for (let i = 0; i < 40; i++) { const a = i * Math.PI / 20, b = (i + 1) * Math.PI / 20, p = (r, t, y) => [Math.cos(t) * r, y, Math.sin(t) * r], q = .93; face(p(1, b, -1), p(1, a, -1), p(1, a, 1), p(1, b, 1)); face(p(q, a, -1), p(q, b, -1), p(q, b, 1), p(q, a, 1)); face(p(q, a, 1), p(q, b, 1), p(1, b, 1), p(1, a, 1)); face(p(q, b, -1), p(q, a, -1), p(1, a, -1), p(1, b, -1)); } }
  else if (k === 1) { for (const e of [-1, 1]) hoop(.92, .985, Math.min(e * .55, e), Math.max(e * .55, e), 32); for (let i = 0; i < 16; i++) box(.935, .965, -.03, .03, -.6, .6, roll((i + .5) * Math.PI / 8)); for (let i = 0; i < 4; i++) box(.93, 1, -.055, .055, -1.25, 1.25, roll((i + .5) * Math.PI / 2)); box(.95, 1.05, -.12, .12, -1.15, 1.15, roll(Math.PI / 2)); }
  else if (k === 2 || k === 3) { const l = k === 2 ? [[.4, .46, .6], [1.9, .3, -.5], [3.2, .16, .3], [5.0, .4, .7]] : [[1.2, .42, -.6], [2.4, .24, .5], [4.1, .3, -.3], [5.7, .18, .4]]; hoop(.93, .955, -.45, .45, 32); for (const [a, r, u] of l) { box(1 - r - .06, .95, -.028, .028, -.22, .22, roll(a)); box(1 - r - .2, 1 - r - .02, -.018, .018, Math.min(u, u * .4), Math.max(u, u * .4), roll(a)); box(1 - r - .23, 1 - r - .18, -.05, .05, u * .6 - .3, u * .6 + .3, roll(a)); } }
  else { const {key, stage} = yardHullOf(s), [, , , f] = YARD_HULLS[key], CH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', M = YARD_HULL_AT.length, N = f.length / 2 / (1 + 2 * M), at = i => (CH.indexOf(f[2 * i]) * 64 + CH.indexOf(f[2 * i + 1])) / 4095, row = Array.from({length: N}, (_, n) => { const o = n * (1 + 2 * M), w = at(o), z = -1 + 2 * n / (N - 1), up = [], low = []; for (let j = 0; j < M; j++) { const x = w * YARD_HULL_AT[j]; up.push([x, at(o + 1 + j) * 2 - 1, z]); low.push([x, at(o + 1 + M + j) * 2 - 1, z]); } const all = l => [...l.slice(1).reverse().map(([x, y, q]) => [-x, y, q]), ...l]; return {up: all(up), low: all(low)}; }), W = 2 * M - 1;
    const plate = (a, b, i, side) => side ? face(a.up[i], b.up[i], b.up[i + 1], a.up[i + 1]) : face(a.low[i + 1], b.low[i + 1], b.low[i], a.low[i]), end = (a, dir) => { for (let i = 0; i < W - 1; i++) dir > 0 ? face(a.low[i], a.low[i + 1], a.up[i + 1], a.up[i]) : face(a.up[i], a.up[i + 1], a.low[i + 1], a.low[i]); }, edge = (a, b) => { face(a.up[0], a.low[0], b.low[0], b.up[0]); face(b.up[W - 1], b.low[W - 1], a.low[W - 1], a.up[W - 1]); };
    // a rib: the outline of a station, hollow
    const rib = (a, t) => { const mid = a.up.map((p, i) => [(p[0] + a.low[i][0]) / 2, (p[1] + a.low[i][1]) / 2]), put = (l, e) => { const inn = l.map((p, i) => [p[0] * .93, p[1] + (mid[i][1] - p[1]) * .16, p[2]]), z = (p, d) => [p[0], p[1], p[2] + d * t]; for (let i = 0; i < W - 1; i++) { const o = e ? [i, i + 1] : [i + 1, i]; face(z(l[o[0]], -1), z(l[o[0]], 1), z(l[o[1]], 1), z(l[o[1]], -1)); face(z(inn[o[1]], -1), z(inn[o[1]], 1), z(inn[o[0]], 1), z(inn[o[0]], -1)); face(z(l[o[0]], 1), z(inn[o[0]], 1), z(inn[o[1]], 1), z(l[o[1]], 1)); face(z(l[o[1]], -1), z(inn[o[1]], -1), z(inn[o[0]], -1), z(l[o[0]], -1)); } }; put(a.up, true); put(a.low, false); };
    const keel = () => { for (let n = 0; n < N - 1; n++) { const a = row[n], b = row[n + 1], c = M - 1, y0 = a.low[c][1], y1 = b.low[c][1], h = .16, x = .045; face([-x, y0 + h, a.up[0][2]], [-x, y1 + h, b.up[0][2]], [x, y1 + h, b.up[0][2]], [x, y0 + h, a.up[0][2]]); face([x, y0, a.up[0][2]], [x, y1, b.up[0][2]], [-x, y1, b.up[0][2]], [-x, y0, a.up[0][2]]); for (const e of [1, -1]) { const p = [[e * x, y0, a.up[0][2]], [e * x, y0 + h, a.up[0][2]], [e * x, y1 + h, b.up[0][2]], [e * x, y1, b.up[0][2]]]; face(...(e > 0 ? p : p.reverse())); } } };
    if (stage === 0) { for (let n = 0; n < N - 1; n++) { for (let i = 0; i < W - 1; i++) { plate(row[n], row[n + 1], i, true); plate(row[n], row[n + 1], i, false); } edge(row[n], row[n + 1]); } end(row[0], -1); end(row[N - 1], 1); }
    else if (stage === 1) { for (let n = 0; n < N - 1; n++) { const on = n < N * .55; for (let i = 0; i < W - 1; i++) { if (on || (n * 7 + i * 5) % 11 < 3) plate(row[n], row[n + 1], i, false); if (on && (n * 5 + i * 3) % 13 > 1) plate(row[n], row[n + 1], i, true); } if (on) edge(row[n], row[n + 1]); if (n) rib(row[n], .008); } end(row[0], -1); keel(); }
    else if (stage === 2) { for (let n = 0; n < N; n++) rib(row[n], .011); keel(); }
    else { keel(); for (let n = 1; n < 5; n++) rib(row[n], .011); } }
  return new Float32Array(out);
}
// Its bodies: what it is built of goes among the stretch's (out), what is seen from near by only into Y.port.list. docks: the bodies of the two docks that give way.
function yardPortIn(Y, i, out) {
  const P = YARD_PORT, W = P.half, H = P.high, X = P.mouths[3] + W, t = P.wall, R = P.room, K = P.works, F = R.r / Math.cos(Math.PI / 6), list = []; let n = 0; const rnd = () => cityRand(i, n++, 977), B = {big: true, bare: true}, BLUE = {m: 1}, WARM = {m: 2}, STEEL = {m: 6}, YEL = {m: 5};
  // What stands in the way is cut open; round bodies and slopes are left out.
  const cut = (o, a, b) => { const l = o.p.map((v, k) => v - o.h[k]), h = o.p.map((v, k) => v + o.h[k]); if ([0, 1, 2].some(k => l[k] >= b[k] - 1 || h[k] <= a[k] + 1)) return [o]; if (o.m === 3 || o.s > 1) return [];
    const r = [], some = (x, y) => { if ([0, 1, 2].every(k => y[k] - x[k] > 1)) r.push({...o, s: 0, d: 0, p: x.map((v, k) => (v + y[k]) / 2), h: x.map((v, k) => (y[k] - v) / 2)}); }; for (const k of [0, 1, 2]) { if (l[k] < a[k]) { const e = h.slice(); e[k] = a[k]; some(l.slice(), e); l[k] = a[k]; } if (h[k] > b[k]) { const e = l.slice(); e[k] = b[k]; some(e, h.slice()); h[k] = b[k]; } } return r; };
  const vol = [[[-X - t, -H - t, -P.end - t], [X + t, H + t, 9000]], [[-F - 400, -R.high - 400, R.z - R.r - 500], [F + 400, R.high + 400, R.z + R.r + 500]], [[-9000, -5e4, R.z - 5800], [9000, 5e4, 9000]]/* over the roof and under the floor: the greatest ships' berths */, [[K.x - K.half - t, K.y - K.high - t, K.z - K.deep - t], [K.x + K.half + t, K.y + K.high + t, 9000]], [[-18500, -1900, -13500], [-11000, 1900, 9000]], [[11000, -1900, -13500], [17000, 1900, 9000]]].map(q => q.map(p => [p[0] + P.x, p[1] + P.y, p[2] + P.lip]));
  let was = out.splice(0).filter(o => o.dock !== P.dock && o.dock !== P.yard); for (const [a, b] of vol) was = was.flatMap(o => cut(o, a, b)); out.push(...was);
  let ox = 0, oy = 0, oz = 0; const put = (l, x, y, z, hx, hy, hz, o = {}) => { const q = {p: [P.x + ox + x, P.y + oy + y, P.lip + oz + z], h: [hx, hy, hz], s: 0, d: 0, m: 0, big: false, seed: rnd(), bare: true, ...o}; if (q.yaw) { const c = Math.abs(Math.cos(q.yaw)), v = Math.abs(Math.sin(q.yaw)); q.b = [hx * c + hz * v, hy, hz * c + hx * v]; } l.push(q); return q; };
  const bar = (l, x0, x1, y0, y1, z0, z1, o) => put(l, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, Math.abs(z1 - z0) / 2, o), wall = (...a) => bar(out, ...a, B), skin = (...a) => bar(out, ...a, {big: true, bare: false}), bit = (x0, x1, y0, y1, z0, z1, o) => bar(list, x0, x1, y0, y1, z0, z1, o);
  // ---- the harbour's shell: roof and floor with the room let into them, the sides, the back, the walls between the four ways in
  for (const e of [1, -1]) { const y0 = e * H, y1 = e * (H + t); skin(-X - t, X + t, y0, y1, -P.front, 0); for (const s of [1, -1]) skin(s * F, s * (X + t), y0, y1, -P.end, -P.front); skin(-F, F, y0, y1, -P.end, R.z - R.r); skin(e * X, e * (X + t), -H, H, -P.end, 0);
    for (const s of [1, -1]) for (const q of [1, -1]) { const nx = Math.cos(Math.PI / 6) * s, nz = Math.sin(Math.PI / 6) * q, w = 1790; put(out, nx * (R.r + w), e * (H + t / 2), R.z + nz * (R.r + w), F / 2, t / 2 - 22, w, {...B, yaw: Math.atan2(nx, nz)}); } }
  wall(-X, X, -H, H, -P.end - t, -P.end); for (const x of [(P.mouths[0] + P.mouths[1]) / 2, 0, (P.mouths[2] + P.mouths[3]) / 2]) wall(x - 210, x + 210, -H, H, -P.hall, 0);
  // ---- the room: six walls, the three toward the gates open as high as the ways in; its floor and roof
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, nx = Math.sin(a), nz = Math.cos(a), open = k === 0 || k === 1 || k === 5, face = (y0, y1, l = out, th = 150, off = 0, o = B, half = F / 2) => put(l, nx * (R.r + th + off), (y0 + y1) / 2, R.z + nz * (R.r + th + off), half, (y1 - y0) / 2, th, {...o, yaw: a}), lit = {...BLUE};
    if (open) { face(-R.high, -H); face(H, R.high); for (const e of [1, -1]) face(e * (H + 70) - 65, e * (H + 70) + 65, list, 40, -70, lit); } else { face(-R.high, R.high); for (const y of [-2900, -1450, 0, 1450, 2900]) face(y - 50, y + 50, list, 60, -100, {}); for (const y of [-2200, -720, 720, 2200]) for (let j = -3; j <= 3; j++) if (rnd() < .8) { const u = j * 1130 + (rnd() - .5) * 300, w = 240 + rnd() * 260, h = 160 + rnd() * 300, d = 50 + rnd() * 90; put(list, nx * (R.r - d) + nz * u, y, R.z + nz * (R.r - d) - nx * u, w, h, d, {yaw: a}); } }
    for (const e of [1, -1]) face(e * (R.high - 100) - 60, e * (R.high - 100) + 60, list, 40, -70, lit);
    const v = a + Math.PI / 6; put(out, Math.sin(v) * F * .985, 0, R.z + Math.cos(v) * F * .985, 320, R.high, 320, {s: 3, bare: true}); }
  for (const e of [1, -1]) for (let k = 0; k < 3; k++) put(out, 0, e * (R.high + 150 + k * 14), R.z, F / 2, 150, R.r, {...B, seed: .37, yaw: k * Math.PI / 3});
  // round lights on both: the way in outside, the way out inside, and marks on the ships' own rays
  for (const e of [1, -1]) { for (const [r, h] of [[4060, 60], [6950, 70]]) put(list, 0, e * (R.high - 30), R.z, r, h, r, {s: 5, ...BLUE, nc: true}); for (let k = 0; k < 18; k++) { const a = k * Math.PI / 9; put(list, Math.sin(a) * 5420, e * (R.high - 25), R.z + Math.cos(a) * 5420, 50, 45, 1350, {yaw: a, ...STEEL}); } }
  // ---- the trunk: from floor to roof, lifts up at the tiers' inner ring
  put(out, 0, 0, R.z, 270, R.high, 270, {s: 3, bare: true}); for (let k = 0; k < 6; k++) { const a = (k + .5) * Math.PI / 3, x = Math.sin(a) * 1700, z = R.z + Math.cos(a) * 1700; bit(x - 50, x + 50, -2750, 2950, z - 50, z + 50, STEEL); bit(x - 12, x + 12, -2700, 2900, z - 54, z + 54, WARM); }
  for (let y = -R.high + 400; y < R.high - 500; y += 550) put(list, 0, y, R.z, 300, 20, 300, {s: 3, ...WARM}); for (const e of [1, -1]) put(out, 0, e * (R.high + (e > 0 ? 700 : 850)), R.z, 270, e > 0 ? 600 : 750, 270, {s: 3, bare: true});
  // ---- the ways in: frames, lights along the walls, pipes
  const line = (l, x, y0, y1, z0, z1, o) => { for (let z = z1; z > z0 + 1; z -= 1500) bar(l, x - 35, x + 35, y0, y1, Math.max(z0, z - 1440), z, o); };
  for (const x of P.mouths) { for (const s of [1, -1]) for (const e of [1, -1]) line(list, x + s * (W - 60), Math.min(e * (H - 20), e * (H - 150)), Math.max(e * (H - 20), e * (H - 150)), -P.hall, -500, BLUE); for (let z = -800; z > -P.hall; z -= 1050) { bit(x - W, x + W, -H, -H + 60, z - 60, z + 60); bit(x - W, x + W, H - 60, H, z - 60, z + 60); for (const s of [1, -1]) bit(x + s * W, x + s * (W - 60), -H, H, z - 60, z + 60); }
    // the mouth: the blue light of the docks' lips about it
    const o = {...BLUE, big: true}; bar(out, x - W, x + W, H + 60, H + 210, -40, 70, o); bar(out, x - W, x + W, -H - 210, -H - 60, -40, 70, o); for (const s of [1, -1]) bar(out, x + s * (W + 30), x + s * (W + 175), -H - 60, H + 60, -40, 70, o); }
  for (const z of [-4700, -5800]) for (const e of [1, -1]) bit(-X, X, e * H, e * (H - 60), z - 60, z + 60); for (const s of [1, -1]) { for (let z = -4600; z > -P.end + 600; z -= 1500) { bit(s * X, s * (X - 70), -H, H, z - 60, z + 60); if (rnd() < .8) bit(s * X, s * (X - 130), -900 + rnd() * 400, 200 + rnd() * 700, z - 1200, z - 300); } for (const e of [1, -1]) line(list, s * (X - 60), Math.min(e * (H - 20), e * (H - 150)), Math.max(e * (H - 20), e * (H - 150)), -P.end, -P.hall, BLUE); }
  for (let k = 0; k < 9; k++) { const x = -10000 + k * 2500; bit(x - 60, x + 60, -H, H, -P.end, -P.end + 80, STEEL); if (k < 8) bit(x + 300, x + 2200, -500 - rnd() * 600, 300 + rnd() * 700, -P.end, -P.end + 140); }
  // stores behind the room, on the side the ships come in by: two small round piers one over the other
  { const x = -9300, z = -19300; bit(x - 60, x + 60, -H, H, z - 60, z + 60, STEEL); for (const y of [-950, 850]) { put(list, x, y, z, 640, 55, 640, {s: 5}); put(list, x, y, z, 210, 90, 210, {s: 3}); for (let k = 0; k < 3; k++) put(list, x, y, z, 560, 20, 30, {yaw: k * Math.PI / 3}); for (let k = 0; k < 4; k++) { const a = (k + .5) * Math.PI / 2; ship('container_transport', x + Math.cos(a) * 610, y - 130, z + Math.sin(a) * 610, a, 0, rnd() < .8); } } for (let k = 0; k < 14; k++) { const u = 5200 + rnd() * 5200, h = 150 + rnd() * 380; bit(u - 260, u + 260, -H, -H + h, -P.end + 200, -P.end + 200 + 300 + rnd() * 500, k % 3 ? {} : {m: 5}); } }
  // ---- outside: magazines well off, fuel, the control tower, guns
  for (const z of [-2800, -5800, -8800, -11800]) { bar(out, 13600, 15600, -450, 450, z - 950, z + 950, {bare: false}); for (const e of [1, -1]) bit(13600, 15600, -450, 1000, z + e * 950 - 70, z + e * 950 + 70, STEEL); bit(X, 13600, -100, 100, z - 100, z + 100, STEEL); put(out, -15000, 0, z, 1000, 800, 800, {s: 3, d: 4, bare: true}); for (const s of [1, -1]) put(out, -15000 + s * 1300, 0, z, 320, 760, 760, {s: 1, d: s > 0 ? 4 : 5, bare: true}); bit(-13700, -X, -100, 100, z - 100, z + 100, STEEL); }
  bar(out, -900, 900, H + t, H + t + 1100, -2600, -400, {bare: true}); bar(out, -450, 450, H + t + 1100, H + t + 2600, -2000, -900, {bare: true}); bar(out, -750, 750, H + t + 2600, H + t + 3000, -2300, -600, {bare: true}); bit(-770, 770, H + t + 2740, H + t + 2860, -2320, -580, WARM); for (const x of [-250, 0, 300]) bit(x - 20, x + 20, H + t + 3000, H + t + 3500 + rnd() * 500, -1500, -1460, STEEL);
  for (const x of [-X - 100, (P.mouths[0] + P.mouths[1]) / 2, (P.mouths[2] + P.mouths[3]) / 2, X + 100]) for (const e of [1, -1]) { put(list, x, e * (H + t + 200), -1600, 460, 200, 460, {s: 3}); bit(x - 260, x + 260, e * (H + t + 380), e * (H + t + 640), -1900, -1250); for (const u of [-140, 140]) bit(x + u - 50, x + u + 50, e * (H + t + 470), e * (H + t + 570), -1250, -100, STEEL); }
  for (const x of [-9600, -7200, 7200, 9600]) for (const e of [1, -1]) { bit(x - 90, x + 90, e * (H + t), e * (H + t + 720), -1290, -1110, STEEL); ship('arquitens_546', x, e * (H + t + 860), -1200, 0, 0, rnd() < .75); }
  // The way between the two for people and parts.
  bar(out, X + t, K.x - K.half - t, -750, -50, -11100, -10400, {bare: true}); for (let x = X + 800; x < K.x - K.half - 400; x += 800) bit(x - 50, x + 50, -800, 0, -11150, -10350, STEEL); bit(X + t, K.x - K.half - t, -450, -360, -10400, -10360, WARM);
  // ---- a ship: its bow along `a` (from +z toward +x)
  function ship(key, x, y, z, a, stage = 0, on = true, o = {}) { if (!on) return; const [L, w, h] = YARD_HULLS[key]; return put(list, x, y, z, w / 2, h / 2, L / 2, {s: yardHullForm(key, stage), m: stage ? 6 : 4, yaw: a, reach: 2.2e4 + L * 20, ...o}); }
  // ---- the yard ----
  { const w = K.half, h = K.high, D = K.deep; [ox, oy, oz] = [K.x, K.y, K.z]; for (const e of [1, -1]) { skin(-w - t, w + t, e * h, e * (h + t), -D, 0); skin(e * w, e * (w + t), -h, h, -D, 0); } wall(-w, w, -h, h, -D - t, -D);
    for (let z = -800; z > -D; z -= 1500) { for (const e of [1, -1]) { bit(-w, w, e * h, e * (h - 60), z - 50, z + 50); bit(e * w, e * (w - 80), -h, h, z - 60, z + 60); } } for (const s of [1, -1]) for (const e of [1, -1]) { line(list, s * (w - 100), Math.min(e * h, e * (h - 100)), Math.max(e * h, e * (h - 100)), -D, -600, BLUE); line(list, s * 1620, Math.min(e * h, e * (h - 70)), Math.max(e * h, e * (h - 70)), -D + 4500, -600, BLUE); }
    // its gate: repairs in on one side, new ships out on the other
    const o = {...BLUE, big: true}; for (const e of [1, -1]) { bar(out, -w, w, e * (h + 50), e * (h + 210), -20, 70, o); bar(out, e * (w + 40), e * (w + 200), -h, h, -20, 70, o); } bar(out, -100, 100, -h, h, -350, 50, {bare: true}); bit(-130, 130, -h, h, 50, 90, BLUE); bit(-w, w, -h, h, -260, -200, {ghost: true});/* its shields, which stay shut (app trialYardDoors draws them) */
    // the slipways
    const fresh = [0, 1, 2, 3], worn = ['imperial2', 'victory', 'venator', 'acclamator'], slip = (s, c, j, x, y, z, L, r, m, key) => { const len = L + 360, b = r * .055, q = r * 1.09; for (const a of [1, 3, 5, 7]) { const cx = Math.cos(a * Math.PI / 4) * (q + b * .55), cy = Math.sin(a * Math.PI / 4) * (q + b * .55); bit(x + cx - b * .6, x + cx + b * .6, y + cy - b * .6, y + cy + b * .6, z - len / 2, z + len / 2, STEEL); bit(x + cx * 1.06 - b * .15, x + cx * 1.06 + b * .15, y + cy * 1.06 - b * .15, y + cy * 1.06 + b * .15, z - len * .49, z + len * .49, WARM); }
      for (const e of [1, -1]) put(list, x, y, z + e * len / 2, q + b * 1.1, q + b * 1.1, 22, {s: 5, d: 2, ...STEEL, nc: true}); for (let k = 0; k < m; k++) { const u = z + ((k + .5) / m - .5) * (len - 250) + (rnd() - .5) * 120; put(list, x, y, u, r * 1.09, r * 1.09, r * .1, {s: 6, m: 3, nc: true, reach: 5e4}); put(list, x, y, u, r * 1.09, r * 1.09, r * .1, {s: k % 2 ? 7 : 8, ...YEL, nc: true, reach: 4e4}); }
      if (key) ship(key[0], x, y, z, 0, key[1], true, {reach: 6e4}); };
    for (const s of [1, -1]) { for (let c = 0; c < 4; c++) for (let j = 0; j < 3; j++) { const gone = s < 0 && (c * 3 + j) % 5 === 4; slip(s, c, j, s * (2600 + c * 1780), (j - 1) * 1930, -3300, 1600, 600, 3, gone ? null : s > 0 ? ['imperial2', fresh[(c + (j === 2 ? 1 : 0)) % 4]] : [worn[(c + j) % 4], (c + 2 * j) % 5 === 1 ? 1 : 0]); }
      if (s > 0) for (let c = 0; c < 2; c++) for (const y of [-1500, 1500]) slip(s, c, 0, 3800 + c * 3100, y, -8300, 2200, 1060, 4, ['secutor', c ? 2 : y > 0 ? 1 : 3]); else { slip(s, 0, 0, -4250, 0, -8400, 3170, 1520, 5, ['secutor', 1]); for (const y of [-1500, 1500]) slip(s, 1, 0, -7600, y, -8300, 2200, 1060, 4, y > 0 ? ['secutor', 0] : null); } }
    // what holds them: to floor, roof and each other
    for (const s of [1, -1]) { for (const z of [-2350, -4250]) { for (let c = 0; c < 5; c++) { const x = s * (1710 + c * 1780); bit(x - 50, x + 50, -h, h, z - 50, z + 50, STEEL); } for (const y of [-2880, -965, 965, 2880]) bit(s * 1700, s * 8850, y - 35, y + 35, z - 40, z + 40, STEEL); } for (const z of [-7100, -9600]) for (const x of s > 0 ? [2250, 5350, 8450] : [-2350, -6100, -9100]) bit(x - 70, x + 70, -h, h, z - 70, z + 70, STEEL); }
    // behind: where blocks are put together, and the line that brings them to the slipways
    for (const s of [1, -1]) { for (let k = 0; k < 4; k++) { const x = s * (2700 + k * 1900); bit(x - 800, x + 800, -h, -h + 250, -15200, -11600); for (const z of [-15050, -11750]) bit(x - 60, x + 60, -h, -h + 1500, z - 50, z + 50, YEL); bit(x - 70, x + 70, -h + 1450, -h + 1580, -15100, -11700, YEL); for (let j = 0; j < 3; j++) { const z = -14600 + j * 1150; bit(x - 450, x + 450, -h + 250, -h + 550 + 120 * ((k + j) % 3), z - 360, z + 360, (k + j) % 3 ? {} : {m: 3}); } } for (let k = 0; k < 5; k++) bit(s * (1900 + k * 1700) - 220, s * (1900 + k * 1700) + 220, -420, -100, -11000, -10600, k % 2 ? {} : {m: 3}); } bit(-w + 200, w - 200, -100, 100, -10900, -10700, YEL); [ox, oy, oz] = [0, 0, 0]; }
  // ---- the tower's tiers but the one that is a unit of the battle (P.tiers; Rts.RING_SCENE): their models are drawn as ships are, here is what is felt of them: the ring, its spokes and its piers
  for (const [y, n, pier] of P.tiers) { const da = 2 * Math.PI / n, box = (a, r0, r1, w, h) => put(list, Math.sin(a) * (r0 + r1) / 2, y, R.z + Math.cos(a) * (r0 + r1) / 2, w, h, (r1 - r0) / 2, {yaw: a, ghost: true}); for (let k = 0; k < 18; k++) box((k + .5) * Math.PI / 9, 1870, 2150, 380, 60); for (let k = 0; k < 6; k++) box(k * Math.PI / 3, 270, 1880, 50, 32); for (let k = 0; k < n; k++) box((k + .5) * da, 2120, 2120 + pier, 46, 28); }
  // ---- the ships at the berths that stand free of the campaign's own (Y.port.held: [hull, x, y, z, bow's way], about the middle of the mouths; Rts.ringHeld)
  for (const [key, x, y, z, a] of Y.held || []) ship(key, x, y, z, a);
  Y.port = {i, list, at: [P.x, P.y, P.lip - 1e4]};
}
// Whether a fitting would stand in the harbour, the yard, before their gates or at the berths outside.
function yardPortFree(p) { const P = YARD_PORT, K = P.works, x = p[0] - P.x, y = p[1] - P.y, z = p[2] - P.lip, H = P.high, X = P.mouths[3] + P.half; return z > -P.end && (Math.abs(x) < X + 100 && Math.abs(y) < H + 100 && z < 2e4 || Math.abs(x) < 9000 && z > P.room.z - 6200 && Math.abs(y) < 9000 || Math.abs(x) < 18500 && Math.abs(y) < 1900 && z > -13500 || Math.abs(x - K.x) < K.half + 100 && Math.abs(y - K.y) < K.high + 100 && z < 2e4); }
// The bodies of a stretch: {p: middle, h: half sizes, s: shape, d: its way up, m: what it is made of (0 plating, 1 blue light, 2 yellow light, 3 a hull on the stocks), big: seen from space}.
function yardParts(Y, i) {
  i = ((i % Y.n) + Y.n) % Y.n; if (Y.parts[i]) return Y.parts[i]; let n = 0; const r = () => cityRand(i, n++, 900), L = Y.L / 2, out = [], put = (x, y, z, hx, hy, hz, o) => { const q = {p: [x, y, z], h: [hx, hy, hz], s: 0, d: 0, m: 0, big: false, seed: r(), ...o}; if (dock >= 0) q.dock = dock; out.push(q); return q; }, B = {big: true}, [zi, zo] = YARD.rail, hub = i % 15 === 7, comb = !hub && cityRand(i, 1, 901) < .13; let dock = -1;
  for (const z of [zi, zo]) { const l = L * (1 + z / Y.r0); put(0, 0, z, l + 1200, 4300, 6200, B); let x = -l; while (x < l - 1) { let w = 9000 + 19000 * r(); if (l - (x + w) < 8000) w = l - x; const hy = 6200 + 6800 * Math.pow(r(), 1.4), hz = 7600 + 5200 * r(), y = (r() - .5) * 3600, c = x + w / 2, zz = z + (r() - .5) * 2600, blunt = r() < .22;
      put(c, y, zz, w / 2 - 300 - 900 * r(), hy, hz, {...B, s: blunt ? 1 : 0, d: r() < .5 ? 0 : 1});
      for (const up of [1, -1]) { if (r() < .45) { const h = 1100 + 2300 * r(); put(c + (r() - .5) * w * .3, y + up * (hy + h - 60), zz + (r() - .5) * hz * .7, w * (.12 + .16 * r()), h, hz * (.25 + .3 * r()), {s: r() < .6 ? 1 : 0, d: up > 0 ? 0 : 1}); }
        if (r() < .34) { const h = 3800 + 6200 * r(), t = 380 + 700 * r(); put(c + (r() - .5) * w * .7, y + up * (hy + h - 60), zz + (r() - .5) * hz * 1.2, t, h, t, {s: r() < .5 ? 3 : 1, d: up > 0 ? 0 : 1, big: h > 7000}); } }
      x += w; } }
  // The beams across, and two along between the rails.
  const mid = (zi + zo) / 2, half = (zo - zi) / 2; for (let k = 0; k < 4; k++) put(-L + (k + .5) * L / 2, (r() - .5) * 2400, mid, 1400 + 1100 * r(), 1800 + 1300 * r(), half, B); for (const z of [-27000, 17000]) if (hub || r() < .8) put(0, (r() - .5) * 2000, z, L * (1 + z / Y.r0) + 500, 900 + 500 * r(), 1000 + 700 * r(), B);
  // The decks between them.
  for (let k = 0; k < 4; k++) { const x = -L + k * L / 2, a = zi + 14500, b = zo - 14500, cut = [a, a + (b - a) * (.24 + .16 * r()), a + (b - a) * (.6 + .16 * r()), b]; for (let j = 0; j < 3; j++) { if (r() > (hub ? 1 : .6)) continue; const hz = (cut[j + 1] - cut[j]) / 2 - 1200, z = (cut[j] + cut[j + 1]) / 2, hx = L / 4 - 2600 - 1500 * r(), hy = 1300 + 2100 * r(), y = (r() - .5) * 5200;
      put(x, y, z, hx, hy, hz, B); for (const up of [1, -1]) if (r() < .5) { const h = 1500 + 3000 * r() * r(), sx = .3 + .45 * r(), sz = .3 + .45 * r(); put(x + (r() - .5) * hx * (1 - sx), y + up * (hy + h - 60), z + (r() - .5) * hz * (1 - sz), hx * sx, h, hz * sz, {s: r() < .5 ? 1 : 0, d: up > 0 ? 0 : 1, big: h > 2300}); }
      if (r() < .3) put(x, y + hy + 30, z + hz * .9 * (r() < .5 ? 1 : -1), hx * .94, 90, 140, {m: 1}); } }
  // The docks on the outer side: a deck over a deck, piers between, blue light under the lip, and hulls on the stocks.
  if (comb) for (let k = 0; k < 9; k++) { const z = 14000 + 8000 * r(); put(-L + (k + .5) * L / 4.5, (r() - .5) * 1500, zo + 9000 + z, 1300 + 500 * r(), 2300 + 900 * r(), z, B); }
  else for (let k = 0; k < 4; k++) { dock = k; if (r() > .74) continue; const w = 9200 + 2600 * r(), x = (-L + (k + .5) * L / 2) * (1 + zo / Y.r0) + (r() - .5) * 1500, deep = 7000 + 4500 * r(), z = zo + 9000 + deep, y = (r() - .5) * 3000, gap = 1900 + 900 * r();
    put(x, y + gap + 480, z, w, 480, deep, {...B, s: 0}); put(x, y + gap + 1500, z - deep * .35, w * .8, 640, deep * .5, {s: 1}); put(x, y - gap - 420, z - deep * .16, w * .97, 420, deep * .84, {}); put(x, y - gap - 1500, zo + 9000 + deep * .5, w * .9, 760, deep * .5, {s: 2, d: 1});
    put(x, y + gap - 170, z + deep - 420, w * .98, 230, 160, {m: 1}); put(x, y + gap + 1420, z + deep * .15 + 60, w * .78, 260, 90, {m: 1}); put(x, y - gap + 60, z + deep * .66 - 500, w * .95, 60, 110, {m: 1}); put(x, y + gap - 200, zo + 13400, w * .96, 90, 130, {m: 2});
    const m = Math.max(2, Math.round(w / 2600)), s = 2 * w / m; for (let j = 0; j <= m; j++) put(x - w + j * s, y, z - deep * .2, 210, gap + 40, deep * .8 - 300, {}); for (let j = 0; j < m; j++) if (r() < .62) { const l = 600 + 350 * r(); put(x - w + (j + .5) * s, y + (r() - .5) * gap * .5, z + deep * .3 - 400, l * .56, l * .2, l, {s: 4, m: 3}); } }
  dock = -1;
  // Masts toward the planet, some with a dish.
  for (let k = 0; k < 3; k++) if (r() < .5) { const h = 5000 + 8000 * r(), t = 420 + 500 * r(), x = (r() - .5) * 1.8 * L; put(x, (r() - .5) * 3000, zi - 8500 - h, t, t, h, {s: 3, d: 3, big: h > 9000}); if (r() < .5) put(x, 0, zi - 8500 - 2 * h, t * 4.5, t * 4.5, t * .8, {s: 1, d: 2}); }
  if (hub) { put(0, 8200, mid + 2000, 27000, 8800, 47000, {...B, s: 1}); put(0, -8200, mid + 2000, 27000, 8800, 47000, {...B, s: 1, d: 1}); put(0, 22000, mid, 12000, 5600, 21000, {...B, s: 1}); put(0, -21000, mid, 10000, 4600, 17000, {...B, s: 1, d: 1}); for (const [x, z, h] of [[0, mid, 11500], [-7000, mid + 14000, 7000], [6000, mid - 13000, 8000]]) put(x, 26000 + h, z, 1300, h, 1300, {...B, s: 3}); put(0, 0, zo + 24000, 15000, 7000, 16000, {...B, s: 1, d: 2}); }
  if (Y.mode && i === YARD_PORT.hub) yardPortIn(Y, i, out);
  return Y.parts[i] = out;
}
// The faces that carry fittings: [way, half along a, half along b, height of the face over the middle]; a and b: which of x, y, z they run along.
const YARD_FACE = [[0, 2], [0, 2], [0, 1], [0, 1], [2, 1], [2, 1]];
function yardFace(q, d) {
  if (q.m || q.s === 3 || q.s === 4 || q.bare) return null; const up = d >> 1 === 0 ? 1 : d >> 1 === 1 ? 2 : 0, [a, b] = YARD_FACE[d], own = d === q.d; if (q.s && !own && (d ^ 1) !== q.d) return null; if (q.s === 2 && own) return null; const k = q.s === 1 && own ? YARD_TOP : 1;
  const n = Math.floor(2 * q.h[a] * k / YARD.fit), m = Math.floor(2 * q.h[b] * k / YARD.fit); return n > 0 && m > 0 ? {d, up, a, b, n, m, top: q.p[up] + (d & 1 ? -1 : 1) * q.h[up], sign: d & 1 ? -1 : 1, a0: q.p[a] - n * YARD.fit / 2, b0: q.p[b] - m * YARD.fit / 2} : null;
}
const yardInside = (q, p, more = 0) => { for (const k of [0, 1, 2]) if (Math.abs(p[k] - q.p[k]) > q.h[k] + more) return false; return true; };
// What stands on one square (j, k) of a face; fine: the small things on one of its sixteen parts (f).
function yardFit(Y, i, e, d, j, k, f = -1) {
  const key = (((i * 256 + e) * 6 + d) * 64 + j) * 64 + k, id = f < 0 ? key : -(key * 16 + f) - 1; let was = Y.fits.get(id); if (was) return was; if (Y.fits.size > 9000) Y.fits.clear();
  const l = yardParts(Y, i), q = l[e], F = yardFace(q, d), S = f < 0 ? YARD.fit : YARD.fine, A = F.a0 + j * YARD.fit + (f < 0 ? 0 : (f & 3) * S) + S / 2, D = F.b0 + k * YARD.fit + (f < 0 ? 0 : (f >> 2) * S) + S / 2, at = (a, b, h) => { const p = [0, 0, 0]; p[F.a] = a; p[F.b] = b; p[F.up] = F.top + F.sign * h; return p; }, mid = at(A, D, 40), out = [];
  if (!(Y.mode && i === YARD_PORT.hub && yardPortFree(mid))/* nothing stands in the ways in */ && !l.some((o, x) => x !== e && !o.m && yardInside(o, mid, -S * .2))) { let n = 0; const r = () => cityRand(key & 0x7fffffff, n++, 940 + f + Math.floor(key / 0x80000000) * 17), put = (a, b, ha, hb, h, o) => { const x = [0, 0, 0]; x[F.a] = ha; x[F.b] = hb; x[F.up] = h; out.push({p: at(a, b, h - 2), h: x, s: 0, d, m: 0, seed: r(), ...o}); };
    if (f < 0) { const c = 2 + Math.floor(r() * 5); for (let z = 0; z < c; z++) { const ha = 90 + 330 * Math.pow(r(), 1.5), hb = 90 + 330 * Math.pow(r(), 1.5), a = A + (r() * 2 - 1) * (S / 2 - ha), b = D + (r() * 2 - 1) * (S / 2 - hb), h = 18 + 120 * Math.pow(r(), 2.2), t = r(); put(a, b, ha, hb, h, {s: t < .2 ? 1 : 0}); if (t > .72) put(a + (r() - .5) * ha * .7, b + (r() - .5) * hb * .7, ha * .5, hb * .45, h + 12 + 70 * r(), {s: t > .9 ? 1 : 0}); }
      const t = r(); if (t < .1) { const h = 170 + 560 * r() ** 2, w = 22 + 38 * r(); put(A + (r() - .5) * S * .7, D + (r() - .5) * S * .7, w, w, h, {s: r() < .5 ? 3 : 1}); } else if (t < .2) { const w = 70 + 130 * r(); put(A + (r() - .5) * S * .6, D + (r() - .5) * S * .6, w, w, 40 + 60 * r(), {s: 3}); } else if (t < .27) put(A, D + (r() - .5) * S * .5, S * .42, 9, 10, {m: r() < .6 ? 1 : 2}); }
    else { const c = 1 + Math.floor(r() * 4.6); for (let z = 0; z < c; z++) { const ha = 7 + 46 * r() ** 2, hb = 7 + 46 * r() ** 2, t = r(); put(A + (r() * 2 - 1) * (S / 2 - ha), D + (r() * 2 - 1) * (S / 2 - hb), t > .93 ? 1.6 : ha, t > .93 ? 1.6 : hb, t > .93 ? 30 + 40 * r() : 2.5 + 11 * r() ** 2, {s: t < .12 ? 1 : t < .22 ? 3 : 0}); } } }
  Y.fits.set(id, out); return out;
}
// All that stands within r of the place q (in stretch i): the bodies, and what is on their faces. fine: the small things too. each(body) → true to stop.
function yardAbout(Y, i, lo, hi, fine, each) {
  const l = yardParts(Y, i), T = YARD.tall; if (Y.port?.i === i && [0, 1, 2].every(k => lo[k] < Y.port.at[k] + 4e4 && hi[k] > Y.port.at[k] - 4e4)) for (const q of Y.port.list) { if (q.nc) continue; const h = q.b || q.h; if (lo[0] > q.p[0] + h[0] || hi[0] < q.p[0] - h[0] || lo[1] > q.p[1] + h[1] || hi[1] < q.p[1] - h[1] || lo[2] > q.p[2] + h[2] || hi[2] < q.p[2] - h[2]) continue; if (each(q)) return true; }
  for (let e = 0; e < l.length; e++) { const q = l[e], h = q.b || q.h; let near = true, wide = true; for (let k = 0; k < 3; k++) { const a = q.p[k] - h[k], b = q.p[k] + h[k]; if (lo[k] > b || hi[k] < a) near = false; if (lo[k] > b + T || hi[k] < a - T) wide = false; } if (near && each(q)) return true; if (!wide) continue;
    for (let d = 0; d < 6; d++) { const F = yardFace(q, d); if (!F) continue; const h0 = (lo[F.up] - F.top) * F.sign, h1 = (hi[F.up] - F.top) * F.sign; if (Math.max(h0, h1) < 0 || Math.min(h0, h1) > T) continue; const S = YARD.fit, j0 = Math.max(0, Math.floor((lo[F.a] - F.a0) / S)), j1 = Math.min(F.n - 1, Math.floor((hi[F.a] - F.a0) / S)), k0 = Math.max(0, Math.floor((lo[F.b] - F.b0) / S)), k1 = Math.min(F.m - 1, Math.floor((hi[F.b] - F.b0) / S)); if ((j1 - j0 + 1) * (k1 - k0 + 1) > 900) continue;
      for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) { for (const b of yardFit(Y, i, e, d, j, k)) if (each(b)) return true; if (fine && Math.min(h0, h1) < 150/* no small thing is higher */) for (let f = 0; f < 16; f++) { const a = F.a0 + j * S + (f & 3) * YARD.fine, c = F.b0 + k * S + (f >> 2) * YARD.fine; if (lo[F.a] > a + YARD.fine || hi[F.a] < a || lo[F.b] > c + YARD.fine || hi[F.b] < c) continue; for (const b of yardFit(Y, i, e, d, j, k, f)) if (each(b)) return true; } } } }
  return false;
}
// The planes of a body in its stretch's frame: [n, d] with n a unit vector, n·(p − middle) ≤ d.
const yardPlanes = q => q.planes || (q.planes = yardShapePlanes(q.s).map(([x, y, z, d]) => { const n = yardTurn(q.d, x, y, z).map((v, k) => v / q.h[k]), l = Math.hypot(...n), c = q.yaw ? Math.cos(q.yaw) : 1, s = q.yaw ? Math.sin(q.yaw) : 0; return [(n[0] * c + n[2] * s) / l, n[1] / l, (n[2] * c - n[0] * s) / l, d / l]; }));
// How a ball (radius r, about the planet's centre) gets out of what it stands in: the way out, or null when it is free.
function yardPush(Y, pos, r) {
  if (yardOff(Y, pos) > r + YARD.tall) return null; const i = yardIndex(Y, pos), p = yardIn(Y, i, pos), start = [...p], fine = r < 60, half = Y.L / 2; let any = false;
  for (let n = 0; n < 6; n++) { let best = null; for (const [j, w] of [[i, p], ...(Math.abs(p[0]) + r > half - YARD.over ? [[(i + (p[0] > 0 ? 1 : Y.n - 1)) % Y.n, null]] : [])]) { const own = w || yardIn(Y, j, yardOut(Y, i, p)); yardAbout(Y, j, own.map(v => v - r), own.map(v => v + r), fine, q => { let far = -Infinity, way = null; for (const k of yardPlanes(q)) { const d = k[0] * (own[0] - q.p[0]) + k[1] * (own[1] - q.p[1]) + k[2] * (own[2] - q.p[2]) - k[3]; if (d > far) { far = d; way = k; } if (d >= r) return; } if (far < r && (!best || r - far > best.by)) best = {by: r - far, way, j}; }); }
    if (!best) break; any = true; const F = yardFrame(Y, i), G = yardFrame(Y, best.j), w = [0, 1, 2].map(k => G[0][k] * best.way[0] + G[1][k] * best.way[1] + G[2][k] * best.way[2]); for (let k = 0; k < 3; k++) p[k] += yardDot(w, F[k]) * (best.by + .02); }
  if (!any) return null; const F = yardFrame(Y, i), d = p.map((v, k) => v - start[k]); return [0, 1, 2].map(k => F[0][k] * d[0] + F[1][k] * d[1] + F[2][k] * d[2]);
}
// Where a straight path a → b (about the planet's centre) first meets the ring: {t: its share of the way, n: the way out of what it struck}, or null.
// Whether the picture can show the harbour (S.k 0) or the yard (1): not from within the other one's walls, nor where the ball about it lies outside the view.
function yardPortSeen(Y, S, E, m, fov, wide) {
  const q = YARD_PORT, e = yardIn(Y, Y.port.i, E), W = q.works, x = e[0] - Y.port.at[0], y = e[1] - Y.port.at[1], d = q.lip - e[2], room = Math.hypot(x, d - q.room.z * -1) < q.room.r && Math.abs(y) < q.room.high || Math.abs(x) < q.mouths[3] + q.half && Math.abs(y) < q.high && d > q.hall && d < q.end, works = Math.abs(x - W.x) < W.half && Math.abs(y - W.y) < W.high && d > q.hall && d < W.deep;
  if (S.k ? room : works) return false; const c = yardOut(Y, Y.port.i, S.mid).map((v, k) => v - E[k] + m.eye[k]), V = m.V, at = k => V[k] * c[0] + V[4 + k] * c[1] + V[8 + k] * c[2] + V[12 + k], t = Math.tan(fov / 2), z = -at(2), side = (v, t) => (Math.abs(v) - z * t) / Math.hypot(1, t) < S.r;
  return z > -S.r && side(at(0), t * wide) && side(at(1), t);
}
function yardStruck(Y, a, b, fine = false) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (!(l > 0) || Math.min(yardOff(Y, a), yardOff(Y, b)) > l + YARD.tall) return null; const steps = Math.max(1, Math.ceil(l / 9000)); let best = null;
  for (let s = 0; s < steps && !best; s++) { const at = t => [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * t), t0 = s / steps, t1 = (s + 1) / steps, A = at(t0), B = at(t1); if (Math.min(yardOff(Y, A), yardOff(Y, B)) > l / steps + YARD.tall) continue; const set = new Set(); for (const e of [A, B]) { const i = yardIndex(Y, e), x = yardIn(Y, i, e)[0]; set.add(i); if (Math.abs(x) > Y.L / 2 - YARD.over) set.add((i + (x > 0 ? 1 : Y.n - 1)) % Y.n); }
    for (const i of set) { const p = yardIn(Y, i, A), q = yardIn(Y, i, B), d = q.map((v, k) => v - p[k]), lo = p.map((v, k) => Math.min(v, q[k])), hi = p.map((v, k) => Math.max(v, q[k]));
      yardAbout(Y, i, lo, hi, fine, o => { let u0 = 0, u1 = 1, w = null; for (const k of yardPlanes(o)) { const e = k[0] * (p[0] - o.p[0]) + k[1] * (p[1] - o.p[1]) + k[2] * (p[2] - o.p[2]) - k[3], v = k[0] * d[0] + k[1] * d[1] + k[2] * d[2]; if (v === 0) { if (e > 0) return; continue; } const u = -e / v; if (v < 0) { if (u > u0) { u0 = u; w = k; } } else if (u < u1) u1 = u; if (u0 > u1) return; } const t = t0 + u0 * (t1 - t0); if (!best || t < best.t) { const F = yardFrame(Y, i); best = {t, n: w ? [0, 1, 2].map(k => F[0][k] * w[0] + F[1][k] * w[1] + F[2][k] * w[2]) : null, light: !!o.m && o.m < 3}; } }); } }
  return best;
}
// One of the shapes as triangles: place and normal in the cube, six numbers a corner.
function yardShape(s) {
  const T = YARD_TOP, out = [], face = (...v) => { const e = v[1].map((x, k) => x - v[0][k]), f = v[2].map((x, k) => x - v[0][k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n); for (let k = 2; k < v.length; k++) for (const p of [v[0], v[k - 1], v[k]]) out.push(...p, n[0] / l, n[1] / l, n[2] / l); };
  const prism = (lo, hi) => { const n = lo.length; for (let k = 0; k < n; k++) { const j = (k + 1) % n, a = hi[k], b = hi[j]; if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-9) face(lo[j], lo[k], a); else face(lo[j], lo[k], a, b); } face(...hi.slice().reverse()); face(...lo); };
  const sq = (k, y) => [[-k, y, -k], [k, y, -k], [k, y, k], [-k, y, k]];
  if (s === 0) prism(sq(1, -1), sq(1, 1)); else if (s === 1) prism(sq(1, -1), sq(T, 1)); else if (s === 2) prism(sq(1, -1), [[-1, 1, -1], [1, 1, -1], [1, 1, 0], [-1, 1, 0]].map(([x, y, z]) => [x, y, z])); else if (s === 3) { const c = y => Array.from({length: 10}, (_, i) => { const a = (i + .5) * Math.PI / 5, k = 1; return [Math.cos(a) * k, y, Math.sin(a) * k]; }); prism(c(-1), c(1)); }
  else { const a = [[-1, 1], [1, -1]].map(([,]) => 0), H = y => [[-1, y, -1], [1, y, -1], [0, y * .16, 1]]; void a; const lo = H(-1), hi = H(1); face(lo[0], lo[1], lo[2]); face(hi[2], hi[1], hi[0]); face(lo[1], lo[0], hi[0], hi[1]); face(lo[0], lo[2], hi[2], hi[0]); face(lo[2], lo[1], hi[1], hi[2]); }
  return new Float32Array(out);
}
// The fittings about the place q of stretch i0, the nearest stretches' too: put into l as [stretch, body, reach], a face at a time.
function* yardSquares(Y, i0, q, l) {
  const S = YARD.fit, half = Y.L / 2, turn = 2 * Math.PI / Y.n; let n = 0;
  for (const k of [0, -1, 1]) { if (k && half - Math.abs(q[0]) > YARD.reach && k * q[0] <= 0 || k * q[0] < 0 && k) continue; const i = (i0 + k + Y.n) % Y.n, f = k * turn, c = Math.cos(f), s = Math.sin(f), z = q[2] + Y.r0, p = [q[0] * c - z * s, q[1], z * c + q[0] * s - Y.r0], list = yardParts(Y, i);
    for (let e = 0; e < list.length; e++) { const o = list[e]; if (o.m || [0, 1, 2].some(x => Math.abs(p[x] - o.p[x]) > o.h[x] + YARD.reach)) continue;
      for (let d = 0; d < 6; d++) { const F = yardFace(o, d); if (!F) continue; const over = (p[F.up] - F.top) * F.sign; if (over < -YARD.reach || over > YARD.reach) continue; const behind = over < -200, w = behind ? -over / (YARD.tall - over) : 0, hid = (x, k) => Math.abs((1 - w) * p[k] + w * x - o.p[k]) < o.h[k] * (o.s === 1 && d === o.d ? YARD_TOP : 1) - S * .75;/* from behind the face: is the way to the top of what stands at x through the body? */ const r = Math.sqrt(YARD.reach ** 2 - over * over), a = p[F.a] - F.a0, b = p[F.b] - F.b0;
        for (let j = Math.max(0, Math.floor((a - r) / S)); j <= Math.min(F.n - 1, Math.floor((a + r) / S)); j++) for (let m = Math.max(0, Math.floor((b - r) / S)); m <= Math.min(F.m - 1, Math.floor((b + r) / S)); m++) { const away = Math.hypot((j + .5) * S - a, (m + .5) * S - b, over); if (away > YARD.reach || behind && hid(F.a0 + (j + .5) * S, F.a) && hid(F.b0 + (m + .5) * S, F.b)) continue;
          for (const x of yardFit(Y, i, e, d, j, m)) { const reach = Math.min(YARD.reach, 9000 + Math.max(...x.h) * 60); if (away < reach + S) l.push([i, x, reach]); } if (!behind && away < YARD.close + S) for (let g = 0; g < 16; g++) { if (Math.hypot(((g & 3) + .5) * YARD.fine + j * S - a, ((g >> 2) + .5) * YARD.fine + m * S - b, over) < YARD.close + 400) for (const x of yardFit(Y, i, e, d, j, m, g)) l.push([i, x, YARD.close]); }
          if (++n % 40 === 0) yield; } } } }
}
// The picture of it. One body, one instance: aI its middle (from the anchor, m) and its way up, aJ its half sizes and its number, aK the turn of its stretch against the anchor's, what it is made of, and how far off it is drawn (0: always).
const VS_YARD = `attribute vec3 aPos;attribute vec3 aNor;attribute vec4 aI;attribute vec4 aJ;attribute vec4 aK;uniform mat4 uVP;uniform vec3 uEye;uniform vec3 uX;uniform vec3 uY;uniform vec3 uZ;uniform vec3 uO;
varying vec3 vP;varying vec3 vN;varying vec3 vL;varying vec3 vQ;varying vec3 vM;
vec3 turn(float d,vec3 v){if(d<0.5)return v;if(d<1.5)return vec3(v.x,-v.y,-v.z);if(d<2.5)return vec3(v.x,-v.z,v.y);if(d<3.5)return vec3(v.x,v.z,-v.y);if(d<4.5)return vec3(v.y,-v.x,v.z);return vec3(-v.y,v.x,v.z);}
vec3 stretch(vec3 v){return vec3(v.x*aK.x+v.z*aK.y,v.y,v.z*aK.x-v.x*aK.y);}
void main(){vec3 h=aJ.xyz,o=aI.xyz;float k=1.0;if(aK.w<0.0){k=step(-aK.w,length(uO+uX*o.x+uY*o.y+uZ*o.z));}else if(aK.w>0.0){k=1.0-smoothstep(aK.w*0.82,aK.w*0.98,length(uO+uX*o.x+uY*o.y+uZ*o.z));}
 vec3 l=turn(aI.w,vec3(aPos.x,k<1.0?(aPos.y+1.0)*k-1.0:aPos.y,aPos.z))*h,n=normalize(turn(aI.w,aNor)/h),q=o+stretch(l),w=stretch(n);if(k<=0.0)q=o;
 vL=n;vQ=l+h;vM=vec3(aJ.w,aK.z,min(h.x,min(h.y,h.z)));vN=uX*w.x+uY*w.y+uZ*w.z;vP=uO+uX*q.x+uY*q.y+uZ*q.z;gl_Position=uVP*vec4(uEye+vP,1.0);}`;
// uC: the eye about the planet's centre, in its radii. uAir: 0 in space; in the air, how much of the ring's light comes through the lit sky.
const FS_YARD = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 uC;uniform float uR;uniform vec3 uSun;uniform vec3 uSunCol;uniform float uPix;uniform float uAir;varying vec3 vP;varying vec3 vN;varying vec3 vL;varying vec3 vQ;varying vec3 vM;
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// A net of grooves w wide, and lamps w wide on one in so many of its places: narrower than a pixel they grow fainter, not finer.
float net(vec2 g,vec2 c,float w,float f){vec2 e=(0.5-abs(fract(g/c)-0.5))*c;float a=max(w,f);return (1.0-smoothstep(a*0.35,a,min(e.x,e.y)))*w/a;}
float lamps(vec2 g,vec2 c,float w,float p,float f,float s){float far=smoothstep(0.25,0.5,f/min(c.x,c.y)),a=max(w,f*0.8);vec2 q=abs(fract(g/c)-0.5)*c;return mix(step(1.0-p,h2(floor(g/c)+s))*(1.0-smoothstep(a*0.3,a*0.6,max(q.x,q.y)))*w*w/(a*a),p*w*w/(c.x*c.y),far);}
float tone(vec2 g,vec2 c,float f,float s){return mix(h2(floor(g/c)+s),0.5,smoothstep(0.2,0.8,f/min(c.x,c.y)));}
void main(){
 vec3 d=vP/uR;float a=dot(d,d),b=dot(uC,d),q=b*b-a*max(1e-7,dot(uC,uC)-1.0);if(q>0.0&&b<0.0&&-b-sqrt(q)<a)discard;/* behind the planet */
 float dist=length(vP);vec3 rd=vP/dist,N=normalize(vN),W=uC+d,up=normalize(W),n=abs(vL);float s=dot(W,uSun),sh=s>0.0?1.0:smoothstep(0.985,1.012,length(W-uSun*s)),foot=uPix*dist/max(0.16,abs(dot(N,rd))),sd=floor(vM.x*911.0);
 vec2 g=n.y>0.6?vQ.xz:n.z>0.6?vQ.xy:vQ.zy;vec3 col,lamp=vec3(1.0,0.74,0.42);float lit=0.0;
 if(vM.y<0.5||vM.y>2.5){
  float yard=step(2.5,vM.y),big=tone(g,vec2(5200.0,2300.0),foot,sd),mid=tone(g+vec2(sd*7.0,sd*3.0),vec2(1500.0,420.0),foot,sd+3.0),small=tone(g,vec2(256.0,88.0),foot,sd+5.0),fine=tone(g,vec2(44.0,21.0),foot,sd+9.0);
  float v=0.50+0.13*(big-0.5)+0.13*(mid-0.5)+0.09*(small-0.5)+0.07*(fine-0.5);v*=1.0-0.34*step(0.90,mid)*(1.0-smoothstep(120.0,500.0,foot));
  v*=(1.0-0.5*net(g,vec2(5200.0,2300.0),46.0,foot))*(1.0-0.42*net(g+vec2(sd*7.0,sd*3.0),vec2(1500.0,420.0),11.0,foot))*(1.0-0.36*net(g,vec2(256.0,88.0),3.0,foot))*(1.0-0.3*net(g,vec2(44.0,21.0),0.8,foot));
  v*=1.0-0.16*smoothstep(0.35,0.75,h2(vec2(floor(g.x/310.0),sd))*0.5+0.5*tone(g,vec2(310.0,9000.0),foot,sd+13.0))*(1.0-smoothstep(200.0,900.0,foot));/* streaks across the plating */
  col=mix(mix(vec3(0.55,0.56,0.58),vec3(0.52,0.50,0.47),fract(vM.x*37.0)),vec3(0.66,0.68,0.70),yard)*v;if(yard>0.5)col*=1.0-0.5*net(g,vec2(74.0,1e6),16.0,foot)*step(vM.y,3.5);if(vM.y>5.5)col=vec3(0.30,0.31,0.33)*v*1.5;else if(vM.y>4.5)col=vec3(0.74,0.56,0.20)*v*1.6;
  // Lit windows and working lights: rows on the walls, more of them where a yard is at work.
  float busy=0.35+1.9*smoothstep(0.52,0.9,tone(g,vec2(3100.0,1700.0),foot*0.5,sd+21.0));vec2 row=vec2(1.0,step(0.45,h2(vec2(floor(g.y/42.0),sd))));
  lit=lamps(g,vec2(9.0,6.0),2.6,0.10*busy*row.y,foot,sd)*0.9+lamps(g,vec2(64.0,42.0),8.0,0.16*busy,foot,sd+2.0)*1.3+lamps(g,vec2(430.0,290.0),26.0,0.22*busy,foot,sd+4.0)*2.2;lamp=mix(lamp,vec3(0.80,0.90,1.0),step(0.72,h2(floor(g/vec2(430.0,290.0))+sd)));lit*=1.0-0.7*yard;
 }else{float on=mix(step(0.12,fract((vM.y<1.5?vQ.x:vQ.x)/310.0)),0.88,smoothstep(60.0,240.0,foot));lamp=vM.y<1.5?vec3(0.34,0.66,1.0):vec3(1.0,0.78,0.36);lit=3.4*on*mix(1.0,min(1.0,2.0*vM.z/foot),step(2.0*vM.z,foot));col=vec3(0.2);}
 lit+=0.16*smoothstep(1500.0,6000.0,foot);N=normalize(mix(N,up*0.35+uSun*0.65,0.75*smoothstep(0.6,2.5,foot/(2.0*vM.z))));/* bodies finer than the picture shine as their mean does */
 float day=smoothstep(-0.3,0.55,dot(up,uSun));vec3 l=uSunCol*vec3(1.95,1.88,1.76)*sh*max(0.0,dot(N,uSun))+uSunCol*vec3(0.20,0.30,0.42)*day*(0.5-0.5*dot(N,up))+vec3(0.012,0.014,0.018)+uSunCol*0.055*sh;
 if(vM.y>3.5)l+=uSunCol*(vM.y<4.5?0.42:0.16)*(0.75+0.25*N.y);/* the harbour's own ships and cranes stand in its floodlights, as the tower they lie at */
 vec3 c=1.0-exp(-col*l*1.2);c=1.0-(1.0-c)*exp(-lamp*lit*mix(1.15,0.35,sh));
 if(uAir>0.0){float e=max(0.03,dot(rd,normalize(uC)));gl_FragColor=vec4(c*uAir*exp(-0.16/e),1.0);}else gl_FragColor=vec4(c,1.0);}`;
// ---------- The land of the other worlds: mountains, valleys, rivers, shores ----------
// User 2026-12-25「他の星は山や川、谷等の地形も生成させて」. ★ every size and share. Nothing is stored: the height of the ground at u, v (metres on the map of app trialChart) follows from the two numbers, so a place always looks the same, and what is drawn is what a hull or a round meets.
// Heights are metres over the planet's radius, which is the level of the sea. A world by its kind (FS_PLANET's PK; 0 is the city, 3 has no ground):
// sea: from which value of the continents' noise (−1 … 1) down there is sea; low, hill, high: the plain, the hills, the mountains (m); share: how much of the land is mountains; wide: half the width of a river (m), 0 none; vale: how far its valley reaches (m);
// dry: the beds hold no water; steps: mesas; dunes (m); craters. The rest is for the picture: colours of the low ground (two), the rock, the heights, what lies there from `snow` m up, the shore, the water; lava, ice: what flows in the rivers and the sea.
const LAND = Object.freeze({tile: 512, cells: 32, levels: 9, split: 1.4, reach: 8.6e4, from: 3e4/* m: over this height the ground is the flat picture */, keep: 760/* tiles */, ms: 7/* for new ones, a picture */,
  kinds: [null,
    {sea: -.05, low: 90, hill: 170, high: 2700, share: .42, wide: 60, vale: 2400, towns: 1, c: [[.17, .25, .10], [.32, .33, .17], [.36, .33, .29], [.92, .94, .97], [.62, .56, .42], [.045, .15, .20]], snow: 1900},
    {sea: .0, low: 80, hill: 150, high: 2300, share: .36, wide: 70, vale: 2600, c: [[.18, .27, .11], [.36, .35, .19], [.38, .34, .29], [.92, .94, .97], [.66, .60, .45], [.045, .16, .22]], snow: 1800}, null,
    {sea: -.30, low: 120, hill: 190, high: 3100, share: .55, wide: 210, vale: 3000, c: [[.84, .89, .95], [.70, .79, .89], [.40, .43, .48], [.95, .97, 1], [.74, .83, .92], [.40, .60, .72]], snow: 500, ice: 1},
    {sea: -9, base: 560/* m: its craters reach that far down, and nothing goes below the radius */, low: 60, hill: 210, high: 1500, share: .40, wide: 0, vale: 0, craters: 1, c: [[.42, .36, .31], [.26, .23, .21], [.31, .27, .25], [.50, .45, .40], [.36, .31, .27], [.2, .2, .2]], snow: 1e5},
    {sea: -9, low: 150, hill: 70, high: 950, share: .50, wide: 34, vale: 1000, dry: 1, steps: 5, dunes: 16, c: [[.80, .64, .42], [.70, .50, .32], [.58, .36, .23], [.76, .56, .38], [.72, .58, .40], [.12, .24, .22]], snow: 1e5},
    {sea: .33, low: 25, hill: 110, high: 1300, share: .50, wide: 24, vale: 1100, c: [[.15, .26, .10], [.28, .33, .15], [.34, .31, .27], [.40, .38, .33], [.80, .74, .58], [.03, .17, .25]], snow: 1e5},
    {sea: -.22, low: 60, hill: 230, high: 1250, share: .38, wide: 75, vale: 2100, c: [[.055, .14, .045], [.10, .19, .06], [.25, .24, .20], [.16, .22, .10], [.33, .29, .20], [.05, .12, .12]], snow: 1e5, wood: 1},
    {sea: -.34, low: 70, hill: 170, high: 2100, share: .60, wide: 55, vale: 1500, c: [[.075, .062, .060], [.15, .115, .10], [.12, .10, .095], [.20, .16, .15], [.11, .08, .07], [.9, .3, .05]], snow: 1e5, lava: 1}]});
const LAND_DIR = Array.from({length: 64}, (_, i) => [Math.cos(i * Math.PI / 32), Math.sin(i * Math.PI / 32)]);
// Gradient noise about −.7 … .7 with its slopes, left in landN.
const landN = [0, 0, 0];
function landNoise(x, y, k) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10), du = 30 * f * f * (f * (f - 2) + 1), dv = 30 * g * g * (g * (g - 2) + 1);
  const A = LAND_DIR[cityRand(i, j, k) * 64 | 0], B = LAND_DIR[cityRand(i + 1, j, k) * 64 | 0], D = LAND_DIR[cityRand(i, j + 1, k) * 64 | 0], E = LAND_DIR[cityRand(i + 1, j + 1, k) * 64 | 0], a = A[0] * f + A[1] * g, b = B[0] * (f - 1) + B[1] * g, c = D[0] * f + D[1] * (g - 1), d = E[0] * (f - 1) + E[1] * (g - 1), m = a - b - c + d, uv = u * v;
  landN[0] = a + u * (b - a) + v * (c - a) + uv * m; landN[1] = A[0] + u * (B[0] - A[0]) + v * (D[0] - A[0]) + uv * (A[0] - B[0] - D[0] + E[0]) + du * (v * m + b - a); landN[2] = A[1] + u * (B[1] - A[1]) + v * (D[1] - A[1]) + uv * (A[1] - B[1] - D[1] + E[1]) + dv * (u * m + c - a); return landN[0];
}
const landStep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Octaves from the size `cell` (m) down to twice `fine`. worn: the steeper the ground already is, the less the small ones add: ridges with smooth sides, and the floors of the valleys filled up.
function landSum(u, v, cell, n, k, fine, worn = 0) { let a = 1, s = 0, dx = 0, dy = 0, x = u / cell, y = v / cell; for (let o = 0; o < n && cell > fine * 2; o++) { landNoise(x, y, k + o); dx += landN[1]; dy += landN[2]; s += a * landN[0] / (1 + worn * (dx * dx + dy * dy)); a *= .5; cell *= .5; const X = 1.6 * x - 1.2 * y; y = 1.2 * x + 1.6 * y; x = X; } return s; }
// The same with every zero of the noise a ridge, each octave the stronger the higher the ground is already: crests and spurs. 0 … about 1.
function landCrest(u, v, cell, n, k, fine) { let a = .5, s = 0, w = 1, x = u / cell, y = v / cell; for (let o = 0; o < n && cell > fine * 2; o++) { let r = 1 - Math.abs(landNoise(x, y, k + o)) * 1.75; r = r > 0 ? r * r : 0; s += a * r * w; w = Math.min(1, r * 1.7); a *= .5; cell *= .5; const X = 1.6 * x - 1.2 * y; y = 1.2 * x + 1.6 * y; x = X; } return s; }
// Craters of one size on a grid of `cell` m.
function landPits(u, v, cell, k) { const i = Math.floor(u / cell), j = Math.floor(v / cell); let h = 0; for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) { if (cityRand(a, b, k) > .62) continue; const r = cell * (.1 + .3 * cityRand(a, b, k + 1) ** 2), x = Math.hypot(u - (a + .15 + .7 * cityRand(a, b, k + 2)) * cell, v - (b + .15 + .7 * cityRand(a, b, k + 3)) * cell) / r; if (x > 2.2) continue; const deep = Math.min(r * .32, 160 + r * .07); h += x < 1 ? deep * (x * x * 1.25 - 1) : deep * .25 * Math.exp(-(((x - 1) / .38) ** 2)); } return h; }
// The ground at u, v → its height; landAt.shore: how far the nearest river is (m, about); landAt.river: how far the middle of the river is, in half widths, signed (±99: far); landAt.water: the height of what flows or lies there. fine: the distance (m) between the points it is wanted for.
// raw: as it was before a town was built there.
function landAt(kind, u, v, fine = 6, raw = false) {
  if (landS && landS.kind === kind) return landMapped(landS, u, v, fine, raw);
  const K = LAND.kinds[kind], town = K?.towns && !raw ? townAt(kind, u, v) : null; landAt.river = 99; landAt.water = 0; landAt.shore = 1e9; if (!K) return 0; if (town) { const s = landStep(town.r, town.r * TOWN.rim, Math.hypot(u - town.u, v - town.v)); const h = landAt(kind, u, v, fine, true), w = Math.abs(landAt.river), bed = town.level - (w < 1 ? 7 + 3 * (1 - w * w) : 7 * (1 - landStep(1, 1.5, w))); if (w < 99) landAt.water = town.level - 4 + (landAt.water - town.level + 4) * s; return bed + (h - bed) * s; }
  const x = u + 2600 * landNoise(u / 11000, v / 11000, 201), y = v + 2600 * landNoise(u / 11000, v / 11000, 202), cont = landSum(x, y, 74000, 4, 210, fine) * 1.45 - K.sea, coast = K.sea < -5 ? 1 : landStep(-.004, .13, cont), M = landStep(.62 - K.share, .98 - K.share, landSum(x, y, 43000, 3, 220, fine) + .5) * coast;
  const floor = K.sea < -5 ? (K.base || 0) + K.low * (.6 + landNoise(x / 60000, y / 60000, 230)) : cont < 0 ? cont * 420 : 2 + K.low * landStep(0, .5, cont) * 1.6; let up = K.hill * (.5 + landSum(x, y, 5200, 7, 240, fine, .35)) * coast;
  if (M > 0) { let r = .34 + landSum(x, y, 15000, 9, 250, fine, .7) * .9 + (K.steps ? .1 : (landCrest(x, y, 8200, 8, 310, fine) - .32) * .95); if (K.steps) { const t = Math.max(0, r) * K.steps, e = t - Math.floor(t); r = (Math.floor(t) + landStep(.62, .92, e) + .12 * e) / K.steps; } up += K.high * M * Math.pow(Math.max(0, r), 1.25); }
  if (K.craters) up += landPits(u, v, 15000, 260) + (fine < 400 ? landPits(u, v, 3400, 264) : 0) + (fine < 90 ? landPits(u, v, 760, 268) : 0) + (fine < 24 ? landPits(u, v, 190, 272) : 0);
  if (K.dunes && fine < 60) { const w = (u * .82 + v * .57) / 210 + 2.2 * landNoise(u / 900, v / 900, 281), e = w - Math.floor(w); up += K.dunes * (1 - M) * Math.pow((e < .72 ? e / .72 : (1 - e) / .28), 1.4) * (.5 + landNoise(u / 2600, v / 2600, 282)); }
  let h = floor + up;
  if (K.wide) { const cell = 15000; landNoise(x / cell, y / cell, 290); const a = landN[0], ax = landN[1], ay = landN[2]; landNoise(x / 5200, y / 5200, 291); const R = a + .22 * landN[0], gx = (ax + .22 * landN[1] * cell / 5200) / cell, gy = (ay + .22 * landN[2] * cell / 5200) / cell, wide = K.wide * (.65 + .5 * landStep(-.4, .4, a * 0 + landNoise(x / 21000, y / 21000, 292))), d = R / Math.max(2e-5, Math.hypot(gx, gy)), k = Math.abs(d);
    landAt.river = Math.max(-99, Math.min(99, d / wide)); landAt.shore = Math.abs(d) - wide; if (cont > 0 || K.sea < -5) { const s = landStep(wide * .9, K.vale * (.6 + M), k), level = Math.max(.4, floor - 3); landAt.water = K.dry ? -1e4 : level; if (K.dry) landAt.river = Math.max(1.3, Math.abs(landAt.river)); h = floor + (up - 0) * (Math.pow(s, 1.25)) + (k < wide * 1.5 ? -4.5 * (1 - landStep(wide * .8, wide * 1.5, k)) : 0) * coast; if (k < wide && h > level - .5) h = level - .5; } else landAt.river = 99; }
  return h;
}
// ---------- The land of a world that has a map (2026-12-28, user「惑星の外観とバイオームを連動させて」; docs/planet-biomes-2026-12-28.md) ----------
// The land in use: null, and a world goes by its kind alone (LAND.kinds), as before; else what landOf made: a planet's map (Core World), and how the plane u, v lies on its globe: at: {n: the direction of a place of it, a, b: the two ways there, u, v: the place, R: the planet's radius (m)}. Whoever asks for the ground says which land he means first
// (landUse); landWith does one thing on another land and goes back. It keeps what was worked out for it: the squares of LAND_NODE m at whose corners the map is read, its towns, the ground felt.
const LAND_NODE = 2048, LAND_ROW = 16, landRow = new Float64Array(LAND_ROW); let landS = null;
function landOf(W, at) {
  if (!W || !W.kind || !LAND.kinds[W.kind]) return null; const Z = W.zones, most = f => Math.max(...Z.map(z => f(z.land)));
  return {W, kind: W.kind, at, groves: Z.some(z => z.tree && GROVES[z.tree[2]]), brooks: Z.some(z => z.land.brook), woods: Z.some(z => z.wood > 0), clear: [], nodes: new Map(), felt: new Map(), towns: new Map(), squares: new Map(), top: LAND_BASE + most(l => l.low * 1.7 + l.hill * 1.6 + l.high * 1.9 + (l.dunes || 0)) + (most(l => l.craters || 0) ? 700 : 0)};
}
function landUse(S) { if (S === landS) return; landS = S || null; towns = landS ? landS.towns : townsKept; townSquares = landS ? landS.squares : squaresKept; landFelt = landS ? landS.felt : feltKept; }
function landWith(S, f) { const was = landS; landUse(S); try { return f(); } finally { landUse(was); } }
// The direction from the planet's middle of a place of the plane: along the great circle that begins there the way it lies. And back.
function landDir(S, u, v) { const q = S.at, x = u - q.u, y = v - q.v, l = Math.hypot(x, y); if (l < 1e-6) return q.n; const c = Math.cos(l / q.R), k = Math.sin(l / q.R) / l; return [0, 1, 2].map(i => q.n[i] * c + (q.a[i] * x + q.b[i] * y) * k); }
function landPlace(S, n) { const q = S.at, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], x = dot(n, q.a), y = dot(n, q.b), l = Math.hypot(x, y), d = Math.atan2(l, dot(n, q.n)) * q.R; return l > 1e-12 ? [q.u + x / l * d, q.v + y / l * d] : [q.u, q.v]; }
// What the map says at a corner: how far it lies over the sea (as the continents' noise of LAND.kinds counts it, −1 … 1), the ruggedness, and the relief of its countries, each by its part there.
const LAND_BASE = 560/* m: craters reach that far down, and without a sea nothing goes below the radius */;
function landNode(S, i, j) {
  const key = (i + 4194304) * 8388608 + j + 4194304, was = S.nodes.get(key); if (was) return was; if (S.nodes.size > 40000) S.nodes.clear(); const W = S.W, q = World.feel(W, landDir(S, i * LAND_NODE, j * LAND_NODE)); World.near(W, q); const r = new Float64Array(LAND_ROW);
  r[0] = W.wet ? Math.max(-1.2, Math.min(1.2, q.e * 9)) : 1; r[1] = Math.max(0, Math.min(1, q.r)); r[12] = q.t; W.zones.forEach((z, k) => { const w = q.w[k], l = z.land; if (!(w > 0)) return; r[2] += w * l.low; r[3] += w * l.hill; r[4] += w * l.high; r[5] += w * l.share; r[6] += w * l.wide; r[7] += w * l.vale; r[8] += w * (l.dunes || 0); r[9] += w * (l.steps || 0); r[10] += W.wet ? 0 : w * (l.craters || 0); r[11] += w * (l.dry || 0); r[13] += w * (1 - landStep(z.flatAt - .035, z.flatAt + .035, q.r)); r[14] += w * z.wood; r[15] += w * (l.brook || 0); });
  S.nodes.set(key, r); return r;
}
function landRead(S, u, v) { const x = u / LAND_NODE, y = v / LAND_NODE, i = Math.floor(x), j = Math.floor(y), p = x - i, q = y - j, A = landNode(S, i, j), B = landNode(S, i + 1, j), D = landNode(S, i, j + 1), E = landNode(S, i + 1, j + 1); for (let k = 0; k < LAND_ROW; k++) landRow[k] = (A[k] * (1 - p) + B[k] * p) * (1 - q) + (D[k] * (1 - p) + E[k] * p) * q; return landRow; }
// landAt on such a land: its sums, with the sea, the mountains and the relief from the map; W.off: every world lies elsewhere on the pattern of the small relief.
function landMapped(S, u, v, fine, raw) {
  const T = LAND.kinds[S.kind], W = S.W, town = T.towns && !raw ? townAt(S.kind, u, v) : null; landAt.river = 99; landAt.water = 0; landAt.shore = 1e9; if (town) { const s = landStep(town.r, town.r * TOWN.rim, Math.hypot(u - town.u, v - town.v)); const h = landMapped(S, u, v, fine, true), w = Math.abs(landAt.river), bed = town.level - (w < 1 ? 7 + 3 * (1 - w * w) : 7 * (1 - landStep(1, 1.5, w))); if (w < 99) landAt.water = town.level - 4 + (landAt.water - town.level + 4) * s; return bed + (h - bed) * s; }
  const [at0, rug, low, hill, high, share, wideK, vale, dunes, steps, craters, dry, , plain, , brook] = landRead(S, u, v)/* plain: 1 where it lies flat */, U = u + W.off[0], V = v + W.off[1], x = U + 2600 * landNoise(U / 11000, V / 11000, 201), y = V + 2600 * landNoise(U / 11000, V / 11000, 202), cont = W.wet ? at0 + .16 * landSum(x, y, 30000, 3, 210, fine) : 1, coast = W.wet ? landStep(-.004, .13, cont) : 1, M = landStep(.62 - share, .98 - share, landSum(x, y, 43000, 3, 220, fine) * .8 + .5 + (rug - .5) * .3) * coast * (1 - plain);
  const floor = !W.wet ? LAND_BASE * craters + low * (.6 + landNoise(x / 60000, y / 60000, 230)) : cont < 0 ? cont * 420 : 2 + low * landStep(0, .5, cont) * 1.6; let up = hill * (1 - .9 * plain) * (.5 + landSum(x, y, 5200, 7, 240, fine, .35)) * coast;
  if (M > 0) { const r0 = .34 + landSum(x, y, 15000, 9, 250, fine, .7) * .9; let r = 0; if (steps > 0) { const t = Math.max(0, r0 + .1) * 5, e = t - Math.floor(t); r += steps * (Math.floor(t) + landStep(.62, .92, e) + .12 * e) / 5; } if (steps < 1) r += (1 - steps) * Math.max(0, r0 + (landCrest(x, y, 8200, 8, 310, fine) - .32) * .95); up += high * M * Math.pow(Math.max(0, r), 1.25); }
  if (craters > 0) up += craters * (1 - .8 * plain) * (landPits(U, V, 15000, 260) + (fine < 400 ? landPits(U, V, 3400, 264) : 0) + (fine < 90 ? landPits(U, V, 760, 268) : 0) + (fine < 24 ? landPits(U, V, 190, 272) : 0));
  if (dunes > 0 && fine < 60) { const w = (U * .82 + V * .57) / 210 + 2.2 * landNoise(U / 900, V / 900, 281), e = w - Math.floor(w); up += dunes * (1 - .55 * plain) * (1 - M) * Math.pow(e < .72 ? e / .72 : (1 - e) / .28, 1.4) * (.5 + landNoise(U / 2600, V / 2600, 282)); }
  let h = floor + up;
  if (wideK > 8) { const cell = 15000; landNoise(x / cell, y / cell, 290); const a = landN[0], ax = landN[1], ay = landN[2]; landNoise(x / 5200, y / 5200, 291); const R = a + .22 * landN[0], gx = (ax + .22 * landN[1] * cell / 5200) / cell, gy = (ay + .22 * landN[2] * cell / 5200) / cell, wide = wideK * (.65 + .5 * landStep(-.4, .4, landNoise(x / 21000, y / 21000, 292))), d = R / Math.max(2e-5, Math.hypot(gx, gy)), k = Math.abs(d), bare = dry > .5 || !W.wet;
    landAt.river = Math.max(-99, Math.min(99, d / wide)); landAt.shore = Math.abs(d) - wide; if (cont > 0) { const s = landStep(wide * .9, vale * (.6 + M), k), level = Math.max(.4, floor - 3); landAt.water = bare ? -1e4 : level; if (bare) landAt.river = Math.max(1.3, Math.abs(landAt.river)); h = floor + up * Math.pow(s, 1.25) + (k < wide * 1.5 ? -4.5 * (1 - landStep(wide * .8, wide * 1.5, k)) : 0) * coast; if (k < wide && h > level - .5) h = level - .5; } else landAt.river = 99; }
  if (brook > .02 && fine < 60 && cont > .01 && !(Math.abs(landAt.river) < 2.2)) h = landBrook(U, V, h, Math.min(1, brook * 1.6), brook, fine);
  return W.wet ? h : Math.max(.5, h);
}
// 2026-12-28 (user「森の地形について」) The floor of a wood: hummocks, steps some two metres high, and shallow brooks between banks of stones. They hold too little water for landAt.river to keep a walker out, but slow whoever wades (Core Ground: deep).
const BROOK = Object.freeze({cell: 520, half: 3.4/* m, half its width */, bed: 2.1/* m under the floor */, deep: .42, bank: 11/* m beyond the water to the top of the bank */});
function landBrook(U, V, h, on, wood, fine) {
  const x = U + 34 * landNoise(U / 95, V / 95, 441), y = V + 34 * landNoise(U / 95, V / 95, 442); let f = 1.5 * landNoise(U / 58, V / 58, 443) + (fine < 20 ? .5 * landNoise(U / 17, V / 17, 444) : 0); const s = landNoise(U / 150, V / 150, 445) * 7, q = s - Math.floor(s); f += 2.1 * wood * (landStep(.40, .62, q) - q) * landStep(-.1, .25, landNoise(U / 330, V / 330, 446));
  const c = BROOK.cell, R = landNoise(x / c, y / c, 447), g = Math.hypot(landN[1], landN[2]) / c, d = R / Math.max(1.05e-3, g), k = Math.abs(d), half = Math.max(fine/* never finer than the points that show it */, BROOK.half * (1 + .5 * landNoise(U / 120, V / 120, 448))), w = k / half; if (k > half + BROOK.bank * 2.2) return h + f * on;
  const up = landStep(half * .9, half + BROOK.bank * (1 + .8 * landNoise(U / 64, V / 64, 449)), k), bed = h - BROOK.bed * on; if (Math.abs(w) < 1.4) { landAt.water = bed + BROOK.deep * on; } landAt.river = Math.min(9, w); return bed + (k < half ? .10 * (1 - (k / half) ** 2) * -1 : BROOK.deep * landStep(half, half * 1.5, k)) + (BROOK.bed - BROOK.deep + f) * on * up;
}
// How the ground at a place looks: {c: its six colours, snow: from how high up it lies, wood, steps, lava, ice, sea}; without a map as its kind has it. burnt: the colours of ground that ships have burnt.
function landLook(kind, u, v, burnt = 0) {
  const T = LAND.kinds[kind], S = landS?.kind === kind ? landS : null, base = {c: T.c, snow: T.snow, wood: T.wood || 0, steps: T.steps ? 1 : 0, lava: T.lava || 0, ice: T.ice || 0, sea: T.sea > -5 ? 1 : 0}; if (!S) return base;
  const W = S.W, q = World.feel(W, landDir(S, u, v)); World.near(W, q); const c = Array.from({length: 6}, () => [0, 0, 0]); let wood = 0, steps = 0, tw = 0, tall = 0, grove = 0, giant = 0; const tree = [0, 0, 0]; W.zones.forEach((z, k) => { const w = q.w[k]; if (!(w > 0)) return; if (z.tree) { const t = w * z.wood; tw += t; tall += t * z.tree[1]; if (GROVES[z.tree[2]]) grove += w; if (z.tree[2] === 'giant') giant += w; for (let m = 0; m < 3; m++) tree[m] += t * z.tree[0][m]; } z.c.forEach((x, i) => { for (let m = 0; m < 3; m++) c[i][m] += x[m] * w; }); wood += w * (z.land.wood || 0); steps += w * (z.land.steps || 0); });
  if (burnt > 0) World.BIOMES.burnt.c.forEach((x, i) => { if (i < 5) for (let m = 0; m < 3; m++) c[i][m] += (x[m] - c[i][m]) * burnt; }); if (W.wet) { const w = W.zones[0].c[5]; if (T.lava || T.ice) c[5] = [...w]; else if (q.e < .02) { const k = 1 - Math.max(0, q.e) / .02; for (let m = 0; m < 3; m++) c[5][m] += ([.03, .16, .25][m] - c[5][m]) * k; } }
  return {...base, c, canopy: S.woods ? tw > 0 ? tree.map(x => x / tw) : [.1, .18, .06] : null, tall: tw > 0 ? tall / tw * W.tall : 0, grove: grove * (1 - burnt), giant: giant * (1 - burnt), wood: wood * (1 - burnt), steps: steps > .5 ? 1 : 0, snow: !W.wet || T.lava || burnt > .5 ? 1e5 : W.kind === 4 ? 500 : Math.max(250, Math.min(6000, (q.t - .12) * 5200)), cont: W.wet ? q.e * 9 : 1};
}
// How deep in the woods a place is, 0 … 1 (.5: their edge). The countries say how much of them is wooded (BIOMES terrain); where, follows from a noise with clearings of some hundred metres. h: the ground there, just worked out by landAt (its river is used); none in the water, on its banks, in a town, above the
// trees' line, or where S.clear keeps it free: [{u, v, w, d}] or [{u, v, r}] (m; about the middle).
const woodNoise = (u, v, fine) => landNoise(u / 830, v / 830, 401) * .72 + (fine < 130 ? landNoise(u / 270, v / 270, 402) * .34 : 0); let woodTable = null;
function woodCut(share) { if (!woodTable) { const l = []; for (let i = 0; i < 70; i++) for (let j = 0; j < 70; j++) l.push(woodNoise(i * 337.7, j * 311.3, 1)); woodTable = Float64Array.from(l).sort(); } return woodTable[Math.max(0, Math.min(woodTable.length - 1, Math.floor((1 - share) * woodTable.length)))]; }
function landWoods(S, u, v, h, fine = 6) {
  if (!S?.woods) return 0; const w = Math.abs(landAt.river), sea = S.W.wet ? h : 99, T = LAND.kinds[S.kind]; if (w < 1.35 || sea < 3) return 0; const share = landRead(S, u, v)[14]; if (share < .02) return 0; let k = landStep(-.035, .035, woodNoise(u, v, fine) - woodCut(Math.min(.97, share)));
  if (T.towns) { const t = townAt(S.kind, u, v); if (t) k *= landStep(1.02, 1.15, Math.hypot(u - t.u, v - t.v) / t.r); }
  for (const c of S.clear) { const wob = 22 * landNoise(u / 70, v / 70, 405), d = c.r ? Math.hypot(u - c.u, v - c.v) - c.r : Math.max(Math.abs(u - c.u) - c.w / 2, Math.abs(v - c.v) - c.d / 2); k *= landStep(-12, 12, d + wob); if (!k) return 0; } return k;
}
// The same for a place of which nothing is known yet.
const woodsAt = (S, u, v) => landWith(S, () => landWoods(S, u, v, landAt(S.kind, u, v, 16), 16));
// A field for a battle near a place of a planet: w × d m, about as steep and as wet as its country is said to be (share: [woods, hills, water]), dry and level where one comes down (its southern end); flat: the evenest. The same place gives the same field. → {S: the land, uv: the middle of its first 3 × 2 km, steep, wet, slope}, or null.
const LAND_SITE = Object.freeze({tries: 36, step: 1900/* m between the places looked at, on a spiral */, climb: 17/* degrees, Ground.LAND.climb */});
function landSite(W, n, R, share, {flat = false, plain = flat/* a level field */, w = 3000, d = 2000} = {}) {
  const e = Math.abs(n[1]) < .9 ? [0, 1, 0] : [1, 0, 0], a = C.norm(C.cross(e, n)), U = Math.round(Math.atan2(n[2], n[0]) * R / 1000) * 1000, V = Math.round(Math.asin(Math.max(-1, Math.min(1, n[1]))) * R / 1000) * 1000/* every place of the planet has its own part of the pattern of the small relief, about the same as a flight over it */, S = landOf(W, {n: C.norm(n), a, b: C.cross(a, n), u: U, v: V, R}); if (!S) return null;
  return landWith(S, () => { let best = null; const T = LAND.kinds[S.kind], hills = plain ? 0 : share[1] * .7, water = flat ? 0 : Math.min(.12, share[2] * .7), nx = Math.round(w / 300), ny = Math.round(d / 285);
    for (let k = 0; k < LAND_SITE.tries; k++) { const r = LAND_SITE.step * Math.sqrt(k), t = k * 2.399963, u0 = U + Math.round(r * Math.cos(t) / 100) * 100, v0 = V + Math.round(r * Math.sin(t) / 100) * 100; let steep = 0, wet = 0, sum = 0, bad = 0, N = 0;
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = u0 - 1500 + w * i / nx, y = v0 - 1000 + d * j / ny, h = landAt(S.kind, x, y, 30), deep = Math.abs(landAt.river) < 1.2 || T.sea > -5 && h < .6, g = Math.atan(Math.hypot(landAt(S.kind, x + 60, y, 30) - h, landAt(S.kind, x, y + 60, 30) - h) / 60) * 57.29578; N++; sum += g; if (deep) wet++; else if (g > LAND_SITE.climb) steep++; if (j >= ny - 1 && (deep || g > 9)) bad++; }
      const q = {steep: steep / N, wet: wet / N, slope: sum / N}, cost = flat ? q.slope + q.wet * 60 + q.steep * 40 : Math.abs(q.steep - hills) * 2.5 + Math.max(0, q.steep - .2) * 6 + Math.abs(q.wet - water) * 2.5 + Math.max(0, q.wet - .14) * 8 + (plain ? q.slope * .06 : share[1] > .25 ? -Math.min(9, q.slope) * .04/* in the mountains */ : 0) + bad / (2 * (nx + 1)) * 1.1 + r / 4e5; if (!best || cost < best.cost) best = {cost, uv: [u0, v0], ...q}; }
    return {S, ...best}; });
}
// The height of what a hull or a round meets: the ground, or the water over it.
function landHeight(kind, u, v, fine) { const h = landAt(kind, u, v, fine); return Math.max(h, LAND.kinds[kind]?.sea > -5 ? 0 : -1e4, Math.abs(landAt.river) < 1 ? landAt.water : -1e4); }
// The bare ground under a foot, and what stands over it (its water, else the ground itself), always as finely as the ground is drawn next to the eye.
// 2026-12-27 landFelt: what was worked out where no such tile is drawn. A vehicle of 600 m is looked at from a kilometre off, where the ground under it is drawn coarser, and has dozens of wheels that ask at every step.
let landFelt = new Map(); const feltKept = landFelt;
function landFloor(kind, u, v, land) {
  const n = LAND.cells, c = LAND.tile / n, x = u / c, z = v / c, a = Math.floor(x), b = Math.floor(z), p = x - a, q = z - b, i = Math.floor(a / n), j = Math.floor(b / n), t = land?.kind === kind ? land.tiles.get(landKey(0, i, j)) : null, sea = LAND.kinds[kind].sea > -5 ? 0 : -1e4;
  const at = (k, l) => { if (t) { const e = a - i * n + k, f = b - j * n + l; return [t.H[(f + 1) * (n + 3) + e + 1], t.Y[f * (n + 1) + e]]; } const e = ((kind * 8388608) + a + k + 4194304) * 8388608 + b + l + 4194304/* points 16 m apart: more of them than landKey counts */, m = landFelt.get(e); if (m) return m; const h = landAt(kind, (a + k) * c, (b + l) * c, c * .8), w = [h, Math.max(h, sea, Math.abs(landAt.river) < 1.4 ? landAt.water : -1e4)]; if (landFelt.size >= 32768) landFelt.clear(); landFelt.set(e, w); return w; }, A = at(0, 0), B = at(1, 0), C = at(0, 1), D = at(1, 1);
  return [0, 1].map(e => (A[e] * (1 - p) + B[e] * p) * (1 - q) + (C[e] * (1 - p) + D[e] * p) * q);
}
// Where a straight path from [u, v, height] to another first goes into the land, `clear` m over it: its share of the way, or null. The steps are the longer the higher it is over the ground.
function landStruck(kind, a, b, land, clear = 0) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), top = landTop(kind); if (!(l > 0) || a[2] > top && b[2] > top) return null; const gap = t => a[2] + d[2] * t - clear - landGround(kind, a[0] + d[0] * t, a[1] + d[1] * t, land);
  let t = 0; if (a[2] > top) t = (top - a[2]) / d[2]; for (let k = 0; k < 1600; k++) { const g = gap(t); if (g < 0) { if (!k && t === 0) return 0; let lo = Math.max(0, t - gap.step), hi = t; for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (gap(m) < 0) hi = m; else lo = m; } return hi; } if (t >= 1 || d[2] > 0 && a[2] + d[2] * t > top) return null; const s = Math.max(12, g * .6, t * l * .006/* the farther, the coarser */) / l; gap.step = Math.min(s, 1 - t); t = Math.min(1, t + s); }
  return null;
}
// Nothing of the land is higher (m).
const landTop = kind => { if (landS?.kind === kind) return landS.top; const K = LAND.kinds[kind]; return K ? (K.base || 0) + K.low * 1.7 + K.hill * 1.6 + K.high * 1.9 + (K.craters ? 700 : 0) + (K.dunes || 0) : 0; };
// One tile of the ground: level 0 is 512 m across, each level twice the last; (n + 1)² points and a skirt that hides what gaps are left to its neighbours. F: eight numbers a point (VS_LAND aH, aN); Y: the height of what one meets, by which hulls and rounds are felt; Z: the coarser neighbour's, W: the water's.
const landKey = (l, i, j) => l < 0 ? -((-l * 1048576 + i + 524288) * 1048576 + j + 524288)/* finer than usual (drawLand: least): there are more of them round a planet */ : (l * 262144 + i + 131072) * 262144 + j + 131072;
function landTile(kind, l, i, j, parent) {
  const n = LAND.cells, N = n + 1, S = LAND.tile * Math.pow(2, l), c = S / n, h = n / 2, sea = LAND.kinds[kind].sea > -5 ? 0 : -1e4, H = new Float32Array((n + 3) ** 2), G = new Float32Array((h + 3) ** 2), Rv = new Float32Array(N * N), W = new Float32Array(N * N), Y = new Float32Array(N * N), Z = new Float32Array(N * N), woods = landS?.kind === kind && landS.woods, Q = woods ? new Float32Array(N * N) : null, F = new Float32Array((N * N + 4 * N) * 8), skirt = 1.5 + c * .15; let lo = Infinity, hi = -Infinity;
  for (let b = -1; b <= n + 1; b++) for (let a = -1; a <= n + 1; a++) { H[(b + 1) * (n + 3) + a + 1] = landAt(kind, i * S + a * c, j * S + b * c, c * .8); if (a >= 0 && a <= n && b >= 0 && b <= n) { Rv[b * N + a] = Math.max(-9, Math.min(9, landAt.river)); W[b * N + a] = Math.max(sea, Math.abs(landAt.river) < 1.4 ? landAt.water : -1e4); if (Q) Q[b * N + a] = landWoods(landS, i * S + a * c, j * S + b * c, H[(b + 1) * (n + 3) + a + 1], c); } }
  for (let b = -1; b <= h + 1; b++) for (let a = -1; a <= h + 1; a++) G[(b + 1) * (h + 3) + a + 1] = parent ? parent.H[(b + 1 + (j & 1) * h) * (n + 3) + a + 1 + (i & 1) * h] : landAt(kind, i * S + a * 2 * c, j * S + b * 2 * c, c * 1.6);
  const C = (a, b) => { const q = (b + 1) * (h + 3) + a + 1; return [G[q], (G[q + 1] - G[q - 1]) / (4 * c), (G[q + h + 3] - G[q - h - 3]) / (4 * c)]; };
  const put = (o, a, b) => { const q = (b + 1) * (n + 3) + a + 1, k = b * N + a, x = a >> 1, z = b >> 1, P = [C(x, z)]; if (a & 1 || b & 1) P.push(C(x + (a & 1), z + (b & 1))); const m = f => P.length > 1 ? (P[0][f] + P[1][f]) / 2 : P[0][f], y = Math.max(H[q], W[k]); Y[k] = y; Z[k] = m(0); F.set([H[q], m(0), W[k], Rv[k], (H[q + 1] - H[q - 1]) / (2 * c), (H[q + n + 3] - H[q - n - 3]) / (2 * c), m(1), m(2)], o * 8); lo = Math.min(lo, y, m(0)); hi = Math.max(hi, y, m(0)); };
  for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) put(b * N + a, a, b); for (let k = 0; k < N; k++) { put(N * N + k, k, 0); put(N * N + N + k, k, n); put(N * N + 2 * N + k, 0, k); put(N * N + 3 * N + k, n, k); }
  // Of the woods (Q) what each point has, thinner on cliffs; wooded: whether there are any.
  let D = null, wooded = false; if (Q) { D = new Float32Array(N * N + 4 * N); const set = (o, a, b) => { const e = (b * N + a) * 8, l = Math.hypot(F[e + 4], F[e + 5]), k = Q[b * N + a] * (1 - landStep(.7, 1.1, l)); D[o] = k; if (k > .3) wooded = true; }; for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) set(b * N + a, a, b); for (let k = 0; k < N; k++) { set(N * N + k, k, 0); set(N * N + N + k, k, n); set(N * N + 2 * N + k, 0, k); set(N * N + 3 * N + k, n, k); } }
  return {F, H, Y, Z, W, D, wooded, lo: lo - skirt, hi, S, skirt};
}
// The height of the ground, or of the water over it, as it is drawn just now (land: the renderer's); where nothing is drawn, worked out anew.
function landGround(kind, u, v, land) {
  if (land?.kind === kind) for (let l = land.fine ? -2 : 0; l < LAND.levels; l++) { const S = LAND.tile * Math.pow(2, l), i = Math.floor(u / S), j = Math.floor(v / S), t = land.leaf.get(landKey(l, i, j)); if (!t) continue; const n = LAND.cells, N = n + 1, x = (u / S - i) * n, z = (v / S - j) * n, a = Math.min(n - 1, x | 0), b = Math.min(n - 1, z | 0), p = x - a, q = z - b, e = land.eye, near = !e || !t.Z || l >= LAND.levels - 1 || t.d + S * 1.415 < LAND.split * S * 1.4;
    // As VS_LAND has it: a tile goes over into its coarser neighbour with the distance of each point from the eye; and by the triangles that are drawn (landIndex).
    const y = (a, b) => { const k = b * N + a; if (near) return t.Y[k]; const m = Math.max(0, Math.min(1, (Math.hypot((i + a / n) * S - e[0], (j + b / n) * S - e[1], e[2]) - LAND.split * S * 1.4) / (LAND.split * S * .6))), f = t.H[(b + 1) * (n + 3) + a + 1]; return m > 0 ? Math.max(f + (t.Z[k] - f) * m, t.W[k]) : t.Y[k]; }, A = y(a, b), D = y(a + 1, b + 1);
    if (q >= p) { const B = y(a, b + 1); return A + (B - A) * q + (D - B) * p; } const B = y(a + 1, b); return A + (B - A) * p + (D - B) * q; }
  return landHeight(kind, u, v, 16);
}
// Its triangles, the same for every tile.
function landIndex() {
  const n = LAND.cells, N = n + 1, I = [], q = (a, b, c, d) => I.push(a, b, c, a, c, d); for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const p = b * N + a; q(p, p + N, p + N + 1, p + 1); }
  const E = N * N; for (let k = 0; k < n; k++) { q(k, k + 1, E + k + 1, E + k); q(n * N + k + 1, n * N + k, E + N + k, E + N + k + 1); q((k + 1) * N, k * N, E + 2 * N + k, E + 2 * N + k + 1); q(k * N + n, (k + 1) * N + n, E + 3 * N + k + 1, E + 3 * N + k); } return new Uint16Array(I);
}
// The light low over a world, the same for its ground, its sky and its city: twilight, the red about the sun when it stands low, and the glow of a city at night.
const GLSL_LOWSKY = `uniform vec3 uGlow;
float dayOf(vec3 up,vec3 sun){return smoothstep(-0.10,0.25,dot(up,sun));}
// Lamps at any distance: cells of light that are kept a few pixels wide, fewer of them lit the larger they are. p: how many of the smallest are lit; x: the shape of the smallest.
float lampH(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float lampsAt(vec2 g,vec2 cell,float l,float p,float x){float k=exp2(l);vec2 c=g/(cell*k),q=fract(c)-0.5;float on=step(1.0-p*pow(0.62,l),lampH(floor(c)+l*17.0));return l<0.5?on*x:on*(1.0-smoothstep(0.10,0.34,dot(q,q)))*1.25;}
float lamps(vec2 g,vec2 cell,float foot,float p,float x){float l=clamp(log2(max(foot*2.4/cell.y,1.0)),0.0,9.0),f=floor(l);return mix(lampsAt(g,cell,f,p,x),lampsAt(g,cell,f+1.0,p,x),smoothstep(0.55,1.0,l-f));}
vec3 hazeAt(vec3 rd,vec3 up,vec3 sun,vec3 sunCol,vec3 haze,float day){float s=dot(up,sun),tw=exp(-pow((s+0.01)/0.13,2.0)),c=max(0.0,dot(rd,up));vec3 f=normalize(sun-up*s+vec3(1e-5)),r=normalize(rd-up*dot(rd,up)+vec3(1e-5));float a=max(0.0,dot(f,r));
 return haze*sunCol*mix(vec3(0.035,0.05,0.085),vec3(1.0),day)+tw*sunCol*(vec3(0.05,0.13,0.25)*(1.0-0.6*day)+vec3(0.72,0.33,0.10)*a*a*exp(-c*5.0))+uGlow*(1.0-day)*exp(-c*16.0);}
`;
const VS_CITY = `attribute vec3 aPos;attribute vec3 aNor;attribute vec2 aWay;attribute vec4 aI;attribute vec4 aJ;
uniform mat4 uVP;uniform vec3 uEye;uniform vec3 uUp;uniform vec3 uA;uniform vec3 uB;uniform vec2 uAt;uniform float uH;uniform float uR;uniform float uFade;uniform vec4 uTilt;uniform vec3 uPivot;uniform vec3 uDrop;
varying vec3 vN;varying vec3 vW;varying vec4 vS;varying vec2 vF;
void main(){float c=cos(aJ.y),s=sin(aJ.y);vec2 q=aPos.xz*aI.zw,g=vec2(c*q.x+s*q.y,c*q.y-s*q.x)+aI.xy+uAt;float y=aPos.y*aJ.x,l=length(g),mid=length(aI.xy+uAt),Y=y;
 vec3 n=normalize(vec3(aNor.x/aI.z,aNor.y/aJ.x,aNor.z/aI.w));n=vec3(c*n.x+s*n.z,n.y,c*n.z-s*n.x);
 // a part that is coming down leans over about uPivot (from the eye; its height over the street) towards uTilt.xy, and has sunk by uDrop
 if(uTilt.z<1.0||uDrop.y!=0.0){vec3 q3=vec3(g.x,y,g.y)-uPivot;float k=dot(q3.xz,uTilt.xy),e=dot(n.xz,uTilt.xy);vec2 to=vec2(k*uTilt.z+q3.y*uTilt.w,q3.y*uTilt.z-k*uTilt.w);q3.xz+=uTilt.xy*(to.x-k);g=q3.xz+uPivot.xz+uDrop.xz;Y=to.y+uPivot.y+uDrop.y;n=vec3(n.x+uTilt.x*(e*uTilt.z+n.y*uTilt.w-e),n.y*uTilt.z-e*uTilt.w,n.z+uTilt.y*(e*uTilt.z+n.y*uTilt.w-e));}
 vN=uA*n.x+uB*n.z+uUp*n.y;vW=uA*g.x+uB*g.y+uUp*(Y-uH-l*l/(2.0*uR));vS=vec4(aWay.x*(aI.z+aI.w)*0.5,y,aWay.y,aJ.z);vF=vec2(uFade*(1.0-smoothstep(aJ.w*0.88,aJ.w,mid)),Y);gl_Position=uVP*vec4(uEye+vW,1.0);}`;
const FS_CITY = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 uUp;uniform vec3 uSun;uniform vec3 uSunCol;uniform vec3 uHaze;uniform float uH;uniform float uPix;uniform vec3 uA;uniform vec3 uB;uniform vec2 uAt;uniform float uOwn;uniform vec3 uCut;uniform vec4 uWound[${RUIN.wounds}];uniform float uHot[${RUIN.wounds}];varying vec3 vN;varying vec3 vW;varying vec4 vS;varying vec2 vF;
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
${GLSL_LOWSKY}
void main(){
 if(vF.x<0.999&&h2(floor(gl_FragCoord.xy))>=vF.x)discard;/* it comes and goes grain by grain */
 // A building that was shot at: broken off above uCut.y (or below uCut.x, the part that falls), holes and soot about its wounds, embers while they are hot (uCut.z).
 float soot=0.0,ember=0.0;if(uOwn>0.5){if(vF.y<-0.5)discard;float jag=(h2(vec2(floor(vS.x/5.3),3.0))-0.5)*9.0+(h2(vec2(floor(vS.x/1.9),7.0))-0.5)*4.0;if(vS.z<3.5&&(vS.y+jag>uCut.y||vS.y+jag<uCut.x))discard;float e=min(abs(vS.y+jag-uCut.y),abs(vS.y+jag-uCut.x));soot=0.75*exp(-e/9.0);ember=uCut.z*exp(-e/2.2);
  vec3 at=vec3(dot(vW,uA),dot(vW,uB),vS.y);for(int i=0;i<${RUIN.wounds};i++){vec4 w=uWound[i];if(w.w<=0.0)continue;vec3 q=at-w.xyz;float d=length(q)/w.w+0.5*(h2(floor(vec2(vS.x,vS.y)*4.0/w.w))-0.5)+0.3*(h2(floor(vec2(vS.x,vS.y)*11.0/w.w))-0.5);if(d<0.55&&vS.z<3.5&&gl_FrontFacing)discard;soot=max(soot,1.0-smoothstep(0.7,2.6,d));ember=max(ember,uHot[i]*(1.0-smoothstep(0.55,1.05,d)));}}
 float dist=length(vW),y=vS.y,sd=vS.w,day=dayOf(uUp,uSun),night=1.0-day;vec3 N=normalize(vN),rd=vW/dist;float foot=uPix*dist/max(0.12,abs(dot(N,rd)));
 vec3 col=mix(mix(vec3(0.66,0.58,0.47),vec3(0.56,0.51,0.45),fract(sd*3.17)),vec3(0.40,0.42,0.45),step(0.72,fract(sd*7.31)))*(0.66+0.5*fract(sd*13.7)),lamp=mix(vec3(1.0,0.62,0.26),vec3(1.0,0.86,0.62),fract(sd*17.3));float lit=0.0;
 if(vS.z<0.5){
  // Walls: storeys of 3.8 m and rooms of 4.6 m, each gone where it is smaller than a pixel. Lit rooms come in rows (a storey at work) and in patches; ribs of light run up some of the piers.
  vec2 g=vec2(vS.x+sd*50.0,y),cell=vec2(4.6,3.8),w=fract(g/cell),n=floor(g/cell),b=floor(g/vec2(23.0,26.6));float k=smoothstep(0.9,3.0,foot),far=smoothstep(7.0,26.0,foot),win=mix(step(0.28,w.x)*step(0.42,w.y),0.418,k);
  float row=step(0.70,h2(vec2(n.y+floor(sd*433.0),floor(g.x/92.0)))),patchy=h2(b+floor(sd*977.0)),busy=0.10+0.30*fract(sd*5.3),pier=1.0-smoothstep(0.42,0.46,abs(fract(g.x/23.0)-0.5));
  float far1=mix(0.45+1.1*patchy,1.0,far),rib=step(0.84,h2(vec2(floor(g.x/46.0),floor(sd*577.0))))*mix(step(0.485,abs(fract(g.x/46.0)-0.5)),0.03,smoothstep(1.0,5.0,foot))*step(24.0,y)*step(0.25,fract(y/7.6));
  float groove=mix(step(0.44,abs(fract(g.x/11.5)-0.5)),0.12,smoothstep(1.5,5.0,foot)),band=mix(step(0.90,fract(y/26.6)),0.10,smoothstep(2.0,8.0,foot));
  col*=(1.0-0.40*win*pier)*(1.0-0.30*groove)*(1.0-0.35*band)*mix(0.84+0.32*h2(b*1.7+3.0),1.0,far);lit=lamps(g+floor(sd*91.0)*vec2(4.6,3.8),cell,foot,busy+(0.45*row+0.35*step(0.72,patchy))*(1.0-far),step(0.28,w.x)*step(0.42,w.y))*mix(pier,1.0,k)*mix(1.0,far1,k)*1.35+rib*1.3;
 }else if(vS.z<1.5){
  // Roofs: plant and hatches, a few lamps.
  vec2 g=vec2(dot(vW,uA),dot(vW,uB))-uAt;float a=mix(h2(floor(g/9.0)),0.5,smoothstep(3.0,10.0,foot)),b=mix(h2(floor(g/27.0)+5.0),0.5,smoothstep(9.0,30.0,foot));col*=0.62+0.42*a*b+0.34*b;vec2 q=fract(g/31.0)-0.5;lit=mix(step(length(q)*31.0,1.3+foot*0.5)*step(0.62,h2(floor(g/31.0)+2.0)),0.004,smoothstep(3.0,9.0,foot))*1.6;
 }
 else if(vS.z<2.5){lit=1.5;col*=0.7;}else if(vS.z<3.5){col=vec3(0.25,0.03,0.02);lamp=vec3(1.0,0.12,0.06);lit=2.4;}
 else{vec2 g=vec2(dot(vW,uA),dot(vW,uB))-uAt;col=mix(vec3(0.27,0.25,0.23),vec3(0.46,0.42,0.37),h2(floor(g/2.6))*mix(1.0,0.5,smoothstep(1.5,6.0,foot)))*(0.7+0.5*h2(floor(g/7.0)));}
 if(uOwn>0.5){if(!gl_FrontFacing){N=-N;lit=0.0;float fl=step(0.80,fract(y/3.8));col=mix(vec3(0.055,0.05,0.048),vec3(0.17,0.155,0.14),fl)*(0.6+0.8*h2(floor(vec2(vS.x/4.6,y/3.8))));}col*=1.0-0.88*soot;lit*=1.0-min(1.0,soot*1.6);}
 float deep=smoothstep(-20.0,170.0,y),sun=max(0.0,dot(N,uSun))*smoothstep(-0.02,0.06,dot(uUp,uSun)),open=mix(0.44,1.0,deep);
 col*=vec3(0.27,0.30,0.36)*uSunCol*mix(0.06,1.0,day)*(0.72+0.28*dot(N,uUp))*open+uSunCol*vec3(2.05,1.86,1.58)*sun*mix(0.30,1.0,deep);
 col+=night*(vec3(1.0,0.44,0.13)*0.34*exp(-max(0.0,y)/34.0)+vec3(0.010,0.015,0.028)*(0.7+0.5*N.x));float x=(uH-y)/8000.0,thick=dist*exp(-max(0.0,y)/8000.0)*(abs(x)<0.01?1.0-x*0.5:(1.0-exp(-x))/x);
 vec3 seen=mix(1.0-exp(-col*1.25),hazeAt(rd,uUp,uSun,uSunCol,uHaze,day),1.0-exp(-thick/9000.0));gl_FragColor=vec4(1.0-(1.0-min(seen,1.0))*exp(-lamp*lit*mix(vS.z>1.5?0.15:0.04,1.5,night)*exp(-thick/14000.0)),1.0);if(ember>0.0)gl_FragColor.rgb+=vec3(1.0,0.36,0.07)*ember*1.5*(0.55+0.9*h2(floor(vec2(vS.x,vS.y)/1.3)))*exp(-thick/14000.0);}`;
// The picture of the land. aG: the point's column and row and 1 on the skirt; aH: height, height on the next coarser grid, water, river (landTile); aN: the slopes on both grids. Far from the eye a tile goes over into the coarser one, so nothing jumps when it is changed.
// The light under the roof and the mist there. uGrove: how much of this there is here, the height of the trees (m), how high the mist reaches (as uH counts), one through the way (m) after which it hides two thirds. uGrove2: where the eye is on the ground's pattern, whether it is under the roof, how bright the mist.
// How bright the mist is the way it is looked at (s: how near to the sun's), lit: how much of the sun is in it.
const GLSL_GROVE_AIR = `vec3 groveAir(float s,float lit,float day){return uSunCol*day*(vec3(0.120,0.165,0.155)+vec3(1.00,0.97,0.78)*lit*(0.26+0.95*s*s*s+0.75*pow(s,14.0)));}
`;
const GLSL_GROVE = GLSL_GROVE_AIR + `uniform vec4 uGrove;uniform vec4 uGrove2;
float gn(vec2 q,float n){vec2 i=floor(q),f=q-i;f=f*f*(3.0-2.0*f);return mix(mix(h2(mod(i,n)),h2(mod(i+vec2(1.0,0.0),n)),f.x),mix(h2(mod(i+vec2(0.0,1.0),n)),h2(mod(i+1.0,n)),f.x),f.y);}
vec2 roofAt(vec2 p,float hh){return p+vec2(dot(uSun,uA),dot(uSun,uB))/max(0.30,dot(uSun,uUp))*max(0.0,uGrove.y*0.62-hh);}
// How much of the sun comes down to a place p, hh m over the ground.
float groveEye(){return 1.0+1.5*uGrove2.z*uGrove.x*min(1.0,uGrove.w*165.0);}/* an eye under the roof is used to its light */
float dapple(vec2 p,float hh){vec2 q=roofAt(p,hh);return smoothstep(0.49,0.62,gn(q/8.0,${GROUND_FAR}.0/8.0)*0.58+gn(q/2.0+3.7,${GROUND_FAR}.0/2.0)*0.30+gn(q/64.0,${GROUND_FAR}.0/64.0)*0.24-0.06);}
vec3 groveMist(vec3 c,vec3 rd,float dist,float y,float day){float a=uGrove.z-uH,b=uGrove.z-y;if(uGrove.x<=0.0||(a<=0.0&&b<=0.0))return c;
 float d0=a<0.0?dist*a/(a-b):0.0,d1=b<0.0?dist*a/(a-b):dist,th=max(0.0,d1-d0),f=(1.0-exp(-th*uGrove.w))*mix(0.32,1.0,uGrove2.z)*uGrove.x,s=max(0.0,dot(rd,uSun)),lit=0.42;
#ifdef RAYS
 if(uGrove2.z>0.05){float j=0.25+0.5*h2(floor(gl_FragCoord.xy)),w=0.0,l=min(th,130.0),up=dot(rd,uUp),sum=0.0;vec2 g=vec2(dot(rd,uA),dot(rd,uB));
  for(int i=0;i<10;i++){float t=(float(i)+j)/10.0*l,k=exp(-t*uGrove.w);vec2 q=roofAt(uGrove2.xy+g*t,uH+up*t-uGrove.z+uGrove.y*0.62);sum+=k*smoothstep(0.46,0.78,gn(q/16.0+5.0,${GROUND_FAR}.0/16.0));w+=k;}lit=0.08+1.30*smoothstep(0.10,0.80,sum/max(w,0.001));}
#endif
 vec3 m=groveAir(s,lit,day)*uGrove2.w;return mix(c,min(m,1.0),f);}
`;
const VS_LAND = `attribute vec3 aG;attribute vec4 aH;attribute vec4 aN;attribute float aW;varying float vQ;uniform mat4 uVP;uniform vec3 uEye;uniform vec3 uUp;uniform vec3 uA;uniform vec3 uB;uniform float uH;uniform float uR;uniform vec4 uTile;uniform vec3 uMorph;
varying vec3 vN;varying vec3 vW;varying vec2 vG;varying vec3 vS;
void main(){vec2 o=aG.xy*uTile.z,g=o+uTile.xy;float l=length(g),k=clamp((length(vec2(l,uMorph.z))-uMorph.x)/uMorph.y,0.0,1.0),h=mix(aH.x,aH.y,k),y=max(h,aH.z);vec2 s=mix(aN.xy,aN.zw,k);
 vQ=aW;vG=o;vN=vec3(-s.x,1.0,-s.y);vS=vec3(y,aH.z-h,aH.w);vW=uA*g.x+uB*g.y+uUp*(y-aG.z*uTile.w-uH-l*l/(2.0*uR));gl_Position=uVP*vec4(uEye+vW,1.0);}`;
const FS_LAND = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 uUp;uniform vec3 uA;uniform vec3 uB;uniform vec3 uSun;uniform vec3 uSunCol;uniform vec3 uHaze;uniform vec3 uZen;uniform float uH;uniform float uPix;uniform float uFade;uniform float uMist;uniform vec2 uCorner;uniform vec3 uC[6];uniform vec4 uKind;uniform vec2 uKind2;uniform vec4 uTown[5];uniform vec2 uStreet;uniform vec4 uBurn[${RUIN.fields}];uniform sampler2D uShadow;uniform mat4 uSM[${GROUND_SHADOWS}];uniform vec4 uST[${GROUND_SHADOWS}];uniform vec2 uSK[${GROUND_SHADOWS}];uniform vec4 uTree;varying float vQ;varying vec3 vN;varying vec3 vW;varying vec2 vG;varying vec3 vS;
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
${GLSL_LOWSKY}
// Patches of one size, gone where they are smaller than a pixel: the value and its slopes.
vec3 vd(vec2 g,float cell,float foot){vec2 q=g/cell,i=floor(q),f=q-i,u=f*f*(3.0-2.0*f),e=6.0*f*(1.0-f);float n=${GROUND_FAR}.0/cell,a=h2(mod(i,n)+cell*0.13),b=h2(mod(i+vec2(1.0,0.0),n)+cell*0.13),c=h2(mod(i+vec2(0.0,1.0),n)+cell*0.13),d=h2(mod(i+1.0,n)+cell*0.13),k=a-b-c+d,s=1.0-smoothstep(cell*0.25,cell*0.9,foot);
 return vec3(0.5+s*(a+(b-a)*u.x+(c-a)*u.y+k*u.x*u.y-0.5),s*e*vec2(b-a+k*u.y,c-a+k*u.x)/cell);}
${GLSL_GROVE}float unpackD(vec4 v){return dot(v,(255.0/256.0)/vec4(16777216.0,65536.0,256.0,1.0));}
float shade(mat4 M,vec4 T,vec2 K,vec3 p){if(K.x<=0.0)return 1.0;vec3 s=(M*vec4(p,1.0)).xyz*0.5+0.5;if(s.x<0.0||s.x>1.0||s.y<0.0||s.y>1.0||s.z<0.0)return 1.0;
 float z=min(s.z,0.999)-K.y;vec2 t=(T.xy+s.xy*T.zw)/K.x-0.5,f=fract(t),b=(floor(t)+0.5)*K.x;float e=K.x;
 float a0=step(z,unpackD(texture2D(uShadow,b))),a1=step(z,unpackD(texture2D(uShadow,b+vec2(e,0.0)))),a2=step(z,unpackD(texture2D(uShadow,b+vec2(0.0,e)))),a3=step(z,unpackD(texture2D(uShadow,b+vec2(e,e))));
 return mix(mix(a0,a1,f.x),mix(a2,a3,f.x),f.y);}
vec3 skyAt(vec3 r,float day){return mix(hazeAt(r,uUp,uSun,uSunCol,uHaze,day),uZen*uSunCol*mix(0.03,1.0,day),pow(clamp(dot(r,uUp),0.0,1.0),0.5));}
void main(){
 float dist=length(vW),y=vS.x,go=uFade*(1.0-smoothstep(${(LAND.reach * .86).toFixed(1)},${LAND.reach.toFixed(1)},dist));if(go<0.999&&h2(floor(gl_FragCoord.xy))>=go)discard;
 float day=dayOf(uUp,uSun);vec3 rd=vW/dist,nm=normalize(vN);vec3 n0=uA*nm.x+uB*nm.z+uUp*nm.y;float foot=uPix*dist/max(0.10,abs(dot(n0,rd)));vec2 w=uCorner+vG;
 vec3 a=vd(w,4096.0,foot),b=vd(w,1024.0,foot),c=vd(w,256.0,foot),d=vd(w,64.0,foot),e=vd(w,16.0,foot),f=vd(w,4.0,foot),g1=vd(w,1.0,foot);float big=a.x*0.30+b.x*0.28+c.x*0.24+d.x*0.18,steep=1.0-nm.y;
 // uKind: snow from, wood, lava, ice; uKind2: is there a sea, beds in the rock
 float rock=smoothstep(0.09,0.26,steep+0.10*(d.x-0.5)+0.06*(c.x-0.5)),aa=0.04+foot/60.0;vec3 col=mix(uC[0],uC[1],smoothstep(0.34,0.66,big+0.00012*y));
 // The ground of the towns (uTown: their middles from the eye, radius, turn of a six-cornered one or -1): paving, avenues as the blocks have them, from afar their roofs; by night the lamps.
 float town=0.0,mid=0.0,girt=0.0;vec2 gp=vec2(dot(vW,uA),dot(vW,uB));for(int i=0;i<5;i++){vec4 T=uTown[i];vec2 q=gp-T.xy;float o=length(q);if(T.z>0.0&&o<T.z*1.2){if(T.w>=0.0){float cw=cos(T.w),sw=sin(T.w),p=abs(cw*q.x+sw*q.y),r=abs(cw*q.y-sw*q.x);o=max(p,p*0.5+r*0.8660254)/0.9;}
  town=max(town,1.0-smoothstep(T.z-140.0,T.z-20.0,o));mid=max(mid,1.0-o/T.z);float wl=34.0+foot;girt=max(girt,(1.0-smoothstep(wl*0.4,wl,abs(o-T.z+190.0)))*34.0/wl);girt=max(girt,(1.0-smoothstep(wl*0.4,wl,abs(o-T.z*0.45)))*26.0/wl);}}
 rock*=1.0-town;float roofs=0.0,ave=0.0,lampK=0.0;if(town>0.0){vec2 st=uStreet+gp,e1=abs(fract(st/1024.0)-0.5)*1024.0,ls=vec2(1024.0/11.0,102.4),lot=mod(floor(st/ls),vec2(1408.0,1280.0)),in1=abs(fract(st/ls)-0.5);float af=smoothstep(200.0,900.0,foot);ave=mix(max(smoothstep(464.0-foot,468.0+foot,e1.x),smoothstep(464.0-foot,468.0+foot,e1.y)),0.16,af);roofs=smoothstep(6800.0,8000.0,dist)*(1.0-ave);
  float tl=mix(h2(lot),0.5,smoothstep(40.0,140.0,foot)),gap=mix(smoothstep(0.40,0.47,max(in1.x,in1.y)),0.25,smoothstep(20.0,90.0,foot));vec3 pave=vec3(0.20,0.195,0.19)*(0.8+0.25*d.x+0.2*e.x)*(1.0-0.25*ave),top=mix(vec3(0.23,0.23,0.24),vec3(0.46,0.45,0.42),tl)*(1.0-0.55*gap);col=mix(col,mix(pave,top,roofs),town*0.94);
  float fl=smoothstep(8.0,40.0,foot),spot=mix(step(0.55,h2(mod(floor(st*54.0/1024.0),6912.0)))*(1.0-smoothstep(0.10,0.30,length(fract(st*54.0/1024.0)-0.5))),0.075,fl);lampK=town*(spot*(1.1+1.6*mid)+ave*0.45+girt*1.3+roofs*(0.14+0.5*mid)*mix(0.5+tl,1.0,af));}
 // The fields that great shots cleared (as FS_GROUND has them).
 vec2 burn=vec2(0.0);for(int i=0;i<${RUIN.fields};i++){vec4 b=uBurn[i];if(b.z<=0.0)continue;float k=length(gp-b.xy)/b.z,q=1.0-smoothstep(0.97,1.03,k+0.10*(d.x-0.5));burn=max(burn,vec2(q,q*b.w*pow(max(0.0,1.0-k),0.7)*smoothstep(0.45,0.75,d.x*0.6+e.x*0.4)));}
 lampK*=1.0-burn.x;col=mix(col,vec3(0.075,0.068,0.062)*(0.6+0.8*c.x),burn.x*0.92);
 vec3 stone=uC[2]*(0.72+0.34*c.x+0.24*e.x);if(uKind2.y>0.0){float z=y/17.0+1.4*b.x+0.6*d.x;stone=mix(stone,uC[3]*(0.7+0.4*h2(vec2(floor(z),3.0))),0.35+0.45*smoothstep(0.35,0.65,h2(vec2(floor(z),9.0))));}
 col=mix(col,stone,rock);float snow=smoothstep(uKind.x-180.0,uKind.x+260.0,y+500.0*(c.x*0.5+big-0.75))*(1.0-smoothstep(0.24,0.46,steep))*(1.0-0.8*town);col=mix(col,uC[3],snow);
 float bank=1.0-smoothstep(1.25,1.9,abs(vS.z)+0.5*(d.x-0.5));if(uKind2.x>0.5)bank=max(bank,1.0-smoothstep(5.0,11.0,y+6.0*(d.x-0.5)));bank*=(1.0-rock)*(1.0-town);col=mix(col,uC[4],bank*(1.0-0.75*snow));
 // On a planet's map the woods have edges (vQ), a dark floor, and from afar the colour of their crowns (uTree; its w: 1 there, else 0).
 float wood=mix(uKind.y,smoothstep(0.35,0.65,vQ),uTree.w)*(1.0-rock)*(1.0-bank)*(1.0-town);if(uTree.w>0.5)col=mix(col,uTree.rgb*mix(0.62,0.95,smoothstep(3000.0,9000.0,uH)),wood*0.9*(1.0-0.92*uGrove.x*(1.0-smoothstep(500.0,1600.0,dist))));col*=mix(0.76+0.20*e.x+0.14*f.x+0.14*g1.x,0.34+0.75*e.x+0.55*f.x,wood);
 // The floor of a grove: litter, needles and moss; stones along a brook, wet ones in it.
 float roof=0.0,stones=0.0;if(uGrove.x>0.0){roof=smoothstep(0.30,0.62,vQ)*uGrove.x;float k=(1.0-smoothstep(120.0,900.0,dist))*mix(0.35,1.0,uGrove2.z)*uGrove.x*(1.0-rock)*(1.0-town),near=1.0-smoothstep(0.06,0.30,foot),fine=mix(0.5,gn(w/0.25,1048576.0),near);vec3 litter=mix(vec3(0.095,0.052,0.028),vec3(0.190,0.110,0.055),fine*0.7+g1.x*0.3),moss=mix(vec3(0.030,0.052,0.016),vec3(0.085,0.115,0.032),fine);litter*=mix(1.0,0.55+0.9*gn(w/vec2(0.09,0.05)+3.0*f.x,1048576.0),near*(1.0-smoothstep(0.01,0.05,foot)));moss*=mix(1.0,0.45+1.1*gn(w/0.07,1048576.0),near*(1.0-smoothstep(0.01,0.06,foot)));
  col=mix(col,mix(litter,moss,smoothstep(0.50,0.68,e.x*0.40+f.x*0.30+g1.x*0.12+d.x*0.18+0.08*(1.0-steep*6.0)))*(0.65+0.5*f.x),k*smoothstep(0.15,0.55,vQ+0.25*(e.x-0.5)));
  stones=k*(1.0-smoothstep(1.30,1.95,abs(vS.z)+1.1*(f.x-0.5)+0.5*(g1.x-0.5)));if(stones>0.0){vec2 q=w/0.24+1.1*vec2(f.x,g1.x),i=floor(q);float m=9.0,id=0.0,big=h2(mod(floor(w/1.6),8192.0));for(int b1=-1;b1<=1;b1++)for(int a1=-1;a1<=1;a1++){vec2 o=i+vec2(float(a1),float(b1));float r=h2(o+0.7);vec2 t=o+0.2+0.6*vec2(r,h2(o+5.1))-q;float z=dot(t,t)*(1.0+r);if(z<m){m=z;id=r;}}col=mix(col,mix(vec3(0.115,0.100,0.082),vec3(0.310,0.285,0.240),id*id)*mix(0.85,1.15-0.85*m,near)*(0.72+0.5*g1.x+0.25*big),stones*0.94);roof=max(roof,0.88*uGrove.x*stones);}}
 float wet=max(smoothstep(0.0,0.35+foot*0.02,vS.y),1.0-smoothstep(1.0-aa,1.0+aa,abs(vS.z)));
 vec2 rough=(d.yz*64.0*0.10+e.yz*16.0*0.16+f.yz*4.0*0.16+g1.yz*0.10)*mix(0.35,1.5,max(rock,wood))*(1.0-0.6*snow);vec3 nb=normalize(vec3(nm.xz/max(0.05,nm.y)-rough,1.0)).xzy;
 vec2 rip=(e.yz*16.0*0.035+f.yz*4.0*0.05+(g1.yz*0.05+vd(w,0.25,foot).yz*0.010)*stones)*(1.0-uKind.w);nb=normalize(mix(nb,vec3(-rip.x,1.0,-rip.y),wet));vec3 N=uA*nb.x+uB*nb.z+uUp*nb.y;
 float shoal=abs(vS.z)<1.0?0.5*smoothstep(0.55,1.0,abs(vS.z)):exp(-max(0.0,vS.y)*0.4);vec3 sea=uC[5]*(0.8+0.4*b.x)+uC[4]*0.35*shoal;if(uKind.w>0.5)sea=mix(uC[5],uC[3],0.35*smoothstep(0.4,0.6,c.x*0.6+e.x*0.4))*(0.8+0.3*d.x);col=mix(col,sea,wet);
 float sh=1.0;for(int i=0;i<${GROUND_SHADOWS};i++)sh*=shade(uSM[i],uST[i],uSK[i],vW);
 if(roof>0.01)sh*=mix(1.0,dapple(w,0.0),roof*(1.0-smoothstep(900.0,2500.0,dist)));if(stones>0.0&&wet>0.0)col=mix(col,vec3(0.085,0.072,0.046)*(0.4+0.9*g1.x),wet*0.70);
 float sun=sh*max(0.0,dot(N,uSun))*smoothstep(-0.02,0.06,dot(uUp,uSun));col*=vec3(0.22,0.26,0.33)*uSunCol*mix(0.06,1.0,day)*(0.95+0.45*dot(N,uUp))*mix(1.0,0.80,roof)+uSunCol*vec3(1.72,1.62,1.46)*sun;col*=groveEye();
 if(uKind.z>0.0){float crust=smoothstep(0.38,0.62,c.x*0.25+d.x*0.35+e.x*0.25+f.x*0.15),hot=wet*mix(1.35,0.16,crust);col=mix(col,vec3(0.02),wet*0.8)+vec3(1.7,0.46,0.07)*(hot+0.10*(1.0-wet)*exp(-max(0.0,abs(vS.z)-1.0)/3.0)*(1.0-0.6*day));}
 vec3 seen=1.0-exp(-col*1.25);if(uKind.z<=0.0&&wet>0.0){vec3 r=reflect(rd,N);r+=uUp*max(0.0,0.02-dot(r,uUp));float k=0.02+0.98*pow(1.0-clamp(-dot(rd,N),0.0,1.0),5.0),g=pow(max(0.0,dot(normalize(r),uSun)),mix(500.0,60.0,smoothstep(1.0,40.0,foot)));seen=mix(seen,mix(skyAt(normalize(r),day),mix(groveAir(max(0.0,dot(normalize(r),uSun)),0.45,day),vec3(0.050,0.080,0.045)*day,smoothstep(0.06,0.42,dot(normalize(r),uUp))),roof*0.88),wet*k*(1.0-0.6*uKind.w))+sh*uSunCol*vec3(1.0,0.9,0.72)*g*wet*0.8*smoothstep(-0.02,0.06,dot(uUp,uSun));}
 if(lampK>0.0)seen=1.0-(1.0-min(seen,1.0))*exp(-vec3(1.0,0.70,0.36)*lampK*(1.0-day)*(1.0-wet));
 if(burn.y>0.0)seen=1.0-(1.0-min(seen,1.0))*exp(-vec3(1.0,0.40,0.09)*burn.y*1.6);
 seen=groveMist(seen,rd,dist,y,day);float x=(uH-y)/8000.0,thick=dist*exp(-max(0.0,y)/8000.0)*(abs(x)<0.01?1.0-x*0.5:(1.0-exp(-x))/x);gl_FragColor=vec4(mix(min(seen,1.0),hazeAt(rd,uUp,uSun,uSunCol,uHaze,day),1.0-exp(-thick/uMist)),1.0);}`;
// ---------- The woods of a planet's map (2026-12-28, user「森林もバイオームを作って」) ----------
// Near the eye, and all over the field of a battle, trees one by one (drawTrees); beyond, to the horizon, the roof of their crowns: the land's own tiles once more, lifted by the height of the trees where there are woods.
const WOODS = Object.freeze({chunk: 512, row: 24/* trees along a chunk */, near: 430/* m: trees one by one round the eye */, fade: [250, 400], top: 9000/* m: from higher up the ground's own picture is enough */, far: 700/* m: beyond, the simple tree */, keep: 90});
const VS_CANOPY = `attribute vec3 aG;attribute vec4 aH;attribute vec4 aN;attribute float aW;uniform mat4 uVP;uniform vec3 uEye;uniform vec3 uUp;uniform vec3 uA;uniform vec3 uB;uniform float uH;uniform float uR;uniform vec4 uTile;uniform vec3 uMorph;uniform float uTall;
varying vec3 vN;varying vec3 vW;varying vec2 vG;varying vec2 vS;
void main(){vec2 o=aG.xy*uTile.z,g=o+uTile.xy;float l=length(g),k=clamp((length(vec2(l,uMorph.z))-uMorph.x)/uMorph.y,0.0,1.0),h=mix(aH.x,aH.y,k),y=max(h,aH.z)+uTall*smoothstep(0.30,0.75,aW)-1.0;vec2 s=mix(aN.xy,aN.zw,k);
 vG=o;vN=vec3(-s.x,1.0,-s.y);vS=vec2(y,aW);vW=uA*g.x+uB*g.y+uUp*(y-aG.z*uTile.w-uH-l*l/(2.0*uR));gl_Position=uVP*vec4(uEye+vW,1.0);}`;
const FS_CANOPY = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 uUp;uniform vec3 uA;uniform vec3 uB;uniform vec3 uSun;uniform vec3 uSunCol;uniform vec3 uHaze;uniform float uH;uniform float uPix;uniform float uMist;uniform vec2 uCorner;uniform vec4 uTree;uniform vec4 uBox;uniform vec3 uNear;uniform vec4 uBurn[${RUIN.fields}];varying vec3 vN;varying vec3 vW;varying vec2 vG;varying vec2 vS;
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
${GLSL_LOWSKY}
${GLSL_GROVE}float vn(vec2 q,float n){vec2 i=floor(q),f=q-i;f=f*f*(3.0-2.0*f);return mix(mix(h2(mod(i,n)),h2(mod(i+vec2(1.0,0.0),n)),f.x),mix(h2(mod(i+vec2(0.0,1.0),n)),h2(mod(i+1.0,n)),f.x),f.y);}
void main(){vec2 gp=vec2(dot(vW,uA),dot(vW,uB));if(gp.x>uBox.x&&gp.x<uBox.z&&gp.y>uBox.y&&gp.y<uBox.w)discard;float dist=length(vW),grain=h2(floor(gl_FragCoord.xy));if(smoothstep(uNear.x,uNear.y,dist)<=grain)discard;
 for(int i=0;i<${RUIN.fields};i++){vec4 b=uBurn[i];if(b.z>0.0&&length(gp-b.xy)<b.z)discard;}
 vec3 rd=vW/dist,nm=normalize(vN),n0=uA*nm.x+uB*nm.z+uUp*nm.y;float c=uNear.z,foot=uPix*dist/max(0.12,abs(dot(n0,rd))),k=smoothstep(c*0.30,c*1.2,foot);vec2 w=uCorner+vG,q=w/c,i=floor(q),f=q-i,to=vec2(0.0);float n=${GROUND_FAR}.0/c,best=0.32,id=0.5;
 if(k<1.0){best=9.0;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(float(x),float(y)),m=mod(i+o,n);float a=h2(m+0.31),b=h2(m+7.7);vec2 p=o+0.15+0.7*vec2(a,b)-f;float d=dot(p,p);if(d<best){best=d;to=p;id=a;}}}
 if(vS.y+0.22*(id-0.5)*(1.0-k)<mix(0.42,0.05,smoothstep(350.0,900.0,dist)))discard;
 float big=vn(w/64.0,${GROUND_FAR}.0/64.0)*0.5+vn(w/512.0,${GROUND_FAR}.0/512.0)*0.5;vec3 col=uTree.rgb*(0.74+0.5*big)*mix(0.72+0.62*id,1.0,k)*mix(1.28-1.25*best,0.90,k);
 vec2 t=-to*1.5*(1.0-k)*step(best,8.0);vec3 nb=normalize(vec3(nm.xz/max(0.05,nm.y)+t,1.0)).xzy,N=uA*nb.x+uB*nb.z+uUp*nb.y;float day=dayOf(uUp,uSun),sun=max(0.0,dot(N,uSun))*smoothstep(-0.02,0.06,dot(uUp,uSun));
 col*=vec3(0.22,0.26,0.33)*uSunCol*mix(0.06,1.0,day)*(0.95+0.45*dot(N,uUp))+uSunCol*vec3(1.72,1.62,1.46)*sun;vec3 seen=1.0-exp(-col*1.25);
 float y=vS.x;seen=groveMist(seen,rd,dist,y,day);float x=(uH-y)/8000.0,thick=dist*exp(-max(0.0,y)/8000.0)*(abs(x)<0.01?1.0-x*0.5:(1.0-exp(-x))/x);gl_FragColor=vec4(mix(min(seen,1.0),hazeAt(rd,uUp,uSun,uSunCol,uHaze,day),1.0-exp(-thick/uMist)),1.0);}`;
// One tree of a chunk. aV: the place (height 0 … 1, width as a share of it) and 1 for what is wood; aI: where it stands from the chunk's corner, how high the ground is, how high the tree; aJ: its turn, its shade.
const VS_TREE = `attribute vec4 aV;attribute vec3 aM;attribute vec4 aI;attribute vec2 aJ;uniform mat4 uVP;uniform vec3 uEye;uniform vec3 uUp;uniform vec3 uA;uniform vec3 uB;uniform float uH;uniform float uR;uniform vec2 uAt;uniform float uWide;uniform vec3 uSun;varying vec4 vT;varying vec3 vW;varying float vY;varying float vL;
void main(){float c=cos(aJ.x),s=sin(aJ.x);vec2 r=vec2(c*aV.x-s*aV.z,s*aV.x+c*aV.z)*aI.w*uWide,m=vec2(c*aM.x-s*aM.z,s*aM.x+c*aM.z),g=uAt+aI.xy+r;float y=aI.z+aV.y*aI.w,l=length(g);vW=uA*g.x+uB*g.y+uUp*(y-uH-l*l/(2.0*uR));vec3 N=uA*m.x+uB*m.y+uUp*aM.y;
 vT=vec4(aJ.y*(0.55+0.55*aV.y),aV.w,dot(N,uUp),0.0);vL=max(0.0,dot(N,uSun))*smoothstep(-0.02,0.06,dot(uUp,uSun));vY=y;gl_Position=uVP*vec4(uEye+vW,1.0);}`;
const FS_TREE = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 uUp;uniform vec3 uSun;uniform vec3 uSunCol;uniform vec3 uHaze;uniform float uH;uniform float uMist;uniform vec3 uC;varying vec4 vT;varying vec3 vW;varying float vY;varying float vL;
${GLSL_LOWSKY}
void main(){float dist=length(vW),day=dayOf(uUp,uSun);vec3 rd=vW/dist,col=mix(uC,vec3(0.16,0.12,0.09),vT.y)*vT.x*1.25;col*=vec3(0.22,0.26,0.33)*uSunCol*mix(0.06,1.0,day)*(0.95+0.45*vT.z)+uSunCol*vec3(1.72,1.62,1.46)*vL;vec3 seen=1.0-exp(-col*1.25);
 float x=(uH-vY)/8000.0,thick=dist*exp(-max(0.0,vY)/8000.0)*(abs(x)<0.01?1.0-x*0.5:(1.0-exp(-x))/x);gl_FragColor=vec4(mix(min(seen,1.0),hazeAt(rd,uUp,uSun,uSunCol,uHaze,day),1.0-exp(-thick/uMist)),1.0);}`;
// The shapes: rings [radius, height] of n sides from below, in shares of the tree's height; bark: how many of the first bands are its trunk. simple: the one for far off.
const TREES = {cone: {near: [[7, 0, [[.022, 0], [.018, .2]], 1], [7, 0, [[.20, .13], [.055, .52]], 0], [7, .4, [[.155, .40], [.035, .76]], 0], [7, .2, [[.105, .64], [0, 1]], 0]], simple: [[5, 0, [[.17, .10], [0, 1]], 0]]},
  ball: {near: [[6, 0, [[.03, 0], [.024, .36]], 1], [7, 0, [[0, .26], [.29, .46], [.26, .74], [0, 1]], 0]], simple: [[5, 0, [[0, .16], [.29, .55], [0, 1]], 0]]},
  cap: {near: [[6, 0, [[.07, 0], [.045, .60]], 1], [8, 0, [[.05, .60], [.36, .58], [.27, .82], [0, 1]], 0]], simple: [[4, 0, [[.05, 0], [.04, .6]], 1], [6, 0, [[.05, .56], [.35, .60], [0, 1]], 0]]}};
function treeMesh(parts) {
  const V = []; for (const [n, twist, rings, bark] of parts) for (let k = 0; k + 1 < rings.length; k++) { const [a, y0] = rings[k], [b, y1] = rings[k + 1], up = (a - b) / Math.max(1e-6, y1 - y0), l = Math.hypot(1, up), P = (r, y, i) => { const t = (i + twist) * 2 * Math.PI / n; return [r * Math.cos(t), y, r * Math.sin(t), bark, Math.cos(t) / l, up / l, Math.sin(t) / l]; };
    for (let i = 0; i < n; i++) { const A = P(a, y0, i), B = P(a, y0, i + 1), C = P(b, y1, i + 1), D = P(b, y1, i); if (a > 0) V.push(...A, ...B, ...C); if (b > 0) V.push(...A, ...C, ...D); } } return new Float32Array(V);
}
// ---------- Groves (2026-12-28, user「森の地形について」, with a picture of a wood of giant trees; docs/planet-biomes-2026-12-28.md) ----------
// Woods one walks through: trunks with bark and moss, boughs with sprays of needles, slender trees between, ferns, bushes, fallen trunks and mossy stones on the floor, dark under the roof but for where the sun comes through, and mist in which its beams stand.
// Three kinds of thing are drawn: every tree of the field (the chunks of drawTrees, simple from `far` m on), those within `close` m of the eye once more in full (gathered anew every few metres), and what stands on the floor within `floor` m.
// stand: m of the grid the trees may stand on is WOODS.chunk / WOODS.row; keep: how many of them do, in the open and in a dense stand; gap: m between the trunks there, where they are too thick to be pushed over; sight: m one sees through; trunk: its radius as a share of the height.
const GROVES = Object.freeze({giant: {trunk: .041, keep: [.36, .92], gap: [26, 11], sight: [170, 75], fill: 1.5, fillTall: .42, fern: 1, log: 1, close: 125, far: 330}, pine: {trunk: .0125, keep: [.88, 1], fill: 2.6, fillTall: .92, fern: .45, log: .4, close: 80, far: 260}, broad: {trunk: .020, keep: [.80, .95], fill: .8, fillTall: .55, fern: .55, log: .35, close: 80, far: 260}});
const GROVE = Object.freeze({cell: 16, floor: 78, thin: 170/* m: the slender trees between */, step: 5, reach: 640/* m: under the roof the mist hides what is farther */, ms: 5});
// Where the trees stand closer: 0 open … 1 a dense stand, in patches of some 100 m.
const standAt = (S, u, v) => landStep(.10, .22, landNoise(u / 210, v / 210, 431) + .35 * landNoise(u / 90, v / 90, 432));
// What a battle has to know of the wood at a place: {gap, sight, tall} (m), or null where none of this kind grows.
function groveAt(S, u, v) { const g = landWith(S, () => { const q = World.feel(S.W, landDir(S, u, v)); World.near(S.W, q); return groveZone(S, q); }), K = g && GROVES[g.tree[2]]; if (!K?.gap) return null; const d = standAt(S, u, v) > .5 ? 1 : 0; return {gap: K.gap[d], sight: K.sight[d], tall: g.tree[1] * S.W.tall}; }
function groveZone(S, q) { let zone = null, most = 0; S.W.zones.forEach((z, k) => { const w = q.w[k] * (z.tree ? z.wood : 0); if (w > most) { most = w; zone = z; } }); return zone; }
// aV: the place in shares of the size, and the kind: 0 bark, 1 a spray of needles, 2 a frond, 3 leaves, 4 stone; aM: the way it faces; aU: along and across it. aI: where it stands, the ground there, its size; aJ: its turn, its shade, how deep in the wood, its chance.
const VS_GROVE = `attribute vec4 aV;attribute vec3 aM;attribute vec2 aU;attribute vec4 aI;attribute vec4 aJ;uniform mat4 uVP;uniform vec3 uEye;uniform vec3 uUp;uniform vec3 uA;uniform vec3 uB;uniform float uH;uniform float uR;uniform vec2 uAt;uniform vec2 uCorner;uniform vec3 uBand;uniform vec2 uSize;
varying vec4 vT;varying vec3 vW;varying vec3 vN;varying vec4 vU;varying vec3 vP;
void main(){float c=cos(aJ.x),s=sin(aJ.x);vec2 r=vec2(c*aV.x-s*aV.z,s*aV.x+c*aV.z)*aI.w*uSize.x,m=vec2(c*aM.x-s*aM.z,s*aM.x+c*aM.z),o=uAt+aI.xy;float e=length(vec3(o,uBand.z)),k=1.0;if(e<uBand.x||e>=uBand.y){gl_Position=vec4(2.0,2.0,2.0,1.0);return;}
 if(uSize.y>0.0)k=(1.0-smoothstep(uBand.y*0.72,uBand.y,e))*(uSize.y>1.5?1.0:smoothstep(1.0,4.5,e))/* nothing small right before the eye */;r*=k;vec2 g=o+r;float hh=aV.y*aI.w*k,y=aI.z+hh,l=length(g);vW=uA*g.x+uB*g.y+uUp*(y-uH-l*l/(2.0*uR));vN=uA*m.x+uB*m.y+uUp*aM.y;
 vT=vec4(aJ.y,aV.w,aJ.z,hh);vU=vec4(aU,aJ.w,aI.w);vP=vec3(uCorner+aI.xy+r,y);gl_Position=uVP*vec4(uEye+vW,1.0);}`;
const FS_GROVE = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 uUp;uniform vec3 uA;uniform vec3 uB;uniform vec3 uSun;uniform vec3 uSunCol;uniform vec3 uHaze;uniform float uH;uniform float uMist;uniform float uPix;uniform vec3 uC;uniform vec3 uBark;uniform vec4 uCut;varying vec4 vT;varying vec3 vW;varying vec3 vN;varying vec4 vU;varying vec3 vP;
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
${GLSL_LOWSKY}${GLSL_GROVE}
void main(){float dist=length(vW),kind=vT.y,hh=vT.w,px=uPix*dist;vec3 rd=vW/dist;
 if(dist<4.0&&smoothstep(1.4,4.0,dist)<=h2(floor(gl_FragCoord.xy)))discard;
 // What stands between the eye and the place it looks at is left out, but for the foot of a trunk.
 if(uCut.w>0.0&&(kind>0.5||hh>5.0)){float t=dot(vW,uCut.xyz)/dot(uCut.xyz,uCut.xyz);if(t<1.0&&smoothstep(0.80,1.15,length(vW-uCut.xyz*t)/(uCut.w*max(t,0.10)))<=h2(floor(gl_FragCoord.xy)))discard;}
 float day=dayOf(uUp,uSun),se=vU.z*61.0;vec3 N=normalize(vN),col;float thru=0.0,wrap=0.0;
 if(kind<0.5){float y=vU.y*vU.w,near=1.0-smoothstep(0.05,0.35,px);vec2 q=vec2(vU.x*28.0,y*0.22+se);float a=gn(q,28.0),b=gn(vec2(vU.x*28.0+0.35,q.y),28.0),c=gn(vec2(vU.x*76.0,y*1.1+se),76.0),k=mix(0.5,a*0.62+c*0.38,near),w=gn(vec2(vU.x*7.0,y*0.10+se*1.3),7.0);
  col=mix(uBark*0.30,uBark*1.45,smoothstep(0.24,0.74,k))*mix(vec3(0.82,0.86,0.90),vec3(1.12,1.0,0.90),w);vec3 T=normalize(cross(uUp,N));N=normalize(N+T*(a-b)*3.0*near+uUp*(c-0.5)*0.25*near);
  float moss=smoothstep(0.62,0.95,w*0.55+k*0.25+0.55*exp(-max(0.0,hh)/(vU.w*0.055))+0.25*N.y);col=mix(col,vec3(0.060,0.105,0.028)*(0.6+0.9*c),moss*0.85);col*=0.55+0.45*smoothstep(0.0,1.6,hh);}
 else if(kind<1.5){vec2 p=vec2(vU.x,vU.y*2.0-1.0);float e=max(abs(p.x),abs(p.y)),z=vU.w/60.0*(kind>1.1?1.9:1.0),far=smoothstep(0.10,0.50,px),n=gn(p*vec2(2.4,2.1)*z+se,256.0)*0.36+mix(gn(p*vec2(8.0,6.6)*z+se*2.0,256.0),0.5,far*0.5)*0.36+mix(gn(p*vec2(25.0,19.0)*z+se,1024.0),0.5,far)*0.28;n-=0.26*smoothstep(0.30,0.80,abs(fract(p.y*17.0*z+abs(p.x)*8.0*z+n*2.0)-0.5)*2.0)*(1.0-smoothstep(0.006,0.030,px));if(n<0.40+0.30*e*e*e-0.09*(1.0-smoothstep(0.006,0.030,px)))discard;
  col=uC*(0.75+1.9*smoothstep(0.38,0.80,n))*mix(vec3(1.0),vec3(1.30,1.02,0.70),h2(vec2(se,3.0))*0.7);thru=0.55;wrap=0.45;}
 else if(kind<2.5){float x=abs(vU.x),t=vU.y,s=fract(t*17.0-x*1.7),f=1.0-smoothstep(0.010,0.045,px);if(x>0.10&&s>mix(1.1,0.70-0.25*x,f))discard;col=mix(vec3(0.075,0.170,0.030),vec3(0.150,0.250,0.045),h2(vec2(se,1.0)))*(0.65+0.55*t)*(1.0-0.35*step(x,0.07)*f);thru=1.25;wrap=0.40;if(h2(vec2(se,9.0))>0.975)col=vec3(0.13,0.062,0.026);}
 else if(kind<3.5){vec2 p=vec2(vU.x,vU.y*2.0-1.0)*4.0+se,i=floor(p),f=p-i-0.5;float a=h2(i)*6.28;f=vec2(cos(a)*f.x-sin(a)*f.y,sin(a)*f.x+cos(a)*f.y);if(h2(i+3.1)>0.80-0.35*length(vec2(vU.x,vU.y*2.0-1.0))||abs(f.x)*1.7+f.y*f.y*2.4>0.55)discard;col=mix(vec3(0.090,0.170,0.035),vec3(0.180,0.240,0.050),h2(i+0.7));thru=1.3;wrap=0.40;}
 else{float a=gn(vP.xy*1.3+se,1024.0),b=gn(vP.xy*5.0+hh*3.0,4096.0);col=vec3(0.215,0.195,0.165)*(0.55+0.55*a+0.35*b);col=mix(col,vec3(0.060,0.110,0.028)*(0.6+0.8*b),smoothstep(0.30,0.75,dot(N,uUp)*0.7+a*0.5-0.1));N=normalize(N+(uA*(a-0.5)+uB*(b-0.5))*0.7);}
 col*=vT.x;float roof=vT.z*uGrove.x*(1.0-smoothstep(0.42,0.80,hh/uGrove.y)),lit=roof>0.01?mix(1.0,dapple(vP.xy,hh),roof):1.0,high=smoothstep(-0.02,0.06,dot(uUp,uSun)),d=dot(N,uSun);d=wrap>0.0?wrap+(1.0-wrap)*abs(d):max(0.0,d);
 col*=vec3(0.22,0.26,0.33)*uSunCol*mix(0.06,1.0,day)*(0.95+0.45*dot(N,uUp))*mix(1.0,0.80,roof)+uSunCol*vec3(1.72,1.62,1.46)*high*lit*(d+thru*pow(max(0.0,dot(rd,uSun)),2.5)*vec3(1.1,1.2,0.5));vec3 seen=1.0-exp(-col*1.25*groveEye());
 seen=groveMist(seen,rd,dist,vP.z,day);float x=(uH-vP.z)/8000.0,thick=dist*exp(-max(0.0,vP.z)/8000.0)*(abs(x)<0.01?1.0-x*0.5:(1.0-exp(-x))/x);gl_FragColor=vec4(mix(min(seen,1.0),hazeAt(rd,uUp,uSun,uSunCol,uHaze,day),1.0-exp(-thick/uMist)),1.0);}`;
// The shapes, made once: nine numbers a corner (aV, aM, aU). level: 2 in full, 1 simpler, 0 from afar.
const groveMeshes = {
  // A round trunk through rings [height, radius]; swell: how much its foot is parted into roots.
  trunk(V, n, rings, swell = 0) { const P = (k, i) => { const [y, r] = rings[k], t = i / n * 2 * Math.PI, w = swell * Math.max(0, 1 - y / .05) ** 2, q = r * (1 + w * (.30 * Math.cos(5 * t + .7) + .16 * Math.cos(9 * t))); return [q * Math.cos(t), y, q * Math.sin(t), 0, Math.cos(t), k + 1 < rings.length ? Math.min(.8, (r - rings[k + 1][1]) / (rings[k + 1][0] - y)) * .5 : 0, Math.sin(t), i / n, y]; };
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) { const A = P(k, i), B = P(k, i + 1), D = P(k + 1, i + 1), E = P(k + 1, i); V.push(...A, ...B, ...D, ...A, ...D, ...E); } },
  // A card: its middle, half its width and half its length as vectors; it takes its light partly as what bulges upward and outward.
  card(V, c, a, b, kind) { let n = C.norm(C.cross(b, a)); if (n[1] < 0) n = C.mul(n, -1); n = C.norm(C.add(n, [c[0] * 2, .5, c[2] * 2])); const P = (s, t) => [c[0] + a[0] * s + b[0] * t, c[1] + a[1] * s + b[1] * t, c[2] + a[2] * s + b[2] * t, kind, ...n, s, (t + 1) / 2]; const A = P(-1, -1), B = P(1, -1), D = P(1, 1), E = P(-1, 1); V.push(...A, ...B, ...D, ...A, ...D, ...E); },
  // A thin bough from p to q.
  bough(V, p, q, r) { const d = C.norm(C.sub(q, p)), s = C.norm(C.cross(d, [0, 1, 0])), t = C.cross(s, d); for (let i = 0; i < 3; i++) { const f = j => { const a = j * 2 * Math.PI / 3, n = C.add(C.mul(s, Math.cos(a)), C.mul(t, Math.sin(a))); return n; }, a = f(i), b = f(i + 1), P = (at, n, k, u) => [at[0] + n[0] * k, at[1] + n[1] * k, at[2] + n[2] * k, 0, ...n, u * .06, 0]; V.push(...P(p, a, r, i), ...P(p, b, r, i + 1), ...P(q, b, r * .25, i + 1), ...P(p, a, r, i), ...P(q, b, r * .25, i + 1), ...P(q, a, r * .25, i)); } },
  make(name, detail) {
    // detail 3: the one from afar for a phone, with half as many sprays, each larger.
    const lite = detail === 3, level = lite ? 0 : detail, V = [], R = (i, k) => cityRand(i, k, 451), M = groveMeshes, out = (t, y = 0) => [Math.cos(t), y, Math.sin(t)];
    if (name === 'giant') {
      const r = GROVES.giant.trunk; M.trunk(V, [5, 9, 20][level], level === 2 ? [[-.03, r * 2.1], [0, r * 1.75], [.010, r * 1.45], [.028, r * 1.20], [.07, r * 1.04], [.22, r * .92], [.48, r * .72], [.76, r * .42], [1, .002]] : level ? [[-.03, r * 1.8], [.02, r * 1.28], [.09, r], [.45, r * .74], [1, .002]] : [[-.03, r * 1.5], [.5, r * .7], [1, .002]], level === 2 ? 1 : 0);
      const n = lite ? 9 : [18, 34, 38][level]; for (let i = 0; i < n; i++) { const f = (i + .5) / n, y = .34 + .63 * Math.pow(f, .9), t = i * 2.399963 + R(i, 1) * .7, l = (.175 * Math.pow(1 - (y - .34) / .70, .75) + .025) * (.8 + .45 * R(i, 2)), drop = -.10 - .35 * R(i, 3), d = out(t, drop), root = [d[0] * r * .4, y, d[2] * r * .4], tip = C.add(root, C.mul(d, l)), side = out(t + 1.5708, (R(i, 4) - .5) * .7);
        if (level === 2) { M.bough(V, root, tip, .0052 * (1.2 - f)); for (const [k, w] of [[.42, .050], [.72, .062], [1.0, .050]]) M.card(V, C.add(root, C.mul(d, l * k)), C.mul(side, w * (.8 + .5 * R(i, 5 + k * 9))), C.mul(out(t + (R(i, 6 + k * 9) - .5) * .9, drop - .2 + .5 * R(i, 7 + k * 7)), w * 1.05), 1); }
        else M.card(V, C.add(root, C.mul(d, l * (level ? .60 : .5))), C.mul(C.norm(C.add(side, [0, (R(i, 8) - .5) * 1.1, 0])), level ? .072 : lite ? .145 : .105), C.mul(d, level ? l * .66 : l * .85), 1); }
      if (level === 2) for (let i = 0; i < 9; i++) { const y = .10 + .24 * R(i, 21), t = i * 2.4 + R(i, 22), l = .03 + .055 * R(i, 23), d = out(t, -.25 + .3 * R(i, 24)), root = [d[0] * r * .8, y, d[2] * r * .8], tip = C.add(root, C.mul(d, l)); M.bough(V, root, tip, .0022); if (R(i, 25) > .45) M.card(V, tip, C.mul(out(t + 1.57, .3), .028), C.mul(d, .032), 1); }
    } else if (name === 'pine' || name === 'thin') {
      const thin = name === 'thin', r = thin ? .0115 : GROVES.pine.trunk, y0 = thin ? .22 : .20; M.trunk(V, [3, 5, 9][level], level ? [[-.03, r * 1.5], [.03, r * 1.08], [.45, r * .75], [1, .001]] : [[-.03, r * 1.3], [1, .001]]);
      const n = lite ? 5 : [9, 20, thin ? 26 : 46][level]; for (let i = 0; i < n; i++) { const f = (i + .5) / n, y = y0 + (.98 - y0) * f, t = i * 2.399963 + R(i, 31) * .8, l = ((thin ? .150 : level === 2 ? .245 : .290) * Math.pow(1 - f, .8) + .022) * (.75 + .5 * R(i, 32)), d = out(t, -.28 + .3 * f), root = [0, y, 0]; if (level === 2) M.bough(V, root, C.add(root, C.mul(d, l * .9)), .0022); M.card(V, C.add(root, C.mul(d, l * .62)), C.mul(out(t + 1.5708, (R(i, 33) - .5) * .8), l * (level === 2 ? .48 : level ? .66 : lite ? 1.35 : 1.0)), C.mul(d, l * .62), 1); }
      if (!level) M.card(V, [0, .9, 0], [.03, 0, 0], [0, .10, 0], 1);
    } else if (name === 'broad') {
      const r = GROVES.broad.trunk; M.trunk(V, [4, 6, 10][level], level ? [[-.03, r * 1.8], [.03, r * 1.15], [.30, r * .85], [.72, r * .25]] : [[-.03, r * 1.4], [.70, r * .4]], level === 2 ? .7 : 0);
      const n = lite ? 5 : [8, 18, 46][level], w = lite ? .27 : [.215, .150, .092][level]; for (let i = 0; i < n; i++) { const f = (i + .5) / n, t = i * 2.399963, up = Math.sin((f * 1.25 - .35) * 1.45), a = Math.sqrt(Math.max(0, 1 - up * up)) * (.75 + .35 * R(i, 71)), c = [Math.cos(t) * a * .245, .69 + up * .25, Math.sin(t) * a * .245], o = C.norm([c[0], (c[1] - .62) * .9, c[2]]), s = C.norm(C.cross(o, [.2 * (R(i, 72) - .5), 1, .2 * (R(i, 73) - .5)])), q = C.norm(C.add(C.cross(s, o), C.mul(o, (R(i, 74) - .5) * 1.1))); if (level === 2 && i % 5 === 0) M.bough(V, [0, .30 + .22 * R(i, 75), 0], c, .0065); M.card(V, c, C.mul(s, w * (.8 + .5 * R(i, 76))), C.mul(q, w * (.8 + .5 * R(i, 77))), 1.2); }
    } else if (name === 'fern') {
      const n = [5, 7, 10][level], s = [2, 3, 5][level]; for (let i = 0; i < n; i++) { const t = i * 2 * Math.PI / n + R(i, 41) * .5, L = .72 + .4 * R(i, 42), h = .62 + .35 * R(i, 43), P = (k, x) => { const q = k / s, w = .155 * Math.pow(Math.sin(Math.PI * Math.min(1, .06 + .94 * Math.pow(q, .75))), .8) + .004, d = out(t), e = out(t + 1.5708), a = q * L, y = h * Math.sin(Math.min(2.5, q * 2.35)) * .82; return [d[0] * a + e[0] * w * x, y - Math.abs(x) * .03, d[2] * a + e[2] * w * x, 2, -d[0] * (.6 - q), .85, -d[2] * (.6 - q), x, q]; }; for (let k = 0; k < s; k++) V.push(...P(k, -1), ...P(k, 1), ...P(k + 1, 1), ...P(k, -1), ...P(k + 1, 1), ...P(k + 1, -1)); }
    } else if (name === 'bush') {
      const n = [4, 8, 14][level]; for (let i = 0; i < n; i++) { const t = i * 2.4, y = .25 + .65 * R(i, 51), d = out(t, .4 * R(i, 52)), c = [d[0] * .32 * R(i, 53), y, d[2] * .32 * R(i, 53)]; if (level === 2) M.bough(V, [0, 0, 0], c, .010); M.card(V, c, C.mul(out(t + 1.57, R(i, 54) - .5), .34), C.mul([d[0] * .5, .6, d[2] * .5], .42), 3); }
    } else if (name === 'log') {
      // Lying along x: a trunk a little sunk in, its broken ends dark.
      const n = level ? 12 : 6, m = level ? 8 : 3, W = (k, i) => { const x = k / m - .5, t = i / n * 2 * Math.PI, q = .030 * (1 + .12 * Math.cos(k * 1.7) - .25 * (x + .5)) * (1 + .10 * Math.cos(3 * t + k)); return [x, .020 + q * Math.sin(t), q * Math.cos(t), 0, 0, Math.sin(t), Math.cos(t), i / n, x]; }; for (let k = 0; k < m; k++) for (let i = 0; i < n; i++) { const A = W(k, i), B = W(k, i + 1), D = W(k + 1, i + 1), E = W(k + 1, i); V.push(...A, ...B, ...D, ...A, ...D, ...E); }
      for (const k of [0, m]) for (let i = 1; i + 1 < n; i++) for (const j of [0, i, i + 1]) { const q = W(k, j); q[4] = k ? 1 : -1; q[5] = q[6] = 0; V.push(...q); }
    } else { // stone
      const n = level ? 9 : 6, m = level ? 4 : 2, P = (k, i) => { const a = k / m * 1.75, t = i / n * 2 * Math.PI, j = i % n, q = .5 * (1 + .30 * (R(j + k * 13, 61) - .5)), y = Math.cos(a) * q * .72 + .04; return [Math.sin(a) * Math.cos(t) * q, y, Math.sin(a) * Math.sin(t) * q * .8, 4, Math.sin(a) * Math.cos(t), Math.cos(a) + .1, Math.sin(a) * Math.sin(t), i / n, k / m]; }; for (let k = 0; k < m; k++) for (let i = 0; i < n; i++) { const A = P(k, i), B = P(k, i + 1), D = P(k + 1, i + 1), E = P(k + 1, i); if (k) V.push(...A, ...B, ...D); V.push(...A, ...D, ...E); }
    } return new Float32Array(V);
  }
};
// The traffic: streams along the avenues, one over the other, each light at its own pace; going away they are red, coming on white.
const VS_CARS = `attribute vec4 aT;attribute vec2 aL;uniform mat4 uVP;uniform vec3 uEye;uniform vec3 uUp;uniform vec3 uA;uniform vec3 uB;uniform vec4 uAt;uniform vec2 uWay;uniform vec3 uClear;uniform float uH;uniform float uR;uniform float uTime;uniform float uFocal;uniform float uMin;varying vec4 vC;varying float vD;
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){float ax=step(1.5,aT.y),dir=mod(aT.y,2.0)*2.0-1.0;vec2 sq=mix(uAt.xz,uAt.yw,ax);/* the number of the avenue under the eye, and how far past it the eye is */
 float n=mod(sq.x+aT.x,512.0),key=h2(vec2(n+ax*600.0,aL.x*17.0+dir*3.0)),L=${CITY.line}.0,along=mix(uWay.y,uWay.x,ax);
 float s=mod(aT.z*L+dir*uTime*(46.0+52.0*key)*(0.92+0.16*floor(aL.y*3.0)*0.5)-along+L*0.5,L)-L*0.5,cross=aT.x*${CITY.cell}.0-sq.y+dir*(13.0+9.0*aL.x)+(aL.y-0.5)*7.0;
 vec2 g=mix(vec2(cross,s),vec2(s,cross),ax);float y=60.0+aL.x*aL.x*70.0+aL.x*70.0+key*110.0+(aT.w-0.5)*10.0,l=length(g);
 vec3 w=uA*g.x+uB*g.y+uUp*(y-uH-l*l/(2.0*uR));vec3 f=(ax<0.5?uB:uA)*dir;vD=length(w);float to=dot(f,-w)/max(vD,1.0);
 vC=vec4(mix(vec3(1.0,0.20,0.08),mix(vec3(1.0,0.86,0.62),vec3(0.86,0.93,1.0),step(0.7,aT.w)),smoothstep(-0.15,0.15,to)),(1.0-smoothstep(L*0.36,L*0.49,l))*exp(-vD/9000.0));
 float px=7.0/max(vD,1.0)*uFocal;vC.a*=clamp(px/uMin,0.55,1.0);gl_PointSize=clamp(px,uMin,uMin*9.0);vC.a*=smoothstep(25.0,90.0,vD);gl_Position=uVP*vec4(uEye+w,1.0);
 if(key>0.86||h2(vec2(aT.z*911.0,n+aL.x))>0.74||length(g-uClear.xy)<uClear.z)gl_Position=vec4(2.0,2.0,2.0,1.0);}`;
const FS_CARS = `precision mediump float;varying vec4 vC;varying float vD;uniform float uDay;
void main(){vec2 q=gl_PointCoord*2.0-1.0;float r=dot(q,q);if(r>1.0)discard;float k=1.0-r,a=vC.a*mix(0.35+0.65*k,k*0.9+0.1,step(400.0,vD));vec3 night=vC.rgb*(0.9+0.9*k*k)*a,day=mix(vec3(0.10,0.105,0.12),vC.rgb*0.9,0.25*k)*a;gl_FragColor=vec4(mix(night,day,uDay),a*mix(0.25,0.9,uDay));}`;
const FS_GROUND = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform mat4 uInv;uniform vec3 uUp;uniform float uH;uniform float uR;uniform float uPix;uniform vec2 uOff;uniform vec3 uSun;uniform vec3 uSunCol;uniform sampler2D uShadow;uniform mat4 uSM[${GROUND_SHADOWS}];uniform vec4 uST[${GROUND_SHADOWS}];uniform vec2 uSK[${GROUND_SHADOWS}];uniform vec3 uA;uniform vec3 uB;uniform vec2 uFar;uniform float uAir;uniform float uNight;uniform float uCity;uniform vec3 uHaze;uniform vec3 uZen;uniform vec3 uG1;uniform vec3 uG2;uniform vec4 uSea;uniform float uLava;uniform float uRoof;uniform float uLow;uniform vec3 uClear;uniform vec4 uBurn[${RUIN.fields}];uniform float uMist;uniform vec2 uWood;varying vec2 vP;
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float unpackD(vec4 v){return dot(v,(255.0/256.0)/vec4(16777216.0,65536.0,256.0,1.0));}
// 2026-12-25 open country: patches of all sizes from 16 m to 64 km, each gone where it is smaller than a pixel.
float vn(vec2 g,float cell,vec2 foot){vec2 q=g/cell,i=floor(q),f=q-i;f=f*f*(3.0-2.0*f);float n=${GROUND_FAR}.0/cell,a=h2(mod(i,n)+cell*0.13),b=h2(mod(i+vec2(1.0,0.0),n)+cell*0.13),c=h2(mod(i+vec2(0.0,1.0),n)+cell*0.13),d=h2(mod(i+1.0,n)+cell*0.13);
 return mix(mix(mix(a,b,f.x),mix(c,d,f.x),f.y),0.5,smoothstep(cell*0.25,cell*0.9,max(foot.x,foot.y)));}
${GLSL_LOWSKY}
// 2026-12-25 The city from above, where its blocks are no models: lots of 64 and 128 m with the light on one side of the higher ones, lanes, the avenues every 1,024 m. rgb, and in a the lamps of the night.
float lot(vec2 w,float cell,vec2 foot){return mix(h2(mod(floor(w/cell),${GROUND_FAR}.0/cell)+cell*0.37),0.5,smoothstep(cell*0.35,cell*1.1,max(foot.x,foot.y)));}
float avenue(vec2 w,vec2 foot){vec2 d=512.0-abs(fract(w/1024.0+0.5)-0.5)*1024.0,e=${CITY.cell/2}.0-d;float f=max(foot.x,foot.y),k=max(1.0-smoothstep(46.0-min(f,20.0),46.0+f,e.x),1.0-smoothstep(46.0-min(f,20.0),46.0+f,e.y));return k*mix(1.0,0.12,smoothstep(12.0,90.0,f));}
${GLSL_GROVE_AIR}vec4 cityTop(vec2 w,vec2 foot,vec2 sun,float night){float f=max(foot.x,foot.y),a=lot(w,64.0,foot),b=lot(w+17.0,128.0,foot),h=a*0.55+b*0.45,o=lot(w+sun*30.0,64.0,foot)*0.55+lot(w+17.0+sun*30.0,128.0,foot)*0.45,big=vn(w,1024.0,foot)*0.4+vn(w,4096.0,foot)*0.35+vn(w,16384.0,foot)*0.25,st=avenue(w,foot);
 vec3 c=mix(vec3(0.42,0.40,0.37),vec3(0.66,0.58,0.47),lot(w+5.0,256.0,foot)*0.5+big*0.5)*(0.50+0.55*h)*(1.0-0.55*smoothstep(0.05,0.35,o-h));c*=1.0-0.45*(1.0-smoothstep(14.0,60.0,f))*max(1.0-smoothstep(3.0,9.0,(0.5-abs(fract(w.x/64.0)-0.5))*64.0),1.0-smoothstep(3.0,9.0,(0.5-abs(fract(w.y/64.0)-0.5))*64.0));c=mix(c,vec3(0.10),0.8*st);
 float busy=0.05+1.5*big*big*big*vn(w+700.0,2048.0,foot)*2.0,way=st*mix(0.7,1.0,smoothstep(12.0,90.0,f))*(0.15+1.7*vn(w,2048.0,foot)*vn(w+900.0,8192.0,foot));
 return vec4(c,night*(lamps(w,vec2(30.0),f,min(0.55,busy),1.0-smoothstep(0.02,0.09,dot(fract(w/30.0)-0.5,fract(w/30.0)-0.5)))*0.9+way*0.8));}
// The fields that great shots cleared (from the eye; radius; how hot they still are): how far inside (0 … 1), and the glow.
vec2 burnt(vec2 on,vec2 w,vec2 foot){vec2 o=vec2(0.0);for(int i=0;i<${RUIN.fields};i++){vec4 b=uBurn[i];if(b.z<=0.0)continue;vec2 d=on-b.xy;float k=length(d)/b.z,a=1.0-smoothstep(0.97,1.03,k+0.10*(vn(w,256.0,foot)-0.5));o=max(o,vec2(a,a*b.w*pow(max(0.0,1.0-k),0.7)*smoothstep(0.45,0.75,vn(w,64.0,foot)*0.6+vn(w,16.0,foot)*0.4)));}return o;}
// A seam between plates, kept a pixel wide at least and paler for it.
float seam(vec2 g,float cell,float width,vec2 foot){vec2 d=(0.5-abs(fract(g/cell)-0.5))*cell,w=max(vec2(width),foot*0.8),k=(1.0-smoothstep(w*0.5,w,d))*width/w;return max(k.x,k.y);}
float tone(vec2 g,float cell,vec2 foot){return mix(h2(mod(floor(g/cell),${GROUND_PERIOD}.0/cell)+cell),0.5,smoothstep(cell*0.3,cell,max(foot.x,foot.y)));}
float shade(mat4 M,vec4 T,vec2 K,vec3 p){if(K.x<=0.0)return 1.0;vec3 s=(M*vec4(p,1.0)).xyz*0.5+0.5;if(s.x<0.0||s.x>1.0||s.y<0.0||s.y>1.0||s.z<0.0)return 1.0;
 float z=min(s.z,0.999)-K.y;vec2 t=(T.xy+s.xy*T.zw)/K.x-0.5,f=fract(t),b=(floor(t)+0.5)*K.x;float e=K.x;
 float a0=step(z,unpackD(texture2D(uShadow,b))),a1=step(z,unpackD(texture2D(uShadow,b+vec2(e,0.0)))),a2=step(z,unpackD(texture2D(uShadow,b+vec2(0.0,e)))),a3=step(z,unpackD(texture2D(uShadow,b+vec2(e,e))));
 return mix(mix(a0,a1,f.x),mix(a2,a3,f.x),f.y);}
void main(){
 vec4 a=uInv*vec4(vP,-1.0,1.0),b=uInv*vec4(vP,1.0,1.0);vec3 rd=normalize(b.xyz/b.w-a.xyz/a.w);
 float c=dot(rd,uUp),q=uH/uR,B=(1.0+q)*c,Q=q*(2.0+q),D=B*B-Q,air=uAir,day=dayOf(uUp,uSun),sd=max(0.0,dot(rd,uSun));
 vec3 haze=hazeAt(rd,uUp,uSun,uSunCol,uHaze,day);
 if(c>=0.0||D<0.0){vec3 sky=mix(haze,uZen*uSunCol*mix(0.03,1.0,day),pow(clamp(c,0.0,1.0),0.5));
  sky+=uSunCol*vec3(1.0,0.94,0.84)*(smoothstep(0.99990,0.99996,sd)*3.0+pow(sd,900.0)*0.6+pow(sd,24.0)*0.16);if(uWood.x>0.0)sky=mix(sky,min(groveAir(sd,0.42,day),1.0),uWood.x*(1.0-exp(-min(600.0,uWood.y/max(c,0.02))/165.0)));gl_FragColor=vec4(min(sky,1.0),air*mix(uNight,1.0,day));return;}
 float t=uR*Q/(-B+sqrt(D));vec3 p=rd*t;vec2 on=vec2(dot(p,uA),dot(p,uB));float roofs=0.0;
 // where the city's blocks are no models, their roofs are the ground
 if(uCity>0.5&&uH>uRoof+4.0){float R1=uR+uRoof,q1=(uH-uRoof)/R1,B1=(1.0+q1)*c,Q1=q1*(2.0+q1),D1=B1*B1-Q1;if(D1>=0.0){float t1=R1*Q1/(-B1+sqrt(D1));vec3 p1=rd*t1;vec2 o1=vec2(dot(p1,uA),dot(p1,uB));if(length(o1)>uLow*0.94&&length(o1-uClear.xy)>uClear.z&&burnt(o1,uFar+o1,vec2(t1*uPix)).x<0.5){roofs=1.0;t=t1;p=p1;on=o1;}}}
 vec2 g=uOff+on;
#ifdef PDERIV
 vec2 foot=min(fwidth(g),vec2(t*uPix/max(0.002,-c)));
#else
 vec2 foot=vec2(t*uPix/max(0.02,-c));
#endif
 float alb=0.50+0.10*(tone(g,8.0,foot)-0.5)+0.12*(tone(g,64.0,foot)-0.5)+0.10*(tone(g,512.0,foot)-0.5);
 vec3 col=vec3(alb)*vec3(1.0,0.985,0.96);
 col*=1.0-0.42*seam(g,8.0,0.05,foot)-0.45*seam(g,64.0,0.35,foot);col=mix(col,vec3(0.66,0.64,0.58),0.55*seam(g,512.0,3.0,foot));
 float lit=0.0;
 if(uCity<0.5){vec2 w=uFar+on;float broad=vn(w,65536.0,foot)*0.34+vn(w,16384.0,foot)*0.28+vn(w,4096.0,foot)*0.18+vn(w,1024.0,foot)*0.12+vn(w,256.0,foot)*0.08,fine=vn(w,4096.0,foot)*0.3+vn(w,1024.0,foot)*0.25+vn(w,256.0,foot)*0.2+vn(w,64.0,foot)*0.15+vn(w,16.0,foot)*0.1;
  col=mix(uG1,uG2,smoothstep(0.3,0.7,fine))*(0.8+0.4*vn(w,16.0,foot));col=mix(col,uSea.rgb*(0.9+0.2*vn(w,256.0,foot)),1.0-smoothstep(uSea.a-0.012,uSea.a+0.012,broad));lit=uLava*(1.0-smoothstep(0.0,0.05,abs(fine-0.5)));}
 else if(length(on-uClear.xy)>=uClear.z){vec2 w=uFar+on;vec2 sf=vec2(dot(uSun,uA),dot(uSun,uB));vec4 k=cityTop(w,foot,sf/max(0.05,length(sf)),1.0-day);if(roofs>0.5){col=k.rgb;lit=k.a;}else{col=mix(vec3(0.17,0.165,0.16),vec3(0.24,0.235,0.22),tone(g,64.0,foot))*mix(0.55,1.0,avenue(w,foot));lit=k.a*0.7;}
  vec2 burn=burnt(on,w,foot);if(burn.x>0.0){float rough=vn(w,128.0,foot)*0.4+vn(w,32.0,foot)*0.35+vn(w,16.0,foot)*0.25;col=mix(col,mix(vec3(0.055,0.05,0.047),vec3(0.24,0.21,0.18),rough*rough*1.7),burn.x);lit=mix(lit,burn.y*2.2,burn.x);}}
 float sh=1.0;for(int i=0;i<${GROUND_SHADOWS};i++)sh*=shade(uSM[i],uST[i],uSK[i],p);
 float sun=max(0.0,dot(normalize(uUp+p/uR),uSun));col*=vec3(0.22,0.26,0.33)*uSunCol*mix(0.06,1.0,day)+uSunCol*(1.6*sun*sh);if(uLava>0.0)col+=vec3(1.5,0.42,0.08)*lit;if(uCity>0.5&&roofs<0.5&&length(on-uClear.xy)>=uClear.z)col+=(1.0-day)*(1.0-burnt(on,uFar+on,foot).x)*vec3(0.17,0.075,0.022);
 // the haze lies along the part of the line that is in the air (thinning by e every 8 km)
 float x=uH/8000.0,thick=t*(x<0.01?1.0-x*0.5:(1.0-exp(-x))/x);
 vec3 seen=mix(1.0-exp(-col*1.25),haze,1.0-exp(-thick/uMist));if(uCity>0.5)seen=1.0-(1.0-min(seen,1.0))*exp(-vec3(1.4,0.86,0.40)*lit*exp(-thick/14000.0));
 gl_FragColor=vec4(seen,1.0-smoothstep(4000.0,40000.0,uH));}`;
// Hyperspace: a tunnel of blue-white streaks around the direction of travel,
// drawn over the whole screen behind the ship.
const FS_HYPER = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform mat4 uInv;uniform vec3 uDir;uniform float uTime;uniform float uK;varying vec2 vP;
float h3(vec3 p){p=fract(p*0.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){
 vec4 a=uInv*vec4(vP,-1.0,1.0),b=uInv*vec4(vP,1.0,1.0);vec3 rd=normalize(b.xyz/b.w-a.xyz/a.w),f=normalize(uDir);
 vec3 e1=normalize(abs(f.y)<0.95?cross(f,vec3(0.0,1.0,0.0)):cross(f,vec3(1.0,0.0,0.0))),e2=cross(f,e1);
 float al=dot(rd,f),rr=length(vec2(dot(rd,e1),dot(rd,e2)))+1e-4,z=al/rr,th=atan(dot(rd,e2),dot(rd,e1))+z*0.04+uTime*0.25;
 vec2 cs=vec2(cos(th),sin(th));
 float s1=vn(vec3(cs*6.0,z*0.25+uTime*5.0)),s2=vn(vec3(cs*15.0+3.0,z*0.6+uTime*9.0)),s3=vn(vec3(cs*40.0+7.0,z*1.5+uTime*16.0));
 float st=pow(s1,3.0)*0.8+pow(s2,5.0)*1.1+pow(s3,8.0)*0.9;
 float core=exp(-max(0.0,1.0-al)*22.0),rim=smoothstep(-0.2,0.6,al);
 vec3 col=vec3(0.015,0.04,0.13)+vec3(0.12,0.32,0.95)*st*rim+vec3(0.85,0.93,1.0)*pow(st,2.4)*0.9*rim+vec3(0.65,0.82,1.0)*core;
 gl_FragColor=vec4(col*uK,uK);}`;
// The sky of the space views: a faint galactic band with dust lanes and a few
// coloured nebulae. It is painted once into an equirectangular texture (the
// square root of the colour, so the faint gradients keep their steps fine)
// and looked up per pixel from the view direction behind the stars.
const SKY_COLOR = `float h3(vec3 p){p=fract(p*0.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=0.5,s=0.0;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=0.5;}return s;}
vec3 skyColor(vec3 rd){
 float lat=dot(rd,uG),n1=fbm(rd*2.4),n2=fbm(rd*7.0+vec3(3.0,1.0,4.0));
 float band=exp(-lat*lat/(0.018+0.03*n1)),core=exp(-(1.0-dot(rd,uGC))*2.6);
 float dust=smoothstep(0.4,0.68,n2)*exp(-lat*lat/0.006);
 float glow=band*(0.3+0.7*n1)*(0.5+1.1*core)*(1.0-0.8*dust);
 vec3 col=vec3(0.005,0.008,0.015)+vec3(0.075,0.078,0.1)*glow+vec3(0.11,0.08,0.05)*core*band*(1.0-0.75*dust);
 return col+vec3(0.03,0.01,0.028)*smoothstep(0.56,0.86,fbm(rd*1.3+vec3(7.0)))*(0.4+0.6*n2)+vec3(0.006,0.018,0.034)*smoothstep(0.6,0.9,fbm(rd*1.8+vec3(2.0,5.0,1.0)));}`;
const SKY_HEAD = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;
// Paints the texture: each texel's longitude and latitude give its direction.
const FS_SKYGEN = SKY_HEAD + `uniform vec3 uG;uniform vec3 uGC;varying vec2 vP;
` + SKY_COLOR + `
void main(){vec2 uv=vP*0.5+0.5;float lon=(uv.x-0.5)*6.2831853,lat=(0.5-uv.y)*3.14159265;
 gl_FragColor=vec4(sqrt(clamp(skyColor(vec3(cos(lat)*cos(lon),sin(lat),cos(lat)*sin(lon))),0.0,1.0)),1.0);}`;
const FS_SKYTEX = SKY_HEAD + `uniform mat4 uInv;uniform sampler2D uTex;uniform float uK;varying vec2 vP;
float hd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec4 a=uInv*vec4(vP,-1.0,1.0),b=uInv*vec4(vP,1.0,1.0);vec3 rd=normalize(b.xyz/b.w-a.xyz/a.w);
 vec2 uv=vec2(atan(rd.z,rd.x)/6.2831853+0.5,0.5-asin(clamp(rd.y,-1.0,1.0))/3.14159265);vec3 c=texture2D(uTex,uv).rgb;
 gl_FragColor=vec4(c*c*uK+(hd(gl_FragCoord.xy)-0.5)/255.0,1.0);}`;
// Without a texture to paint into, the sky is worked out per pixel.
const FS_SKY = SKY_HEAD + `uniform mat4 uInv;uniform vec3 uG;uniform vec3 uGC;uniform float uK;varying vec2 vP;
` + SKY_COLOR + `
void main(){vec4 a=uInv*vec4(vP,-1.0,1.0),b=uInv*vec4(vP,1.0,1.0);vec3 rd=normalize(b.xyz/b.w-a.xyz/a.w);
 gl_FragColor=vec4(skyColor(rd)*uK+(h3(vec3(gl_FragCoord.xy,1.0))-0.5)/255.0,1.0);}`;
// Stars of the space views, one quad each. At rest a star is a small round
// dot; going into hyperspace each is stretched radially away from the
// direction of travel (uS, the angle added at its outer end), a streak that is
// brightest at its outer end. A great circle projects to a straight line, so
// the streak is the segment between the two projected ends, clipped in front
// of the eye. A streak only ever grows outward and stops 3.05 rad from the
// direction of travel, so the stars straight behind stay dots (v18: they used
// to be pulled out to that ring even at rest, a burst behind every ship).
const VS_STAR = `attribute vec3 aDir;attribute vec2 aCorner;attribute vec4 aCol;
uniform mat4 uVP;uniform vec3 uF;uniform float uS;uniform vec2 uRes;uniform float uPx;uniform float uK;
varying vec3 vC;varying vec3 vQ;varying vec2 vSig;
void main(){
 float m=aCol.a,c=dot(aDir,uF);vec3 r=aDir-uF*c;float rl=length(r);
 vec3 rh=rl>1e-5?r/rl:normalize(cross(uF,abs(uF.y)<0.9?vec3(0.0,1.0,0.0):vec3(1.0,0.0,0.0)));
 float phi=atan(rl,c),ph2=phi+min(uS*(0.18+phi*0.9),max(0.0,3.05-phi));vec3 hd=uF*cos(ph2)+rh*sin(ph2);
 vec4 A=uVP*vec4(aDir,0.0),B=uVP*vec4(hd,0.0);const float E=1e-3;
 if(A.w<E&&B.w<E){gl_Position=vec4(2.0,2.0,2.0,1.0);vC=vec3(0.0);vQ=vec3(0.0);vSig=vec2(1.0);return;}
 if(A.w<E)A=mix(A,B,(E-A.w)/(B.w-A.w));if(B.w<E)B=mix(B,A,(E-B.w)/(A.w-B.w));
 vec2 pa=(A.xy/A.w*0.5+0.5)*uRes,pb=(B.xy/B.w*0.5+0.5)*uRes,ax=pb-pa;float L=length(ax),Lm=3.0*length(uRes);
 if(L>Lm){ax*=Lm/L;L=Lm;}vec2 dir=L>1e-3?ax/L:vec2(1.0,0.0),per=vec2(-dir.y,dir.x);
 float st=smoothstep(0.0,1.0,uS),sig=(0.42+0.75*m*m)*uPx,halo=pow(m,8.0),ext=(3.0*sig+uPx)*(1.0+3.0*halo);
 vec2 p=(aCorner.x<0.5?pa-dir*ext:pa+ax+dir*ext)+per*ext*aCorner.y;
 vQ=vec3(dot(p-pa,dir),ext*aCorner.y,L);vSig=vec2(sig,halo);
 vec3 col=mix(aCol.rgb,vec3(0.78,0.88,1.0),0.65*st);
 vC=col*(0.15+0.9*pow(m,1.5))*(1.0+1.3*st)*uK;
 gl_Position=vec4(p/uRes*2.0-1.0,0.0,1.0);}`;
const FS_STAR = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vC;varying vec3 vQ;varying vec2 vSig;
void main(){float u=vQ.x,L=vQ.z,dx=u<0.0?-u:(u>L?u-L:0.0),d2=dx*dx+vQ.y*vQ.y,s=vSig.x;
 float g=exp(-d2/(2.0*s*s))+0.1*vSig.y*exp(-d2/(32.0*s*s)),t=L>0.5?clamp(u/L,0.0,1.0):1.0;
 gl_FragColor=vec4(vC*g*mix(0.5,1.0,t),1.0);}`;
// 2026-12-27 (docs/golan-gate-2026-12-27.md; user「惑星シールドのエフェクトを写真の通りに」) A planet's shield: a thin film of teal light about the planet, stirred like water, bright about a gate and fading into the planet's own colors away from it. A gate is a hole in it with a thin white-blue rim that
// flickers; it shuts by its two straight edges coming together (uS.w 1), or, without such edges, by drawing in on all sides.
// uC: up from the planet's centre at the eye; uR: the shell's radius; uH: the eye over it (m, below 0 under it); uA, uB: two axes along it, uO: the eye along them from a fixed point; uG: a gate about the eye (xyz) and the radius of its walls (w); uN: the way its edges face; uS: m to the edges, half their length, how far it is open 0…1, whether it has such edges;
// uX: where something has just struck it, about the eye, and how long ago (s; below 0: nothing); uT: s.
const FS_SKYSHIELD = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vP;uniform mat4 uInv;uniform vec3 uC;uniform float uR;uniform float uH;uniform vec3 uA;uniform vec3 uB;uniform vec2 uO;uniform vec4 uG[2];uniform vec3 uN[2];uniform vec4 uS[2];uniform vec4 uX[4];uniform float uPix;uniform float uK;uniform float uT;
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n2(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);return mix(mix(h2(i),h2(i+vec2(1.0,0.0)),f.x),mix(h2(i+vec2(0.0,1.0)),h2(i+vec2(1.0,1.0)),f.x),f.y);}
float fb(vec2 p){float s=0.5*n2(p);p=p*2.03+vec2(17.1,9.2);s+=0.27*n2(p);p=p*2.01+vec2(3.7,21.4);s+=0.15*n2(p);return s+0.08*n2(p*2.05+vec2(8.3,2.8));}
void main(){
 vec4 q0=uInv*vec4(vP,-1.0,1.0),q1=uInv*vec4(vP,1.0,1.0);vec3 rd=normalize(q1.xyz/q1.w-q0.xyz/q0.w);
 float b=dot(rd,uC)*(uR+uH),c=uH*(2.0*uR+uH),d=b*b-c;if(d<=0.0)discard;float s=sqrt(d),t=uH>=0.0?(b<0.0?c/(-b+s):-1.0):s-b;if(t<=0.0)discard;
 vec3 p=rd*t,n=normalize(uC*(uR+uH)+p);float f=min(abs(dot(rd,n)),1.0),px=t*uPix/max(f,0.05);vec2 q=vec2(dot(p,uA),dot(p,uB))+uO;
 float near=0.0,line=0.0,halo=0.0,hole=0.0;
 for(int i=0;i<2;i++){float R=uG[i].w;if(R<=0.0)continue;vec3 e=p-uG[i].xyz;float l=length(e),D=max(uS[i].x,R);near=max(near,exp(-max(l-D,0.0)/(D*2.6)));if(l>D*3.0+px*8.0)continue;
  float o=uS[i].z,v=dot(e,uN[i]),w=sqrt(max(l*l-v*v,0.0)),jit=(n2(vec2(l*0.045+uT*2.3,atan(v,w)*9.0-uT*3.1))+0.5*n2(e.xz*0.13+vec2(uT*7.0,-uT*5.0))-0.75)*min(R*0.022,5.0),sd;
  if(uS[i].w>0.5){float bow=R*0.07*smoothstep(0.86,1.0,o)*max(0.0,1.0-w*w/max(1.0,uS[i].y*uS[i].y));float a1=l-R,a2=w-uS[i].y,m=clamp(0.5+0.5*(a2-a1)/(R*0.22),0.0,1.0);sd=max(mix(a2,a1,m)-R*0.22*m*(1.0-m),abs(v)-uS[i].x*o-bow);}else sd=l-R*o;
  sd+=jit;float lit=smoothstep(0.0,0.02,o),k=max(R*0.0085,px*1.05);line=max(line,lit*(1.0-smoothstep(k*0.5,k*1.9,abs(sd))));halo=max(halo,lit*(0.72*exp(-abs(sd)/max(R*0.034,px*2.4))+0.34*exp(-max(sd,0.0)/(R*0.24))*step(0.0,sd)));hole=max(hole,step(0.001,o)*(1.0-smoothstep(-k,k,sd)));}
 float far=1.0-smoothstep(3000.0,60000.0,px*260.0),al=0.030+0.30*pow(1.0-f,4.0);vec3 col=mix(vec3(0.16,0.55,0.66),vec3(0.42,0.80,0.95),pow(1.0-f,3.0));
 al+=0.055*fb(q/5200.0+vec2(uT*0.004,-uT*0.003))*far;
 if(near>0.004){vec2 g=q/330.0,w1=g*0.8+vec2(uT*0.05,-uT*0.035),w2=g*0.8+vec2(5.2-uT*0.04,1.3+uT*0.05),y=vec2(0.66*n2(w1)+0.34*n2(w1*2.1+3.7),0.66*n2(w2)+0.34*n2(w2*2.1+8.1));float m=fb(g+y*2.6),st=smoothstep(0.30,0.78,m),fade=1.0-smoothstep(60.0,240.0,px);
  al+=near*(0.10+0.46*mix(0.70,0.50+0.52*st,fade));col=mix(col,mix(vec3(0.07,0.55,0.68),vec3(0.46,0.94,1.0),st*fade),near);}
 al*=1.0-hole;
 for(int i=0;i<4;i++){float a=uX[i].w;if(a<0.0)continue;float l=length(p-uX[i].xyz),r=60.0+340.0*a,k=exp(-a*1.9),w=18.0+70.0*a;float rip=k*exp(-(l-r)*(l-r)/(w*w)),fl=k*k*exp(-l/90.0);al=max(al,(1.0-hole)*max(rip*0.8,fl));col=mix(col,vec3(0.75,0.98,1.0),clamp((rip+fl)*(1.0-hole),0.0,1.0));}
 float g=clamp(halo+line,0.0,1.0);col=mix(col,mix(vec3(0.30,0.80,1.0),vec3(0.93,0.99,1.0),line),g);al=max(al,g*0.97);
 gl_FragColor=vec4(col,clamp(al*uK,0.0,0.98));}`;
// 2026-12-28 (user「自動生成されてる青いところをそのままシールドゲートにして」; docs/kuat-ring-berths-2026-12-28.md) The shield gate of a dock (Core.gateDoor): a film of the planet's shield's light across one opening. aT: 0 in its middle … 1 at its rim, aR: m from the middle to the rim that way; it opens from the middle outward.
const VS_DOOR = `attribute vec3 aPos;attribute vec4 aT;uniform mat4 uVP;uniform vec3 uEye;varying vec4 vT;varying vec3 vE;void main(){vT=aT;vE=aPos-uEye;gl_Position=uVP*vec4(aPos,1.0);}`;
const FS_DOOR = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec4 vT;varying vec3 vE;uniform vec3 uN;uniform float uOpen;uniform float uT;uniform float uPix;
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n2(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);return mix(mix(h2(i),h2(i+vec2(1.0,0.0)),f.x),mix(h2(i+vec2(0.0,1.0)),h2(i+vec2(1.0,1.0)),f.x),f.y);}
float fb(vec2 p){float s=0.55*n2(p);p=p*2.03+vec2(17.1,9.2);s+=0.29*n2(p);return s+0.16*n2(p*2.01+vec2(3.7,21.4));}
void main(){float d=length(vE),f=min(1.0,abs(dot(vE,uN))/d),px=d*uPix,R=vT.y,e=(1.0-vT.x)*R,k=max(R*0.006,px*1.2);vec2 q=vT.zw;
 float jit=(n2(vec2(vT.x*30.0+uT*1.7,atan(q.y,q.x)*9.0))-0.5)*min(R*0.02,30.0),sd=(vT.x-uOpen)*R+jit*step(0.001,uOpen),film=uOpen<=0.0?1.0:smoothstep(-k,k,sd);
 vec2 g=q/420.0,w=vec2(fb(g+vec2(uT*0.05,-uT*0.035)),fb(g+vec2(5.2-uT*0.04,1.3+uT*0.05)));float m=fb(g*1.3+w*2.4),st=smoothstep(0.30,0.80,m),fade=1.0-smoothstep(40.0,260.0,px);
 float al=film*(0.12+0.13*st*fade+0.30*pow(1.0-f,3.0)+0.24*exp(-e/(R*0.10)));vec3 col=mix(vec3(0.10,0.52,0.74),vec3(0.50,0.90,1.0),st*fade*0.8+0.4*pow(1.0-f,3.0));
 float rim=0.62*exp(-e/max(R*0.020,px*2.0)),line=uOpen>0.0&&uOpen<1.0?(1.0-smoothstep(k*0.6,k*1.8,abs(sd))):0.0,halo=uOpen>0.0&&uOpen<1.0?0.5*exp(-abs(sd)/max(R*0.03,px*2.5)):0.0;
 float o=clamp(rim+line+halo,0.0,1.0);col=mix(col,mix(vec3(0.36,0.74,1.0),vec3(0.93,0.99,1.0),line),o);al=max(al,o*0.92);if(al<0.004)discard;gl_FragColor=vec4(col,min(al,0.95));}`;
const VS_BG = `attribute vec2 aP;varying vec2 vP;void main(){vP=aP;gl_Position=vec4(aP,0.9999,1.0);}`;
const FS_BG = `precision mediump float;varying vec2 vP;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){vec2 p=vP;float r=length(p-vec2(0.45,0.35));
vec3 c=mix(vec3(0.050,0.066,0.094),vec3(0.016,0.022,0.034),clamp(r*0.75,0.0,1.0));
float r2=length(p-vec2(-0.6,-0.5));c+=vec3(0.035,0.045,0.06)*exp(-r2*r2*2.5);
c+=(h(gl_FragCoord.xy)-0.5)*0.01;gl_FragColor=vec4(c,1.0);}`;

// 2026-12-25 (user「撃破の破壊表現」) Puffs of fire and smoke: each a square turned to the eye with a ragged edge that drifts with its age. Fire shines by itself, smoke covers what is behind it, and one puff can go from
// the one to the other. aAt: the corner (±1), half its size; aCol: the smoke's color and how far it covers; aFire: how hot it burns (0…1), its share of the puff, its chance and its age.
const VS_PUFF = `attribute vec3 aPos;attribute vec3 aAt;attribute vec4 aCol;attribute vec4 aFire;uniform mat4 uVP;uniform vec3 uEye;varying vec2 vQ;varying vec4 vC;varying vec4 vF;
void main(){vec3 e=aPos-uEye;float l=length(e);vec3 s=normalize(cross(e,vec3(0.31,0.94,0.14))),t=normalize(cross(s,e));vQ=aAt.xy;vC=aCol;vF=aFire;float near=smoothstep(0.35,1.4,l/max(aAt.z,0.001));vC.a*=near;vF.y*=near;gl_Position=uVP*vec4(aPos+(s*aAt.x+t*aAt.y)*aAt.z,1.0);}`;
const FS_PUFF = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vQ;varying vec4 vC;varying vec4 vF;
float h(vec2 p){p=fract(p*vec2(0.1031,0.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h(i),h(i+vec2(1.0,0.0)),f.x),mix(h(i+vec2(0.0,1.0)),h(i+vec2(1.0,1.0)),f.x),f.y);}
void main(){float d=length(vQ);if(d>1.0)discard;vec2 s=vec2(vF.z*61.0+7.0,vF.z*37.0+3.0);float n=n2(vQ*2.1+s+vF.w*0.6)*0.6+n2(vQ*4.7+s.yx-vF.w*0.9)*0.4,a=1.0-smoothstep(0.30,0.98,d+(n-0.5)*0.75);if(a<=0.004)discard;
float t=clamp(vF.x*(1.25-0.75*d)*(0.55+0.9*n),0.0,1.0);vec3 f=vec3(1.45*smoothstep(0.03,0.42,t),1.2*smoothstep(0.12,0.8,t),1.05*smoothstep(0.55,1.0,t));float k=clamp(vC.a*a*(0.75+0.5*n),0.0,1.0);
vec3 c=vC.rgb*(0.62+0.38*clamp(0.5+0.7*vQ.y+(n-0.5),0.0,1.0));float q=a*vF.y*0.7*smoothstep(0.05,0.45,t);/* fire hides the fire behind it too, or many puffs on one another wash out to one flat colour */gl_FragColor=vec4(c*k+f*a*vF.y*0.85,k+(1.0-k)*q);}`;

// 2026-12-25 What a great blast sends out, each one a flat square: a flash (kind 0, turned to the eye), a thin shell of light seen edge on (1, the outline of a sphere), a ring in a plane of its own (2, aAx: the way it faces).
// aAt: the corner (±1), its radius; aCol: its colour and strength; aWay: kind, the ring's width as a share of its radius, its chance.
const VS_SHOCK = `attribute vec3 aPos;attribute vec3 aAx;attribute vec3 aAt;attribute vec4 aCol;attribute vec3 aWay;uniform mat4 uVP;uniform vec3 uEye;varying vec2 vQ;varying vec4 vC;varying vec3 vK;
void main(){vec3 e=aPos-uEye,s,t;float l=length(e),r=aAt.z,k=1.0;
 if(aWay.x>1.5){s=normalize(abs(aAx.y)<0.9?cross(aAx,vec3(0.0,1.0,0.0)):cross(aAx,vec3(1.0,0.0,0.0)));t=cross(aAx,s);}
 else{s=normalize(cross(e,vec3(0.31,0.94,0.14)));t=normalize(cross(s,e));if(aWay.x>0.5){float q=r/max(l,0.001);k=1.0-smoothstep(0.75,0.97,q);r/=sqrt(max(0.05,1.0-q*q));}else k=smoothstep(0.1,0.6,l/max(r,0.001));}
 vQ=aAt.xy;vK=aWay;vC=vec4(aCol.rgb,aCol.a*k);gl_Position=k>0.0?uVP*vec4(aPos+(s*aAt.x+t*aAt.y)*r,1.0):vec4(2.0,2.0,2.0,1.0);}`;
const FS_SHOCK = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vQ;varying vec4 vC;varying vec3 vK;
float h(vec2 p){p=fract(p*vec2(0.1031,0.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(h(i),h(i+vec2(1.0,0.0)),f.x),mix(h(i+vec2(0.0,1.0)),h(i+vec2(1.0,1.0)),f.x),f.y);}
void main(){float d=length(vQ);if(d>=1.0)discard;float o=1.0-smoothstep(0.985,1.0,d);
 if(vK.x<0.5){float g=1.0-d;g*=g;float w=smoothstep(0.55,1.0,g+0.25*smoothstep(0.5,0.0,d));gl_FragColor=vec4((vC.rgb*g*g+vec3(1.0)*w)*vC.a,min(1.0,w)*vC.a*0.6);return;}
 float n=0.55+0.9*n2(normalize(vQ+1e-4)*3.0+vK.z*47.0+d*2.0);
 if(vK.x<1.5){float z=sqrt(1.0-d*d),f=pow(1.0-z,2.5);f*=o*(0.35+0.65*n);gl_FragColor=vec4(mix(vC.rgb,vec3(1.0),0.5*f)*f*vC.a,0.3*f*vC.a);return;}
 float w=vK.y,u=(1.0-d)/w,a=u<1.0?smoothstep(0.0,0.22,u)*(1.0-smoothstep(0.22,1.0,u)):0.0;a=a*n+0.10*n*smoothstep(0.25,1.0,d)*o;gl_FragColor=vec4(mix(vC.rgb,vec3(1.0),0.45*a)*a*vC.a,0.35*a*vC.a);}`;

function compile(gl, vs, fs) {
  const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}, a = {};
  const nu = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let k = 0; k < nu; k++) { const n = gl.getActiveUniform(p, k).name; u[n] = gl.getUniformLocation(p, n); }
  const na = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); for (let k = 0; k < na; k++) { const n = gl.getActiveAttrib(p, k).name; a[n] = gl.getAttribLocation(p, n); }
  return {p, u, a};
}
const MESH_TEX = {decals: 'decals', hull: 'hull', struct: 'struct', plate: 'hull', gen: 'gen', shield: 'shield', hyper: 'hyper', interior:'hyper', engine: 'hull', plant:'hull', nozzle: 'nozzle', hangar: 'hangar', hatchOpen: 'hull', hatchRay: 'ray', fits: 'fits'};
const MESH_SOURCE = {};
Object.assign(MESH_TEX,{surfaceArmor:'hull',surfaceDevices:'surface',surfaceDetail:'surface'});
for(const k of ['refHull','refStruct','refEngine','refPlant','refFits','refHatches','previewRef','previewRefFits'])MESH_TEX[k]='reference';
MESH_TEX.preview='struct';MESH_TEX.previewFits='fits';
const BACK_OWN = new Set(['gen', 'shield', 'hyper', 'engine', 'nozzle', 'hangar', 'fits', 'preview', 'previewFits']);
const REFERENCE_SHADED = new Set(['refHull','refStruct','refPlant','refFits','refHatches','previewRef','previewRefFits']);
// Meshes that carry lit ports, and the port colours a design can choose.
const LIGHT_MESHES = new Set(['hull', 'struct', 'refHull', 'refStruct']);
const SHIP_LIGHTS = {white: [1.0, 0.94, 0.82], blue: [0.34, 0.58, 1.0], warm: [1.0, 0.7, 0.4]};
const MESH_EMI = {hull: 0.9, struct: 1, gen: 1.1, shield: 0.8, hyper: 0.8, interior:0.8, engine: 0, plant:0, nozzle: 1.5, hangar: 0.6, hatchOpen: 1, hatchRay: 1, fits: 0.6};
Object.assign(MESH_EMI,{surfaceArmor:0,surfaceDevices:0,surfaceDetail:0});

for(const k of ['refHull','refStruct','refEngine','refPlant','refFits','refHatches','previewRef','previewRefFits'])MESH_EMI[k]=0;
MESH_EMI.preview=.6;MESH_EMI.previewFits=.6;
MESH_EMI.refEngine=.8;
// Export resolution follows the viewport and device density, independently of adaptive rendering.
// The cap preserves aspect ratio and bounds both GPU attachments and software depth buffers.
function captureDimensions(width,height,scale=2,dpr=1,limits={}){
 if(![1,2,4].includes(scale))throw new RangeError('撮影倍率は1・2・4から選んでください');
 const positive=(v,f)=>Number.isFinite(v)&&v>0?v:f,px=Math.min(2,positive(dpr,1))*scale;
 const w=Math.max(1,Math.round(Math.min(Number.MAX_SAFE_INTEGER,positive(width,1)*px))),h=Math.max(1,Math.round(Math.min(Number.MAX_SAFE_INTEGER,positive(height,1)*px)));
 const maxW=Math.min(8192,positive(limits.maxWidth,8192)),maxH=Math.min(8192,positive(limits.maxHeight,8192)),pixels=positive(limits.maxPixels,24000000);
 const k=Math.min(1,maxW/w,maxH/h,Math.sqrt(pixels/(w*h))),rw=Math.max(1,Math.floor(w*k)),rh=Math.max(1,Math.floor(h*k));
 return {width:rw,height:rh,limited:rw!==w||rh!==h};
}
function rendererCapture(renderer,scale){
 if(renderer.disposed||renderer.gl?.isContextLost())throw new Error('描画画面を利用できません');
 if(!renderer._lastDrawOptions)throw new Error('まだ3D画面が表示されていません。表示されてから撮影してください');
 if(renderer._captureSize)throw new Error('撮影処理が実行中です');
 const source=renderer.canvas,size=renderer.captureSize(scale),doc=source.ownerDocument||(typeof document!=='undefined'?document:null);
 const output=doc?.createElement('canvas');if(!output)throw new Error('撮影用の画像を作成できません');
 output.width=size.width;output.height=size.height;const ctx=output.getContext('2d');if(!ctx)throw new Error('撮影用の画像を作成できません');
 const width=source.width,height=source.height,options=renderer._lastDrawOptions,keys=['_captureSize','_captureTime','_capturePointDpr','_lastDrawOptions','rayTime','frames','_errCheck','_frame'];
 const saved=keys.map(key=>({key,own:Object.hasOwn(renderer,key),value:renderer[key]}));let error=null;
 try{
  renderer._captureSize=size;renderer._captureTime=renderer.rayTime??7.3;renderer._capturePointDpr=size.width/Math.max(1,source.clientWidth);
  if(renderer.draw(options)!==true||renderer.gl?.isContextLost()||source.width!==size.width||source.height!==size.height)throw new Error('撮影用の描画に失敗しました');
  if(renderer.gl&&((renderer.gl.drawingBufferWidth!=null&&renderer.gl.drawingBufferWidth!==size.width)||(renderer.gl.drawingBufferHeight!=null&&renderer.gl.drawingBufferHeight!==size.height)))throw new Error('撮影用の描画領域を確保できません');
  ctx.drawImage(source,0,0);
 }catch(e){error=e;}
 finally{
  try{
   const pointDpr=saved.find(entry=>entry.key==='_capturePointDpr');if(pointDpr.own)renderer._capturePointDpr=pointDpr.value;else delete renderer._capturePointDpr;
   renderer._captureSize={width,height};renderer.resize();
   if(!renderer.disposed&&!renderer.gl?.isContextLost()&&renderer.draw(options)!==true)throw new Error('通常表示の再描画に失敗しました');
  }catch(e){if(!error)error=e;}
  finally{
   if(source.width!==width)source.width=width;if(source.height!==height)source.height=height;
   for(const entry of saved)if(entry.own)renderer[entry.key]=entry.value;else delete renderer[entry.key];
  }
 }
 if(error)throw error;return output;
}
// The burnt places nearest to u, v, on the plane: {u, v, r, hot}. A larger one is the look of the whole country (groundLook).
function landBurns(S, scars, u, v, now) { return scars.filter(s => s.n && s.r > 0 && s.r <= 9000 && (s.deep ?? 1) > .3).map(s => { const [x, y] = landPlace(S, s.n); return {u: x, v: y, r: s.r, hot: Math.max(0, 1 - (now - (s.t || 0)) / SCAR_COOL) ** 2, d: Math.hypot(x - u, y - v) - s.r}; }).filter(f => f.d < 9e4).sort((a, b) => a.d - b.d).slice(0, RUIN.fields); }
// ---------- a world by its map (Core World) ----------
// planet.world: its key; without one (a test's planet, a moon) it is drawn and stood on by its kind, as before. planet.scars: where ships have burnt it (World.burntAt), planet.now: the time by which they cool.
const worldOf = planet => planet?.world != null && typeof World !== 'undefined' ? World.of(planet) : null, SCAR_MOST = 12, SCAR_COOL = 900/* s */;
const scarsOf = planet => planet?.scars?.length ? planet.scars : null;
function worldUniforms(gl, p, W, kind) {
  const u = k => p.u[k] ?? p.u[k + '[0]'], four = (f, w) => { const a = new Float32Array(24); for (let i = 0; i < 6; i++) { const z = W.zones[i]; a.set(z ? [...f(z), w(z)] : [9, 9, 9, -99], i * 4); } return a; };
  gl.uniform4f(u('uWs'), W.sea, W.f, W.lat, W.cityAt); gl.uniform3fv(u('uWo'), new Float32Array(W.o.flat())); gl.uniform4fv(u('uWz'), four(z => z.at, z => z.bias)); gl.uniform4fv(u('uWa'), four(z => z.c[0], z => z.k === 'lava' ? 1 : 0)); gl.uniform4fv(u('uWb'), four(z => z.c[1], z => z.land.craters ? 1 : 0)); gl.uniform4fv(u('uWr'), four(z => z.c[2], z => z.k === 'gloom' ? 1 : 0));
  gl.uniform4f(u('uWc'), W.cloud, !W.wet ? 0 : kind === 4 ? 1 : kind === 9 ? 2 : 0, .9, kind === 1 ? 1 : 0); gl.uniform3fv(u('uWh'), W.cloudCol);
}
function scarUniforms(gl, p, scars, planet) {
  const u = k => p.u[k] ?? p.u[k + '[0]'], C4 = new Float32Array(4 * SCAR_MOST), D = new Float32Array(2 * SCAR_MOST), hot = s => Math.max(0, 1 - ((planet.now ?? s.t ?? 0) - (s.t || 0)) / SCAR_COOL), all = scars.find(s => s.all > 0);
  scars.filter(s => s.n && s.r > 0).sort((a, b) => b.r * (b.deep ?? 1) - a.r * (a.deep ?? 1)).slice(0, SCAR_MOST).forEach((s, i) => { C4.set([...s.n, s.r / planet.radius], i * 4); D.set([s.deep ?? 1, hot(s)], i * 2); });
  gl.uniform4fv(u('uSc'), C4); gl.uniform2fv(u('uSd'), D); gl.uniform2f(u('uSa'), all ? Math.min(1, all.all) : 0, all ? hot(all) : 0);
}
class Renderer {
  constructor(canvas) {
    this.canvas = canvas;this.kind='webgl';this.disposed=false;this.ownedTextures=new Set();
    const gl = this.gl = canvas.getContext('webgl', {antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'default'})
      || canvas.getContext('experimental-webgl');
    if (!gl) throw new Error('WebGL が使えません');
    this.u32 = !!gl.getExtension('OES_element_index_uint');
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    this.armorDerivatives=!!gl.getExtension('OES_standard_derivatives');
    this.pm = compile(gl, VS_MESH, this.armorDerivatives?'#extension GL_OES_standard_derivatives : enable\n#define ARMOR_DERIVATIVES\n'+FS_MESH:FS_MESH); this.pl = compile(gl, VS_LINE, FS_LINE);
    this.pp = compile(gl, VS_PT, FS_PT); this.pb = compile(gl, VS_BG, FS_BG);
    const tex = (cv, repeat) => {
      const t = gl.createTexture(); this.ownedTextures.add(t);gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      return t;
    };
    const T = makeTextures();
    this.tex = {};
    for (const k in T) this.tex[k] = {a: tex(T[k].a, k !== 'fits' && k !== 'nozzle'), e: tex(T[k].e, k !== 'fits' && k !== 'nozzle')};
    this.tex.reference={...this.tex.hull};
    if(typeof Image!=='undefined')for(const [kind,src] of [['a',YardReferenceData.atlas],['e',YardReferenceData.mask]]){const img=new Image();img.onload=()=>{if(this.disposed||gl.isContextLost())return;let source=img;const max=Math.min(2048,gl.getParameter(gl.MAX_TEXTURE_SIZE));if(img.width>max){source=document.createElement('canvas');source.width=source.height=max;source.getContext('2d').drawImage(img,0,0,max,max);}this.tex.reference[kind]=tex(source,false);this.onTextureReady?.();};img.src=src;}
    // The supplied Coruscant surface (data/coruscant.js), when that file is loaded; the procedural city stays otherwise.
    this.corTex={};if(typeof Image!=='undefined'&&typeof YardReferenceData!=='undefined'&&YardReferenceData.coruscant)for(const kind of ['day','aux']){const img=new Image();img.onload=()=>{if(this.disposed||gl.isContextLost())return;let source=img;const max=Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE));if(img.width>max){source=document.createElement('canvas');source.width=max;source.height=max/2;source.getContext('2d').drawImage(img,0,0,max,max/2);}this.corTex[kind]=tex(source,true);this.onTextureReady?.();};img.src=YardReferenceData.coruscant[kind];}
    this.bgBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.bgBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.meshes = {}; this.lines = {}; this.points = {};
    this.off = [0, 0, 0];
    this.cam = {th: 0.85, ph: 1.05, r: 1500, target: [0, 0, 0], fov: 0.72};
    this.makeStars();
  }
  dispose() {
    this.disposed=true;const gl=this.gl;if(!gl||gl.isContextLost())return;
    for(const B of [...(this.breaks?.keys()||[])])this.dropBreak(B);const sets=[this.meshes,this.lines,this.points,this.bars,this.puffs,this.shocks,...Array.from(this.fleetCache?.values()||[],a=>a.meshes)];
    for(const set of sets)for(const item of Object.values(set||{}))for(const k of ['pos','nor','uv','col','idx','size'])if(item[k])gl.deleteBuffer(item[k]);
    for(const p of [this.pm,this.pl,this.pp,this.pb,this.pray,...Object.values(this.pplanets||{}),this.phyper,this.psky,this.pskyt,this.pstar,this.pground,this.pcity,this.pland,this.pcanopy,this.ptree,this.pgrove,this.pyard,this.prock,this.pcars,this.pbar,this.ppuff,this.pshock,this.pwreck,this.pskyshield])if(p?.p)gl.deleteProgram(p.p);
    for(const t of this.ownedTextures||[])gl.deleteTexture(t);if(this.bgBuf)gl.deleteBuffer(this.bgBuf);
    if(this.sky)for(const k of ['dir','cor','col','idx'])gl.deleteBuffer(this.sky[k]);
    this.holoDrop();for(const p of this.pholo||[])gl.deleteProgram(p.p);this.postDrop();for(const p of Object.values(this.ppost||{}))if(p?.p)gl.deleteProgram(p.p);this.dropWorld();for(const p of [this.pfig,this.pfigShade])if(p?.p)gl.deleteProgram(p.p);for(const p of [this.pman,this.pmanShade])if(p?.p)gl.deleteProgram(p.p);
    if(this.sh){gl.deleteFramebuffer(this.sh.fb);gl.deleteRenderbuffer(this.sh.rb);if(this.sh.prog?.p)gl.deleteProgram(this.sh.prog.p);}
    // 2026-11-24 The context itself is let go at once instead of when the canvas is collected: browsers keep only a few
    // (16 on desktop Chrome, fewer on phones) and lose the oldest, the 3D view's, past that.
    try{gl.getExtension('WEBGL_lose_context')?.loseContext();}catch(e){}
  }
  // A mesh no longer drawn: its buffers are deleted and its name is free.
  drop(name){const m=this.meshes[name],gl=this.gl;if(!m)return;if(gl&&!gl.isContextLost())for(const k of ['pos','nor','uv','col','idx'])if(m[k])gl.deleteBuffer(m[k]);delete this.meshes[name];}
  // 2026-11-22 The decal atlas (see meshDecals): the shapes, then the player's images in the order given. A new set of
  // images rebuilds it once they have loaded; the shapes are there at once.
  setDecalImages(images){const key=decalImagesKey(images);if(this.decalKey===key&&this.tex.decals)return;this.decalKey=key;const t=this.makeDecalTexture(images,()=>{if(this.decalKey===key&&this.onDecalsReady)this.onDecalsReady();});if(t){const old=this.tex.decals;this.tex.decals=t;if(old){this.gl.deleteTexture(old.a);this.ownedTextures.delete(old.a);}}}
  // One atlas texture for a set of images ({a, e} as the other textures); onReady after each image is drawn into it.
  makeDecalTexture(images,onReady){
    if(typeof document==='undefined')return null;const gl=this.gl,entries=Object.entries(images||{}),A=DECAL_ATLAS,size=A.grid*A.slot,cv=document.createElement('canvas');cv.width=cv.height=size;const c=cv.getContext('2d');
    const slotXY=i=>[i%A.grid*A.slot,Math.floor(i/A.grid)*A.slot],pad=6,S=A.slot;c.clearRect(0,0,size,size);c.fillStyle='#fff';
    {const [x,y]=slotXY(A.shapes.rect);c.fillRect(x,y,S,S);}
    {const [x,y]=slotXY(A.shapes.circle);c.beginPath();c.arc(x+S/2,y+S/2,S/2-pad,0,Math.PI*2);c.fill();}
    {const [x,y]=slotXY(A.shapes.triangle);c.beginPath();c.moveTo(x+S/2,y+pad);c.lineTo(x+S-pad,y+S-pad);c.lineTo(x+pad,y+S-pad);c.closePath();c.fill();}
    const t=gl.createTexture();this.ownedTextures.add(t);const out={a:t,e:this.tex.hull.e};
    const upload=()=>{if(this.disposed||gl.isContextLost())return;gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,cv);gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);};
    upload();
    entries.forEach(([k,src],i)=>{const slot=A.first+i;if(slot>=A.grid*A.grid||typeof Image==='undefined')return;const img=new Image();
      img.onload=()=>{const [x,y]=slotXY(slot),sc=Math.min((S-2*pad)/img.width,(S-2*pad)/img.height),w=img.width*sc,h=img.height*sc;c.clearRect(x,y,S,S);c.drawImage(img,x+(S-w)/2,y+(S-h)/2,w,h);upload();onReady?.();};
      img.src=src;});
    return out;
  }
  upload(name, geo) {
    const gl = this.gl;
    let m = this.meshes[name];
    if (!m) m = this.meshes[name] = {pos: gl.createBuffer(), nor: gl.createBuffer(), uv: gl.createBuffer(), col: gl.createBuffer(), idx: gl.createBuffer(), count: 0};
    if(geo.previewToken&&(this.u32||geo.n<65536)){uploadPreviewGeo(this,m,geo);return;}
    delete m.previewToken;delete m.previewRevision;
    // v20.2 A version and a box per mesh: the shadow map is redrawn only when a caster changes.
    m.ver = (m.ver || 0) + 1;
    const supplied=geo.bounds,validBounds=geo.boundsVertexCount===geo.n&&Array.isArray(supplied)&&supplied.length===6&&supplied.every(Number.isFinite)&&supplied.slice(0,3).every((v,a)=>v<=supplied[a+3]);
    if(validBounds)m.bb=geo.n?supplied.slice():null;
    else { const P = geo.pos, b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < geo.n * 3; i += 3) for (let k = 0; k < 3; k++) { const v = P[i + k]; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; } m.bb = geo.n ? b : null; }
    m.flat = !this.u32 && geo.n >= 65536;
    if (m.flat) {
      // Clipped rooms can exceed 16-bit indices. Expand only on devices without
      // the uint-index extension, rather than silently hiding the whole group.
      for (const [key, width] of [['pos',3],['nor',3],['uv',2],['col',4]]) {
        const src = geo[key], dst = new src.constructor(geo.ni * width);
        for (let i=0;i<geo.ni;i++) for(let j=0;j<width;j++) dst[i*width+j]=src[geo.idx[i]*width+j];
        gl.bindBuffer(gl.ARRAY_BUFFER,m[key]); gl.bufferData(gl.ARRAY_BUFFER,dst,gl.STATIC_DRAW);
      }
      m.count=geo.ni; return;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, m.pos); gl.bufferData(gl.ARRAY_BUFFER, geo.pos.subarray(0, geo.n * 3), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.nor); gl.bufferData(gl.ARRAY_BUFFER, geo.nor.subarray(0, geo.n * 3), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.uv); gl.bufferData(gl.ARRAY_BUFFER, geo.uv.subarray(0, geo.n * 2), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.col); gl.bufferData(gl.ARRAY_BUFFER, geo.col.subarray(0, geo.n * 4), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.idx);
    if (this.u32 || geo.n < 65536) {
      m.type = this.u32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.u32 ? geo.idx.subarray(0, geo.ni) : Uint16Array.from(geo.idx.subarray(0, geo.ni)), gl.STATIC_DRAW);
      m.count = geo.ni;
    } else m.count = 0;
  }
  setLines(name, data) {
    const gl = this.gl;
    let l = this.lines[name]; if (!l) l = this.lines[name] = {pos: gl.createBuffer(), col: gl.createBuffer(), count: 0};
    gl.bindBuffer(gl.ARRAY_BUFFER, l.pos); gl.bufferData(gl.ARRAY_BUFFER, data.pos, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, l.col); gl.bufferData(gl.ARRAY_BUFFER, data.col, gl.DYNAMIC_DRAW);
    l.count = data.pos.length / 3;
  }
  setPoints(name, pos, col, size) {
    const gl = this.gl;
    let p = this.points[name]; if (!p) p = this.points[name] = {pos: gl.createBuffer(), col: gl.createBuffer(), size: gl.createBuffer(), count: 0};
    gl.bindBuffer(gl.ARRAY_BUFFER, p.pos); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, p.col); gl.bufferData(gl.ARRAY_BUFFER, col, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, p.size); gl.bufferData(gl.ARRAY_BUFFER, size, gl.STATIC_DRAW);
    p.count = pos.length / 3;
  }
  // list: [{a, b: its two ends, ra, rb: half its width there, ka, kb: its strength there (0…1), col: 0…255}]; a and b the same: a round glow.
  setBars(name, list) {
    const gl = this.gl, F = new Float32Array(list.length * 18 * 13), set = this.bars || (this.bars = {}), b = set[name] || (set[name] = {pos: gl.createBuffer(), count: 0}); let i = 0;
    for (const q of list) {
      const d = C.sub(q.a, q.b), l = C.len(d), u = l > 1e-6 ? C.mul(d, 1 / l) : [0, 1, 0], c = q.col, at = [[q.b, q.rb, q.kb, -1], [q.b, q.rb, q.kb, 0], [q.a, q.ra, q.ka, 0], [q.a, q.ra, q.ka, 1]];
      for (let k = 0; k < 3; k++) for (const [e, x] of [[k, -1], [k, 1], [k + 1, 1], [k, -1], [k + 1, 1], [k + 1, -1]]) { const [p, w, s, y] = at[e]; F.set([p[0], p[1], p[2], u[0], u[1], u[2], x, y, w, c[0] / 255, c[1] / 255, c[2] / 255, s], i); i += 13; }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, b.pos); gl.bufferData(gl.ARRAY_BUFFER, F, gl.DYNAMIC_DRAW); b.count = i / 13;
  }
  drawBars(name, m) {
    const b = this.bars?.[name]; if (!b?.count) return;
    const gl = this.gl, at = [['aPos', 3, 0], ['aDir', 3, 12], ['aAt', 3, 24], ['aCol', 4, 36]];
    if (this.pbar === undefined) { try { this.pbar = compile(gl, VS_BAR, FS_BAR); } catch (e) { console.error(e); this.pbar = null; } } const p = this.pbar; if (!p) return;
    gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, m.VP); gl.uniform3fv(p.u.uEye, this.eye()); gl.uniform1f(p.u.uPx, 2.5 * Math.tan(this.cam.fov / 2) / this.canvas.height * (this._capturePointDpr ?? Math.min(2, window.devicePixelRatio || 1)));
    gl.bindBuffer(gl.ARRAY_BUFFER, b.pos); for (const [k, n, o] of at) { gl.enableVertexAttribArray(p.a[k]); gl.vertexAttribPointer(p.a[k], n, gl.FLOAT, false, 52, o); }
    gl.drawArrays(gl.TRIANGLES, 0, b.count); for (const [k] of at) gl.disableVertexAttribArray(p.a[k]);
  }
  // list, the farthest first: [{p: its middle, r: half its size, col: the smoke's color 0…255, k: how far it covers, heat, fire: how strongly it burns, seed, age}].
  setPuffs(name, list) {
    const gl = this.gl, F = new Float32Array(list.length * 6 * 14), set = this.puffs || (this.puffs = {}), b = set[name] || (set[name] = {pos: gl.createBuffer(), count: 0}); let i = 0;
    for (const q of list) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { F.set([q.p[0], q.p[1], q.p[2], x, y, q.r, q.col[0] / 255, q.col[1] / 255, q.col[2] / 255, q.k, q.heat, q.fire, q.seed, q.age], i); i += 14; }
    gl.bindBuffer(gl.ARRAY_BUFFER, b.pos); gl.bufferData(gl.ARRAY_BUFFER, F, gl.DYNAMIC_DRAW); b.count = i / 14;
  }
  drawPuffs(name, m) {
    const b = this.puffs?.[name]; if (!b?.count) return;
    const gl = this.gl, at = [['aPos', 3, 0], ['aAt', 3, 12], ['aCol', 4, 24], ['aFire', 4, 40]];
    if (this.ppuff === undefined) { try { this.ppuff = compile(gl, VS_PUFF, FS_PUFF); } catch (e) { console.error(e); this.ppuff = null; } } const p = this.ppuff; if (!p) return;
    gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, m.VP); gl.uniform3fv(p.u.uEye, this.eye());
    gl.bindBuffer(gl.ARRAY_BUFFER, b.pos); for (const [k, n, o] of at) { gl.enableVertexAttribArray(p.a[k]); gl.vertexAttribPointer(p.a[k], n, gl.FLOAT, false, 56, o); }
    gl.drawArrays(gl.TRIANGLES, 0, b.count); for (const [k] of at) gl.disableVertexAttribArray(p.a[k]);
  }
  // list: [{p: its middle, r: its radius, col: 0…255, k: its strength, kind: 0 a flash, 1 a shell, 2 a ring, n: the way a ring faces, w: the width of its band as a share of r, seed}].
  setShocks(name, list) {
    const gl = this.gl, F = new Float32Array(list.length * 6 * 16), set = this.shocks || (this.shocks = {}), b = set[name] || (set[name] = {pos: gl.createBuffer(), count: 0}); let i = 0;
    for (const q of list) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const n = q.n || [0, 1, 0]; F.set([q.p[0], q.p[1], q.p[2], n[0], n[1], n[2], x, y, q.r, q.col[0] / 255, q.col[1] / 255, q.col[2] / 255, q.k, q.kind, q.w || .2, q.seed || 0], i); i += 16; }
    gl.bindBuffer(gl.ARRAY_BUFFER, b.pos); gl.bufferData(gl.ARRAY_BUFFER, F, gl.DYNAMIC_DRAW); b.count = i / 16;
  }
  drawShocks(name, m) {
    const b = this.shocks?.[name]; if (!b?.count) return;
    const gl = this.gl, at = [['aPos', 3, 0], ['aAx', 3, 12], ['aAt', 3, 24], ['aCol', 4, 36], ['aWay', 3, 52]];
    if (this.pshock === undefined) { try { this.pshock = compile(gl, VS_SHOCK, FS_SHOCK); } catch (e) { console.error(e); this.pshock = null; } } const p = this.pshock; if (!p) return;
    gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, m.VP); gl.uniform3fv(p.u.uEye, this.eye());
    gl.bindBuffer(gl.ARRAY_BUFFER, b.pos); for (const [k, n, o] of at) { gl.enableVertexAttribArray(p.a[k]); gl.vertexAttribPointer(p.a[k], n, gl.FLOAT, false, 64, o); }
    gl.drawArrays(gl.TRIANGLES, 0, b.count); for (const [k] of at) gl.disableVertexAttribArray(p.a[k]);
  }
  // The hull program with the tears of a wreck in it, made when the first ship breaks (or before: warmWreck). null where it cannot be: the pieces are then drawn with the plain one, their tears not cut.
  wreckProgram() {
    if (this.pwreck === undefined) { const gl = this.gl, head = '#define WRECK\n'; try { this.pwreck = compile(gl, head + VS_MESH, this.armorDerivatives ? '#extension GL_OES_standard_derivatives : enable\n#define ARMOR_DERIVATIVES\n' + head + FS_MESH : head + FS_MESH); } catch (e) { console.error(e); this.pwreck = null; } }
    return this.pwreck;
  }
  // A ship broken into pieces: for each mesh one index list more, sorted by piece, over the same vertices. B: breakUp's plan; kept until dropBreak.
  breakOf(B, asset) {
    const all = this.breaks || (this.breaks = new Map()); let e = all.get(B); if (e) return e; const gl = this.gl; e = {idx: {}}; all.set(B, e);
    for (const name in B.lists) { const mm = asset.meshes[name]; if (!mm || mm.flat || mm.type == null) continue; const b = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mm.type === gl.UNSIGNED_INT ? B.lists[name].idx : Uint16Array.from(B.lists[name].idx), gl.STATIC_DRAW); e.idx[name] = b; }
    return e;
  }
  dropBreak(B) { const e = this.breaks?.get(B); if (!e) return; this.breaks.delete(B); if (!this.gl.isContextLost()) for (const k in e.idx) this.gl.deleteBuffer(e.idx[k]); }
  // v18 The design screen shows the drives lit at cruise in the design's engine
  // colour, each with a short plume aft (-x), so the colour reads at a glance.
  setGlow(list, rgb) {   // flat [x,y,z,size,...]; rgb: the design's engine colour
    const n = list.length / 4, P = 4, pos = new Float32Array(n * P * 3), col = new Uint8Array(n * P * 4), size = new Float32Array(n * P), c = rgb || [110, 185, 255];
    for (let k = 0; k < n; k++) for (let j = 0; j < P; j++) { const i = k * P + j, s0 = list[k * 4 + 3], d = j ? s0 * j * 1.6 : 0; pos[i * 3] = list[k * 4] - d; pos[i * 3 + 1] = list[k * 4 + 1]; pos[i * 3 + 2] = list[k * 4 + 2]; size[i] = s0 * 2.2 * (j ? 1 - .18 * j : 1); col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2]; col[i * 4 + 3] = j ? Math.round(160 * (1 - .22 * j)) : 210; }
    this.setPoints('glow', pos, col, size);
  }
  makeStars() {
    const n = 1400, pos = new Float32Array(n * 3), col = new Uint8Array(n * 4), size = new Float32Array(n), R = rng(42);
    for (let k = 0; k < n; k++) {
      const u = R() * 2 - 1, a = R() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      pos[k * 3] = Math.cos(a) * s; pos[k * 3 + 1] = u; pos[k * 3 + 2] = Math.sin(a) * s;
      const b = 120 + R() * 135, tint = R();
      col[k * 4] = b * (tint < 0.2 ? 1 : 0.85); col[k * 4 + 1] = b * 0.92; col[k * 4 + 2] = b * (tint > 0.75 ? 1 : 0.88); col[k * 4 + 3] = 255;
      size[k] = R() < 0.06 ? 2.6 : 1.4;
    }
    this.setPoints('stars', pos, col, size); this.starDirs = pos; this.starCol = col;
  }
  // The space views' sky: 8000 stars on the unit sphere, two in five of them
  // crowded along the galactic band (thickest toward its core), most faint and
  // a few bright, blue-white to orange. Each star is a quad of four corners.
  makeSky() {
    const gl = this.gl, n = 8000, R = rng(1977), nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
    const G = nrm([0.3, 0.86, -0.41]), e1 = nrm([G[1] * 1 - G[2] * 0, G[2] * 0 - G[0] * 1, 0]), e2 = [G[1] * e1[2] - G[2] * e1[1], G[2] * e1[0] - G[0] * e1[2], G[0] * e1[1] - G[1] * e1[0]];
    const ca = 2.3, GC = nrm([e1[0] * Math.cos(ca) + e2[0] * Math.sin(ca), e1[1] * Math.cos(ca) + e2[1] * Math.sin(ca), e1[2] * Math.cos(ca) + e2[2] * Math.sin(ca)]);
    const gauss = () => { let u = 0; for (let k = 0; k < 4; k++) u += R(); return (u - 2) * 1.7; };
    const TEMP = [[.12, [.68, .78, 1]], [.45, [.85, .9, 1]], [.75, [1, .98, .95]], [.9, [1, .9, .72]], [1, [1, .72, .52]]];
    const dir = new Float32Array(n * 12), cor = new Float32Array(n * 8), col = new Uint8Array(n * 16), idx = new Uint16Array(n * 6);
    for (let k = 0; k < n; k++) {
      let d, m = Math.pow(R(), 3.2);
      if (R() < 0.4) { const th = R() < 0.5 ? ca + gauss() * 0.7 : R() * Math.PI * 2, b = gauss() * 0.09, cb = Math.cos(b), sb = Math.sin(b); d = [0, 1, 2].map(i => cb * (Math.cos(th) * e1[i] + Math.sin(th) * e2[i]) + sb * G[i]); m *= 0.8; }
      else { const u = R() * 2 - 1, a = R() * Math.PI * 2, s = Math.sqrt(1 - u * u); d = [Math.cos(a) * s, u, Math.sin(a) * s]; }
      d = nrm(d); const t = R(), c = (TEMP.find(x => t < x[0]) || TEMP[4])[1];
      for (let v = 0; v < 4; v++) { dir.set(d, (k * 4 + v) * 3); cor.set([v >> 1, v & 1 ? 1 : -1], (k * 4 + v) * 2); col.set([c[0] * 255, c[1] * 255, c[2] * 255, Math.round(m * 255)], (k * 4 + v) * 4); }
      idx.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 2, k * 4 + 1, k * 4 + 3], k * 6);
    }
    const buf = (target, data) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b; };
    this.sky = {G, GC, count: n * 6, dir: buf(gl.ARRAY_BUFFER, dir), cor: buf(gl.ARRAY_BUFFER, cor), col: buf(gl.ARRAY_BUFFER, col), idx: buf(gl.ELEMENT_ARRAY_BUFFER, idx)};
  }
  // The sky texture, painted on first use (null where it cannot be).
  skyTexture() {
    if (this.skyTex !== undefined) return this.skyTex;
    const gl = this.gl; this.skyTex = null; let fb = null, gen = null;
    try {
      if (!this.sky) this.makeSky();
      gen = compile(gl, VS_BG, FS_SKYGEN); const W = 2048, H = 1024, t = gl.createTexture(); this.ownedTextures.add(t);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('sky framebuffer incomplete');
      gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.useProgram(gen.p); gl.uniform3fv(gen.u.uG, this.sky.G); gl.uniform3fv(gen.u.uGC, this.sky.GC);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bgBuf); gl.enableVertexAttribArray(gen.a.aP); gl.vertexAttribPointer(gen.a.aP, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(gen.a.aP);
      this.skyTex = t;
    } catch (e) { console.error(e); }
    finally { gl.bindFramebuffer(gl.FRAMEBUFFER, this._post?.fb || null); if (fb) gl.deleteFramebuffer(fb); if (gen) gl.deleteProgram(gen.p); gl.viewport(0, 0, this.canvas.width, this.canvas.height); }
    return this.skyTex;
  }
  // The galactic band and nebulae behind everything (sky.k dims them).
  drawSkyBg(m, sky) {
    const gl = this.gl, inv = M4.inv(m.VP); if (!inv) return false;
    if (!this.sky) this.makeSky();
    const tex = this.skyTexture(), key = tex ? 'pskyt' : 'psky';
    if (this[key] === undefined) { try { this[key] = compile(gl, VS_BG, tex ? FS_SKYTEX : FS_SKY); } catch (e) { console.error(e); this[key] = null; } }
    const p = this[key]; if (!p) return false;
    gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uInv, false, inv); gl.uniform1f(p.u.uK, sky.k ?? 1);
    if (tex) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(p.u.uTex, 0); } else { gl.uniform3fv(p.u.uG, this.sky.G); gl.uniform3fv(p.u.uGC, this.sky.GC); }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bgBuf); gl.enableVertexAttribArray(p.a.aP); gl.vertexAttribPointer(p.a.aP, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(p.a.aP); return true;
  }
  // The stars, as dots or (sky.s > 0) streaks away from sky.dir; added onto the sky.
  drawStars(m, sky) {
    const gl = this.gl;
    if (this.pstar === undefined) { try { this.pstar = compile(gl, VS_STAR, FS_STAR); } catch (e) { console.error(e); this.pstar = null; } }
    const p = this.pstar; if (!p) return; if (!this.sky) this.makeSky(); const S = this.sky;
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, m.VP); gl.uniform3fv(p.u.uF, sky.dir || [1, 0, 0]); gl.uniform1f(p.u.uS, sky.s || 0);
    gl.uniform2f(p.u.uRes, this.canvas.width, this.canvas.height); gl.uniform1f(p.u.uPx, this.canvas.width / Math.max(1, this.canvas.clientWidth || this.canvas.width)); gl.uniform1f(p.u.uK, sky.stars ?? 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, S.dir); gl.enableVertexAttribArray(p.a.aDir); gl.vertexAttribPointer(p.a.aDir, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, S.cor); gl.enableVertexAttribArray(p.a.aCorner); gl.vertexAttribPointer(p.a.aCorner, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, S.col); gl.enableVertexAttribArray(p.a.aCol); gl.vertexAttribPointer(p.a.aCol, 4, gl.UNSIGNED_BYTE, true, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, S.idx); gl.drawElements(gl.TRIANGLES, S.count, gl.UNSIGNED_SHORT, 0);
    gl.disableVertexAttribArray(p.a.aDir); gl.disableVertexAttribArray(p.a.aCorner); gl.disableVertexAttribArray(p.a.aCol);
  }
  captureSize(scale=2){
    const gl=this.gl,viewport=gl.getParameter(gl.MAX_VIEWPORT_DIMS),rb=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),dpr=typeof window!=='undefined'?window.devicePixelRatio:1;
    return captureDimensions(this.canvas.clientWidth,this.canvas.clientHeight,scale,dpr,{maxWidth:Math.min(rb||8192,viewport?.[0]||8192),maxHeight:Math.min(rb||8192,viewport?.[1]||8192)});
  }
  capture(scale=2){return rendererCapture(this,scale);}
  resize() {
    if(this._captureSize){const {width,height}=this._captureSize;if(this.canvas.width!==width)this.canvas.width=width;if(this.canvas.height!==height)this.canvas.height=height;return;}
    // renderScale (≤1) lowers the resolution when a busy scene drops frames.
    const dpr = Math.min(2, window.devicePixelRatio || 1) * C.clamp(this.renderScale || 1, .4, 1);
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr)), h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }
  eye() {
    const c = this.cam, s = Math.sin(c.ph), v = [c.r * s * Math.cos(c.th), c.r * Math.cos(c.ph), c.r * s * Math.sin(c.th)], F = c.frame;
    // An optional orbit frame (column-major 3x3) lets the trial camera follow a pitched or rolled ship.
    if (F) return [c.target[0] + F[0] * v[0] + F[3] * v[1] + F[6] * v[2], c.target[1] + F[1] * v[0] + F[4] * v[1] + F[7] * v[2], c.target[2] + F[2] * v[0] + F[5] * v[1] + F[8] * v[2]];
    return [c.target[0] + v[0], c.target[1] + v[1], c.target[2] + v[2]];
  }
  matrices() {
    const w = this.canvas.width, h = this.canvas.height, c = this.cam;
    const e = this.eye();
    const up = c.frame ? [c.frame[3], c.frame[4], c.frame[5]] : Math.abs(Math.sin(c.ph)) < 1e-3 ? [Math.cos(c.th + Math.PI), 0, Math.sin(c.th + Math.PI)] : [0, 1, 0];
    const P = c.ortho?M4.ortho(2*c.r*Math.tan(c.fov/2),w/h,Math.max(.5,c.r*.02),c.r*8+6000):M4.persp(c.fov, w / h, c.near || Math.max(0.5, c.r * 0.02), Math.max(c.far || c.r * 8 + 6000, this._fleetFar || 0));
    if (c.shift && !c.ortho) { P[8] -= c.shift[0]; P[9] -= c.shift[1]; }/* the middle of the picture moved over the screen, without looking at the thing askew */
    const V = M4.lookAt(e, c.target, up);
    return {P, V, VP: M4.mul(P, V), eye: e};
  }
  ray(px, py) {   // ray from a CSS-pixel point, in ship coordinates
    const m = this.matrices(), inv = M4.inv(m.VP); if (!inv) return null;
    const rect = this.canvas.getBoundingClientRect();
    const x = (px - rect.left) / rect.width * 2 - 1, y = 1 - (py - rect.top) / rect.height * 2;
    const a = M4.xf(inv, [x, y, -1]), b = M4.xf(inv, [x, y, 1]);
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]);
    return {o: [a[0] - this.off[0], a[1] - this.off[1], a[2] - this.off[2]], d: [d[0] / l, d[1] / l, d[2] / l]};
  }
  project(p) {
    const m = this.matrices(), q = M4.xf(m.VP, [p[0] + this.off[0], p[1] + this.off[1], p[2] + this.off[2]]);
    const rect = this.canvas.getBoundingClientRect();
    return [rect.left + (q[0] + 1) / 2 * rect.width, rect.top + (1 - q[1]) / 2 * rect.height, q[2]];
  }
  pickSurface(px,py,ship=this.surfaceShip){const r=this.ray(px,py);return ship&&r&&typeof C.surfacePick==='function'?C.surfacePick(ship,r.o,r.d):null;}
  pickStructureSurface(px,py,ship,parentStructureId,options={}){
    const r=this.ray(px,py);if(!r)return null;
    const candidates=structureSurfaceCandidates(ship,r.o,r.d,parentStructureId,options);
    return candidates[Math.max(0,Math.trunc(options.depthIndex||0))]||null;
  }
  pickPlacementSurface(px,py,ship,options={}){
    const r=this.ray(px,py);if(!r)return null;
    const candidates=placementSurfaceCandidates(ship,r.o,r.d,options);
    return candidates[Math.max(0,Math.trunc(options.depthIndex||0))]||null;
  }
  setPlacementDiagnostics(ship,diagnostics){
    this.placementDiagnostics=diagnostics||null;
    this.setLines('placement-diagnostics',placementDiagnosticLines(ship,diagnostics));
    if(this.upload)this.upload('placement-ghost',placementGhostMesh(ship,diagnostics));
  }
  setSurfaceSelection(ship,ids=[]){this.surfaceShip=ship;this.surfaceSelection=ids.slice();this._surfaceSelection=this.surfaceSelection;this.setLines('surfaces',surfaceSelectionLines(ship,ids));}
  draw(opt={}) {
    const gl = this.gl;if(this.disposed||gl.isContextLost())return false;this.resize();
    if(this._surfaceSelection!==this.surfaceSelection)this.setSurfaceSelection(this.surfaceShip,this.surfaceSelection||[]);
    gl.colorMask(true,true,true,true);gl.depthMask(true);gl.disable(gl.SCISSOR_TEST);
    this.postBegin(opt);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0.02, 0.03, 0.045, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this._fleetFar = opt.fleet ? fleetFarPlane(this, opt.fleet) : 0;
    const m = this.matrices();
    // Shields shimmer in the animated fleet and trial views; the editor redraws
    // on demand, so it keeps one still frame of the pattern.
    this.rayTime=this._captureTime??(opt.fleet?(performance.now()/1000)%600:7.3);
    this.paint=opt.paint||'neutral';this.setLights(opt.lights);this.engineTint=opt.engineGlow&&opt.engineGlow!=='blue'?C.engineGlowRGB(opt.engineGlow):null;this.engineK=1;this.hullLength=opt.hullLength||1600;this.sourceRed=opt.reference==='venator';this.meshScale=opt.fleet?null:opt.meshScale||null;this.hidden=opt.fleet?null:opt.hidden||null;
    this.clip = opt.mode === 'cut' ? opt.clip : null;
    this.look = this.pickLook(opt); this.shTile = null;
    this.linkSet = !opt.fleet && opt.links ? linkSet(opt.links, opt.links.at, {rot: MAT3_I, off: this.off, center: [0, 0, 0]}) : null;/* 2026-12-24 the design screen's trial of a joint, a mount or the walk: {links, meshes, at} */
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    // The space views (opt.sky) have their own sky: the galactic band, then the
    // stars, which the hyperspace jump stretches; the planet and the tunnel go over them.
    const sky = opt.sky && !(opt.hyper && (opt.hyper.k ?? 1) >= 1) ? opt.sky : null;
    if (!(sky && this.drawSkyBg(m, sky))) {
      gl.useProgram(this.pb.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bgBuf); gl.enableVertexAttribArray(this.pb.a.aP); gl.vertexAttribPointer(this.pb.a.aP, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(this.pb.a.aP);
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    const e = m.eye;
    if (sky) this.drawStars(m, sky);
    else if (!opt.sky && !opt.noStars && !opt.hyper) this.drawPoints('stars', m, [e[0], e[1], e[2]], this.cam.r * 6 + 3000, 1, true);
    if (!opt.ground) this.groveNow = null; this.planetLight = !!opt.planet; if (opt.planet || opt.bodies?.length) { const eye = m.eye, far = q => Math.hypot(q.center[0] - eye[0], q.center[1] - eye[1], q.center[2] - eye[2]) - q.radius; for (const q of [...(opt.planet ? [opt.planet] : []), ...(opt.bodies || [])].sort((a, b) => far(b) - far(a))) this.drawPlanet(m, q, !!opt.skyShield && q === opt.planet); if (opt.planet?.yard) this.drawYard(m, opt.planet); }/* 2026-12-04 the scene's moons and a moon's primary drawn as the planet is, the farthest first */ if (opt.skyShield) this.drawSkyShield(m, opt.skyShield);/* 2026-12-27 */ if (opt.hyper) this.drawHyper(m, opt.hyper);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    if (!opt.holo && this.holo) this.holoDrop();
    if(opt.fleet){this.postMotion(m,opt);this.drawFleet(m,opt);this.shTile=null;this.postEnd(m,opt);if(gl.isContextLost())return false;this._lastDrawOptions=opt;return true;}
    if (opt.holo && this.drawHolo(m, opt)) { this._lastDrawOptions = opt; return !gl.isContextLost(); }/* 2026-12-28 the title's ship */
    if (this.look.shadow && !this.noShadow && !this.linkSet) this.shTile = this.shadowDesign(opt);
    this.drawLines('grid', m, 1);
    gl.disable(gl.BLEND); gl.depthMask(true);
    const solids = ['gen', 'shield', 'hyper', 'engine', 'refEngine', 'nozzle', 'hangar'];
    if (opt.mode === 'xray') {
      /* 2026-12-06 (user「各パーツも分かりやすいように編集画面で色分けして。各パーツ、区画はわかりやすいように半透明に」): in the see-through view
         every part and every zone is see-through. Nothing here writes depth, so a part inside a zone, a zone behind a part and a part behind
         another all show; the parts carry their kind's colour (the app builds them coded in this view). Before, the parts and the hangar and
         storage zones were opaque. */
      this.drawGlow(m);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      /* 2026-12-06 browser check: nothing writes depth, so what is drawn last lies on top. The hull, then the zones, then the parts, so a
         part keeps its kind's colour; before, the crew zones (drawn last over the whole interior) washed every part blue. */
      this.drawMesh('hull', m, 0.13, 0.25); this.drawMesh('struct', m, 0.16, 0.25); this.drawMesh('plate', m, 0.16, 0.25);this.drawMesh('refHull',m,.13,0);this.drawMesh('refStruct',m,.16,0);this.drawMesh('refHatches',m,.3,0);
      for(const name of ['surfaceArmor','surfaceDevices','surfaceDetail'])this.drawMesh(name,m,.22,0);
      this.drawMesh('armorPlates',m,XRAY_SHELL_ALPHA,.25);this.drawLines('armorPlates',m,XRAY_SHELL_LINES);/* 2026-12-24 #205 the skin's plating, behind the zones and the parts */
      /* the crew zone fills the rest of the interior, fainter than the other zones */this.drawMesh('zoneCrew', m, XRAY_CREW_ALPHA, 0.55);
      this.drawMesh('zoneFill', m, XRAY_ZONE_ALPHA, 0.25);
      this.drawMesh('zoneCmd', m, XRAY_COMMAND_ALPHA, 0.25);
      this.drawMesh('zoneArmor', m, XRAY_ARMOR_ALPHA, 0.25);
      for (const n of solids) this.drawMesh(n, m, XRAY_PART_ALPHA);
      this.drawMesh('plant',m,XRAY_PART_ALPHA);this.drawMesh('refPlant',m,XRAY_PART_ALPHA);this.drawMesh('interior',m,XRAY_PART_ALPHA);this.drawMesh('preview',m,XRAY_PART_ALPHA);this.drawMesh('previewRef',m,XRAY_PART_ALPHA,0);
      gl.disable(gl.CULL_FACE); this.drawMesh('fits', m, XRAY_PART_ALPHA);this.drawMesh('refFits', m, XRAY_PART_ALPHA);this.drawMesh('previewFits',m,XRAY_PART_ALPHA);this.drawMesh('previewRefFits',m,XRAY_PART_ALPHA,0);
      gl.enable(gl.CULL_FACE);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -2);
      this.drawMesh('hatchOpen', m, 0.45);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      this.drawMesh('zonePick', m, 0.42, 0.55);this.drawMesh('platePick', m, 0.42, 0.55);
      this.drawRays(m, ['hatchRay'], 0.8);
    } else {
      const cut = opt.mode === 'cut';
      if (cut) gl.disable(gl.CULL_FACE); else { gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); }
      this.drawMesh('hull', m, 1); this.drawMesh('struct', m, 1); this.drawMesh('plate', m, 1);this.drawMesh('refHull',m,1,0);this.drawMesh('refStruct',m,1,0);this.drawMesh('refHatches',m,1,0);
      for(const name of ['surfaceArmor','surfaceDevices','surfaceDetail'])this.drawMesh(name,m,1,0);
      for (const n of solids) this.drawMesh(n, m, 1);
      if (opt.districts && !cut) { if (!opt.districtsHold/* the hull is being stretched: they come with its new shape */ && this.drawDistricts(m, opt.districts, this)) this.onTextureReady?.(); } else if (this.districtSets && !opt.districts) this.dropDistricts(this);
      this.drawMesh('preview',m,1);this.drawMesh('previewRef',m,1,0);
      if (cut){this.drawMesh('plant',m,1);this.drawMesh('refPlant',m,1);this.drawMesh('interior',m,1);}
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -2);
      this.drawMesh('hatchOpen', m, 1);
      if(this.tex.decals){gl.polygonOffset(-2,-4);this.drawMesh('decals',m,1);}
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.disable(gl.CULL_FACE); this.drawMesh('fits', m, 1);this.drawMesh('refFits', m, 1);this.drawMesh('previewFits',m,1);this.drawMesh('previewRefFits',m,1,0);
      this.drawGlow(m);
      this.drawRays(m, ['hatchRay'], 1);
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE); gl.depthMask(false);
    if (opt.mode === 'cut') this.drawLines('section', m, 1);
    const cutterClip=this.clip;this.clip=null;
    this.drawMesh('thruster',m,THRUSTER_ALPHA,.35);
    this.drawMesh('cutter',m,.24,.5);
    gl.disable(gl.DEPTH_TEST);this.drawLines('cutter',m,.38);
    gl.enable(gl.DEPTH_TEST);this.drawLines('cutter',m,1);this.clip=cutterClip;
    // 2026-12-05 phase C: the interior zones and their partitions lie inside the hull, so they are drawn over it.
    gl.disable(gl.DEPTH_TEST);this.drawLines('zones',m,.95);this.drawLines('zoneArmor',m,.8);/* 2026-12-06 the operations decks laid over a zone: their outlines show through the zone's solid */this.drawLines('zoneDecks',m,.9);gl.enable(gl.DEPTH_TEST);
    // 1c symmetry planes: faint lines, brighter where not hidden by the ship.
    gl.disable(gl.DEPTH_TEST); this.drawLines('symmetry', m, 0.45);
    gl.enable(gl.DEPTH_TEST); this.drawLines('symmetry', m, 1);
    gl.disable(gl.DEPTH_TEST); this.drawLines('ghost', m, 0.35);
    gl.enable(gl.DEPTH_TEST); this.drawLines('ghost', m, 1);
    gl.disable(gl.DEPTH_TEST); this.drawLines('placement-repeat', m, 0.45);
    gl.enable(gl.DEPTH_TEST); this.drawLines('placement-repeat', m, 1);
    this.drawMesh('placement-ghost',m,.24,.5);
    gl.disable(gl.DEPTH_TEST); this.drawLines('placement-diagnostics', m, 0.35);
    gl.enable(gl.DEPTH_TEST); this.drawLines('placement-diagnostics', m, 1);
    // PLAN-013 vertex handles: always visible, brighter where unoccluded.
    gl.disable(gl.DEPTH_TEST); this.drawLines('verts', m, 0.55);
    gl.enable(gl.DEPTH_TEST); this.drawLines('verts', m, 1);
    this.drawLines('surfaces',m,1);
    gl.depthMask(true); this.shTile = null;
    // getError() stalls the GPU pipeline; sample it occasionally.
    this._errCheck=(this._errCheck||0)+1;if(this._errCheck%120===1){const error=gl.getError();if(error===gl.OUT_OF_MEMORY)throw new Error('描画メモリが不足しました');}
    if(gl.isContextLost())return false;this._lastDrawOptions=opt;return true;
  }
  // Translucent pass for ray shields, after every opaque surface: depth-tested
  // but not depth-writing, pulled forward so the halo never fights the plating.
  drawRays(m, names, alpha) {
    const gl = this.gl; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -4);
    for (const n of names) this.drawRay(n, m, alpha);
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthMask(true); gl.disable(gl.BLEND);
  }
  drawRay(name, m, alpha) {
    const mm = this.meshes[name]; if (!mm || !mm.count) return;
    if(meshOutsideView(this,mm,m,this.meshScale?.[name]))return;
    const gl = this.gl;
    if (this.pray === undefined) { try { this.pray = compile(gl, VS_MESH, FS_RAY); } catch (e) { console.error(e); this.pray = null; } }
    const p = this.pray; if (!p) { gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); this.drawMesh(name, m, 0.6 * alpha); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); return; }
    gl.useProgram(p.p);
    gl.uniformMatrix4fv(p.u.uVP, false, m.VP); gl.uniform3fv(p.u.uOff, this.off);
    gl.uniform3fv(p.u.uCenter, this.modelCenter || [0, 0, 0]); gl.uniformMatrix3fv(p.u.uRot, false, this.modelRot || yawMatrix(this.modelYaw || 0)); gl.uniform3fv(p.u.uScl, this.meshScale?.[name] || [1, 1, 1]);
    gl.uniform3fv(p.u.uEye, m.eye); gl.uniform1f(p.u.uTime, this.rayTime || 0); gl.uniform1f(p.u.uAlpha, alpha);
    gl.uniform3fv(p.u.uClip, this.clip || [1e9, 1e9, 1e9]); gl.uniform1f(p.u.uClipOn, this.clip ? 1 : 0);
    const used = [], at = (k, buf, n, type, normd) => { const loc = p.a[k]; if (loc == null || loc < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, type, normd, 0, 0); used.push(loc); };
    at('aPos', mm.pos, 3, gl.FLOAT, false); at('aNor', mm.nor, 3, gl.BYTE, true); at('aUv', mm.uv, 2, gl.FLOAT, false); at('aCol', mm.col, 4, gl.UNSIGNED_BYTE, true);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mm.idx);
    if (mm.flat) gl.drawArrays(gl.TRIANGLES, 0, mm.count); else gl.drawElements(gl.TRIANGLES, mm.count, mm.type, 0);
    for (const loc of used) gl.disableVertexAttribArray(loc);
  }
  drawGlow(m) {
    const gl = this.gl; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    this.drawPoints('glow', m, this.off, 1, 2, false);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
  // Port lights: a colour name from the design ('off' for none; white by default).
  setLights(k){const c=k==='off'?null:SHIP_LIGHTS[k]||SHIP_LIGHTS.white;this.lightCol=c||[0,0,0];this.lightK=c?1:0;}
  // 2026-12-24 A unit whose joints or mounts stand turned (this.linkSet, see linkSet below) draws the mesh once without what they move and once for every link in its own place.
  drawMesh(name, m, alpha, emi) {
    const K = this.linkSet, body = !K?.only || K.only.includes(-1); if (!K || !K.moving[name]) { if (body) this.drawSpans(name, m, alpha, emi); return; }
    const keep = {off: this.off, modelCenter: this.modelCenter, modelRot: this.modelRot, hidden: this.hidden, shTile: this.shTile}, own = keep.hidden?.[name], sht = keep.shTile;
    this.hidden = {[name]: spanJoin(own, K.moving[name])}; if (body) this.drawSpans(name, m, alpha, emi);
    for (const l of K.list) { if (!l.rest[name] || K.only && !K.only.includes(l.i)) continue; this.off = l.off; this.modelCenter = l.center; this.modelRot = l.rot; this.hidden = {[name]: spanJoin(own, l.rest[name])}; if (sht?.linkM?.[l.i]) this.shTile = {...sht, M: sht.linkM[l.i]}; this.drawSpans(name, m, alpha, emi); }
    Object.assign(this, keep);
  }
  drawSpans(name, m, alpha, emi) {
    const mm = this.meshes[name]; if (!mm || !mm.count) return;
    const W = this.piece, wl = W && W.B.lists[name], own = wl && wl.runs[W.i]; if (W && !(own && own[1] + own[3])) return;
    if(meshOutsideView(this,W?{bb:W.B.pieces[W.i].box}:mm,m,this.unitScl||this.meshScale?.[name]))return;
    const gl = this.gl, pw = W ? this.wreckProgram() : null, p = pw || this.pm, source=MESH_SOURCE[name]||(name.startsWith('district:')?'struct':name), tx = this.tex[MESH_TEX[name] || 'hull'];
    gl.useProgram(p.p);
    const lit=this.lightK>0&&LIGHT_MESHES.has(source)&&(alpha==null||alpha>.9),ports=this.lightK>0&&source==='surfaceDevices'&&(alpha==null||alpha>.9);gl.uniform1f(p.u.uLightK,lit?this.lightK:0);gl.uniform1f(p.u.uPortK,ports?this.lightK:0);
    {const H=Math.max(1,this.canvas.height),t=2*Math.tan((this.cam.fov||.72)/2);gl.uniform2f(p.u.uPix,t/H,this.cam.ortho?t*this.cam.r/H:0);}if(lit||ports)gl.uniform3fv(p.u.uLightCol,this.lightCol);
    gl.uniformMatrix4fv(p.u.uVP, false, m.VP); gl.uniform3fv(p.u.uOff, this.off);
    gl.uniform3fv(p.u.uCenter,this.modelCenter||[0,0,0]);gl.uniformMatrix3fv(p.u.uRot,false,this.modelRot||yawMatrix(this.modelYaw||0));gl.uniform3fv(p.u.uScl,this.unitScl||this.meshScale?.[name]||[1,1,1]);gl.uniform1f(p.u.uFlash,this.unitFlash||0);
    const lk = this.look || LOOKS.flat; gl.uniform3fv(p.u.uL1, lk.L1); gl.uniform3fv(p.u.uL2, lk.L2);
    const dusk = this.groveNow ? this.groveShade() : 0/* a vehicle under the roof of a wood */; gl.uniform3fv(p.u.uC1, dusk ? lk.C1.map(x => x * (1 - .62 * dusk)) : lk.C1); gl.uniform3fv(p.u.uC2, lk.C2); gl.uniform3fv(p.u.uSky, lk.sky); gl.uniform3fv(p.u.uGnd, lk.gnd); gl.uniform2f(p.u.uLook, lk.tone, lk.exp);
    const sht = this.shTile, SH = this.sh; if (sht && SH && sht.M && !this.unitScl) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, SH.t); gl.uniform1i(p.u.uShadow, 2); gl.uniformMatrix4fv(p.u.uShM, false, sht.M); gl.uniform4fv(p.u.uShTile, sht.uv); gl.uniform4f(p.u.uShK, 1, 1 / SH.size, sht.bias, sht.noff); } else gl.uniform4f(p.u.uShK, 0, 0, 0, 0);
    gl.uniform3fv(p.u.uEye, m.eye); const X = this.motion, go = X && this.unitMove; gl.uniform1f(p.u.uAlpha, this._post && alpha === 1 ? 1 / 255 : alpha);
    if (p.u.uMove) { gl.uniform4f(p.u.uMove, go ? go[0] : 0, go ? go[1] : 0, go ? go[2] : 0, go ? 1 : 0); if (go) { gl.uniformMatrix4fv(p.u.uVPn, false, m.VP); gl.uniformMatrix4fv(p.u.uVPo, false, X.VPo); gl.uniform2fv(p.u.uView, X.view); } }
    if (p.u.uBurnN) { const B = this.burns; gl.uniform1f(p.u.uBurnN, B ? 1 : 0); if (B) { gl.uniform4fv(p.u.uBurn || p.u['uBurn[0]'], B.at); gl.uniform2fv(p.u.uBurnK || p.u['uBurnK[0]'], B.k); } }
    gl.uniform1f(p.u.uPaint,this.paint==='dark'?2:this.paint==='republic'?1:0);{const hl=this.hullLength||1600;if(this.paint==='station')gl.uniform4f(p.u.uStation,hl/2,hl/2,0,hl/2);else gl.uniform4f(p.u.uStation,0,0,0,0);}gl.uniform1f(p.u.uRefHull,name==='refHull'&&!this.sourceRed?1:0);gl.uniform1f(p.u.uHullLength,this.hullLength||1600);
    gl.uniform1f(p.u.uReference, REFERENCE_SHADED.has(source)||source.startsWith('refTur_')||source.startsWith('refTurBody_')||source.startsWith('refTurBase_')?1:source==='refEngine'?2:0);
    gl.uniform1f(p.u.uSkinScale,source==='surfaceArmor'?30:source==='struct'||source==='hull'||source==='preview'||source==='plate'?48:0);
    // v18 Drive nozzles burn in the design's engine colour, brighter with thrust.
    const drive=source==='nozzle'||source==='refEngine',tint=drive?this.engineTint:null;gl.uniform4fv(p.u.uEmiTint,tint?[tint[0]/255,tint[1]/255,tint[2]/255,1]:[1,1,1,0]);
    gl.uniform1f(p.u.uEmi, (emi == null ? 1 : emi) * (MESH_EMI[name] == null ? 1 : MESH_EMI[name]) * (drive ? (this.engineK ?? 1) : 1));
    gl.uniform3fv(p.u.uClip, this.clip || [1e9, 1e9, 1e9]); gl.uniform3fv(p.u.uClipLo, this.clipLo || [-1e9, -1e9, -1e9]); gl.uniform1f(p.u.uClipOn, this.clip || this.clipLo ? 1 : 0); gl.uniform1f(p.u.uBack, BACK_OWN.has(source)||/^tur(Far)?(Base|Body)?_/.test(source)/* 2026-12-17 every turret group (fixed base, housing, elevating group) and their distant-view meshes light their back faces as the editor's fittings mesh does (regression review: turBase_/turBody_ were drawn with the dark back colour) */ ? 1 : 0);
    gl.uniform4fv(p.u.uSeam, this.seam || [0, 0, 1, 0]); gl.uniform1f(p.u.uChar, this.char || 0); { const b = this.blast; gl.uniform4fv(p.u.uBlast, b ? [...b.p, b.r * b.r] : [0, 0, 0, 0]); if (b) gl.uniform3fv(p.u.uBlastC, b.col); }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tx.a); gl.uniform1i(p.u.uTex, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tx.e); gl.uniform1i(p.u.uEmiTex, 1);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.tex.armor?.a||tx.a); gl.uniform1i(p.u.uArmorTex, 3);
    const at = (loc, buf, n, type, normd) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, type, normd, 0, 0); };
    at(p.a.aPos, mm.pos, 3, gl.FLOAT, false); at(p.a.aNor, mm.nor, 3, gl.BYTE, true);
    at(p.a.aUv, mm.uv, 2, gl.FLOAT, false); at(p.a.aCol, mm.col, 4, gl.UNSIGNED_BYTE, true);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mm.idx);
    // Hidden index ranges belong to parts the editor is previewing elsewhere.
    const span = (start, count) => { if (count <= 0) return; if (mm.flat) gl.drawArrays(gl.TRIANGLES, start, count); else gl.drawElements(gl.TRIANGLES, count, mm.type, start * (mm.type === gl.UNSIGNED_INT ? 4 : 2)); };
    const hid = this.hidden && this.hidden[name];
    if (W) {
      const B = W.B, O = B.O, buf = this.breakOf(B, W.asset).idx[name], [s0, n0, s1, n1] = own, cell = on => { if (pw) gl.uniform4f(p.u.uCell, on, B.amp, B.glow, this.rayTime || 0); };
      if (pw) { const R = this.modelRot, c = this.modelCenter, d = [0, 1, 2].map(i => m.eye[i] - this.off[i]), q = [0, 1, 2].map(i => (R[3 * i] * d[0] + R[3 * i + 1] * d[1] + R[3 * i + 2] * d[2] + c[i] - O[i]) * O[3]);/* the eye in the ship's own frame */ gl.uniform4fv(p.u.uCellO, O); gl.uniform4f(p.u.uEyeQ, q[0], q[1], q[2], 1 / O[3]); const S = B.seedsOf[W.i]; gl.uniform4f(p.u.uSeed0, S.own[0], S.own[1], S.own[2], W.heat); gl.uniform4fv(p.u.uSeeds || p.u['uSeeds[0]'], S.others); }
      if (buf) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf); if (n0) { cell(0); span(s0, n0); } if (n1) { cell(1); span(s1, n1); } } else { cell(1); span(0, mm.count); }/* no index lists on this device: the whole mesh, cut by the shader */
    } else if (hid && hid.length) { let cur = 0; for (const [st0, n] of hid) { span(cur, st0 - cur); cur = Math.max(cur, st0 + n); } span(cur, mm.count - cur); }
    else span(0, mm.count);
    for (const k of ['aPos', 'aNor', 'aUv', 'aCol']) gl.disableVertexAttribArray(p.a[k]);
  }
  drawLines(name, m, a) {
    const l = this.lines[name]; if (!l || !l.count) return;
    const gl = this.gl, p = this.pl;
    gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, m.VP); gl.uniform3fv(p.u.uOff, this.off); gl.uniform1f(p.u.uA, a);
    gl.bindBuffer(gl.ARRAY_BUFFER, l.pos); gl.enableVertexAttribArray(p.a.aPos); gl.vertexAttribPointer(p.a.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, l.col); gl.enableVertexAttribArray(p.a.aCol); gl.vertexAttribPointer(p.a.aCol, 4, gl.UNSIGNED_BYTE, true, 0, 0);
    gl.drawArrays(gl.LINES, 0, l.count);
    gl.disableVertexAttribArray(p.a.aPos); gl.disableVertexAttribArray(p.a.aCol);
  }
  // q: {center, r (the shell's radius), a, b (two axes along it where the battle is), o (a point on it the stir is laid from), gates: [{p, r, n, D, half, open, leaves}], hits: [{p, age}], k: 0…1, how much of it is there, t: s}, about the view's origin. One pass over the screen, no mesh.
  drawSkyShield(m, q) {
    const gl = this.gl; if (this.pskyshield === undefined) { try { this.pskyshield = compile(gl, VS_BG, FS_SKYSHIELD); } catch (e) { console.error(e); this.pskyshield = null; } }
    const p = this.pskyshield, inv = p && M4.inv(m.VP); if (!p || !inv || !(q.k > 0)) return; const e = m.eye.map((v, i) => v - q.center[i]), l = Math.hypot(...e), up = e.map(v => v / l), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], s = m.eye.map((v, i) => v - q.o[i]), G = q.gates.slice(0, 2), u = k => p.u[k + '[0]'] ?? p.u[k];
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(p.p);
    gl.uniformMatrix4fv(p.u.uInv, false, inv); gl.uniform3fv(p.u.uC, up); gl.uniform1f(p.u.uR, q.r); gl.uniform1f(p.u.uH, l - q.r); gl.uniform3fv(p.u.uA, q.a); gl.uniform3fv(p.u.uB, q.b); gl.uniform2f(p.u.uO, dot(s, q.a), dot(s, q.b));
    const g = new Float32Array(8), N = new Float32Array(6), S = new Float32Array(8), X = new Float32Array(16).fill(-1); G.forEach((x, i) => { for (let k = 0; k < 3; k++) { g[i * 4 + k] = x.p[k] - m.eye[k]; N[i * 3 + k] = (x.n || q.a)[k]; } g[i * 4 + 3] = x.r; S.set([x.D || x.r, x.half || 0, x.open || 0, x.leaves ? 1 : 0], i * 4); });
    (q.hits || []).slice(-4).forEach((x, i) => { for (let k = 0; k < 3; k++) X[i * 4 + k] = x.p[k] - m.eye[k]; X[i * 4 + 3] = x.age; });
    gl.uniform4fv(u('uG'), g); gl.uniform3fv(u('uN'), N); gl.uniform4fv(u('uS'), S); gl.uniform4fv(u('uX'), X); gl.uniform1f(p.u.uPix, 2 * Math.tan(this.cam.fov / 2) / Math.max(1, this.canvas.height)); gl.uniform1f(p.u.uK, q.k); gl.uniform1f(p.u.uT, (q.t || 0) % 3600);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bgBuf); gl.enableVertexAttribArray(p.a.aP); gl.vertexAttribPointer(p.a.aP, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(p.a.aP);
  }
  // q: [{p: the middle of the opening about the view's origin, a, b: the two ways across it, rim: m to its edge in so many directions from a toward b, open: 0…1, t: s}]. After the ships, among them by depth.
  drawDoors(m, list) {
    const gl = this.gl; if (this.pdoor === undefined) { try { this.pdoor = compile(gl, VS_DOOR, FS_DOOR); } catch (e) { console.error(e); this.pdoor = null; } } const p = this.pdoor; if (!p) return;
    gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, m.VP); gl.uniform3fv(p.u.uEye, m.eye); gl.uniform1f(p.u.uPix, 2 * Math.tan(this.cam.fov / 2) / Math.max(1, this.canvas.height)); if (!this.doorBuf) this.doorBuf = gl.createBuffer();
    for (const q of list) { const n = q.rim.length, rim = q.rim.map(v => v + 45)/* its edge lies in the frame */, F = new Float32Array(n * 21), at = (u, v) => q.p.map((x, k) => x + q.a[k] * u + q.b[k] * v); let i = 0; const put = (u, v, t, r) => { F.set([...at(u, v), t, r, u, v], i); i += 7; };
      for (let k = 0; k < n; k++) { const j = (k + 1) % n, A = k / n * 2 * Math.PI, B = j / n * 2 * Math.PI; put(0, 0, 0, (rim[k] + rim[j]) / 2); put(Math.cos(A) * rim[k], Math.sin(A) * rim[k], 1, rim[k]); put(Math.cos(B) * rim[j], Math.sin(B) * rim[j], 1, rim[j]); }
      const N = [q.a[1] * q.b[2] - q.a[2] * q.b[1], q.a[2] * q.b[0] - q.a[0] * q.b[2], q.a[0] * q.b[1] - q.a[1] * q.b[0]]; gl.uniform3fv(p.u.uN, N); gl.uniform1f(p.u.uOpen, q.open); gl.uniform1f(p.u.uT, (q.t || 0) % 3600);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.doorBuf); gl.bufferData(gl.ARRAY_BUFFER, F, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(p.a.aPos); gl.enableVertexAttribArray(p.a.aT); gl.vertexAttribPointer(p.a.aPos, 3, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(p.a.aT, 4, gl.FLOAT, false, 28, 12); gl.drawArrays(gl.TRIANGLES, 0, n * 3); gl.disableVertexAttribArray(p.a.aPos); gl.disableVertexAttribArray(p.a.aT); }
  }
  drawPlanet(m, planet, near) {
    const gl = this.gl;
    // v22 a program per kind of world, compiled the first time that kind is drawn
    const map = worldOf(planet), scars = scarsOf(planet), pk = map && map.kind ? 10 : Math.max(0, Math.min(9, Math.round(planet.kind || 0))), snear = near && pk && pk !== 3, key = pk + (snear ? 'n' : '') + (scars ? 's' : '');this.pplanets = this.pplanets || {};/* near: with the small patterns of closeUp */
    if (this.pplanets[key] === undefined) { try { this.pplanets[key] = compile(gl, VS_BG, (this.armorDerivatives ? '#extension GL_OES_standard_derivatives : enable\n#define PDERIV\n' : '') + '#define PK ' + pk + '\n' + (snear ? '#define PNEAR 9000.0\n' : '') + (scars ? `#define SCARS ${SCAR_MOST}\n` : '') + FS_PLANET); } catch (e) { console.error(e); this.pplanets[key] = null; } }
    const p = this.pplanets[key]; if (!p) return;
    const inv = M4.inv(m.VP); if (!inv) return;
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(planet.veil > 0 ? gl.ONE : gl.SRC_ALPHA, planet.veil > 0 ? gl.ONE_MINUS_SRC_COLOR/* seen through the air by day: its light is added to the sky's */ : gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p.p); if (p.u.uVeil) gl.uniform1f(p.u.uVeil, planet.veil || 0);
    gl.uniformMatrix4fv(p.u.uInv, false, inv); gl.uniform3fv(p.u.uEye, m.eye); gl.uniform3fv(p.u.uPC, planet.center); gl.uniform1f(p.u.uR, planet.radius);
    gl.uniform3fv(p.u.uSun, planet.sun); gl.uniform3fv(p.u.uSunCol, stellarLightColor(planet)); gl.uniform1f(p.u.uPix, 2 * Math.tan(this.cam.fov / 2) / Math.max(1, this.canvas.height));
    gl.uniform1f(p.u.uKind, planet.kind || 0); gl.uniform3fv(p.u.uAxis, planet.axis || [0, 1, 0]); gl.uniform2fv(p.u.uRing, !(this.yardOn(planet) && this.yard?.whole) && planet.ring || [0, 0]); if (p.u.uLook) gl.uniform4fv(p.u.uLook, planet.look || [0, 0, 0, 0]);
    if (pk === 10) worldUniforms(gl, p, map, planet.kind); if (scars) scarUniforms(gl, p, scars, planet);
    const cor = pk === 0 && this.corTex?.day && this.corTex?.aux;
    if (p.u.uCorOn) gl.uniform1f(p.u.uCorOn, cor ? 1 : 0);
    if (cor) { gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, this.corTex.day); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, this.corTex.aux); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(p.u.uCorDay, 6); gl.uniform1i(p.u.uCorAux, 7); }
    if (p.u.uStar) gl.uniform4fv(p.u.uStar, planet.star ? [...planet.star.dir, Math.cos(planet.star.ang)] : [0, 0, 0, 0]); if (p.u.uStarCol) gl.uniform3fv(p.u.uStarCol, planet.star?.color || [0, 0, 0]);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bgBuf); gl.enableVertexAttribArray(p.a.aP); gl.vertexAttribPointer(p.a.aP, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(p.a.aP);
  }
  // ground: {P: the flown vehicle's place about the planet's centre (the view's origin), R: the planet's radius, sun, star}; shadows: the units' shadow maps
  drawGround(m, ground, shadows) {
    const gl = this.gl;
    if (this.pground === undefined) { try { this.pground = compile(gl, VS_BG, (this.armorDerivatives ? '#extension GL_OES_standard_derivatives : enable\n#define PDERIV\n' : '') + FS_GROUND); } catch (e) { console.error(e); this.pground = null; } }
    const p = this.pground, inv = p && M4.inv(m.VP); if (!p || !inv) return;
    const eye = m.eye, E = [0, 1, 2].map(i => ground.P[i] + eye[i]), r = Math.hypot(...E), h = r - ground.R; if (!(h > 0)) return; landUse(ground.land || null); if (this.landIs !== landS) { this.dropCity(); this.dropLand(); this.landIs = landS; }/* the ground of another world */ const grove = landS ? this.groveNow : null/* of the picture before */; this.groveNow = null; cityWorld(ground.kind || 0); if (this.city && this.cityOf !== cityLand) this.dropCity();/* the city of another world */ this.cityOf = cityLand; const city = this.cityState(ground, E, h);
    const wrap = x => ((x % GROUND_PERIOD) + GROUND_PERIOD) % GROUND_PERIOD, S = this.sh, M = new Float32Array(16 * GROUND_SHADOWS), T = new Float32Array(4 * GROUND_SHADOWS), K = new Float32Array(2 * GROUND_SHADOWS); let n = 0;
    if (S && shadows) for (const [u, t] of shadows) { if (n >= GROUND_SHADOWS) break; if (!t?.M) continue; const c = u.center || this.fleetCache?.get(u.key)?.center || [0, 0, 0];
      M.set(groundShadowMatrix(t.M, u.rot || yawMatrix(u.yaw || 0), [0, 1, 2].map(i => u.pos[i] - eye[i]), c), 16 * n); T.set(t.uv, 4 * n); K.set([1 / S.size, t.bias * 1.5], 2 * n); n++; }
    this.figShade = [M, T, K];/* for the figures that stand there (drawFigures) */
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(p.p);
    gl.uniformMatrix4fv(p.u.uInv, false, inv); gl.uniform3fv(p.u.uUp, E.map(x => x / r)); gl.uniform1f(p.u.uH, h); gl.uniform1f(p.u.uR, ground.R); gl.uniform1f(p.u.uPix, 2 * Math.tan(this.cam.fov / 2) / Math.max(1, this.canvas.height));
    const W = this.lookNow = this.groundLook(ground, E), A = ground.a || [1, 0, 0], B = ground.b || [0, 0, 1], on = city ? [city.u, city.v] : [A, B].map((a, i) => ground.uv ? ground.uv[i] + a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2] : a[0] * E[0] + a[1] * E[1] + a[2] * E[2]);
    gl.uniform3fv(p.u.uA, A); gl.uniform3fv(p.u.uB, B); gl.uniform2fv(p.u.uFar, on.map(x => ((x % GROUND_FAR) + GROUND_FAR) % GROUND_FAR)); gl.uniform1f(p.u.uAir, ground.air ?? Math.exp(-110 * h / ground.R)); gl.uniform1f(p.u.uNight, ground.air == null ? 1 : .4); gl.uniform1f(p.u.uCity, W.city ? 1 : 0);
    gl.uniform3fv(p.u.uHaze, W.haze || [.60, .72, .86]); gl.uniform3fv(p.u.uZen, W.zen || [.15, .33, .68]); gl.uniform3fv(p.u.uG1, W.g?.[0] || [0, 0, 0]); gl.uniform3fv(p.u.uG2, W.g?.[1] || [0, 0, 0]); gl.uniform4fv(p.u.uSea, W.sea || [0, 0, 0, -1]); gl.uniform1f(p.u.uLava, W.lava || 0); gl.uniform1f(p.u.uMist, ground.air == null ? 9000 : W.mist || 9000); { const q = grove; gl.uniform2f(p.u.uWood, q ? q.on * q.under * q.wood : 0, q ? Math.max(4, q.top - h) : 0); }
    gl.uniform3fv(p.u.uGlow, city ? CITY_GLOW : [0, 0, 0]); gl.uniform1f(p.u.uRoof, CITY.roof); gl.uniform1f(p.u.uLow, city?.low ? CITY.low * Math.min(1, city.low * 1.2) : 0); gl.uniform3fv(p.u.uClear, city ? city.clear : [0, 0, 0]);
    { const F = new Float32Array(4 * RUIN.fields); if (city) cityBurns(ground.ruins, city.u, city.v).forEach((f, i) => F.set([f.u - city.u, f.v - city.v, f.r, Math.max(0, 1 - ((ground.now || 0) - f.t) / 90) ** 2], i * 4)); const x = p.u.uBurn || p.u['uBurn[0]']; if (x) gl.uniform4fv(x, F); }
    gl.uniform2fv(p.u.uOff, on.map(wrap)); gl.uniform3fv(p.u.uSun, ground.sun); gl.uniform3fv(p.u.uSunCol, stellarLightColor(ground));
    for (const [k, v, set] of [['uSM', M, x => gl.uniformMatrix4fv(x, false, M)], ['uST', T, x => gl.uniform4fv(x, T)], ['uSK', K, x => gl.uniform2fv(x, K)]]) { const x = p.u[k] || p.u[k + '[0]']; if (x) set(x); }
    if (S) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, S.t); gl.uniform1i(p.u.uShadow, 2); gl.activeTexture(gl.TEXTURE0); }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bgBuf); gl.enableVertexAttribArray(p.a.aP); gl.vertexAttribPointer(p.a.aP, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(p.a.aP);
    // 2026-12-28 (user「確認してなければ空にも描いて」) The planet a moon goes round stands in its sky by day too.
    if (ground.air > .02) for (const q of ground.bodies || []) this.drawPlanet(m, {...q, veil: ground.air * (grove ? 1 - .45 * grove.under * grove.on * grove.wood : 1)});
    gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.DEPTH_TEST); if (ground.yard > 1 && ground.air > 0) this.drawYard(m, {center: ground.P.map(v => -v), radius: ground.R, axis: ground.axis, sun: ground.sun, star: ground.star, yard: ground.yard}, ground.air)/* the ring stands in the sky like a moon by day */; gl.enable(gl.CULL_FACE); this.drawCity(m, ground, city); this.drawLand(m, ground, E, h, [M, T, K]); if (!city) this.drawTowns(m, ground, E, h);
  }
  // The air and the far ground over the place the eye is at (WORLD_GROUND), by its country where the world has a map.
  groundLook(ground, E) {
    const kind = ground.kind || 0, G0 = WORLD_GROUND[kind] || WORLD_GROUND[0]; this.burntHere = 0; if (!landS) return G0; const eye = [0, 1, 2].map(i => E[i] - ground.P[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], u = ground.uv[0] + dot(eye, ground.a), v = ground.uv[1] + dot(eye, ground.b), n = landDir(landS, u, v);
    if (ground.scars?.length) this.burntHere = World.burntAt(ground.scars.filter(s => s.all > 0 || s.r > 9000), n, ground.R, World.meltAt(landS.W, n)); const Y = landLook(kind, u, v, this.burntHere), W = landS.W, air = W.cloud > .3 && W.air, dark = this.burntHere * .6;
    const haze = (air ? W.air : G0.haze || [.60, .72, .86]).map((x, i) => x * (1 - dark) + [.30, .20, .15][i] * dark), zen = (air ? W.air.map(x => x * .5) : G0.zen || [.15, .33, .68]).map((x, i) => x * (1 - dark) + [.12, .09, .08][i] * dark);
    return {mist: (G0.mist || 9000) * (air ? .7 : 1), g: [Y.c[0], Y.c[1]], sea: W.wet && !Y.lava ? [...Y.c[5], .5 - Math.max(-1, Math.min(1, Y.cont)) * .5] : null, haze, zen, lava: Y.lava};
  }
  // What is needed of the city for this picture, or null: the eye's place on the map, how much of it is drawn at this height, the open field about the vehicles' trial.
  cityState(ground, E, h) {
    if (!(WORLD_GROUND[ground.kind || 0] || WORLD_GROUND[0]).city) return null; if (this.inst === undefined) this.inst = this.gl.getExtension?.('ANGLE_instanced_arrays') || null;
    const eye = [0, 1, 2].map(i => E[i] - ground.P[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], a = ground.a || [1, 0, 0], b = ground.b || [0, 0, 1], u = ground.uv ? ground.uv[0] + dot(eye, a) : dot(E, a), v = ground.uv ? ground.uv[1] + dot(eye, b) : dot(E, b), c = ground.clear, on = !!this.inst;
    return {on, u, v, a, b, eye, h, low: on ? 1 - Math.max(0, Math.min(1, (h - 6000) / 2500)) : 0, high: on ? 1 - Math.max(0, Math.min(1, (h - 11000) / 5000)) : 0, clear: c ? [c.u - u, c.v - v, c.r] : [0, 0, 0]};
  }
  drawCity(m, ground, S) {
    if (!S?.on || !(S.high > 0)) return; const gl = this.gl, X = this.inst, T = CITY.cell, E = [0, 1, 2].map(i => ground.P[i] + m.eye[i]), r = Math.hypot(...E), up = E.map(x => x / r);
    if (this.pcity === undefined) { try { this.pcity = compile(gl, VS_CITY, FS_CITY); } catch (e) { console.error(e); this.pcity = null; } } const p = this.pcity; if (!p) return;
    const Q = this.city || (this.city = {mesh: this.cityModels || (this.cityModels = {}), buf: gl.createBuffer(), list: null, sets: []}), step = 256, at = [Math.round(S.u / step), Math.round(S.v / step)], key = [...at, S.low > 0, ground.clear ? 1 : 0].join();
    // The squares within reach, when the eye has gone a quarter of a square: [what, x, z, w, d, height, turn, seed, reach] from the place `at`.
    if (Q.key !== key || Q.gone !== (ground.ruins?.n || 0) && (Q.ruins !== ground.ruins || performance.now() - Q.when > 110/* ms: under heavy fire not for every shot */)) { Q.when = performance.now(); Q.ruins = ground.ruins; Q.gone = ground.ruins?.n || 0; Q.plans = []; const ruins = ground.ruins; Q.key = key; Q.at = [at[0] * step, at[1] * step]; Q.list = []; Q.look = null; const i0 = Math.floor(S.u / T), j0 = Math.floor(S.v / T), n = Math.ceil(CITY.reach / T), W = S.town, w0 = W ? Math.floor((W.u - W.r) / T) : -Infinity, w1 = W ? Math.floor((W.u + W.r) / T) : Infinity, z0 = W ? Math.floor((W.v - W.r) / T) : -Infinity, z1 = W ? Math.floor((W.v + W.r) / T) : Infinity;
      for (let i = Math.max(w0, i0 - n); i <= Math.min(w1, i0 + n); i++) for (let j = Math.max(z0, j0 - n); j <= Math.min(z1, j0 + n); j++) { const cu = (i + .5) * T, cv = (j + .5) * T, d = Math.hypot(cu - S.u, cv - S.v); if (d > CITY.reach || cityOpen(i, j, ground.clear, ruins)) continue; const q = citySquare(i, j), e = ruins?.squares.get(q.key), kept = id => !e || !e.cut.has(id) && !e.own.has(id);
        if (S.low > 0 && d < CITY.low + 200 && !q.dome && e && [...e.cut.keys(), ...e.own.keys()].some(id => id < 1000)) { if (cityPlan(q.plan).some((_, id) => kept(id))) Q.plans.push({q, kept}); }/* drawn without the lots that are gone */
        else if (S.low > 0 && d < CITY.low + 200 && !q.dome) Q.list.push([(d < 2300 ? 200 : 100) + q.plan, cu - Q.at[0], cv - Q.at[1], 1, 1, q.rise, q.turn * Math.PI / 2, q.seed, CITY.low, d]);
        for (const [k, t] of q.towers.entries()) { if (!kept(1000 + k)) continue; const l = Math.hypot(t.u - S.u, t.v - S.v), reach = Math.min(CITY.reach, t.kind > 5 ? 16000 : 6000 + t.h * 13); if (l < reach) Q.list.push([(l < 5200 ? 10 : 0) + t.kind, t.u - Q.at[0], t.v - Q.at[1], t.w, t.d, t.h, t.a, t.seed, reach, l]); } }
      for (const t of ruins?.heaps || []) { const l = Math.hypot(t.u - S.u, t.v - S.v); if (l < CITY.low && (!W || Math.hypot(t.u - W.u, t.v - W.v) < W.r * TOWN.rim)) Q.list.push([l < 3000 ? 18 : 8, t.u - Q.at[0], t.v - Q.at[1], t.w, t.d, t.h, t.a, t.seed, CITY.low, l]); }
      Q.list.sort((a, b) => a[9] - b[9]); }
    // Of these what may be in the picture, when the eye has turned a few degrees.
    const V = m.VP, look = [0, 1, 2].map(i => V[3 + 4 * i]), ll = Math.hypot(...look) || 1, flat = [S.a, S.b].map(a => (look[0] * a[0] + look[1] * a[1] + look[2] * a[2]) / ll), fl = Math.hypot(...flat), way = Math.atan2(flat[1], flat[0]), half = Math.atan(Math.tan(this.cam.fov / 2) * Math.max(1, this.canvas.width / Math.max(1, this.canvas.height))) * 1.25 + .3, all = fl < .8 || half > 2.6;
    if (!Q.look || Q.look.all !== all || !all && Math.abs(Math.atan2(Math.sin(way - Q.look.way), Math.cos(way - Q.look.way))) > .16) { Q.look = {all, way}; const by = new Map(), c = Math.cos(half), wx = Math.cos(way), wz = Math.sin(way), ox = S.u - Q.at[0], oz = S.v - Q.at[1];
      for (const q of Q.list) { if (!all && q[9] > 1700) { const x = q[1] - ox, z = q[2] - oz; if (x * wx + z * wz < c * Math.hypot(x, z) - 760) continue; } let l = by.get(q[0]); if (!l) by.set(q[0], l = []); l.push(q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8]); }
      let n = 0; for (const l of by.values()) n += l.length; const F = new Float32Array(n); n = 0; Q.sets = []; for (const [k, l] of by) { F.set(l, n); Q.sets.push([k, n * 4, l.length / 8]); n += l.length; } gl.bindBuffer(gl.ARRAY_BUFFER, Q.buf); gl.bufferData(gl.ARRAY_BUFFER, F, gl.DYNAMIC_DRAW); }
    gl.useProgram(p.p); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    gl.uniformMatrix4fv(p.u.uVP, false, V); gl.uniform3fv(p.u.uEye, m.eye); this.cityLight(p, ground, S, up); gl.uniform2f(p.u.uAt, Q.at[0] - S.u, Q.at[1] - S.v); gl.uniform1f(p.u.uPix, 2 * Math.tan(this.cam.fov / 2) / Math.max(1, this.canvas.height)); gl.uniform3fv(p.u.uHaze, [.60, .72, .86]);
    gl.uniform1f(p.u.uOwn, 0); gl.uniform4f(p.u.uTilt, 1, 0, 1, 0); gl.uniform3f(p.u.uPivot, 0, 0, 0); gl.uniform3f(p.u.uDrop, 0, 0, 0); gl.uniform3f(p.u.uCut, -1e6, 1e6, 0);
    const a = p.a; for (const k of ['aPos', 'aNor', 'aWay', 'aI', 'aJ']) gl.enableVertexAttribArray(a[k]); X.vertexAttribDivisorANGLE(a.aI, 1); X.vertexAttribDivisorANGLE(a.aJ, 1); this.cityDrawn = 0;
    for (const [k, off, n] of Q.sets) { const low = k >= 100, M = this.cityMeshOf(Q, k);
      const fade = low || k % 10 === 8 ? S.low : S.high; gl.uniform1f(p.u.uFade, fade); gl.bindBuffer(gl.ARRAY_BUFFER, M.b); gl.vertexAttribPointer(a.aPos, 3, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(a.aNor, 3, gl.FLOAT, false, 32, 12); gl.vertexAttribPointer(a.aWay, 2, gl.FLOAT, false, 32, 24);
      gl.bindBuffer(gl.ARRAY_BUFFER, Q.buf); gl.vertexAttribPointer(a.aI, 4, gl.FLOAT, false, 32, off); gl.vertexAttribPointer(a.aJ, 4, gl.FLOAT, false, 32, off + 16); X.drawArraysInstancedANGLE(gl.TRIANGLES, 0, M.n, n); this.cityDrawn += M.n / 3 * n; }
    X.vertexAttribDivisorANGLE(a.aI, 0); X.vertexAttribDivisorANGLE(a.aJ, 0); gl.disableVertexAttribArray(a.aI); gl.disableVertexAttribArray(a.aJ);
    if (ground.ruins && (Q.plans.length || ground.ruins.own.length)) this.drawRuins(p, Q, S, ground.ruins, ground.now || 0); for (const k of ['aPos', 'aNor', 'aWay']) gl.disableVertexAttribArray(a[k]);
  }
  // The damaged buildings, one by one: the squares without them, what still stands of them, the parts that are coming down.
  drawRuins(p, Q, S, ruins, now) {
    const gl = this.gl, a = p.a, U = p.u, own = Q.own || (Q.own = new Map()), seen = new Set(), wound = k => U[k] || U[k + '[0]'];
    const mesh = (key, make) => { seen.add(key); let M = own.get(key); if (!M) { const f = make(); M = {b: gl.createBuffer(), n: f.length / 8}; gl.bindBuffer(gl.ARRAY_BUFFER, M.b); gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW); own.set(key, M); } return M; };
    const one = (M, u, v, w, d, h, turn, seed, reach) => { if (!M.n) return; gl.bindBuffer(gl.ARRAY_BUFFER, M.b); gl.vertexAttribPointer(a.aPos, 3, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(a.aNor, 3, gl.FLOAT, false, 32, 12); gl.vertexAttribPointer(a.aWay, 2, gl.FLOAT, false, 32, 24); gl.vertexAttrib4f(a.aI, u - Q.at[0], v - Q.at[1], w, d); gl.vertexAttrib4f(a.aJ, h, turn, seed, reach); gl.drawArrays(gl.TRIANGLES, 0, M.n); this.cityDrawn += M.n / 3; };
    gl.uniform1f(U.uFade, S.low); for (const {q, kept} of Q.plans) { const ids = cityPlan(q.plan).map((_, id) => id).filter(id => !kept(id)); one(mesh(`p${q.key}:${ids}`, () => cityMesh(100 + q.plan, true, kept)), (q.i + .5) * CITY.cell, (q.j + .5) * CITY.cell, 1, 1, q.rise, q.turn * Math.PI / 2, q.seed, CITY.low); }
    gl.uniform1f(U.uOwn, 1); gl.disable(gl.CULL_FACE); const falls = new Map(ruins.falls.map(f => [f.o, f]));
    for (const o of ruins.own) { const T = o.T, q = T.q, t = T.tower; if (o.at > Q.gone && (t || !Q.plans.some(x => x.q === q))) continue;/* still in the list of whole ones (the blocks of a square drawn by itself are left out of it at once) */ const l = Math.hypot(T.u - S.u, T.v - S.v), reach = t ? Math.min(CITY.reach, 6000 + T.h * 13) : CITY.low; if (l > reach || cityOpen(q.i, q.j, null, ruins) || S.town && q.town !== S.town) continue; gl.uniform1f(U.uFade, t ? S.high : S.low);
      const M = t ? this.cityMeshOf(Q, 10 + t.kind) : mesh(`l${q.plan}:${T.id}`, () => cityMesh(100 + q.plan, true, id => id === T.id)), put = () => t ? one(M, T.u, T.v, T.w, T.d, T.h, t.a, t.seed, reach) : one(M, (q.i + .5) * CITY.cell, (q.j + .5) * CITY.cell, 1, 1, q.rise, q.turn * Math.PI / 2, q.seed, reach);
      const W = new Float32Array(4 * RUIN.wounds), H = new Float32Array(RUIN.wounds); o.wounds.forEach((w, i) => { W.set([w[0] - S.u, w[1] - S.v, w[2], w[3]], i * 4); H[i] = Math.max(0, 1 - (now - w[4]) / 25) ** 2; }); gl.uniform4fv(wound('uWound'), W); gl.uniform1fv(wound('uHot'), H);
      const f = falls.get(o), hot = o.cut == null ? 0 : Math.max(0, 1 - ((o.t || (o.t = now)), now - o.t) / 40) ** 2; gl.uniform3f(U.uCut, -1e6, o.cut ?? 1e6, hot); put();
      if (o.cut != null) { const half = t ? cityHalf(T, o.cut) : 0, h = Math.min(14, 3 + T.w * .06); gl.uniform4fv(wound('uWound'), new Float32Array(4 * RUIN.wounds)); gl.uniform3f(U.uCut, -1e6, 1e6, 0); gl.uniform3f(U.uDrop, 0, Math.max(0, o.cut - h * .8), 0); one(this.cityMeshOf(Q, 18), T.u, T.v, t ? half * 1.96 : T.w * 1.06, t ? half * 1.96 * T.d / T.w : T.d * 1.06, h, 0, T.id * .37 % 1, reach); }
      if (f) { gl.uniform3f(U.uCut, f.from, 1e6, hot); gl.uniform4f(U.uTilt, f.lean[0], f.lean[1], Math.cos(f.tilt), Math.sin(f.tilt)); gl.uniform3f(U.uPivot, T.u - S.u + f.lean[0] * f.half * (f.over ? .9 : 0), f.from, T.v - S.v + f.lean[1] * f.half * (f.over ? .9 : 0)); gl.uniform3f(U.uDrop, f.lean[0] * f.side, -f.drop - .001, f.lean[1] * f.side); put(); }
      gl.uniform4f(U.uTilt, 1, 0, 1, 0); gl.uniform3f(U.uPivot, 0, 0, 0); gl.uniform3f(U.uDrop, 0, 0, 0); }
    gl.uniform1f(U.uOwn, 0); gl.enable(gl.CULL_FACE); for (const [k, M] of own) if (!seen.has(k)) { gl.deleteBuffer(M.b); own.delete(k); }
  }
  cityMeshOf(Q, k) { let M = Q.mesh[k]; if (!M) { const gl = this.gl, f = k >= 100 ? cityMesh(k % 100 + 100, k >= 200) : cityMesh(k % 10, k >= 10); M = Q.mesh[k] = {b: gl.createBuffer(), n: f.length / 8}; gl.bindBuffer(gl.ARRAY_BUFFER, M.b); gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW); } return M; }
  cityLight(p, ground, S, up) {
    const gl = this.gl; gl.uniform3fv(p.u.uUp, up); gl.uniform3fv(p.u.uA, S.a); gl.uniform3fv(p.u.uB, S.b); gl.uniform1f(p.u.uH, S.h); gl.uniform1f(p.u.uR, ground.R);
    if (p.u.uSun) { gl.uniform3fv(p.u.uSun, ground.sun); gl.uniform3fv(p.u.uSunCol, stellarLightColor(ground)); } if (p.u.uGlow) gl.uniform3fv(p.u.uGlow, S.town ? CITY_GLOW.map(v => v * .4) : CITY_GLOW);
  }
  // The shipyard ring about the planet, when it has one (planet.yard) and the context can draw many of one thing.
  yardOn(planet) { if (!(planet?.yard > 1) || this.cam.ortho) return false; if (this.inst === undefined) this.inst = this.gl.getExtension?.('ANGLE_instanced_arrays') || null; return !!this.inst && this.pyard !== null; }
  // In space: the whole of it behind everything, by depths of its own; then what is near, in the ships' picture. In the air (air > 0) only the first, as light added to the sky.
  drawYard(m, planet, air = 0) {
    if (!this.yardOn(planet)) return; const gl = this.gl, X = this.inst; if (this.pyard === undefined) { try { this.pyard = compile(gl, VS_YARD, FS_YARD); } catch (e) { console.error(e); this.pyard = null; } } const p = this.pyard, Y = yardOf(planet); if (!p || !Y) return;
    const E = m.eye.map((v, i) => v - planet.center[i]), i0 = yardIndex(Y, E), off = yardOff(Y, E), Q = this.yard && this.yard.key === Y.key ? this.yard : (this.dropYard(), this.yard = {key: Y.key, mesh: Array.from({length: Y.mode ? YARD_FORM_COUNT : YARD_SHAPES.length}, (_, s) => { const f = s < YARD_SHAPES.length ? yardShape(s) : yardForm(s), b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW); return {b, n: f.length / 6}; })});
    if (!Q.whole) { const l = Q.begun || (Q.begun = Object.assign([], {i: 0})), t = performance.now(); for (; l.i < Y.n && performance.now() - t < 9; l.i++) for (const q of yardParts(Y, l.i)) if (q.big && q.h[0] * q.h[1] * q.h[2] > 2.5e10) l.push([l.i, q, 0]); if (l.i < Y.n) return;/* a few pictures long the painted ring stands in its place */ Q.begun = null; for (let i = 0; i < Y.n; i++) l.push([i, {s: 0, d: 0, m: 0, seed: .5, p: [0, 0, 0], h: [Y.L * .505, 2500, YARD.wide * .4]}, -5e6]);/* from afar, where the gaps are finer than the picture, a floor under them */ Q.whole = this.yardSet(Y, null, l); }
    if (off < 4e6 && (!Q.mid || Math.min(Math.abs(Q.mid.at - i0), Y.n - Math.abs(Q.mid.at - i0)) > 6)) { const l = []; for (let k = -32; k <= 32; k++) { const i = (i0 + k + Y.n) % Y.n; for (const q of yardParts(Y, i)) if (q.big || Math.abs(k) < 13) l.push([i, q, 0]); } if (Q.mid) gl.deleteBuffer(Q.mid.b); Q.mid = this.yardSet(Y, i0, l); }
    gl.useProgram(p.p); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); const a = p.a, all = ['aPos', 'aNor', 'aI', 'aJ', 'aK'], many = ['aI', 'aJ', 'aK']; for (const k of all) gl.enableVertexAttribArray(a[k]); for (const k of many) X.vertexAttribDivisorANGLE(a[k], 1);
    gl.uniform3fv(p.u.uEye, m.eye); gl.uniform3fv(p.u.uC, E.map(v => v / Y.R)); gl.uniform1f(p.u.uR, Y.R); gl.uniform3fv(p.u.uSun, planet.sun); gl.uniform3fv(p.u.uSunCol, stellarLightColor(planet)); gl.uniform1f(p.u.uPix, 2 * Math.tan(this.cam.fov / 2) / Math.max(1, this.canvas.height)); gl.uniform1f(p.u.uAir, air); this.yardDrawn = 0;
    const put = S => { if (!S) return; const F = S.at == null ? [Y.e2, Y.y, Y.e1] : yardFrame(Y, S.at), o = S.at == null ? [0, 0, 0] : F[2].map(v => v * Y.r0); gl.uniform3fv(p.u.uX, F[0]); gl.uniform3fv(p.u.uY, F[1]); gl.uniform3fv(p.u.uZ, F[2]); gl.uniform3fv(p.u.uO, o.map((v, i) => v - E[i]));
      for (const [s, first, n] of S.sets) { const M = Q.mesh[s]; gl.bindBuffer(gl.ARRAY_BUFFER, M.b); gl.vertexAttribPointer(a.aPos, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(a.aNor, 3, gl.FLOAT, false, 24, 12); gl.bindBuffer(gl.ARRAY_BUFFER, S.b); many.forEach((k, j) => gl.vertexAttribPointer(a[k], 4, gl.FLOAT, false, 48, first * 48 + j * 16)); X.drawArraysInstancedANGLE(gl.TRIANGLES, 0, M.n, n); this.yardDrawn += M.n / 3 * n; } };
    const P = M4.persp(this.cam.fov, this.canvas.width / Math.max(1, this.canvas.height), Math.max(1500, off * .4), Math.hypot(...E) + Y.r0 * 1.1), back = M4.mul(P, m.V); gl.uniformMatrix4fv(p.u.uVP, false, back); const whole = () => { put(Q.whole); if (off < 4e6) put(Q.mid); };
    if (air > 0) { gl.colorMask(false, false, false, false); whole(); gl.colorMask(true, true, true, true); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); whole(); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT); }
    else { whole(); gl.clear(gl.DEPTH_BUFFER_BIT); if (off < YARD.from) { this.yardNear(Y, Q, E, i0, off); gl.uniformMatrix4fv(p.u.uVP, false, m.VP); put(Q.near); if (Q.port && Y.port && Q.portOn) for (const S of Q.port) if (yardPortSeen(Y, S, E, m, this.cam.fov, this.canvas.width / Math.max(1, this.canvas.height))) put(S); put(Q.fit); } }
    for (const k of many) X.vertexAttribDivisorANGLE(a[k], 0); for (const k of all) gl.disableVertexAttribArray(a[k]); gl.disable(gl.CULL_FACE);
  }
  // Bodies [stretch, body, reach] as one buffer, those of a shape together; about the middle of the stretch `at`, or (null) about the planet's centre.
  yardSet(Y, at, l) {
    const gl = this.gl, by = Array.from({length: YARD_FORM_COUNT}, () => []); for (const q of l) by[q[1].s].push(q); const F = new Float32Array(l.length * 12), sets = [], turn = 2 * Math.PI / Y.n; let n = 0;
    by.forEach((list, s) => { if (!list.length) return; sets.push([s, n, list.length]); for (const [i, q, reach] of list) { const f = (i - (at ?? 0)) * turn, c = Math.cos(f), v = Math.sin(f), z = q.p[2] + Y.r0, w = f + (q.yaw || 0); F.set([q.p[0] * c + z * v, q.p[1], z * c - q.p[0] * v - (at == null ? 0 : Y.r0), q.d, q.h[0], q.h[1], q.h[2], q.seed, q.yaw ? Math.cos(w) : c, q.yaw ? Math.sin(w) : v, q.m, reach], n * 12); n++; } });
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, F, gl.STATIC_DRAW); return {b, at, sets, n};
  }
  // What stands near by, bodies and fittings: gathered anew when the eye has gone a little way, a few milliseconds of each picture at the most.
  yardNear(Y, Q, E, i0, off) {
    const gl = this.gl; if (!Q.near || Q.near.at !== i0) { const l = []; for (let k = -YARD.near; k <= YARD.near; k++) { const i = (i0 + k + Y.n) % Y.n; for (const q of yardParts(Y, i)) l.push([i, q, 0]); } if (Q.near) gl.deleteBuffer(Q.near.b); Q.near = this.yardSet(Y, i0, l); }
    if (Y.port) { Q.portOn = Math.hypot(...yardOut(Y, Y.port.i, Y.port.at).map((v, k) => v - E[k])) < YARD_PORT.near; if (Q.portOn && !Q.port) Q.port = [0, 1].map(k => { const W = YARD_PORT.works, l = Y.port.list.filter(q => !q.ghost && +(q.p[0] > Y.port.at[0] + W.x - W.half * 1.5) === k), lo = [0, 1, 2].map(j => Math.min(...l.map(q => q.p[j] - Math.max(...q.h)))), hi = [0, 1, 2].map(j => Math.max(...l.map(q => q.p[j] + Math.max(...q.h))));/* the harbour and the yard, each left out of the picture where it is not seen */ return Object.assign(this.yardSet(Y, Y.port.i, l.map(q => [Y.port.i, q, q.reach || 6000 + Math.max(...q.h) * 60])), {k, mid: lo.map((v, j) => (v + hi[j]) / 2), r: Math.hypot(...lo.map((v, j) => hi[j] - v)) / 2}); }); }
    if (off > YARD.reach) { if (Q.fit) { gl.deleteBuffer(Q.fit.b); Q.fit = null; } Q.work = null; return; }
    if (!Q.work && (!Q.fit || Math.hypot(...E.map((v, k) => v - Q.fit.eye[k])) > 260)) { const l = []; Q.work = {l, eye: E, at: i0, go: yardSquares(Y, i0, yardIn(Y, i0, E), l)}; }
    if (Q.work) { const t = performance.now(), w = Q.work; let done = false; while (!(done = w.go.next().done) && performance.now() - t < 4); if (done) { if (Q.fit) gl.deleteBuffer(Q.fit.b); Q.fit = this.yardSet(Y, w.at, w.l); Q.fit.eye = w.eye; Q.work = null; } }
  }
  dropYard() { const Q = this.yard, gl = this.gl; if (!Q) return; for (const M of [...Q.mesh, Q.whole, Q.mid, Q.near, ...(Q.port || []), Q.fit]) if (M) gl.deleteBuffer(M.b); this.yard = null; }
  // The land of the other worlds, tile by tile: the nearer, the finer. Q.leaf: the tiles that make up the ground now, on which hulls and rounds are felt too (landGround).
  drawLand(m, ground, E, h, shadow) {
    const kind = ground.kind || 0, K = LAND.kinds[kind]; if (!K || ground.air == null || h > LAND.from * 1.07) return; const gl = this.gl;
    if (this.pland === undefined) { try { this.pland = compile(gl, VS_LAND, (ground.thin ? '' : '#define RAYS\n') + FS_LAND); } catch (e) { console.error(e); this.pland = null; } } const p = this.pland; if (!p) return;
    const eye = m.eye, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], r = Math.hypot(...E), up = E.map(x => x / r), A = ground.a, B = ground.b, u = ground.uv[0] + dot(eye, A), v = ground.uv[1] + dot(eye, B), first = !this.land || this.land.kind !== kind;
    if (first) this.dropLand(); const Q = this.land || (this.land = {kind, tiles: new Map(), leaf: new Map(), n: 0}), t0 = performance.now(), over = Math.max(0, h - Math.max(0, landGround(kind, u, v, Q))), top = LAND.levels - 1; Q.n++;
    if (!Q.grid) { const n = LAND.cells, G = []; for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) G.push(a, b, 0); for (const f of [k => [k, 0], k => [k, n], k => [0, k], k => [n, k]]) for (let k = 0; k <= n; k++) G.push(...f(k), 1); const I = landIndex(); Q.grid = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, Q.grid); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(G), gl.STATIC_DRAW); Q.index = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, Q.index); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW); Q.count = I.length; }
    const build = (l, i, j) => { const t = landTile(kind, l, i, j, l < top ? Q.tiles.get(landKey(l + 1, i >> 1, j >> 1)) : null); t.l = l; t.i = i; t.j = j; t.used = Q.n/* just made: the clean-up below must not take it for the oldest */; t.b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, t.b); gl.bufferData(gl.ARRAY_BUFFER, t.F, gl.STATIC_DRAW); t.F = null; if (t.D && t.wooded) { t.q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, t.q); gl.bufferData(gl.ARRAY_BUFFER, t.D, gl.STATIC_DRAW); } t.D = null; Q.tiles.set(landKey(l, i, j), t); return t; };
    const least = landS?.brooks && over < 900 ? -2 : 0/* in a wood with brooks and banks the ground under the eye is drawn finer, 4 m a point */, off = (l, i, j) => { const S = LAND.tile * Math.pow(2, l); return Math.hypot(Math.max(0, i * S - u, u - (i + 1) * S), Math.max(0, j * S - v, v - (j + 1) * S), over); };
    const V = m.VP, planes = [[1, 0], [-1, 0], [1, 1], [-1, 1]].map(([s, k]) => { const q = [0, 1, 2, 3].map(c => V[3 + 4 * c] + s * V[k + 4 * c]), l = Math.hypot(q[0], q[1], q[2]) || 1; return q.map(x => x / l); });
    const hides = (l, i, j, lo, hi) => { const S = LAND.tile * Math.pow(2, l), x = (i + .5) * S - u, z = (j + .5) * S - v, y = (lo + hi) / 2 - h - (x * x + z * z) / (2 * ground.R), c = [0, 1, 2].map(k => eye[k] + A[k] * x + B[k] * z + up[k] * y), R = Math.hypot(S * .7072, (hi - lo) / 2 + S * S / (8 * ground.R) + S * Math.hypot(x, z) / (2 * ground.R)); return planes.some(q => q[0] * c[0] + q[1] * c[1] + q[2] * c[2] + q[3] < -R); };
    let list, want; const visit = (l, i, j) => { const d = off(l, i, j); if (d > LAND.reach) return; const t = Q.tiles.get(landKey(l, i, j)) || build(l, i, j); t.used = Q.n; t.d = d; if (l > least && d < LAND.split * t.S) { let all = true; for (let k = 0; k < 4; k++) { const a = 2 * i + (k & 1), b = 2 * j + (k >> 1); if (!Q.tiles.has(landKey(l - 1, a, b))) { all = false; want.push([(off(l - 1, a, b) / t.S + .1) * (d > 1500 && hides(l - 1, a, b, t.lo, t.hi) ? 4 : 1), l - 1, a, b]); } } if (all) { for (let k = 0; k < 4; k++) visit(l - 1, 2 * i + (k & 1), 2 * j + (k >> 1)); return; } } list.push(t); };
    // As many new tiles as there is time for; at the beginning all of them, up to half a second.
    for (let go = true; go;) { list = []; want = []; const S = LAND.tile * Math.pow(2, top); for (let i = Math.floor((u - LAND.reach) / S); i <= Math.floor((u + LAND.reach) / S); i++) for (let j = Math.floor((v - LAND.reach) / S); j <= Math.floor((v + LAND.reach) / S); j++) visit(top, i, j); want.sort((a, b) => a[0] - b[0]); go = false; for (const q of want) { if (performance.now() - t0 > (first ? 500 : LAND.ms)) break; build(q[1], q[2], q[3]); go = first; } }
    Q.eye = [u, v, over]; Q.leaf = new Map(list.map(t => [landKey(t.l, t.i, t.j), t])); Q.fine = least < 0; Q.missing = want.length;
    if (Q.tiles.size > LAND.keep) for (const [k, t] of [...Q.tiles].filter(([, t]) => t.used !== Q.n).sort((a, b) => (a[1].used || 0) - (b[1].used || 0)).slice(0, Q.tiles.size - LAND.keep)) { gl.deleteBuffer(t.b); if (t.q) gl.deleteBuffer(t.q); Q.tiles.delete(k); }
    const W = this.groundLook(ground, E), Y = landLook(kind, u, v, this.burntHere || 0); gl.useProgram(p.p); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.uniformMatrix4fv(p.u.uVP, false, V); gl.uniform3fv(p.u.uEye, eye); this.cityLight(p, ground, {a: A, b: B, h}, up); gl.uniform3f(p.u.uGlow, 0, 0, 0);
    gl.uniform3fv(p.u.uHaze, W.haze || [.60, .72, .86]); gl.uniform3fv(p.u.uZen, W.zen || [.15, .33, .68]); gl.uniform1f(p.u.uPix, 2 * Math.tan(this.cam.fov / 2) / Math.max(1, this.canvas.height)); gl.uniform1f(p.u.uMist, W.mist || 9000); gl.uniform1f(p.u.uFade, 1 - Math.max(0, Math.min(1, (h - LAND.from * .55) / (LAND.from * .5))));
    gl.uniform3fv(p.u.uC || p.u['uC[0]'], Y.c.flat()); gl.uniform4f(p.u.uKind, Y.snow, Y.wood, Y.lava, Y.ice); gl.uniform2f(p.u.uKind2, Y.sea && !Y.lava ? 1 : 0, Y.steps); gl.uniform4f(p.u.uTree, ...(Y.canopy || [0, 0, 0]), Y.canopy ? 1 : 0);
    // The groves about the eye: how much, how high their roof lies over the ground there, whether the eye is under it.
    const look = this.groveNow = Y.grove > .02 && landS?.groves && ground.woods !== false && !(this.burntHere > .5) ? {on: Math.min(1, Y.grove * 1.5), tall: Y.tall, top: h - over + Y.tall * .62, wood: over < Y.tall * 2 ? this.woodHere(u, v) : 1, under: 1 - Math.max(0, Math.min(1, (over - Y.tall * .55) / (Y.tall * .5))), at: [((u % GROUND_FAR) + GROUND_FAR) % GROUND_FAR, ((v % GROUND_FAR) + GROUND_FAR) % GROUND_FAR]} : null; this.groveLook(p, look); let burns = null;
    { const F = new Float32Array(20), near = K.towns ? this.townState(ground, E, h).near : [], x = p.u.uTown || p.u['uTown[0]']; near.slice(0, 5).forEach((t, i) => F.set([t.u - u, t.v - v, t.r, t.six ? t.a : -1], i * 4)); if (x) gl.uniform4fv(x, F); const B = new Float32Array(4 * RUIN.fields), z = p.u.uBurn || p.u['uBurn[0]']; if (K.towns) (ground.ruins?.fields || []).slice(0, RUIN.fields).forEach((f, i) => B.set([f.u - u, f.v - v, f.r, Math.max(0, 1 - ((ground.now || 0) - f.t) / 90) ** 2], i * 4)); if (landS && ground.scars?.length) landBurns(landS, ground.scars, u, v, ground.now || 0).forEach((f, i) => B.set([f.u - u, f.v - v, f.r, f.hot], i * 4)); if (z) gl.uniform4fv(z, B); burns = B; const W1 = 1024 * 128; if (p.u.uStreet) gl.uniform2f(p.u.uStreet, ((u % W1) + W1) % W1, ((v % W1) + W1) % W1); }
    for (const [k, v, n] of [['uSM', shadow[0], 0], ['uST', shadow[1], 4], ['uSK', shadow[2], 2]]) { const x = p.u[k] || p.u[k + '[0]']; if (x) { if (n) gl[`uniform${n}fv`](x, v); else gl.uniformMatrix4fv(x, false, v); } } if (this.sh) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.sh.t); gl.uniform1i(p.u.uShadow, 2); gl.activeTexture(gl.TEXTURE0); }
    const a = p.a, far = x => ((x % GROUND_FAR) + GROUND_FAR) % GROUND_FAR; for (const k of ['aG', 'aH', 'aN']) gl.enableVertexAttribArray(a[k]); gl.bindBuffer(gl.ARRAY_BUFFER, Q.grid); gl.vertexAttribPointer(a.aG, 3, gl.FLOAT, false, 12, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, Q.index); this.landDrawn = 0;
    const place = (p, t, aW) => { const S = t.S, x = t.i * S - u, z = t.j * S - v, a = p.a;
      gl.uniform4f(p.u.uTile, x, z, S / LAND.cells, t.skirt); gl.uniform3f(p.u.uMorph, t.l < top ? LAND.split * S * 1.4 : 1e9, LAND.split * S * .6, over); gl.uniform2f(p.u.uCorner, far(t.i * S), far(t.j * S)); gl.bindBuffer(gl.ARRAY_BUFFER, t.b); gl.vertexAttribPointer(a.aH, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(a.aN, 4, gl.FLOAT, false, 32, 16); if (a.aW >= 0) { if (t.q) { gl.enableVertexAttribArray(a.aW); gl.bindBuffer(gl.ARRAY_BUFFER, t.q); gl.vertexAttribPointer(a.aW, 1, gl.FLOAT, false, 0, 0); } else { gl.disableVertexAttribArray(a.aW); gl.vertexAttrib1f(a.aW, 0); } } gl.drawElements(gl.TRIANGLES, Q.count, gl.UNSIGNED_SHORT, 0); this.landDrawn += Q.count / 3; }, seen = list.sort((a, b) => a.d - b.d).filter(t => !hides(t.l, t.i, t.j, t.lo, t.hi + 60));
    for (const t of seen) place(p, t); if (a.aW >= 0) gl.disableVertexAttribArray(a.aW);
    // The roof of the woods, over the same tiles.
    const T = landS?.woods && Y.tall > 0 && !(this.burntHere > .5) && h < WOODS.top && ground.woods !== false, box = ground.box ? [ground.box[0] - u, ground.box[1] - v, ground.box[2] - u, ground.box[3] - v] : [1, 1, 0, 0]; this.canopyDrawn = 0;
    if (T) { if (this.pcanopy === undefined) { try { this.pcanopy = compile(gl, VS_CANOPY, FS_CANOPY); } catch (e) { console.error(e); this.pcanopy = null; } } const c = this.pcanopy; if (c) { for (const k of ['aG', 'aH', 'aN']) gl.disableVertexAttribArray(a[k]); gl.useProgram(c.p); gl.uniformMatrix4fv(c.u.uVP, false, V); gl.uniform3fv(c.u.uEye, eye); this.cityLight(c, ground, {a: A, b: B, h}, up); gl.uniform3f(c.u.uGlow, 0, 0, 0); gl.uniform3fv(c.u.uHaze, W.haze || [.60, .72, .86]); gl.uniform1f(c.u.uMist, W.mist || 9000); gl.uniform1f(c.u.uPix, 2 * Math.tan(this.cam.fov / 2) / Math.max(1, this.canvas.height));
      gl.uniform4f(c.u.uTree, ...Y.canopy, 1); this.groveLook(c, look); gl.uniform4fv(c.u.uBox, box); gl.uniform3f(c.u.uNear, this.inst !== null ? WOODS.fade[0] : 0, this.inst !== null ? WOODS.fade[1] : 1, Y.tall > 50 ? 32 : Y.tall > 13 ? 16 : 8); gl.uniform1f(c.u.uTall, Y.tall * .86 * Math.max(0, Math.min(1, (WOODS.top - h) / 3000))); const z = c.u.uBurn || c.u['uBurn[0]']; if (z && burns) gl.uniform4fv(z, burns); for (const k of ['aG', 'aH', 'aN']) gl.enableVertexAttribArray(c.a[k]); gl.bindBuffer(gl.ARRAY_BUFFER, Q.grid); gl.vertexAttribPointer(c.a.aG, 3, gl.FLOAT, false, 12, 0); const was = this.landDrawn;
      for (const t of seen) if (t.q) place(c, t); this.canopyDrawn = this.landDrawn - was; gl.disableVertexAttribArray(c.a.aW); for (const k of ['aG', 'aH', 'aN']) gl.disableVertexAttribArray(c.a[k]); } }
    for (const k of ['aG', 'aH', 'aN']) gl.disableVertexAttribArray(a[k]); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null); if (T) this.drawTrees(m, ground, {u, v, A, B, h, up, over, W, look}); gl.enable(gl.CULL_FACE);
  }
  // The flight is over: the ground and the city are made anew when one comes down again.
  dropCity() { const gl = this.gl; for (const Q of new Set([this.city, ...(this.townSets?.values() || [])])) if (Q) this.dropCitySet(Q); this.city = this.townSets = null; for (const M of Object.values(this.cityModels || {})) gl.deleteBuffer(M.b); this.cityModels = null; }
  dropCitySet(Q) { const gl = this.gl; for (const M of Q.own?.values() || []) gl.deleteBuffer(M.b); gl.deleteBuffer(Q.buf); if (Q.cars) gl.deleteBuffer(Q.cars); }
  // The towns about the eye, the nearest three as models, each as a small city of its own.
  drawTowns(m, ground, E, h) {
    const kind = ground.kind || 0; if (!LAND.kinds[kind]?.towns || ground.air == null || !ground.a || !(h < 16000)) { if (this.townSets) { this.dropCity(); } return; } cityWorld(kind); if (this.inst === undefined) this.inst = this.gl.getExtension?.('ANGLE_instanced_arrays') || null; if (!this.inst) return;
    const S = this.townState(ground, E, h), old = this.townSets || new Map(), now = this.townSets = new Map(); for (const t of S.near.slice(0, 3)) { const y = h - t.level;/* below its streets too: from a valley, the sea, its canal */ this.city = old.get(t.key) || {mesh: this.cityModels || (this.cityModels = {}), buf: this.gl.createBuffer(), list: null, sets: []}; now.set(t.key, this.city); old.delete(t.key); this.drawCity(m, ground, {...S, h: y, town: t}); }
    for (const Q of old.values()) this.dropCitySet(Q); if (!now.size) this.city = null; else this.city = now.values().next().value;
  }
  // Those within sight of the eye, the nearest edge first.
  townState(ground, E, h) {
    const eye = [0, 1, 2].map(i => E[i] - ground.P[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], a = ground.a, b = ground.b, u = ground.uv[0] + dot(eye, a), v = ground.uv[1] + dot(eye, b), near = [], C1 = TOWN.cell, n = 2, i0 = Math.floor(u / C1), j0 = Math.floor(v / C1);
    for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) { const t = townIn(ground.kind, i, j); if (!t) continue; const d = Math.hypot(t.u - u, t.v - v) - t.r; if (d < TOWN.see) near.push([d, t]); } near.sort((p, q) => p[0] - q[0]);
    return {on: true, u, v, a, b, eye, h, low: 1 - Math.max(0, Math.min(1, (h - 6000) / 2500)), high: 1 - Math.max(0, Math.min(1, (h - 11000) / 5000)), clear: [0, 0, 0], near: near.map(q => q[1])};
  }
  // The trees one by one: chunks of WOODS.chunk m round the eye and on the field of a battle (ground.box: [u, v, u, v]), each an instanced draw; ground.thin: fewer, on a phone.
  drawTrees(m, ground, {u, v, A, B, h, up, over, W, look}) {
    const gl = this.gl, S = landS, C1 = WOODS.chunk, box = ground.box; if (this.inst === undefined) this.inst = gl.getExtension?.('ANGLE_instanced_arrays') || null; const X = this.inst; if (!X || over > 2600) return; if (this.ptree === undefined) { try { this.ptree = compile(gl, VS_TREE, FS_TREE); } catch (e) { console.error(e); this.ptree = null; } } const p = this.ptree; if (!p) return;
    const Q = this.trees || (this.trees = {chunks: new Map(), mesh: {}, n: 0}), t0 = performance.now(), first = !Q.chunks.size, want = [], R0 = Math.sqrt(Math.max(0, WOODS.near ** 2 - Math.min(over, WOODS.near) ** 2)); Q.n++;
    const off = (i, j) => Math.hypot(Math.max(0, i * C1 - u, u - (i + 1) * C1), Math.max(0, j * C1 - v, v - (j + 1) * C1), over), add = (i0, j0, i1, j1, all) => { for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const d = off(i, j); if (all ? d > 5200 : d > WOODS.near) continue; const k = i + '|' + j; if (!want.some(q => q[0] === k)) want.push([k, i, j, d]); } };
    if (R0 > 0) add(Math.floor((u - R0) / C1), Math.floor((v - R0) / C1), Math.floor((u + R0) / C1), Math.floor((v + R0) / C1), false); if (box) add(Math.floor(box[0] / C1), Math.floor(box[1] / C1), Math.floor((box[2] - 1) / C1), Math.floor((box[3] - 1) / C1), true); want.sort((a, b) => a[3] - b[3]);
    for (const [k, i, j] of want) { if (Q.chunks.has(k)) continue; if (performance.now() - t0 > (first ? 450 : 6)) break; Q.chunks.set(k, this.treeChunk(S, i, j, box)); }
    const sit = c => { for (let k = 0; k < c.n; k++) c.d[k * 8 + 2] = landGround(S.kind, c.i * C1 + c.d[k * 8], c.j * C1 + c.d[k * 8 + 1], this.land) - .3; gl.bindBuffer(gl.ARRAY_BUFFER, c.b); gl.bufferData(gl.ARRAY_BUFFER, c.d, gl.DYNAMIC_DRAW); };
    // Where the ground is drawn coarser or finer than before they are set down on it again: a few chunks a picture.
    let sat = 0; for (const [k, , , d] of want) { const c = Q.chunks.get(k); if (!c?.n) continue; c.used = Q.n; c.far = d; if (c.at === undefined || Math.abs(c.at - d) > 30 + c.at * .15 || c.when < 12 && Q.n % 5 === 0) { if (c.at !== undefined && ++sat > 3) continue; c.when = (c.at === undefined || Math.abs(c.at - d) > 30 + c.at * .15 ? 0 : c.when) + 1; c.at = d; sit(c); } }
    if (Q.chunks.size > WOODS.keep) for (const [k, c] of Q.chunks) if (c.used !== Q.n && c.n !== 0 || !want.some(q => q[0] === k)) { if (c.b) gl.deleteBuffer(c.b); Q.chunks.delete(k); }
    gl.useProgram(p.p); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.uniformMatrix4fv(p.u.uVP, false, m.VP); gl.uniform3fv(p.u.uEye, m.eye); this.cityLight(p, ground, {a: A, b: B, h}, up); gl.uniform3f(p.u.uGlow, 0, 0, 0); gl.uniform3fv(p.u.uHaze, W.haze || [.60, .72, .86]); gl.uniform1f(p.u.uMist, W.mist || 9000);
    const a = p.a, planes = [[1, 0], [-1, 0]].map(([s, k]) => [0, 1, 2, 3].map(c => m.VP[3 + 4 * c] + s * m.VP[k + 4 * c])); for (const k of ['aV', 'aM', 'aI', 'aJ']) gl.enableVertexAttribArray(a[k]); X.vertexAttribDivisorANGLE(a.aI, 1); X.vertexAttribDivisorANGLE(a.aJ, 1); this.treesDrawn = 0; this.treeTris = 0;
    for (const [k, i, j, d] of want) { const c = Q.chunks.get(k); if (!c?.n || c.K) continue; const x = (i + .5) * C1 - u, z = (j + .5) * C1 - v, q = [0, 1, 2].map(e => m.eye[e] + A[e] * x + B[e] * z + up[e] * (c.mid - h)); if (planes.some(l => l[0] * q[0] + l[1] * q[1] + l[2] * q[2] + l[3] < -C1 * .75 * Math.hypot(l[0], l[1], l[2]) - 60)) continue;
      const simple = d > (ground.thin ? WOODS.far * .5 : WOODS.far), key = c.shape + (simple ? 0 : 1); let M = Q.mesh[key]; if (!M) { const V = treeMesh(TREES[c.shape][simple ? 'simple' : 'near']); M = Q.mesh[key] = {b: gl.createBuffer(), n: V.length / 7}; gl.bindBuffer(gl.ARRAY_BUFFER, M.b); gl.bufferData(gl.ARRAY_BUFFER, V, gl.STATIC_DRAW); }
      const n = Math.ceil(c.n * (ground.thin ? .55 : 1) * (d > 2200 ? .6 : 1)); gl.bindBuffer(gl.ARRAY_BUFFER, M.b); gl.vertexAttribPointer(a.aV, 4, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(a.aM, 3, gl.FLOAT, false, 28, 16); gl.bindBuffer(gl.ARRAY_BUFFER, c.b); gl.vertexAttribPointer(a.aI, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(a.aJ, 2, gl.FLOAT, false, 32, 16);
      gl.uniform2f(p.u.uAt, i * C1 - u, j * C1 - v); gl.uniform1f(p.u.uWide, c.wide * (ground.thin ? 1.3 : 1)); gl.uniform3fv(p.u.uC, c.c); X.drawArraysInstancedANGLE(gl.TRIANGLES, 0, M.n, n); this.treesDrawn += n; this.treeTris += n * M.n / 3; }
    X.vertexAttribDivisorANGLE(a.aI, 0); X.vertexAttribDivisorANGLE(a.aJ, 0); for (const k of ['aV', 'aM', 'aI', 'aJ']) gl.disableVertexAttribArray(a[k]); this.drawGroves(m, ground, {u, v, A, B, h, up, over, W, look}, want, Q);
  }
  // The trees of one chunk, in an order without a pattern (so that the first of them are a thinner wood): {n, d: [u, v, ground, height, turn, shade, how deep in the wood, chance], c: their colour, shape, mid: about how high the ground is; fill: the slender ones between, the same}.
  treeChunk(S, i, j, box) {
    const gl = this.gl, C1 = WOODS.chunk, N = WOODS.row, g = C1 / N, q = World.feel(S.W, landDir(S, (i + .5) * C1, (j + .5) * C1)); World.near(S.W, q); const zone = groveZone(S, q); if (!zone) return {n: 0};
    const K = GROVES[zone.tree[2]] || null, out = [], more = [], tall = zone.tree[1] * S.W.tall; let mid = 0; for (let k = 0; k < N * N; k++) { const e = (k * 235 + 57) % (N * N)/* 235 has no divisor in common with 576 */, a = e % N, b = (e - a) / N, x = i * N + a, z = j * N + b, u = (x + .12 + .76 * cityRand(x, z, 411)) * g, v = (z + .12 + .76 * cityRand(x, z, 412)) * g; const h = landAt(S.kind, u, v, 16), w = landWoods(S, u, v, h, 16); if (w < .25 + .5 * cityRand(x, z, 413)) continue; const stand = K ? standAt(S, u, v) : 0;
      if (!K || cityRand(x, z, 417) < K.keep[0] + (K.keep[1] - K.keep[0]) * stand) { const s = cityRand(x, z, 414); mid += h; out.push(u - i * C1, v - j * C1, 0, tall * (K ? .74 + .48 * s : .62 + .62 * s), cityRand(x, z, 415) * 6.283, .72 + .5 * cityRand(x, z, 416), Math.min(1, w * 1.2), cityRand(x, z, 418)); }
      if (K) for (let m = 0, c = K.fill * (1 - .25 * stand); m < 4; m++) { if (cityRand(x, z, 420 + m) >= c - m) break; const s = cityRand(x, z, 424 + m); more.push(u - i * C1 + (cityRand(x, z, 432 + m) - .5) * g * 1.7, v - j * C1 + (cityRand(x, z, 436 + m) - .5) * g * 1.7, h, tall * K.fillTall * (.45 + .65 * s), s * 37 % 6.283, .75 + .5 * cityRand(x, z, 440 + m), Math.min(1, w * 1.2), cityRand(x, z, 444 + m)); } }
    const n = out.length / 8; return {n, i, j, K, tall, d: new Float32Array(out), fill: K && more.length ? new Float32Array(more) : null, b: n ? gl.createBuffer() : null, c: zone.tree[0], shape: zone.tree[2], wide: zone.tree[3] || 1, mid: n ? mid / n : 0, when: 0};
  }
  // How much of a wood there is about the eye, 0.12 … 1: the mist of a grove is thin over a clearing.
  woodHere(u, v) { const Q = this.woodAt; if (!Q || Q.S !== landS || Math.hypot(u - Q.u, v - Q.v) > 6) { let s = 0; for (let k = 0; k < 7; k++) { const r = k ? 45 : 0; s += woodsAt(landS, u + r * Math.cos(k * 1.0472), v + r * Math.sin(k * 1.0472)); } this.woodAt = {S: landS, u, v, to: .12 + .88 * s / 7, w: Q && Q.S === landS ? Q.w : .12 + .88 * s / 7}; } const q = this.woodAt; return q.w += (q.to - q.w) * .12; }
  // How far the eye is under the roof of a grove, 0 … 1: what stands about it there gets little of the sun.
  groveShade() { const q = this.groveNow; return q ? q.on * q.under * q.wood : 0; }
  // What the light under the roof needs (GLSL_GROVE), for each program that asks: x: null where no grove is about the eye.
  groveLook(p, x) { const gl = this.gl; if (p.u.uGrove) { gl.uniform4f(p.u.uGrove, ...(x ? [x.on, x.tall, x.top, x.wood / 165] : [0, 60, 0, 1])); gl.uniform4f(p.u.uGrove2, ...(x ? [x.at[0], x.at[1], x.under, 1] : [0, 0, 0, 1])); } }
  // The groves: the chunks' trees simple, those near the eye in full, the slender ones between them, and the floor.
  drawGroves(m, ground, {u, v, A, B, h, up, over, W, look}, want, Q) {
    const gl = this.gl, S = landS, C1 = WOODS.chunk, X = this.inst, thin = ground.thin, all = want.map(([k, i, j, d]) => [Q.chunks.get(k), i, j, d]).filter(q => q[0]?.K && q[0].n); if (!all.length) return; if (this.pgrove === undefined) { try { this.pgrove = compile(gl, VS_GROVE, (thin ? '' : '#define RAYS\n') + FS_GROVE); } catch (e) { console.error(e); this.pgrove = null; } } const p = this.pgrove; if (!p) return;
    const t0 = performance.now(), a = p.a, far = x => ((x % GROUND_FAR) + GROUND_FAR) % GROUND_FAR, on = (k, i, j) => landGround(S.kind, i, j, this.land), mesh = (name, level) => { const key = 'g' + name + level; let M = Q.mesh[key]; if (!M) { const V = groveMeshes.make(name, level); M = Q.mesh[key] = {b: gl.createBuffer(), n: V.length / 9}; gl.bindBuffer(gl.ARRAY_BUFFER, M.b); gl.bufferData(gl.ARRAY_BUFFER, V, gl.STATIC_DRAW); } return M; };
    // Gathered anew once the eye has gone a few metres, or while the ground under it is still getting finer.
    const G = Q.gather || (Q.gather = {sets: {}, floor: new Map(), at: null, when: 0}), K0 = all[0][0].K, close = K0.close * (thin ? .7 : 1), slim = GROVE.thin * (thin ? .6 : 1) * (K0.gap ? 1 : 1.9), low = GROVE.floor * (thin ? .62 : 1), late = Q.n - G.when > 12 && G.sat < 6;
    if (over < 260 && (!G.at || Math.hypot(u - G.at[0], v - G.at[1]) > GROVE.step || late || G.more)) {
      if (!G.at || Math.hypot(u - G.at[0], v - G.at[1]) > GROVE.step) G.sat = 0; else if (late) G.sat++; G.at = [u, v]; G.when = Q.n; G.more = false; const o = G.o = [Math.floor(u / C1) * C1, Math.floor(v / C1) * C1], lists = {}, add = (name, f) => (lists[name] || (lists[name] = [])).push(...f);
      for (const [c, i, j, d] of all) { const x0 = i * C1 - o[0], z0 = j * C1 - o[1], take = (D, r, name, sit) => { for (let k = 0; k < D.length; k += 8) { const e = Math.hypot(D[k] + i * C1 - u, D[k + 1] + j * C1 - v); if (e > r) continue; add(name, [D[k] + x0, D[k + 1] + z0, sit ? on(0, D[k] + i * C1, D[k + 1] + j * C1) - .3 : D[k + 2], D[k + 3], D[k + 4], D[k + 5], D[k + 6], D[k + 7]]); } };
        if (d < close + 8) take(c.d, close + 8, c.shape + '2', true); if (c.fill && d < slim) { take(c.fill, slim, 'thin1', true); } }
      const n = GROVE.cell, r = Math.ceil(low / n), i0 = Math.floor(u / n), j0 = Math.floor(v / n), cells = []; for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) { const e = Math.hypot((i + .5) * n - u, (j + .5) * n - v); if (e < low + n * .7) cells.push([e, i, j]); } cells.sort((p, q) => p[0] - q[0]);
      for (const [, i, j] of cells) { const key = i + '|' + j; let f = G.floor.get(key); if (!f) { if (performance.now() - t0 > (G.floor.size ? GROVE.ms : 160)) { G.more = true; break; } G.floor.set(key, f = this.groveFloor(S, i, j)); } for (const name in f) { const D = f[name]; for (let k = 0; k < D.length; k += 8) { const x = D[k], z = D[k + 1], e = Math.hypot(x - u, z - v); if (e > low * 1.02 || thin && D[k + 7] > .55 && name === 'fern') continue; add(name + (name === 'fern' ? e < 13 ? 2 : e < 34 ? 1 : 0 : name === 'bush' ? e < 30 ? 2 : 1 : e < 45 ? 1 : 0), [x - o[0], z - o[1], on(0, x, z) - (name === 'fern' || name === 'bush' ? .04 : D[k + 3] * (name === 'log' ? .004 : .08)), D[k + 3], D[k + 4], D[k + 5], D[k + 6], D[k + 7]]); } } }
      if (G.floor.size > 700) for (const k of G.floor.keys()) { const [i, j] = k.split('|').map(Number); if (Math.hypot(i - i0, j - j0) > r + 4) G.floor.delete(k); }
      for (const q of Object.values(G.sets)) q.n = 0; for (const name in lists) { const q = G.sets[name] || (G.sets[name] = {b: gl.createBuffer()}); q.n = lists[name].length / 8; gl.bindBuffer(gl.ARRAY_BUFFER, q.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lists[name]), gl.DYNAMIC_DRAW); }
    }
    gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, m.VP); gl.uniform3fv(p.u.uEye, m.eye); this.cityLight(p, ground, {a: A, b: B, h}, up); if (p.u.uGlow) gl.uniform3f(p.u.uGlow, 0, 0, 0); gl.uniform3fv(p.u.uHaze, W.haze || [.60, .72, .86]); gl.uniform1f(p.u.uMist, W.mist || 9000); gl.uniform1f(p.u.uPix, 2 * Math.tan(this.cam.fov / 2) / Math.max(1, this.canvas.height)); this.groveLook(p, look);
    const F = ground.see ? [0, 1, 2].map(k => ground.see[k] - m.eye[k]) : null, L = F ? Math.hypot(...F) : 0; gl.uniform4f(p.u.uCut, ...(F || [0, 0, 1]), F ? Math.max(0, Math.min(130, (L - 55) * .30)) : 0);
    const ways = ['aV', 'aM', 'aU', 'aI', 'aJ'].filter(k => a[k] >= 0); for (const k of ways) gl.enableVertexAttribArray(a[k]); X.vertexAttribDivisorANGLE(a.aI, 1); X.vertexAttribDivisorANGLE(a.aJ, 1);
    const put = (M, b, n, au, av, cu, cv, band, size, c) => { gl.bindBuffer(gl.ARRAY_BUFFER, M.b); gl.vertexAttribPointer(a.aV, 4, gl.FLOAT, false, 36, 0); gl.vertexAttribPointer(a.aM, 3, gl.FLOAT, false, 36, 16); gl.vertexAttribPointer(a.aU, 2, gl.FLOAT, false, 36, 28); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.vertexAttribPointer(a.aI, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(a.aJ, 4, gl.FLOAT, false, 32, 16);
      gl.uniform2f(p.u.uAt, au, av); gl.uniform2f(p.u.uCorner, far(cu), far(cv)); gl.uniform3f(p.u.uBand, band[0], band[1], over); gl.uniform2f(p.u.uSize, ...size); gl.uniform3fv(p.u.uC, c.c); gl.uniform3fv(p.u.uBark, c.shape === 'giant' ? [.205, .115, .072] : [.140, .108, .082]); X.drawArraysInstancedANGLE(gl.TRIANGLES, 0, M.n, n); this.treesDrawn += n; this.treeTris += n * M.n / 3; };
    const planes = [[1, 0], [-1, 0]].map(([s, k]) => [0, 1, 2, 3].map(c => m.VP[3 + 4 * c] + s * m.VP[k + 4 * c])), c0 = all[0][0], G0 = G.at && over < 260 ? G : null;
    if (G0) for (const [name, q] of Object.entries(G0.sets)) { if (!q.n) continue; const kind = name.slice(0, -1), tree = !!GROVES[kind], c = tree || kind === 'thin' ? all.find(z => z[0].shape === kind)?.[0] || c0 : c0; put(mesh(kind, +name.slice(-1)), q.b, q.n, G0.o[0] - u, G0.o[1] - v, G0.o[0], G0.o[1], [0, tree ? close : kind === 'thin' ? slim : low], [tree ? c.wide : 1, tree || kind === 'thin' ? 0 : kind === 'log' || kind === 'stone' ? 2 : 1], c); }
    for (const [c, i, j, d] of all) { if (look.under > .6 && d > GROVE.reach) continue; const x = (i + .5) * C1 - u, z = (j + .5) * C1 - v, q = [0, 1, 2].map(e => m.eye[e] + A[e] * x + B[e] * z + up[e] * (c.mid - h)); if (planes.some(l => l[0] * q[0] + l[1] * q[1] + l[2] * q[2] + l[3] < -C1 * .75 * Math.hypot(l[0], l[1], l[2]) - 60)) continue;
      const mid = c.K.far * (thin ? .5 : 1), n = Math.ceil(c.n * (thin ? .62 : 1) * (d > 2200 ? .7 : 1)), wide = thin ? 1.2 : 1, from = G0 ? close : 0; if (d < mid) put(mesh(c.shape, 1), c.b, n, i * C1 - u, j * C1 - v, i * C1, j * C1, [from, mid], [wide * c.wide, 0], c); if (d + C1 * 1.42 > mid) put(mesh(c.shape, thin ? 3 : 0), c.b, n, i * C1 - u, j * C1 - v, i * C1, j * C1, [mid, 1e9], [wide * 1.08 * c.wide, 0], c); }
    X.vertexAttribDivisorANGLE(a.aI, 0); X.vertexAttribDivisorANGLE(a.aJ, 0); for (const k of ways) gl.disableVertexAttribArray(a[k]);
  }
  // What stands on the floor of GROVE.cell m of a grove: ferns in beds, thicker by a brook, bushes, fallen trunks, stones: {name: [u, v, 0, size, turn, shade, how deep in the wood, chance, …]}.
  groveFloor(S, i, j) {
    const n = GROVE.cell, f = {fern: [], bush: [], log: [], stone: []}, R = (k, l) => cityRand(i * 256 + k, j, 461 + l), q = World.feel(S.W, landDir(S, (i + .5) * n, (j + .5) * n)); World.near(S.W, q); const zone = groveZone(S, q), K = GROVES[zone?.tree[2]]; if (!K) return f;
    const put = (name, k, size, dry = true) => { const u = (i + R(k, 0)) * n, v = (j + R(k, 1)) * n, h = landAt(S.kind, u, v, 3.2), r = Math.abs(landAt.river), w = landWoods(S, u, v, h, 16); if (dry && r < 1.55) return r; const deep = Math.max(w, r < 4 ? .7 : 0); if (name !== 'stone' && deep < .2 + .5 * R(k, 2)) return r; if (name === 'fern' && !(landNoise(u / 13, v / 13, 471) + .5 * landNoise(u / 37, v / 37, 472) + (r < 3.5 ? .25 : 0) > R(k, 3) * .80 - .34)) return r; f[name].push(u, v, 0, size, R(k, 4) * 6.283, .75 + .5 * R(k, 5), deep, R(k, 6)); return r; };
    let wet = 9; for (let k = 0; k < 150 * K.fern; k++) wet = Math.min(wet, put('fern', k, .55 + 1.05 * Math.pow(R(k, 7), 1.6))); for (let k = 160; k < 160 + 3 * K.fern; k++) put('bush', k, 1.3 + 2.2 * R(k, 7)); if (R(1, 8) < .34 * K.log) put('log', 164, (K.log === 1 ? 14 : 9) + 22 * R(1, 9) * K.log); for (let k = 166; k < 166 + (wet < 2.4 ? 9 : R(2, 8) < .4 ? 2 : 0); k++) put('stone', k, .5 + 2.6 * Math.pow(R(k, 7), 3), false); return f;
  }
  dropTrees() { const Q = this.trees, gl = this.gl; if (!Q) return; for (const c of [...Q.chunks.values(), ...Object.values(Q.gather?.sets || {})]) if (c.b) gl.deleteBuffer(c.b); for (const M of Object.values(Q.mesh)) gl.deleteBuffer(M.b); this.trees = null; }
  dropWorld() { this.dropCity(); this.dropLand(); this.dropFigures(); this.dropSoldiers(); this.dropRocks(); this.dropYard(); cityWorld(0); }
  dropLand() { const Q = this.land, gl = this.gl; if (!Q) return; this.dropTrees(); for (const t of Q.tiles.values()) { gl.deleteBuffer(t.b); if (t.q) gl.deleteBuffer(t.q); } if (Q.grid) { gl.deleteBuffer(Q.grid); gl.deleteBuffer(Q.index); } this.land = null; }
  // The lights of the traffic, over what is drawn already.
  drawCars(m, ground) {
    const E = [0, 1, 2].map(i => ground.P[i] + m.eye[i]), r = Math.hypot(...E), S = this.cityState(ground, E, r - ground.R); if (!S?.on || !(S.low > 0)) return; const gl = this.gl, up = E.map(x => x / r);
    if (this.pcars === undefined) { try { this.pcars = compile(gl, VS_CARS, FS_CARS); } catch (e) { console.error(e); this.pcars = null; } } const p = this.pcars; if (!p) return; const Q = this.city; if (!Q) return;
    if (!Q.cars) { const F = [], N = 100; let k = 0; for (let line = -5; line <= 6; line++) for (let way = 0; way < 4; way++) for (let y = 0; y < 4; y++) for (let i = 0; i < N; i++) F.push(line, way, (i + .8 * cityRand(k, 1, 9)) / N, cityRand(k, 2, 9), y, cityRand(k++, 3, 9)); Q.cars = gl.createBuffer(); Q.carN = F.length / 6; gl.bindBuffer(gl.ARRAY_BUFFER, Q.cars); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(F), gl.STATIC_DRAW); }
    const T = CITY.cell, L = CITY.line, wrap = (x, n) => ((x % n) + n) % n, i = Math.floor(S.u / T), j = Math.floor(S.v / T), day = Math.max(0, Math.min(1, (up[0] * ground.sun[0] + up[1] * ground.sun[1] + up[2] * ground.sun[2] + .10) / .35)), dpr = this.dpr || (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
    gl.useProgram(p.p); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.cityLight(p, ground, S, up);
    gl.uniformMatrix4fv(p.u.uVP, false, m.VP); gl.uniform3fv(p.u.uEye, m.eye); gl.uniform4f(p.u.uAt, wrap(i, 512), wrap(j, 512), S.u - i * T, S.v - j * T); gl.uniform2f(p.u.uWay, wrap(S.u, L), wrap(S.v, L)); gl.uniform3fv(p.u.uClear, S.clear); gl.uniform1f(p.u.uTime, wrap(performance.now() / 1000, 86400)); gl.uniform1f(p.u.uFocal, this.canvas.height / (2 * Math.tan(this.cam.fov / 2))); gl.uniform1f(p.u.uMin, 1.15 * Math.min(2, dpr)); gl.uniform1f(p.u.uDay, day * day * (3 - 2 * day));
    gl.bindBuffer(gl.ARRAY_BUFFER, Q.cars); gl.enableVertexAttribArray(p.a.aT); gl.enableVertexAttribArray(p.a.aL); gl.vertexAttribPointer(p.a.aT, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(p.a.aL, 2, gl.FLOAT, false, 24, 16); gl.drawArrays(gl.POINTS, 0, Q.carN); gl.disableVertexAttribArray(p.a.aT); gl.disableVertexAttribArray(p.a.aL);
  }
  drawHyper(m, hyper) {
    const gl = this.gl;
    if (this.phyper === undefined) { try { this.phyper = compile(gl, VS_BG, FS_HYPER); } catch (e) { console.error(e); this.phyper = null; } }
    const p = this.phyper; if (!p) return;
    const inv = M4.inv(m.VP); if (!inv) return;
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uInv, false, inv); gl.uniform3fv(p.u.uDir, hyper.dir); gl.uniform1f(p.u.uTime, hyper.time % 600); gl.uniform1f(p.u.uK, hyper.k ?? 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bgBuf); gl.enableVertexAttribArray(p.a.aP); gl.vertexAttribPointer(p.a.aP, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(p.a.aP);
  }
  drawPoints(name, m, off, scale, minPx, unitSphere) {
    const pt = this.points[name]; if (!pt || !pt.count) return;
    const gl = this.gl, p = this.pp;
    gl.useProgram(p.p);
    let VP = m.VP;
    if (unitSphere) {
      const S = new Float32Array([scale, 0, 0, 0, 0, scale, 0, 0, 0, 0, scale, 0, 0, 0, 0, 1]); VP = M4.mul(m.VP, S);
      gl.uniform3fv(p.u.uOff, [off[0] / scale, off[1] / scale, off[2] / scale]);
      gl.uniform1f(p.u.uScale, 0.0);
    } else {
      gl.uniform3fv(p.u.uOff, off);
      gl.uniform1f(p.u.uScale, this.canvas.height / (2 * Math.tan(this.cam.fov / 2) * (this.cam.ortho?this.cam.r:1)));
    }
    gl.uniformMatrix4fv(p.u.uVP, false, VP); gl.uniform1f(p.u.uMin, minPx * (this._capturePointDpr??Math.min(2, window.devicePixelRatio || 1)));
    gl.bindBuffer(gl.ARRAY_BUFFER, pt.pos); gl.enableVertexAttribArray(p.a.aPos); gl.vertexAttribPointer(p.a.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, pt.col); gl.enableVertexAttribArray(p.a.aCol); gl.vertexAttribPointer(p.a.aCol, 4, gl.UNSIGNED_BYTE, true, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, pt.size); gl.enableVertexAttribArray(p.a.aSize); gl.vertexAttribPointer(p.a.aSize, 1, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.POINTS, 0, pt.count);
    gl.disableVertexAttribArray(p.a.aPos); gl.disableVertexAttribArray(p.a.aCol); gl.disableVertexAttribArray(p.a.aSize);
  }
}
const L1 = C.norm([0.55, 0.9, 0.45]), L2 = C.norm([-0.6, -0.35, -0.7]);
// v20.2 Lighting looks. 'flat' keeps the even light of the x-ray and cut-away views. 'studio' (design
// screen, fleet review) is one strong key light from high on the port bow, so the deck and the faces
// forward catch it and the starboard walls fall dark, with the
// rest left nearly black; 'space' takes the system's sun as the key. Highlights roll off on film's curve.
// The ground and the day's sky for the renderer without WebGL (#181): one tone each, parted at the horizon the eye's height gives.
function groundBackdrop(pixels, w, h, m, ground) {
 const inv = M4.inv(m.VP); if (!inv) return; const at = (x, y) => { const v = [0, 1, 2, 3].map(i => inv[i] * x + inv[4 + i] * y + inv[8 + i] + inv[12 + i]); return [0, 1, 2].map(i => v[i] / v[3] - m.eye[i]); };
 const E = [0, 1, 2].map(i => ground.P[i] + m.eye[i]), r = Math.hypot(...E), up = E.map(x => x / r), dip = -Math.sqrt(Math.max(0, 1 - (ground.R / r) ** 2)), o = at(-1, 1), dx = C.sub(at(1, 1), o).map(x => x / w), dy = C.sub(at(-1, -1), o).map(x => x / h);
 for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) { const a = o[0] + dx[0] * x + dy[0] * y, b = o[1] + dx[1] * x + dy[1] * y, c = o[2] + dx[2] * x + dy[2] * y, s = (a * up[0] + b * up[1] + c * up[2]) / Math.hypot(a, b, c), g = s < dip; pixels[k] = g ? 92 : 104; pixels[k + 1] = g ? 94 : 140; pixels[k + 2] = g ? 98 : 190; }
}
// A place seen from the eye into a unit's shadow map: the map's matrix is for the model's own frame (shadowRender), which stands turned by
// rot about centre c at pos (from the eye).
function groundShadowMatrix(M, R, pos, c) {
 const o = [0, 1, 2].map(i => c[i] - (R[3 * i] * pos[0] + R[3 * i + 1] * pos[1] + R[3 * i + 2] * pos[2])), out = new Float32Array(16);
 for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) out[4 * k + j] = M[j] * R[k] + M[4 + j] * R[3 + k] + M[8 + j] * R[6 + k];
 for (let j = 0; j < 4; j++) out[12 + j] = M[j] * o[0] + M[4 + j] * o[1] + M[8 + j] * o[2] + M[12 + j]; return out;
}
const LOOKS = {
 flat: {L1, L2, C1: [1.05, 1.0, 0.94], C2: [0.22, 0.30, 0.42], sky: [0.30, 0.34, 0.40], gnd: [0.10, 0.11, 0.13], tone: 0, exp: 1, shadow: false},
 // 2026-12-27 (docs/handoff-2026-11-20/visual-look-request-2026-11-24.md) 'space' with the sharp sun (renderer.fx.sun): more key light, less of every other, tone 2: the glint and the lit edge of FS_MESH.
 sun: {C1: [2.02, 1.94, 1.8], C2: [0.026, 0.033, 0.045], sky: [0.022, 0.026, 0.034], gnd: [0.014, 0.014, 0.018], tone: 2, exp: 1, shadow: true},
 studio: {L1: C.norm([0.5, 0.7, -0.5]), L2: C.norm([-0.35, -0.3, 0.88]), C1: [1.8, 1.73, 1.62], C2: [0.07, 0.085, 0.11], sky: [0.065, 0.072, 0.086], gnd: [0.028, 0.03, 0.034], tone: 1, exp: 1, shadow: true},
 space: {C1: [1.95, 1.88, 1.76], C2: [0.04, 0.05, 0.065], sky: [0.035, 0.04, 0.05], gnd: [0.025, 0.025, 0.03], tone: 1, exp: 1, shadow: true},
 // On the ground by day (a vehicle's trial, #181): the space key light, with the light of the sky and of the lit ground, thinning with the air.
 ground: {C1: [1.95, 1.88, 1.76], C2: [0.04, 0.05, 0.065], sky: [0.17, 0.21, 0.28], gnd: [0.10, 0.10, 0.10], tone: 1, exp: 1, shadow: true},
 tunnel: {C1: [1.0, 1.15, 1.5], C2: [0.12, 0.17, 0.28], sky: [0.12, 0.17, 0.26], gnd: [0.06, 0.09, 0.15], tone: 1, exp: 1, shadow: true},
};
// Meshes that cast the key light's shadow (on the design screen; fleet assets take all their static meshes).
const SHADOW_CASTERS = ['hull', 'struct', 'plate', 'refHull', 'refStruct', 'refHatches', 'gen', 'shield', 'hyper', 'engine', 'refEngine', 'nozzle', 'hangar', 'fits', 'refFits'];
SHADOW_CASTERS.push('surfaceArmor','surfaceDevices','surfaceDetail');
const SHADOW_SKIP = /^(hatchOpen|hatchRay|trialTarget|slideRay_|slideDoor_|refSlideDoor_|preview)/;
// Star metadata describes the illuminant, independent of painted materials and
// locally emitted port lights, nozzles and shields. Missing metadata remains white.
function stellarLightColor(planet){const c=planet?.star?.color;return Array.isArray(c)&&c.length===3&&c.every(v=>Number.isFinite(v)&&v>=0)&&c.some(v=>v>0)?c.map(v=>Math.min(1,v)):[1,1,1];}
Renderer.prototype.pickLook = function (opt) {
 if (this.keyOverride && !(opt.fleet && (opt.planet || opt.sky || opt.hyper)) && opt.mode !== 'xray' && opt.mode !== 'cut') { const k = this.keyOverride.join(); if (this._kov?.k !== k) this._kov = {...LOOKS.studio, k, L1: C.norm(this.keyOverride)}; return this._kov; }
 if (!opt.fleet) return opt.mode === 'xray' || opt.mode === 'cut' ? LOOKS.flat : LOOKS.studio;
 if (!(opt.planet || opt.sky || opt.hyper)) return LOOKS.studio;
 const hk = opt.hyper ? (opt.hyper.k ?? 1) : 0, air = opt.ground && hk < 1 ? Math.round(20 * (opt.ground.air ?? Math.exp(-110 * Math.max(0, Math.hypot(...opt.ground.P) / opt.ground.R - 1)))) / 20 : 0, sharp = !!this.fx?.sun && hk < 1, soft = sharp ? Object.fromEntries(['C1', 'C2'].map(k => [k, LOOKS.sun[k].map((v, i) => v + (LOOKS.ground[k][i] - v) * air)])) : null, base = hk >= 1 ? LOOKS.tunnel : sharp ? {...LOOKS.sun, ...soft, tone: 2 - air} : LOOKS.space, L = hk < 1 && opt.planet?.sun ? C.norm(opt.planet.sun) : LOOKS.studio.L1, sunColor=hk>=1?[1,1,1]:stellarLightColor(opt.planet),key = (base === LOOKS.tunnel ? 't' : L.map(v => v.toFixed(5)).join())+'|'+sunColor.join()+(air ? '|ground' + air : '')+(sharp ? '|sun' : '');
 if (this._look?.key !== key) {const tint=a=>a.map((v,i)=>v*sunColor[i]);this._look = {...base,key,sunColor,L1:L,L2:C.norm([-L[0],-L[1]-.5,-L[2]]),C1:tint(base.C1),C2:tint(base.C2),...Object.fromEntries(['sky','gnd'].map(k=>[k,tint(base[k].map((v,i)=>v+(LOOKS.ground[k][i]-v)*air))]))};}
 return this._look;
};
// ---------- the last passes over a battle's or a flight's picture (2026-12-27) ----------
// The user's wishes: docs/handoff-2026-11-20/visual-look-request-2026-11-24.md; how it is done: docs/battle-look-2026-12-27.md. renderer.fx = {bloom, blur, sun} (the app's settings; none: the picture goes
// straight to the canvas as before). bloom: what is bright (drives, bolts, blasts, the sun) spreads a little light about it. blur: what moves against the unit the camera follows (opt.motion) streams
// past, the followed unit itself stays sharp. Both work on one picture kept beside the canvas and end in one pass (FS_POST). They are for the views in motion (mode 'trial'), not for the design screen.
const POST = {shutter: 1 / 60/* s it is open: half of a film's 1/30 */, reach: .018/* the longest streak, as a share of the picture's height */, near: .9, wide: 1.5/* how strong the narrow and the wide glow are */, pixels: 9e6, slow: .7/* below this renderScale there is no time for streaks */};
const VS_POST = `attribute vec2 aP;varying vec2 vP;void main(){vP=aP*0.5+0.5;gl_Position=vec4(aP,0.0,1.0);}`;
const POST_HEAD = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vP;uniform sampler2D uT;uniform vec2 uPx;
`;
// The bright parts at a quarter of the size, four samples of four pixels each. uLow: how bright a light has to be; more by day, when the sky itself is bright. A lit hull (alpha over 0) has to be brighter than the lights and fires to count.
const FS_BRIGHT = POST_HEAD + `uniform float uLow;
vec3 lit(vec2 o){vec4 s=texture2D(uT,vP+o*uPx);vec3 c=s.rgb*s.rgb;float m=max(c.r,max(c.g,c.b)),t=mix(uLow,0.80,step(0.002,s.a));return c*smoothstep(t,t+0.50,m);}
void main(){gl_FragColor=vec4(sqrt(0.25*(lit(vec2(-1.0,-1.0))+lit(vec2(1.0,-1.0))+lit(vec2(-1.0,1.0))+lit(vec2(1.0,1.0)))),1.0);}`;
const FS_SPREAD = POST_HEAD + `vec3 q(vec2 o){vec3 c=texture2D(uT,vP+o).rgb;return c*c;}
void main(){vec2 a=uPx*1.3846154,b=uPx*3.2307692;gl_FragColor=vec4(sqrt(0.2270270*q(vec2(0.0))+0.3162162*(q(a)+q(-a))+0.0702703*(q(b)+q(-b))),1.0);}`;
// uBack: a place far behind now → where it stood; uView: half the picture over the longest streak; uMost: that streak as a share of the picture.
const FS_POST = POST_HEAD + `uniform sampler2D uA;uniform sampler2D uB;uniform vec3 uK;uniform mat4 uBack;uniform vec2 uView;uniform vec2 uMost;
float code(vec2 o){return floor(texture2D(uT,vP+o*uPx).a*255.0+0.5);}
float n1(vec2 p){return fract(52.9829189*fract(dot(p,vec2(0.06711056,0.00583715))));}
void main(){vec4 s=texture2D(uT,vP);vec3 c=s.rgb*s.rgb;float r=n1(gl_FragCoord.xy);
 if(uK.z>0.5){float k=floor(s.a*255.0+0.5);vec2 v=vec2(0.0);
  if(k<0.5){float g=code(vec2(2.0,1.0)),h=code(vec2(-2.0,-1.0));if(g<1.5||h<1.5){g=code(vec2(-1.0,2.0));h=code(vec2(1.0,-2.0));}if(g>1.5&&h>1.5)k=g;}/* the sky through a crack of a hull that streams goes with it */
  if(k<0.5){vec2 p=vP*2.0-1.0;vec4 q=uBack*vec4(p,1.0,1.0);if(q.w>0.0){v=(p-q.xy/q.w)*uView;float l=length(v);v*=min(1.0,1.0/max(l,1e-5));}}
  else if(k>1.5){float w=floor((k-2.0)/15.0),l=k-2.0-w*15.0;v=vec2(cos(w*0.19634954),sin(w*0.19634954))*max(l,0.5)/14.0;}
  if(dot(v,v)>0.0012){float n=1.0;for(int i=0;i<TAPS;i++){vec2 o=v*uMost*((float(i)+r)/float(TAPS)-0.5);vec4 t=texture2D(uT,vP+o);float g=floor(t.a*255.0+0.5)==1.0?0.0:1.0;c+=t.rgb*t.rgb*g;n+=g;}c/=n;}}
 vec3 a=texture2D(uA,vP).rgb,b=texture2D(uB,vP).rgb;c+=(a*a*uK.x+b*b*uK.y)*(1.0-min(c,vec3(1.0)));
 gl_FragColor=vec4(sqrt(c)+(r-0.5)/255.0,1.0);}`;
// Rotation as a 4×4 matrix (column-major 3×3 in).
const mat4Of = R => [R[0], R[1], R[2], 0, R[3], R[4], R[5], 0, R[6], R[7], R[8], 0, 0, 0, 0, 1];
// The marks of a unit ({p, r, k, heat} on the model as built) as the shader takes them.
const BURN_AT = new Float32Array(32), BURN_K = new Float32Array(16), BURNS = {at: BURN_AT, k: BURN_K};
function burnUniforms(list) { if (!list?.length) return null; BURN_AT.fill(0); BURN_K.fill(0); for (let i = 0; i < Math.min(8, list.length); i++) { const b = list[i]; BURN_AT.set(b.p, i * 4); BURN_AT[i * 4 + 3] = b.r; BURN_K[i * 2] = b.k; BURN_K[i * 2 + 1] = b.heat || 0; } return BURNS; }
// How far a unit goes against the followed one while the shutter is open, or null when that is under half a pixel (or not known: u.vel).
function unitStreak(X, u, L, dist, focal) {
  if (!u.vel || (u.stretch || 1) !== 1) return null; const v = [0, 1, 2].map(i => (u.vel[i] - X.V[i]) * X.T), near = Math.max(dist - L * .5, X.near);
  return Number.isFinite(v[0] + v[1] + v[2]) && Math.hypot(...v) / near * focal > .5 || X.turn > .5 ? v : null;
}
Renderer.prototype.postDrop = function () { const S = this.post, gl = this.gl; if (!S) return; for (const q of [S, ...S.small]) { gl.deleteFramebuffer(q.fb); gl.deleteTexture(q.t); this.ownedTextures.delete(q.t); } gl.deleteRenderbuffer(S.rb); this.post = null; };
Renderer.prototype.postProgram = function (k) {
  const all = this.ppost || (this.ppost = {}); if (all[k] === undefined) { try { all[k] = compile(this.gl, VS_POST, (k === 'last' ? `#define TAPS ${typeof matchMedia === 'function' && matchMedia('(pointer:coarse)')?.matches ? 6 : 10}\n` : '') + {bright: FS_BRIGHT, spread: FS_SPREAD, last: FS_POST}[k]); } catch (e) { console.warn('glow and streaks off', e); all[k] = null; } } return all[k];
};
// The picture beside the canvas, of the canvas's size, with the four small ones for the glow; null where it cannot be had (then for good at that size).
Renderer.prototype.postTargets = function () {
  const gl = this.gl, w = this.canvas.width, h = this.canvas.height; if (this.post?.w === w && this.post.h === h) return this.post; if (w * h > POST.pixels || this._postNo === w + 'x' + h) return null; this.postDrop();
  const f = 4 * Math.max(1, Math.round(h / 1300)), make = (W, H, rb) => {
    const t = gl.createTexture(); this.ownedTextures.add(t); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (rb) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, rb);
    return {t, fb, w: W, h: H, ok: gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE};
  };
  const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_STENCIL, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, null);
  const S = make(w, h, rb), by = n => [Math.max(1, Math.ceil(w / n)), Math.max(1, Math.ceil(h / n))]; S.rb = rb; S.f = f; S.small = [make(...by(f)), make(...by(f)), make(...by(f * 4)), make(...by(f * 4))]; this.post = S;
  if (![S, ...S.small].every(q => q.ok) || gl.getError() === gl.OUT_OF_MEMORY) { this.postDrop(); this._postNo = w + 'x' + h; gl.bindFramebuffer(gl.FRAMEBUFFER, null); return null; }
  return S;
};
// Before anything is drawn: where it goes. (A picture broken off by an error leaves its target bound: the canvas is bound anew.)
Renderer.prototype.postBegin = function (opt) {
  const gl = this.gl, X = this.fx, on = !!(X && opt.fleet && opt.mode === 'trial' && (X.bloom || X.blur && opt.motion)); this.motion = null; if (this._post || this.post) gl.bindFramebuffer(gl.FRAMEBUFFER, null); this._post = null;
  if (!on) { if (this.post && !(opt.fleet && opt.mode === 'trial')) this.postDrop(); return; }
  if (!['bright', 'spread', 'last'].every(k => this.postProgram(k))) return; const S = this.postTargets(); if (!S) return; this._post = S; gl.bindFramebuffer(gl.FRAMEBUFFER, S.fb);
};
// opt.motion: {V: the followed unit's velocity, F: the camera's frame, F0: the one it had dt before, dt, rate: how much faster than the clock on the wall the world runs}. A turn of the frame is the followed unit's own; the
// player's hand on the camera (its angles) is not in it and streaks nothing.
Renderer.prototype.postMotion = function (m, opt) {
  const q = opt.motion; if (!this._post || !this.fx?.blur || !q || opt.hyper || (this.renderScale || 1) < POST.slow) return; const T = POST.shutter, h = this.canvas.height, most = POST.reach * h; let turn = 0, VPo = m.VP;
  if (q.F && q.F0 && q.dt > 0) { const D = mat3Mul(q.F, [q.F0[0], q.F0[3], q.F0[6], q.F0[1], q.F0[4], q.F0[7], q.F0[2], q.F0[5], q.F0[8]]), w = [(D[5] - D[7]) / 2, (D[6] - D[2]) / 2, (D[1] - D[3]) / 2], s = Math.hypot(...w), a = Math.asin(Math.min(1, s)) * T / q.dt;
    if (a > 1e-6 && a < .5) { const c = Math.cos(a), n = Math.sin(a), k = w.map(x => x / s), R = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const l = 3 - i - j; R.push(i === j ? c + k[i] * k[i] * (1 - c) : k[i] * k[j] * (1 - c) + ((i - j + 3) % 3 === 1 ? n : -n) * k[l]); } VPo = M4.mul(m.VP, mat4Of(R)); turn = a * h / this.cam.fov; } }
  const inv = M4.inv(m.VP); if (!inv) return;
  this.motion = {V: q.V || [0, 0, 0], T: T * (q.rate ?? 1), VPo: Float32Array.from(VPo), turn, back: Float32Array.from(M4.mul(VPo, inv)), view: [this.canvas.width / 2 / most, h / 2 / most], most: [most / this.canvas.width, most / h], near: Math.max(this.cam.near || 0, 5)};
};
Renderer.prototype.postEnd = function (m, opt) {
  const S = this._post; if (!S) return; const gl = this.gl, X = this.motion, glow = !!this.fx.bloom, air = opt.ground ? Math.max(0, Math.min(1, opt.ground.air ?? Math.exp(-110 * Math.max(0, Math.hypot(...opt.ground.P) / opt.ground.R - 1)))) : 0, day = 1 - .4 * air; this._post = null; this.motion = null; gl.colorMask(true, true, true, true); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.POLYGON_OFFSET_FILL);
  const pass = (k, to, set) => { const p = this.postProgram(k); gl.bindFramebuffer(gl.FRAMEBUFFER, to?.fb || null); gl.viewport(0, 0, to?.w || this.canvas.width, to?.h || this.canvas.height); gl.useProgram(p.p); set(p.u); gl.uniform1i(p.u.uT, 0); gl.bindBuffer(gl.ARRAY_BUFFER, this.bgBuf); gl.enableVertexAttribArray(p.a.aP); gl.vertexAttribPointer(p.a.aP, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(p.a.aP); };
  const tex = (i, q) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, q.t); }, [a, b, c, d] = S.small;
  if (glow) {
    const o = S.f / 4;/* four samples of 2×2 pixels fill the 4×4 under a small one */ pass('bright', a, u => { tex(0, S); gl.uniform2f(u.uPx, o / S.w, o / S.h); gl.uniform1f(u.uLow, .22 + .63 * air); });
    const spread = (from, to, x, y) => pass('spread', to, u => { tex(0, from); gl.uniform2f(u.uPx, x / from.w, y / from.h); }); spread(a, b, 1, 0); spread(b, a, 0, 1); spread(a, d, 2, 0); spread(d, c, 0, 1); spread(c, d, 1, 0); spread(d, c, 0, 1);
  }
  pass('last', null, u => { tex(1, a); tex(2, c); tex(0, S); gl.uniform1i(u.uA, 1); gl.uniform2f(u.uPx, 1 / S.w, 1 / S.h); gl.uniform1i(u.uB, 2); gl.uniform3f(u.uK, glow ? POST.near * day : 0, glow ? POST.wide * day : 0, X ? 1 : 0); if (X) { gl.uniformMatrix4fv(u.uBack, false, X.back); gl.uniform2fv(u.uView, X.view); gl.uniform2fv(u.uMost, X.most); } });
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
};
// ---------- the ship as a hologram (2026-12-28) ----------
// The user: 「母港で、表示される艦は縁取りでスターウォーズのホログラムで下から映し出される風にできない？」. How it is made: docs/title-harbour-2026-12-28.md. The ship is drawn once, with no light, no shadow
// and no picture on it, into a sheet beside the canvas that keeps which way each point faces and how far off it is. One pass over the canvas then finds the outline and the ridges in that sheet and lights them,
// fills the faces thinly, and draws the projector under the ship and its light. So a ship of many parts costs one plain drawing of its hull, less than the same ship lit. opt.holo = {t: s, still: true where the device asks for less motion}.
const HOLO_MESHES = ['hull', 'struct', 'plate', 'refHull', 'refStruct', 'refHatches', 'surfaceArmor', 'surfaceDevices', 'engine', 'refEngine', 'nozzle', 'fits', 'refFits'], HOLO_PIXELS = 5e6;
const VS_HOLO = `attribute vec3 aPos;attribute vec3 aNor;uniform mat4 uVP;uniform mat4 uV;uniform vec3 uOff;uniform vec3 uCenter;uniform mat3 uRot;varying vec3 vN;varying float vZ;
void main(){vec3 p=uRot*(aPos-uCenter)+uOff;vN=(uV*vec4(uRot*aNor,0.0)).xyz;vZ=-(uV*vec4(p,1.0)).z;gl_Position=uVP*vec4(p,1.0);}`;
const FS_HOLO = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vN;varying float vZ;uniform vec2 uD;
void main(){vec3 n=normalize(vN);if(n.z<0.0)n=-n;float v=floor(clamp((vZ-uD.x)/uD.y,0.0,0.99)*65535.0),h=floor(v/256.0);gl_FragColor=vec4(n.xy*0.5+0.5,h/255.0,(v-h*256.0)/255.0);}`;
// uF: the eye's right, up and forward, scaled so that uE + ray × depth is the point. uD: nearest, range, metres in a line's width at the ship, time. uP: the projector's middle and the height of its rim. uR: how wide the light is at the top
// (x, z), the projector as a share of that, the lamp as a share. uH: top and bottom of the ship, brightness, the bright band's place.
const FS_HOLOGRAM = POST_HEAD + `uniform vec3 uE;uniform vec3 uFx;uniform vec3 uFy;uniform vec3 uFz;uniform vec4 uD;uniform vec4 uP;uniform vec4 uR;uniform vec4 uH;uniform vec3 uUp;
vec4 at(vec2 o){vec4 s=texture2D(uT,vP+o*uPx);float d=(s.b*65280.0+s.a*255.0)/65535.0;vec2 q=s.rg*2.0-1.0;return vec4(q,sqrt(max(0.0,1.0-dot(q,q))),d);}
float cover(vec2 o){vec4 s=texture2D(uT,vP+o*uPx);return s.b>0.996?0.0:1.0;}
void main(){vec2 p=vP*2.0-1.0;vec3 r=uFz+uFx*p.x+uFy*p.y,c=vec3(0.0);float a=0.0;vec3 blue=vec3(0.22,0.62,1.0),pale=vec3(0.72,0.93,1.0);
 vec4 g=at(vec2(0.0));float ship=g.w>0.995?0.0:1.0;
 /* the projector: a low oval table, its rim, the rings on it and the lamp in the middle */
 vec2 o=(uE.xz-uP.xz)/uR.xy,d=r.xz/uR.xy,O=(uE.xz-uP.xz)/uR.x,D0=r.xz/uR.x;/* the table is round, the light as long and as wide as the ship */float tp=(uP.y-uE.y)/r.y;
 if(tp>0.0&&r.y<0.0){vec2 q=(O+D0*tp)/uR.z;float m=length(q),w=fwid(m,tp);
  if(m<1.0){float ring=0.0;ring+=line(m-0.96,w)+0.7*line(m-0.80,w)+0.5*line(m-0.52,w);float an=atan(q.y,q.x)*7.6394373;ring+=0.6*step(0.80,m)*step(m,0.90)*step(fract(an+0.04),0.08);
   float lamp=exp(-m*m*26.0);c+=vec3(0.020,0.032,0.050)*(1.4-m)+blue*(0.10*exp(-m*m*3.0)+0.55*ring)*uH.z+pale*lamp*1.3*uH.z;a=0.94;}}
 if(a==0.0){float A=dot(D0,D0),B=dot(O,D0),D=B*B-A*(dot(O,O)-uR.z*uR.z);if(D>0.0){float t=(-B-sqrt(D))/A,y=uE.y+r.y*t;if(t>0.0&&y<uP.y&&y>uP.y-uP.w){float h=(uP.y-y)/uP.w;c+=vec3(0.026,0.040,0.060)*(1.0-0.6*h)+blue*(0.75*exp(-h*22.0)+0.30*exp(-abs(h-0.62)*40.0))*uH.z;a=0.94;}}}
 /* the light: it opens from the lamp to the ship's width and goes on up through the ship; ten looks along the ray */
 {float A=dot(d,d),B=dot(o,d),D=B*B-A*(dot(o,o)-1.05),ry=abs(r.y)<1e-4?1e-4:r.y,ya=(uP.y-uE.y)/ry,yb=(uH.x-uE.y)/ry;if(D>0.0){float q=sqrt(D),t0=max(max((-B-q)/A,min(ya,yb)),0.0),t1=min((-B+q)/A,max(ya,yb));
  if(t1>t0){float n=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))),st=(t1-t0)*0.1,sum=0.0;for(int i=0;i<10;i++){float t=t0+(float(i)+n)*st;vec2 k=o+d*t;float y=uE.y+r.y*t,h=clamp((y-uP.y)/(uH.x-uP.y),0.0,1.0),w=mix(uR.w,1.0,clamp((y-uP.y)/(uR.x*0.34),0.0,1.0)),m=length(k)/w;
    if(m<1.0){float an=atan(k.y,k.x),ray=0.72+0.28*sin(an*19.0+uD.w*0.23)*sin(an*7.0-uD.w*0.17);sum+=(1.0-smoothstep(0.55,1.0,m))*ray*(0.10+pow(1.0-h,1.6))/(w*w+0.05);}}
   c+=mix(blue,pale,0.25)*min(0.70,sum*st*sqrt(A)*0.30)*uH.z;}}}
 if(ship>0.5){float z=uD.x+g.w*uD.y;vec3 P=uE+r*z;vec4 l=at(vec2(-1.0,0.0)),R=at(vec2(1.0,0.0)),u=at(vec2(0.0,1.0)),v=at(vec2(0.0,-1.0));
  float rim=step(0.995,max(max(l.w,R.w),max(u.w,v.w))),bend=max(1.0-dot(l.xyz,R.xyz),1.0-dot(u.xyz,v.xyz)),fold=max(abs(l.w+R.w-2.0*g.w),abs(u.w+v.w-2.0*g.w))*uD.y/uD.z;
  float edge=max(rim,max(0.62*smoothstep(0.05,0.42,bend),0.80*smoothstep(7.0,26.0,fold))),up=dot(g.xyz,uUp),glance=pow(1.0-g.z,2.0),low=1.0-clamp((P.y-uH.y)/(uH.x-uH.y),0.0,1.0);
  float scan=0.80+0.20*sin(P.y/uD.z*1.35-uD.w*2.2),band=exp(-pow((P.y-uH.w)/((uH.x-uH.y)*0.05),2.0));
  float face=0.10+0.14*glance+0.16*max(0.0,-up)+0.06*max(0.0,up)+0.09*low;
  c=c*0.72+(blue*face*(0.55+0.45*scan)*1.5+mix(blue,pale,0.35+0.65*edge)*edge*0.92*(0.84+0.16*scan)+blue*band*(0.10+0.35*edge))*uH.z;a=max(a,0.42);}
 else{float k=0.0;for(int i=0;i<8;i++){float q=float(i)*0.7853982;vec2 e=vec2(cos(q),sin(q));k+=cover(e*2.4)*0.6+cover(e*6.0)*0.4;}c+=mix(blue,pale,0.2)*k*0.075*uH.z;}
 gl_FragColor=vec4(min(c,vec3(1.0)),a);}`.replace('void main(){vec2 p', `float line(float x,float w){return 1.0-smoothstep(0.0,1.0,abs(x)/w);}
float fwid(float m,float t){return max(0.007,uD.z*1.6*t/max(uD.x+uD.y*0.5,1.0)/(uR.x*uR.z)*(1.0+m));}
void main(){vec2 p`);
Renderer.prototype.holoTargets = function () {
  const gl = this.gl, k = Math.min(1, Math.sqrt(HOLO_PIXELS / Math.max(1, this.canvas.width * this.canvas.height))), w = Math.max(1, Math.round(this.canvas.width * k)), h = Math.max(1, Math.round(this.canvas.height * k)), S = this.holo;
  if (S?.w === w && S.h === h) return S.ok ? S : null; this.holoDrop(); const t = gl.createTexture(); this.ownedTextures.add(t); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  for (const [q, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, q, v);
  const rb = gl.createRenderbuffer(), fb = gl.createFramebuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null); this.holo = {t, rb, fb, w, h, ok}; return ok ? this.holo : null;
};
Renderer.prototype.holoDrop = function () { const S = this.holo, gl = this.gl; if (!S) return; gl.deleteFramebuffer(S.fb); gl.deleteRenderbuffer(S.rb); gl.deleteTexture(S.t); this.ownedTextures.delete(S.t); this.holo = null; };
// The box of the ship as drawn, and the projector under it: the camera is set by these too.
Renderer.prototype.holoBox = function () {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], off = this.off || [0, 0, 0]; for (const n of HOLO_MESHES) { const mm = this.meshes[n]; if (mm?.count && mm.bb) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], mm.bb[k] + off[k]); b[k + 3] = Math.max(b[k + 3], mm.bb[k + 3] + off[k]); } }
  if (!b.every(Number.isFinite)) return null; const L = b[3] - b[0], H = b[4] - b[1], W = b[5] - b[2], big = Math.max(L, W, H), A = Math.max(L * .54, big * .2), B = Math.max(W * .6, A * .34);
  return {b, big, x: (b[0] + b[3]) / 2, z: (b[2] + b[5]) / 2, y: b[1] - big * .17, A, B, table: .66, lamp: .09, rim: big * .03};
};
// Whether the ship stands on the canvas as a hologram; false: this device has no room or no program for it, and the ship is drawn as always.
Renderer.prototype.drawHolo = function (m, opt) {
  const gl = this.gl; if (this.pholo === undefined) { try { this.pholo = [compile(gl, VS_HOLO, FS_HOLO), compile(gl, VS_POST, FS_HOLOGRAM)]; } catch (e) { console.warn('hologram off', e); this.pholo = null; } }
  const X = this.holoBox(), S = this.pholo && X && !this.cam.ortho ? this.holoTargets() : null; if (!S) return false; const [p, q] = this.pholo, b = X.b, V = m.V, e = m.eye;
  let lo = Infinity, hi = -Infinity; for (let k = 0; k < 8; k++) { const z = -(V[2] * b[k & 1 ? 3 : 0] + V[6] * b[k & 2 ? 4 : 1] + V[10] * b[k & 4 ? 5 : 2] + V[14]); lo = Math.min(lo, z); hi = Math.max(hi, z); } const pad = (hi - lo) * .02 + 1; hi += pad; lo = Math.max(hi * .002, lo - pad); if (!(hi > lo)) return false;
  const P = Float32Array.from(m.P); P[10] = (hi + lo) / (lo - hi); P[14] = 2 * hi * lo / (lo - hi); const VP = M4.mul(P, V);
  gl.bindFramebuffer(gl.FRAMEBUFFER, S.fb); gl.viewport(0, 0, S.w, S.h); gl.colorMask(true, true, true, true); gl.depthMask(true); gl.clearColor(1, 1, 1, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
  gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, VP); gl.uniformMatrix4fv(p.u.uV, false, V); gl.uniform3fv(p.u.uOff, this.off); gl.uniform3fv(p.u.uCenter, this.modelCenter || [0, 0, 0]); gl.uniformMatrix3fv(p.u.uRot, false, this.modelRot || yawMatrix(this.modelYaw || 0)); gl.uniform2f(p.u.uD, lo, hi - lo);
  gl.enableVertexAttribArray(p.a.aPos); gl.enableVertexAttribArray(p.a.aNor);
  for (const n of HOLO_MESHES) { const mm = this.meshes[n]; if (!mm?.count) continue; gl.bindBuffer(gl.ARRAY_BUFFER, mm.pos); gl.vertexAttribPointer(p.a.aPos, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, mm.nor); gl.vertexAttribPointer(p.a.aNor, 3, gl.BYTE, true, 0, 0); if (mm.flat) gl.drawArrays(gl.TRIANGLES, 0, mm.count); else { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mm.idx); gl.drawElements(gl.TRIANGLES, mm.count, mm.type, 0); } }
  gl.disableVertexAttribArray(p.a.aPos); gl.disableVertexAttribArray(p.a.aNor); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(.02, .03, .045, 1);
  const t = opt.holo.still ? 0 : (opt.holo.t || 0) % 600, tan = Math.tan(this.cam.fov / 2), asp = this.canvas.width / this.canvas.height, ax = (i, k) => [V[i] * k, V[i + 4] * k, V[i + 8] * k], mid = (lo + hi) / 2, line = Math.max(1, this.canvas.height / Math.max(1, this.canvas.clientHeight || this.canvas.height)) * .75;
  const k = opt.holo.still ? 1 : 1 - .025 * (1 + Math.sin(t * 11.3) * Math.sin(t * 7.1)) - (Math.sin(t * .83) * Math.sin(t * 1.37) > .93 ? .10 * Math.abs(Math.sin(t * 47)) : 0);
  gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(q.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S.t); gl.uniform1i(q.u.uT, 0); gl.uniform2f(q.u.uPx, line / this.canvas.width, line / this.canvas.height);
  gl.uniform3fv(q.u.uE, e); gl.uniform3fv(q.u.uFx, ax(0, tan * asp)); gl.uniform3fv(q.u.uFy, ax(1, tan)); { const s = this.cam.shift || [0, 0], X0 = ax(0, tan * asp), Y0 = ax(1, tan); gl.uniform3fv(q.u.uFz, ax(2, -1).map((v, i) => v - X0[i] * s[0] - Y0[i] * s[1])); } gl.uniform4f(q.u.uD, lo, hi - lo, 2 * tan * mid / this.canvas.height * line, t); gl.uniform3f(q.u.uUp, V[4], V[5], V[6]);
  gl.uniform4f(q.u.uP, X.x, X.y, X.z, X.rim); gl.uniform4f(q.u.uR, X.A, X.B, X.table, X.lamp); const H = b[4] - b[1]; gl.uniform4f(q.u.uH, b[4], b[1], k, opt.holo.still ? -1e9 : b[1] - H * .3 + H * 1.8 * (t / 5.5 % 1));
  gl.bindBuffer(gl.ARRAY_BUFFER, this.bgBuf); gl.enableVertexAttribArray(q.a.aP); gl.vertexAttribPointer(q.a.aP, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disableVertexAttribArray(q.a.aP); gl.bindTexture(gl.TEXTURE_2D, null); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); return true;
};
// The shadow map: one RGBA texture (depth packed into its bytes) with a depth buffer, laid out as one
// map for the design screen or four tiles for the fleet views. Off where the GPU lacks high precision.
Renderer.prototype.shadowInit = function () {
 if (this.sh !== undefined) return this.sh; this.sh = null; const gl = this.gl;
 try {
  const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT); if (!hp || hp.precision < 20) return null;
  const size = Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)); if (size < 1024) return null;
  const t = gl.createTexture(); this.ownedTextures.add(t); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
  const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, size, size); gl.bindRenderbuffer(gl.RENDERBUFFER, null);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, this._post?.fb || null);
  if (!ok) { gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(rb); return null; }
  this.sh = {t, rb, fb, size, prog: compile(gl, VS_SHADOW, FS_SHADOW), tiles: [], layout: null, frame: 0};
 } catch (e) { console.warn('shadows off', e); this.sh = null; }
 return this.sh;
};
Renderer.prototype.shadowLayout = function (kind) {
 const S = this.sh; if (S.layout === kind) return; S.layout = kind; S.tiles = []; const add = (x, y, s, big) => S.tiles.push({x, y, s, big, key: null, L: null, sig: null, used: -1, M: null});
 if (kind === 'one') { add(0, 0, S.size, true); return; }
 // v27 The fleet views: two half-size tiles for the ships largest on screen, and eight quarter-size tiles for ships farther off
 // (2026-11-18: distant ships had no cast shadow at all, so a ship's look changed as it came near).
 const h = S.size / 2, q = S.size / 4; add(0, 0, h, true); add(h, 0, h, true); for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) add(i * q, h + j * q, q, false);
};
// Draws one tile: the casters' depth from the light L (in the ship's frame, toward the light), fitted
// to the box b. The map's long side follows the ship's length (x) where the light allows.
// links (linkSet): what a joint moves is cast where it stands; tile.linkM keeps the matrices of this moment, so a map one frame old lays no stripes on the limb itself. foils (foilShade): the same for wings on their hinges, and tile.foilM.
Renderer.prototype.shadowRender = function (tile, meshes, names, L, b, hidden, links, foils) {
 const gl = this.gl, S = this.sh, p = S.prog, w = C.norm(L), X = Math.abs(w[0]) < .97 ? [1, 0, 0] : [0, 0, 1], u = C.norm(C.sub(X, C.mul(w, C.dot(X, w)))), v = C.cross(w, u);
 const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
 for (let k = 0; k < 8; k++) { const q = [k & 1 ? b[3] : b[0], k & 2 ? b[4] : b[1], k & 4 ? b[5] : b[2]], r = [C.dot(q, u), C.dot(q, v), C.dot(q, w)]; for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], r[i]); hi[i] = Math.max(hi[i], r[i]); } }
 for (let i = 0; i < 3; i++) { const pad = (hi[i] - lo[i]) * .01 + 1; lo[i] -= pad; hi[i] += pad; }
 const hu = (hi[0] - lo[0]) / 2, hv = (hi[1] - lo[1]) / 2, cu = (hi[0] + lo[0]) / 2, cv = (hi[1] + lo[1]) / 2, zr = hi[2] - lo[2];
 // Column-major: clip x, y across the light; z 0 at the side nearest the light.
 const M = new Float32Array([u[0] / hu, v[0] / hv, -2 * w[0] / zr, 0, u[1] / hu, v[1] / hv, -2 * w[1] / zr, 0, u[2] / hu, v[2] / hv, -2 * w[2] / zr, 0, -cu / hu, -cv / hv, (hi[2] + lo[2]) / zr, 1]);
 const g = 2, vs = tile.s - 2 * g;
 gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);
 gl.bindFramebuffer(gl.FRAMEBUFFER, S.fb); gl.viewport(tile.x, tile.y, tile.s, tile.s); gl.enable(gl.SCISSOR_TEST); gl.scissor(tile.x, tile.y, tile.s, tile.s);
 gl.colorMask(true, true, true, true); gl.depthMask(true); gl.clearColor(1, 1, 1, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
 gl.viewport(tile.x + g, tile.y + g, vs, vs); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.disable(gl.CULL_FACE); gl.disable(gl.POLYGON_OFFSET_FILL);
 gl.useProgram(p.p); const loc = p.a.aPos; gl.enableVertexAttribArray(loc); tile.linkM = links ? [] : null; tile.foilM = foils ? {} : null;
 for (const l of [null, ...(links?.list || []), ...(foils?.list || [])]) { const skip = l ? l.rest : links?.moving, LM = l ? M4.mul(M, l.model) : M; if (l) { if (l.own) tile.foilM[l.id] = LM; else tile.linkM[l.i] = LM; } gl.uniformMatrix4fv(p.u.uSM, false, LM);
 for (const n of names) { const mm = meshes[n]; if (!mm || !mm.count || (l ? !(l.own ? l.own.has(n) : l.rest[n]) : foils?.own.has(n))) continue;
  gl.bindBuffer(gl.ARRAY_BUFFER, mm.pos); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mm.idx);
  const span = (st0, c) => { if (c <= 0) return; if (mm.flat) gl.drawArrays(gl.TRIANGLES, st0, c); else gl.drawElements(gl.TRIANGLES, c, mm.type, st0 * (mm.type === gl.UNSIGNED_INT ? 4 : 2)); };
  const hid = spanJoin(hidden?.[n], skip?.[n]); if (hid && hid.length) { let cur = 0; for (const [s0, k] of hid) { span(cur, s0 - cur); cur = Math.max(cur, s0 + k); } span(cur, mm.count - cur); } else span(0, mm.count); } }
 gl.disableVertexAttribArray(loc); gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, this._post?.fb || null);
 gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(0.02, 0.03, 0.045, 1); gl.depthFunc(gl.LEQUAL);
 const tw = Math.max(hu, hv) * 2 / vs; tile.M = M; tile.uv = [(tile.x + g) / S.size, (tile.y + g) / S.size, vs / S.size, vs / S.size]; tile.bias = .75 * tw / zr; tile.noff = 1.25 * tw; tile.L = w;
};
// The design screen: the whole map for the ship on the stocks, redrawn only when a caster, the parts
// hidden for an edit or the light changes (a live resize keeps the last map until it is let go).
Renderer.prototype.shadowDesign = function (opt) {
 const S = this.shadowInit(); if (!S) return null; this.shadowLayout('one'); const t = S.tiles[0];
 const names = SHADOW_CASTERS.filter(n => this.meshes[n]?.count && this.meshes[n].bb); if (!names.length) return null;
 const R = this.modelRot || yawMatrix(this.modelYaw || 0), W = this.look.L1, L = [R[0] * W[0] + R[1] * W[1] + R[2] * W[2], R[3] * W[0] + R[4] * W[1] + R[5] * W[2], R[6] * W[0] + R[7] * W[1] + R[8] * W[2]];
 const sig = names.map(n => n + ':' + this.meshes[n].ver).join(',') + '|' + JSON.stringify(opt.hidden || null) + '|' + L.map(x => x.toFixed(5)).join();
 if (t.sig !== sig && !(opt.meshScale && Object.keys(opt.meshScale).length && t.M)) {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (const n of names) { const q = this.meshes[n].bb; for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], q[k]); b[k + 3] = Math.max(b[k + 3], q[k + 3]); } }
  this.shadowRender(t, this.meshes, names, L, b, opt.hidden); t.sig = sig; t.key = 'design';
 }
 return t.M ? t : null;
};
// The fleet and space views: every ship ten pixels long or more gets a tile while tiles last (ten tiles). A map belongs to a
// design lit from one side in its own frame, so ships of one design on one heading share it; a turning
// ship's map is redrawn when its light has moved by about half a degree (two maps a frame at most).
// A unit with joints or mounts turned (c.K) has a map of its own, redrawn when its placements are another object: while it stands it passes the same one.
Renderer.prototype.shadowFleet = function (list) {
 const S = this.shadowInit(); if (!S) return null; this.shadowLayout('fleet'); S.frame++; const out = new Map(), W = this.look.L1, late = []; let budget = 2;
 const cast = (t, c, L, pose) => { const a = c.a; if (!a._casters) a._casters = Object.keys(a.meshes).filter(n => !SHADOW_SKIP.test(n)); this.shadowRender(t, a.meshes, a._casters, L, c.K ? linkBounds(a, c.K) : c.F ? c.F.box : a.bounds, null, c.K, c.F); t.pose = pose; t.drawn = S.frame; };
 // A battle already drawn at the lowest resolution keeps a map for the largest ship only.
 // Ships of one design on one heading share a map, so the list is not cut short: a ship goes without only when no tile is left.
 // The count no longer drops with the drawing resolution: maps are redrawn two a frame at most whatever their number, and a
 // limit tied to the resolution made shadows come and go as the resolution moved (browser check 2026-11-18).
 for (const c of list.sort((a, b) => b.px - a.px).slice(0, 64)) {
  const R = c.u.rot || yawMatrix(c.u.yaw || 0), L = [R[0] * W[0] + R[1] * W[1] + R[2] * W[2], R[3] * W[0] + R[4] * W[1] + R[5] * W[2], R[6] * W[0] + R[7] * W[1] + R[8] * W[2]];
  const key = c.K ? c.u.key + '|' + (c.u.id ?? 'links') : c.F ? c.u.key + '|wings' + (c.F.folded ? '' : c.u.id)/* all that stand folded share one */ : c.u.key, pose = c.K?.at || c.F?.at || null;
  let best = null, bd = -2; for (const t of S.tiles) if (t.key === key && t.M) { const d = C.dot(t.L, L); if (d > bd) { bd = d; best = t; } }
  // A ship grown large on screen moves from a quarter-size tile to a half-size one when one is free.
  const grow = best && !best.big && c.px >= 140 && budget > 0 && S.tiles.some(x => x.big && x.used !== S.frame && x.key !== key);
  if (best && bd > .99996 && !grow) { best.used = S.frame; out.set(c.u, best); if ((best.pose || null) !== pose && !(c.K && linksStill(c.K, best))) late.push([best, c, L, pose]); continue; }
  // The half-size tiles go to ships large on screen; a small ship takes a quarter-size tile, or a half-size one left free.
  if (budget > 0) { const free = S.tiles.filter(x => x.used !== S.frame).sort((a, b) => a.used - b.used), t = best && best.used !== S.frame && !grow ? best : c.px >= 140 ? free.find(x => x.big) || free[0] : free.find(x => !x.big) || free[0];
   if (t) { cast(t, c, L, pose); t.key = key; t.used = S.frame; budget--; out.set(c.u, t); continue; } }
  if (best && bd > .9986) { best.used = S.frame; out.set(c.u, best); }
 }
 late.sort((a, b) => a[0].drawn - b[0].drawn).slice(0, Math.max(1, budget)).forEach(q => cast(...q));
 return out;
};
// Whether no link stands more than one of the map's texels away from where the map shows it.
function linksStill(K, tile) { const lim = tile.noff / 1.25; return K.list.every(l => { const o = tile.pose?.[l.i], b = l.box; if (!b || !o) return !b; for (let k = 0; k < 8; k++) { const q = [b[k & 1 ? 3 : 0], b[k & 2 ? 4 : 1], b[k & 4 ? 5 : 2]]; if (C.len(C.sub(C.add(mat3Point(l.R, q), l.t), C.add(mat3Point(o.R, q), o.t))) > lim) return false; } return true; }); }

// ---------- line helpers ----------
// Electrical feeds remain physical circuits, like the other equipment's power
// links. Only the separate machinery-to-nozzle drive housings are displayed.
function isHiddenEngineFeed(p){return !!(p?.k==='machinery'&&p.transmission&&!p.drivetrain);}
// 2026-11-30 (user「船体の描画負荷がひどいので共有辺を1本にまとめ、隣の面との傾きの差が1°未満の線を省いて」): an outline drawn from faces keeps each
// shared edge once and leaves out an edge whose two faces bend by less than FEATURE_EDGE_DEG; open edges (one face) and edges of three or more faces
// stay. Faces are polygons of points (a triangle is three). Ends are matched to FEATURE_EDGE_QUANT metres. Results for a triangle array are cached.
const FEATURE_EDGE_DEG=1,FEATURE_EDGE_QUANT=1e-3,FEATURE_EDGE_CACHE=new WeakMap();
function featureEdges(faces,deg=FEATURE_EDGE_DEG){
  const cosMin=Math.cos(deg*Math.PI/180),q=FEATURE_EDGE_QUANT,key=p=>Math.round(p[0]/q)+','+Math.round(p[1]/q)+','+Math.round(p[2]/q),edges=new Map();
  for(const f of faces){if(!f||f.length<3)continue;let nx=0,ny=0,nz=0;for(let i=0;i<f.length;i++){const a=f[i],b=f[(i+1)%f.length];nx+=(a[1]-b[1])*(a[2]+b[2]);ny+=(a[2]-b[2])*(a[0]+b[0]);nz+=(a[0]-b[0])*(a[1]+b[1]);}const L=Math.hypot(nx,ny,nz);if(!(L>0))continue;const n=[nx/L,ny/L,nz/L];
    for(let i=0;i<f.length;i++){const a=f[i],b=f[(i+1)%f.length],ka=key(a),kb=key(b);if(ka===kb)continue;const k=ka<kb?ka+'|'+kb:kb+'|'+ka;let e=edges.get(k);if(!e)edges.set(k,e={a,b,n:[]});e.n.push(n);}}
  const out=[];for(const e of edges.values()){if(e.n.length!==2){out.push([e.a,e.b]);continue;}const [m,o]=e.n;if(m[0]*o[0]+m[1]*o[1]+m[2]*o[2]<cosMin)out.push([e.a,e.b]);}
  return out;
}
function triangleFeatureEdges(T){if(T&&typeof T==='object'){const hit=FEATURE_EDGE_CACHE.get(T);if(hit)return hit;}const faces=[];for(let i=0;i+8<T.length;i+=9)faces.push([[T[i],T[i+1],T[i+2]],[T[i+3],T[i+4],T[i+5]],[T[i+6],T[i+7],T[i+8]]]);const e=featureEdges(faces);if(T&&typeof T==='object')FEATURE_EDGE_CACHE.set(T,e);return e;}
function lineSet() {
  const pos = [], col = [];
  return {
    seg(a, b, c) { pos.push(a[0], a[1], a[2], b[0], b[1], b[2]); col.push(c[0], c[1], c[2], c[3], c[0], c[1], c[2], c[3]); },
    box(b, c) {
      const P = [[b[0], b[1], b[2]], [b[3], b[1], b[2]], [b[3], b[4], b[2]], [b[0], b[4], b[2]], [b[0], b[1], b[5]], [b[3], b[1], b[5]], [b[3], b[4], b[5]], [b[0], b[4], b[5]]];
      for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) this.seg(P[i], P[j], c);
    },
    poly(P, E, c) { for (const [i, j] of E) this.seg(P[i], P[j], c); },
    circle(cen, u, v, r, c, n) {
      n = n || 48; let prev = null;
      for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2, p = [cen[0] + (u[0] * Math.cos(a) + v[0] * Math.sin(a)) * r, cen[1] + (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * r, cen[2] + (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * r]; if (prev) this.seg(prev, p, c); prev = p; }
    },
    part(pt, c, ship) {
      if(!C.PARTS[pt.k]&&C.FITS[pt.k]){this.fit(pt,c);return;}
      if(isHiddenEngineFeed(pt))return;
      const support=pt.k==='engine'&&C.engineMountSupportGeometry?.(ship,pt);if(support?.triangles?.length||support?.tris?.length)this.triangles(support.triangles||support.tris,c);
      const weaponBody=C.superweaponShape?.(pt);if(weaponBody){this.part(weaponBody,c);return;}
      if(pt._placementGeometry){this.triangles(C.structTriangles(pt),c);return;}
      if(pt._packing?.tris){this.triangles(pt._packing.tris,c);return;}
      if(pt._packing){for(const b of pt._packing.boxes||[])this.box(b,c);return;}
      if(pt._clip?.tris){this.triangles(pt._clip.tris,c);return;}
      if(pt.k==='sensor'&&pt.skinSize&&C.sensorShape?.(pt).form==='reference'){this.triangles(C.structTriangles(C.sensorShape(pt)),c);return;}/* 2026-12-04 (user「パーツの当たり判定は楕円形ではなく実際のパーツ形状に沿って」): the outline of a model sensor is its model's edges, as its hit shape is, not three rings of its largest size */
      if(pt.k==='sensor'&&pt.skinSize&&C.seatedOnBody(pt)){const a=pt.skinSize,scale=pt.d/Math.max(...a),shape=C.sensorShape?C.sensorShape(pt)/* 2026-12-04 the model's own triangles */:{k:'struct',form:'ellipsoid',c:pt.c,s:[a[0]*scale,a[2]*scale,a[1]*scale],yaw:pt.yaw||0,pitch:pt.pitch||0,roll:pt.roll||0,surfaceNormal:pt.surfaceNormal};this.triangles(C.structTriangles(shape),c);return;}
      const sh = C.PARTS[pt.k].shape;
      if(pt.k==='machinery'){for(const s of pt.segments||[pt.seg]){for(const [end,r] of [[s.a,s.r0],[s.b,s.r1]])this.circle(end,s.v,s.w,r,c,32);for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){const r=C.add(C.mul(s.v,Math.cos(a)),C.mul(s.w,Math.sin(a)));this.seg(C.add(s.a,C.mul(r,s.r0)),C.add(s.b,C.mul(r,s.r1)),c);}}return;}
      if (C.capsulePart(pt)) { /* 2026-12-05 the capsule: a ring at each end of the straight part, four lines along it, and the rounded ends */ const m = C.capsuleAxis(pt), f = C.frameAxis(m.u), r = m.r * 1.02; for (const e of [m.a, m.b]) { this.circle(e, f.v, f.w, r, c, 32); this.circle(e, f.u, f.v, r, c, 32); this.circle(e, f.u, f.w, r, c, 32); } for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) { const q = C.add(C.mul(f.v, Math.cos(a) * r), C.mul(f.w, Math.sin(a) * r)); this.seg(C.add(m.a, q), C.add(m.b, q), c); } return; }
      if (sh === 'sphere') { const r = pt.d / 2 * 1.02; this.circle(pt.c, [1, 0, 0], [0, 1, 0], r, c); this.circle(pt.c, [1, 0, 0], [0, 0, 1], r, c); this.circle(pt.c, [0, 1, 0], [0, 0, 1], r, c); return; }
      const skin=pt.k==='engine'&&C.engineSkinMesh(pt);
      if(skin){const f=C.frameAxis(skin.u),e0=C.add(pt.c,C.mul(skin.u,skin.t0)),e1=C.add(pt.c,C.mul(skin.u,skin.t1)),r=skin.rad*1.02;for(const e of [e0,e1])this.circle(e,f.v,f.w,r,c,32);for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){const q=C.add(C.mul(f.v,Math.cos(a)*r),C.mul(f.w,Math.sin(a)*r));this.seg(C.add(e0,q),C.add(e1,q),c);}return;}
      if(sh==='cyl'||sh==='engine'){const m=C.partDims(pt),f=C.frameAxis(pt.dir||[1,0,0]);for(const sg of [-1,1])this.circle(C.add(pt.c,C.mul(f.u,sg*m.l/2)),f.v,f.w,m.rad,c,32);for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){const r=C.add(C.mul(f.v,Math.cos(a)*m.rad),C.mul(f.w,Math.sin(a)*m.rad));this.seg(C.add(C.sub(pt.c,C.mul(f.u,m.l/2)),r),C.add(C.add(pt.c,C.mul(f.u,m.l/2)),r),c);}return;}
      if(pt.k==='solarPanel'){const H=C.foilHandles(pt);this.poly(H.points,H.edges,c);return;}
      if(pt.form==='mesh'&&pt.mesh?.f){const scale=[pt.s[0],pt.s[2],pt.s[1]],point=i=>C.worldStruct(pt,pt.mesh.v[i].map((v,k)=>v*scale[k])),P=pt.mesh.v.map((_,i)=>point(i));for(const [a,b] of featureEdges(pt.mesh.f.map(face=>face.map(i=>P[i]))))this.seg(a,b,c);return;}
      if(C.isHullStructure?.(pt)&&(pt.bakedMesh||pt.placement?.materializedGeometry)){this.triangles(C.structTriangles(pt),c);return;}/* 2026-12-01 a hull with its own baked mesh: that mesh's feature edges */
      if(C.isHullStructure?.(pt)){const local=C.hullStructureShip(null,pt),g=C.hullGeo(local),world=q=>C.hullWorldPoint(pt,q),rows=pt.hullProfile.stations||[[0],[1]];for(const row of rows){const x=row[0]*pt.s[0],section=C.sampleSection(local,x);for(let i=0;i<section.Z.length;i++)this.seg(world([x,section.Y[i],section.Z[i]]),world([x,section.Y[(i+1)%section.Z.length],section.Z[(i+1)%section.Z.length]]),c);}for(let j=0;j<g.N;j+=Math.max(1,Math.floor(g.N/8)))for(let i=1;i<g.xs.length;i++)this.seg(world([g.xs[i-1],g.secs[i-1].Y[j],g.secs[i-1].Z[j]]),world([g.xs[i],g.secs[i].Y[j],g.secs[i].Z[j]]),c);return;}
      if(C.isShapePart(pt)||pt.room){this.triangles(C.structTriangles(pt.room?C.roomShape(pt):pt),c);return;}
      this.box(C.partAABB(pt), c);
    },
    cross(p, r, c) { this.seg([p[0] - r, p[1], p[2]], [p[0] + r, p[1], p[2]], c); this.seg([p[0], p[1] - r, p[2]], [p[0], p[1] + r, p[2]], c); this.seg([p[0], p[1], p[2] - r], [p[0], p[1], p[2] + r], c); },
    triangles(T,c) { for(const [a,b] of triangleFeatureEdges(T))this.seg(a,b,c); },
    fit(f,c,ship) { const g=placementFittingMesh(ship,f),faces=[];for(let i=0;i<g.ni;i+=3)faces.push([0,1,2].map(j=>Array.from(g.pos.subarray(g.idx[i+j]*3,g.idx[i+j]*3+3))));for(const [a,b] of featureEdges(faces))this.seg(a,b,c); },
    out() { return {pos: new Float32Array(pos), col: new Uint8Array(col)}; },
  };
}
// 1c The symmetry planes of the editor's 左右対称 / 上下対称, as a faint grid of lines (no transparent
// surface, so nothing needs sorting). opts: {mirror, vmirror, faint, hull}. The left/right plane is world
// z=0, or, for a mirrored cut on a hull off the centreline (opts.hull), that hull's own centreline plane
// (the plane Core.solidCutWorldPieces mirrors about). The top/bottom plane follows Core.vmirrorPart.
function symmetryPlaneLines(ship, bounds, opts = {}) {
  const ls = lineSet(); if (!ship || (!opts.mirror && !opts.vmirror)) return ls.out();
  const env = typeof C.designEnvelope === 'function' ? C.designEnvelope(ship) : ship.hull, L = Math.max(1, env?.L || ship.hull?.L || 100), H = Math.max(1, env?.H || ship.hull?.H || L / 5), W = Math.max(1, env?.W || ship.hull?.W || L / 5);
  const b = bounds?.length === 6 && bounds.every(Number.isFinite) ? bounds : [0, 0, -W / 2, L, H, W / 2];
  const m = Math.max(4, 0.08 * Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2])), x0 = b[0] - m, x1 = b[3] + m, y0 = b[1] - m, y1 = b[4] + m, z0 = b[2] - m, z1 = b[5] + m;
  const k = opts.faint ? 0.5 : 1, edge = a => Math.round(a * k), N = 6;
  if (opts.mirror) {
    const col = [240, 160, 58, edge(210)], grid = [240, 160, 58, edge(110)];
    let point = (u, v) => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, 0];
    const hull = opts.hull;
    if (hull && typeof C.hullWorldPoint === 'function' && hull.s) { const hm = 0.08, sx = hull.s[0], sy = hull.s[2]; point = (u, v) => C.hullWorldPoint(hull, [sx * (-hm + (1 + 2 * hm) * u), sy * (-hm + (1 + 2 * hm) * v), 0]); }
    for (let i = 0; i <= N; i++) { const t = i / N, c = i === 0 || i === N ? col : grid; ls.seg(point(t, 0), point(t, 1), c); ls.seg(point(0, t), point(1, t), c); }
  }
  if (opts.vmirror) {
    const col = [105, 195, 220, edge(210)], grid = [105, 195, 220, edge(110)], S = 24;
    let plane = () => H / 2;
    if (!ship.hull?.assembly && typeof C.vmirrorPart === 'function') plane = x => { try { const y = C.vmirrorPart({k: '_symmetryPlane', c: [x, 0, 0]}, ship).c[1] / 2; return Number.isFinite(y) ? y : H / 2; } catch (e) { return H / 2; } };
    const xs = Array.from({length: S + 1}, (_, i) => x0 + (x1 - x0) * i / S), ys = xs.map(plane);
    for (let j = 0; j <= N; j++) { const z = z0 + (z1 - z0) * j / N, c = j === 0 || j === N ? col : grid; for (let i = 0; i < S; i++) ls.seg([xs[i], ys[i], z], [xs[i + 1], ys[i + 1], z], c); }
    for (let i = 0; i <= S; i += S / N) ls.seg([xs[i], ys[i], z0], [xs[i], ys[i], z1], i === 0 || i === S ? col : grid);
  }
  return ls.out();
}
function niceStep(v) { const e = Math.pow(10, Math.floor(Math.log10(v))), m = v / e; return (m < 1.5 ? 1 : m < 3.5 ? 2.5 : m < 7.5 ? 5 : 10) * e; }
function gridLines(ship, bounds) {
  const envelope = typeof C.designEnvelope === 'function' ? C.designEnvelope(ship) : ship.hull;
  const ls = lineSet(), L = envelope.L, W = Math.max(envelope.W, Math.min(40, L * .7)), st = niceStep(L / 14), y = bounds[1] - Math.max(Math.min(8, L * .14), envelope.H * 0.18);/* 2026-12-22 #178 under 58 m the grid's width and depth below follow the length */
  const x0 = Math.floor(-L * 0.2 / st) * st, x1 = Math.ceil(L * 1.2 / st) * st, z1 = Math.ceil(W * 0.9 / st) * st;
  for (let x = x0; x <= x1 + 1e-6; x += st) { const major = Math.abs(Math.round(x / st)) % 4 === 0; ls.seg([x, y, -z1], [x, y, z1], [110, 170, 200, major ? 70 : 24]); }
  for (let z = -z1; z <= z1 + 1e-6; z += st) { const major = Math.abs(Math.round(z / st)) % 4 === 0; ls.seg([x0, y, z], [x1, y, z], [110, 170, 200, major ? 70 : 24]); }
  const bx = L * 1.08, a = st * 0.5;
  ls.seg([bx, y, 0], [bx + st * 1.6, y, 0], [140, 200, 225, 180]); ls.seg([bx + st * 1.6, y, 0], [bx + st * 1.6 - a, y, -a * 0.6], [140, 200, 225, 180]); ls.seg([bx + st * 1.6, y, 0], [bx + st * 1.6 - a, y, a * 0.6], [140, 200, 225, 180]);
  return ls.out();
}
function sectionLines(ship, clip) {
  const ls = lineSet(); if (!clip) return ls.out();
  const g = C.hullGeo(ship), L = ship.hull.L, col = [240, 170, 70, 255];
  const vis = (p) => p[0] <= clip[0] + 0.01 && p[1] <= clip[1] + 0.01 && p[2] <= clip[2] + 0.01;
  if (clip[0] < L && clip[0] > 0) {
    const s = C.sampleSection(ship, clip[0]), N = s.Z.length;
    for (let j = 0; j < N; j++) { const a = [clip[0], s.Y[j], s.Z[j]], b = [clip[0], s.Y[(j + 1) % N], s.Z[(j + 1) % N]]; if (vis(a) && vis(b)) ls.seg(a, b, col); }
  }
  for (const ax of [1, 2]) {
    const c = clip[ax]; if (c > 1e8) continue;
    let prev = null;
    for (let i = 0; i < g.xs.length; i++) {
      const s = g.secs[i], A = ax === 1 ? s.Y : s.Z, B = ax === 1 ? s.Z : s.Y, N = A.length, cr = [];
      for (let j = 0; j < N; j++) { const a = A[j] - c, b = A[(j + 1) % N] - c; if ((a < 0) !== (b < 0)) { const t = a / (a - b); cr.push(B[j] + (B[(j + 1) % N] - B[j]) * t); } }
      cr.sort((p, q) => p - q);
      if (prev && prev.length === cr.length) for (let k = 0; k < cr.length; k++) {
        const P = ax === 1 ? [g.xs[i - 1], c, prev[k]] : [g.xs[i - 1], prev[k], c], Q = ax === 1 ? [g.xs[i], c, cr[k]] : [g.xs[i], cr[k], c];
        if (vis(P) && vis(Q)) ls.seg(P, Q, col);
      }
      prev = cr;
    }
  }
  return ls.out();
}
function shipBounds(ship) {
  if (typeof C.shipBounds === 'function') return C.shipBounds(ship, {fits: surfaceRenderFits(ship)});
  const g = C.hullGeo(ship), b = [0, Infinity, Infinity, ship.hull.L, -Infinity, -Infinity];
  for (const s of g.secs) for (let j = 0; j < s.Y.length; j++) { b[1] = Math.min(b[1], s.Y[j]); b[4] = Math.max(b[4], s.Y[j]); b[2] = Math.min(b[2], s.Z[j]); b[5] = Math.max(b[5], s.Z[j]); }
  const rb=C.referenceHullGeometry(ship)?.bounds;if(rb)for(let k=0;k<3;k++){b[k]=Math.min(b[k],rb[k]);b[k+3]=Math.max(b[k+3],rb[k+3]);}
  // Frame the displayed bells; Core's saved-skin bounds also serve physical statistics.
  for (const pt of ship.parts) { const bounds=[(pt.k==='engine'&&C.engineSkinMesh(pt)?.b)||C.refPartBounds(pt)||C.partAABB(pt)],support=pt.k==='engine'&&C.engineMountSupportGeometry?.(ship,pt);if(support?.bounds)bounds.push(support.bounds);for(const a of bounds)for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], a[k]); b[k + 3] = Math.max(b[k + 3], a[k + 3]); } }
  for(const pt of C.enginePaths(ship)){if(isHiddenEngineFeed(pt))continue;const a=C.partAABB(pt);for(let k=0;k<3;k++){b[k]=Math.min(b[k],a[k]);b[k+3]=Math.max(b[k+3],a[k+3]);}}
  for (const f of surfaceRenderFits(ship)) { const a = C.fitAABB(f); for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], a[k]); b[k + 3] = Math.max(b[k + 3], a[k + 3]); } }
  if(ship.surfaces?.patches?.length&&typeof C.surfacePatches==='function')for(const p of C.surfacePatches(ship)){const t=p.config?.armor?.thickness||0;if(!p.exposed||!(t>0)||!ship.surfaces.patches.some(q=>q.id===p.id))continue;const T=surfaceTriangles(p);for(let i=0;i<T.length;i+=3)for(let a=0;a<3;a++){const v=T[i+a]+p.normal[a]*t;b[a]=Math.min(b[a],v);b[a+3]=Math.max(b[a+3],v);}}
  if (!isFinite(b[1])) { b[1] = 0; b[4] = ship.hull.H; b[2] = -ship.hull.W / 2; b[5] = ship.hull.W / 2; }
  return b;
}
function triangleMesh(g,T,col,scale=48,alpha=255){
  // Allocation-free flat-shaded triangles (same output as the per-vertex path).
  const nt=Math.floor(T.length/9);if(!nt)return;g.room(nt*3,nt*3);
  for(let i=0;i<nt*9;i+=9){
    const ax=T[i],ay=T[i+1],az=T[i+2],bx=T[i+3],by=T[i+4],bz=T[i+5],cx=T[i+6],cy=T[i+7],cz=T[i+8];
    const ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az;let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.hypot(nx,ny,nz)||1;if(Math.abs(l-1)>=1e-12){nx/=l;ny/=l;nz/=l;}
    const k=g.n;g.v(ax,ay,az,nx,ny,nz,ax/scale,(ay+az)/scale,col,alpha);g.v(bx,by,bz,nx,ny,nz,bx/scale,(by+bz)/scale,col,alpha);g.v(cx,cy,cz,nx,ny,nz,cx/scale,(cy+cz)/scale,col,alpha);g.tri(k,k+1,k+2);
  }
}
// A flat ring (inner radius ri, outer ro) at o, facing along n.
function ringCap(g,o,n,ri,ro,col,segments){
  const f=C.frameAxis(n),N=segments||24,base=g.n;g.room((N+1)*2,N*6);
  for(let i=0;i<=N;i++){const t=i/N*Math.PI*2,c=Math.cos(t),s=Math.sin(t),at=r=>C.add(o,C.add(C.mul(f.v,c*r),C.mul(f.w,s*r)));g.v(...at(ri),...f.u,i/N*4,0,col,255);g.v(...at(ro),...f.u,i/N*4,(ro-ri)/64,col,255);}
  for(let i=0;i<N;i++){const a=base+i*2,b=a+1,c=a+2,d=a+3;g.tri(a,b,d);g.tri(a,d,c);g.tri(a,d,b);g.tri(a,c,d);}
}
function axisFrustum(g,a,b,r0,r1,col,caps=true,inward=false,segments){
  const delta=C.sub(b,a),l=C.len(delta);if(!(l>1e-9)||!(r0>0||r1>0))return;
  const f=C.frameAxis(delta),N=segments||radialSegments(Math.max(r0,r1)),circle=roundCircle(N),base=g.n,p=(o,r,i)=>C.add(o,C.add(C.mul(f.v,circle[i][0]*r),C.mul(f.w,circle[i][1]*r)));
  g.room((N+1)*2+(caps?(N+2)*2:0),N*(caps?12:6));
  // Shared side rings use the analytical frustum normal. Smooth lighting keeps
  // the reduced silhouette round; cap vertices stay separate for a hard rim.
  for(let i=0;i<=N;i++){
    const n=C.mul(C.norm(C.add(C.add(C.mul(f.v,circle[i][0]),C.mul(f.w,circle[i][1])),C.mul(f.u,(r0-r1)/l))),inward?-1:1);
    g.v(...p(a,r0,i),...n,i/N*4,0,col,255);g.v(...p(b,r1,i),...n,i/N*4,l/64,col,255);
  }
  const tri=(a,b,c)=>inward?g.tri(c,b,a):g.tri(a,b,c);
  for(let i=0;i<N;i++){const a=base+i*2,b=a+1,c=a+2,d=a+3;if(r0>0)tri(a,c,d);if(r1>0)tri(a,d,b);}
  if(caps)for(const [o,r,sg]of [[a,r0,-1],[b,r1,1]]){
    if(!(r>0)||Array.isArray(caps)&&!caps[sg<0?0:1])continue;
    const cap=g.n,n=C.mul(f.u,sg);g.v(...o,...n,.5,.5,col,255);
    for(let i=0;i<=N;i++)g.v(...p(o,r,i),...n,.5,.5,col,255);
    for(let i=0;i<N;i++)if(sg<0)g.tri(cap,cap+i+2,cap+i+1);else g.tri(cap,cap+i+1,cap+i+2);
  }
}
const CANOPY_GLASS=[46,62,74],ASTRO_DOME=[120,150,196];
function v3MeshParts(ship,opt){
  C.syncCompartments(ship);
  // 2026-11-12 Meshing reads the hull through each hull structure's local ship (rooms with hull-owned
  // hatches test inHull per triangle). Lock those hull caches for the pass, as syncCompartments does:
  // otherwise every query re-serializes the hull to find its cache (13 s per Imperator edit).
  return C.withHullCacheScope?C.withHullCacheScope(()=>v3MeshPartsSettled(ship,opt)):v3MeshPartsSettled(ship,opt);
}
function v3MeshPartsSettled(ship,opt){
  const out={struct:new Geo(2048),plate:new Geo(1024),gen:new Geo(4096),shield:new Geo(2048),hyper:new Geo(2048),interior:new Geo(2048),engine:new Geo(2048),plant:new Geo(2048),nozzle:new Geo(512),hangar:new Geo(2048),thruster:new Geo(256)/* 2026-12-08 #81: the face thrusters, drawn see-through */},glow=[];
  const ranges={},glowRanges={};
  for(const p of [...ship.parts,...C.enginePaths(ship),...C.hypermatterFeedLines(ship).parts/* 2026-12-10 #104 the feed pipes */,...C.weaponCapacitors(ship),...C.missileCells(ship),...C.commandCompartments(ship)]){
    const before=geoMarks(out),start=glow.length;meshOnePart(out,p,ship,opt,glow);markRanges(ranges,p.id,before,out);if(glow.length>start)glowRanges[p.id]=[start,glow.length-start];
  }
  /* 2026-12-07 (user「乗員は乗員区画に入るのでこの表示、計算機能はおかしいのでは」): the green points of every free cell (opt.habitation, 「空き容積を透視」) are gone: people live in the crew zones, which the see-through view draws */
  return {g:out,glow,ranges,glowRanges};
}
// One part into the group meshes (shared by the full build and the live preview).
function meshOnePart(out,p,ship,opt,glow){
    if(isHiddenEngineFeed(p))return;
    const k=p.k,d=C.PARTS[k],color=opt.info?.[p.id]?.overlap?[240,91,85]:(opt.coded?d.col:p.paint?hex(p.paint)/* 2026-11-22 equipment painted by the player */:PAINT);
    // 2026-12-08 #81 (user「透明な「スラスタ」」): a thruster panel is drawn see-through, in its own group (a build without that group leaves it out;
    // a drag preview and the placement ghost draw it with the structures).
    if(k==='thruster'){const g=out.thruster||(opt.preview||out.struct===out.plate/* one mesh for every group: the ghost */?out.struct:null);if(g)hullTriangleMesh(g,C.thrusterFaceTriangles(p,.02+.002*Math.max(p.s[0],p.s[1])),opt.info?.[p.id]?.overlap?[240,91,85]:THRUSTER_TINT,36,255);return;}
    // 2026-12-10 #105 a zone box is drawn see-through in its zone's colour, with the thrusters (it is a zone, not equipment: parts stand in it)
    if(C.zoneBoxKind?.(p)){const g=out.thruster||(opt.preview||out.struct===out.plate?out.struct:null);if(g)roomMesh(ship,p,g,opt.info?.[p.id]?.overlap?[240,91,85]:d.col);return;}
    if(p.surfacePatch&&p.surfaceUnplaced)return;
    // The foundation is paid, closed Core geometry shared with physical
    // contact and picking. Keep it separate from the bell's skin, dimensions
    // and luminous throat in the full model and every editor preview.
    if(k==='engine'){const support=C.engineMountSupportGeometry?.(ship,p),T=support?.triangles||support?.tris;if(T?.length)hullTriangleMesh(out.struct,T,opt.coded?C.PARTS.struct.col:p.paint?hex(p.paint):ship.paint==='dark'?STRUCT_DARK:ship.paint==='cis'?STRUCT_CIS:STRUCT_PAINT,48);}
    // 2026-12-22 #178 a wheel: the part itself in a tyre's colour and a hub disc over both sides, drawn only (the hub is no part and weighs nothing).
    if(k==='wheel'&&!(p.surfacePatch&&p.surfaceUnplaced)){
      const T=C.structTriangles(p),bad=opt.info?.[p.id]?.overlap,hoop=C.isHoopWheel?.(p)/* 2026-12-27 no hub: the rim alone, in its own paint */;hullTriangleMesh(out.struct,opt.preview?T:equipmentSkinTriangles(ship,'p'+p.id,T),bad?[240,91,85]:opt.coded?d.col:hoop&&p.paint?hex(p.paint):WHEEL_TYRE,hoop?undefined:36,opt.preview?251:255);
      if(!opt.coded&&!bad&&!hoop){const hub=Object.fromEntries(Object.entries(p).filter(([q])=>!q.startsWith('_')));hub.s=[p.s[0]*.55,p.s[1]*.55,p.s[2]*1.03];hullTriangleMesh(out.struct,C.structTriangles(hub),p.paint?hex(p.paint):WHEEL_HUB,24,251);}
      return;
    }
    if(p._placementGeometry&&C.isShapePart(p)){
      const T=opt.preview?C.structTriangles(p):equipmentSkinTriangles(ship,'p'+p.id,C.structTriangles(p)),target=p.plate?out.plate:out.struct,tone=opt.coded?d.col:p.paint?hex(p.paint):p.plate?(ship.paint==='dark'?PLATE_DARK:ship.paint==='cis'?PLATE_CIS:PLATE_PAINT):(ship.paint==='dark'?STRUCT_DARK:ship.paint==='cis'?STRUCT_CIS:STRUCT_PAINT);
      const v0=target.n;hullTriangleMesh(target,T,tone,opt.preview?36:64,opt.preview?251:255);if(p.k==='strut'&&!opt.coded)bareRange(target,v0);if(p.bands)structureBands(p,target,T);return;
    }
    if(C.isHullStructure?.(p)&&p.hullData?.hullSkin?.enabled&&C.hullStructureGeometry(ship,p).referenceSkin)return;
    // Drag previews use the requested envelope only; full skin cuts and CSG
    // belong to the asynchronous engine build, never to a pointer event.
    if(opt.preview&&C.isShapePart(p)&&p.form!=='reference'){hullTriangleMesh(out.struct,C.structTriangles(p),opt.coded?d.col:p.paint?hex(p.paint):k==='solarPanel'?[35,43,57]:STRUCT_PAINT,36,k==='solarPanel'?254:251);return;}
    // The common part is the actual inward equipment volume, retained in the
    // diagnostic view. Its exterior is the footprint-bound surface kit below.
    if(p.surfaceRole&&p.surfaceRole!=='weapons'&&p.surfacePatch&&!p.surfaceUnplaced){roomMesh(ship,p,out.interior,color);return;}
    if(k==='solarPanel'){
      hullTriangleMesh(out.struct,equipmentSkinTriangles(ship,'p'+p.id,C.structTriangles(p)),opt.coded?d.col:p.paint?hex(p.paint):[35,43,57],10,254);
      if(!equipmentSkinPatches(ship,'p'+p.id).length)triangleMesh(out.struct,C.aeroPanelRibs(p),[154,161,169],48,254);return;
    }
    if(k==='wing'){hullTriangleMesh(out.struct,equipmentSkinTriangles(ship,'p'+p.id,C.structTriangles(p)),opt.coded?d.col:p.paint?hex(p.paint):STRUCT_PAINT,36);return;}
    if(isStructuralPart(p)&&p.form==='reference'&&meshAsset(p.skinAsset)?.plainMetal){
      const tone=opt.coded?d.col:p.paint?hex(p.paint):STRUCT_PAINT;
      // 2026-12-20 (user「大型統合艦橋は配置した当初細かく出てくるけど計算が終わるとディティールが無くなる」): the cut solid stands in for the
      // model only where a solid cut reaches this part; any cut elsewhere on the ship used to replace every plain-metal model with its coarse solid.
      const solid=!opt.preview&&!meshAsset(p.skinAsset).paletteCodes&&ship.solidCuts?.length?C.structTriangles(p):null;
      if(solid&&C.solidCutsReach(ship,solid,true))hullTriangleMesh(out.struct,equipmentSkinTriangles(ship,'p'+p.id,solid),tone);
      else appendReference(out.struct,p.skinAsset,v=>C.referencePartPoint(p,v),null,tone,opt.preview?[]:ship.hatches.filter(h=>h.portal&&!h.referenceMouth).map(h=>C.openingBounds(ship,h)).filter(Boolean),opt.preview?[]:equipmentSkinPatches(ship,'p'+p.id));
      return;
    }
    if(isStructuralPart(p)&&(p.form==='reference'&&meshAsset(p.skinAsset)||(p.form==='ellipsoid'&&ship.hullSkin?.enabled)))return;
    if(k==='sensor'&&p.skinAsset)return;
    if(isStructuralPart(p)&&p.plate){hullTriangleMesh(out.plate,equipmentSkinTriangles(ship,'p'+p.id,C.structTriangles(p)),opt.coded?PLATE_CODED:p.paint?hex(p.paint):ship.paint==='dark'?PLATE_DARK:ship.paint==='cis'?PLATE_CIS:PLATE_PAINT,64);if(p.bands)structureBands(p,out.plate,equipmentSkinTriangles(ship,'p'+p.id,C.structTriangles(p)));if(p.stripes&&p.form==='shell')shellStripes(p,out.plate);return;}
    // v24 Solids measured from the user's STL models (the CIS examples, ids from 100000) form the hull itself:
    // they take the hull structure's own plating (texture, tone and scale), without the per-plate structure detail.
    if(isStructuralPart(p)&&measuredHullSolid(ship,p)){const T=equipmentSkinTriangles(ship,'p'+p.id,C.structTriangles(p));hullTriangleMesh(out.struct,T,opt.coded?d.col:ship.paint==='dark'?STRUCT_DARK:ship.paint==='cis'?STRUCT_CIS:STRUCT_PAINT);return;}
    if(isStructuralPart(p)){const v0=out.struct.n;let T=equipmentSkinTriangles(ship,'p'+p.id,C.structTriangles(p));T=C.isHullStructure?.(p)?renderHullTriangles(ship,T,p):renderStructureTriangles(ship,T);hullTriangleMesh(out.struct,T,p.paint?hex(p.paint):ship.paint==='dark'?STRUCT_DARK:ship.paint==='cis'?STRUCT_CIS:STRUCT_PAINT);if(k==='strut'&&!opt.coded)bareRange(out.struct,v0);if(p.bands)structureBands(p,out.struct,T);if(p.stripes&&p.form==='shell')shellStripes(p,out.struct);if(p.arcBands&&!ship.solidCuts?.some(c=>ship.hull.assembly||c.structures))arcPaintBands(p,out.struct);return;}
    const weaponBody=C.superweaponBodyTriangles?.(p);if(weaponBody){triangleMesh(out.hyper,weaponBody,color,36);return;}
    if(p._packing){triangleMesh(out.interior,p._packing.tris,color,36);return;}
    if(p._clip&&k!=='hangar'){triangleMesh(out.interior,p._clip.tris,color,36);return;}
    if(p.boxSize){const f=p.boxFrame;box(out.interior,[...f.fw,...f.up,...f.rt],p.c,0,0,0,...p.boxSize,color);return;}
    if(k==='machinery'){machineryMesh(out,p,ship,color,opt);return;}
    if(k==='engineCore'){engineCoreMesh(out.interior,p,color);return;}
    if(k==='sensor'){const v0=out.struct.n;sensorShell(out.struct,p,color);noWindowRange(out.struct,v0);return;}
    // v21 A cockpit shows as tinted canopy glass where it stands out of the hull; an astromech as its dome.
    // v24 A crew seat (a fixed room) draws as an interior compartment like any room.
    if(k==='cockpit'&&!p.room){const canopy=C.canopyTriangles?.(p);if(canopy)triangleMesh(out.struct,canopy,opt.coded?color:CANOPY_GLASS,36);else sphere(C.isInternal(p)?out.interior:out.struct,p.c,p.d/2,opt.coded?color:CANOPY_GLASS,10,4);return;}
    if(k==='astromech'){const r=p.d/2,u=C.norm(p.dir||[0,1,0]),h=p.d*1.05,base=C.sub(p.c,C.mul(u,h/2)),top=C.add(p.c,C.mul(u,h*.18));axisFrustum(C.isInternal(p)?out.interior:out.struct,base,top,r*.82,r*.82,opt.coded?color:[188,196,204],false);if(!C.isInternal(p))sphere(out.struct,top,r*.8,opt.coded?color:ASTRO_DOME,8,3);return;}
    if(C.capsulePart(p)){triangleMesh(C.isInternal(p)?out.interior:out.gen,C.capsuleTriangles(p),color);return;}/* 2026-12-05 the capsule reactor */
    // 2026-12-06 A part given a room (width x height x depth) is judged as that box (Core.roomShape) whatever its kind's usual shape, so it is drawn as that box.
    // A tank or a reactor with a room used to fall to the cylinder or sphere below: the tank drew nothing (it has no length) and the reactor a sphere, while both were
    // judged as boxes, so a part could overlap a box nobody could see (user「艦橋が干渉扱いされる」).
    if(Array.isArray(p.room)&&d.shape!=='cube'&&k!=='engine'/* an engine keeps its bell */&&!(k==='bombBay'&&p.bayRing===true)){roomMesh(ship,p,C.isInternal(p)?out.interior:d.shape==='sphere'?(k==='gen'?out.gen:out.shield):out.hyper,color);return;}
    if(d.shape==='sphere'){sphere(C.isInternal(p)?out.interior:k==='gen'?out.gen:out.shield,p.c,p.d/2,color,8,3);return;}
    // 2026-11-26 A ring bomb bay is drawn as what it is (user「爆弾倉が円筒型になってなくない？」): a cylinder along its length, as wide as its room, with the
    // hollow inside the 0.3 m ring of bombs shown at both ends.
    if(k==='bombBay'&&p.bayRing===true&&Array.isArray(p.room)){const L=p.room[0],R=Math.min(p.room[1],p.room[2])/2,ri=Math.max(0,R-(C.CRAFT_BAY?.cell||.3)),a=C.add(p.c,[-L/2,0,0]),b=C.add(p.c,[L/2,0,0]),dark=Array.isArray(color)?color.map(v=>Math.round(v*.6)):color;if(ri>.02){/* the ring alone: its outer wall, its inner wall facing the hollow, and a flat ring at each end; the middle is open (user「真ん中は空き空間じゃないの？」) */axisFrustum(out.interior,a,b,R,R,color,false,false,32);axisFrustum(out.interior,a,b,ri,ri,dark,false,true,32);ringCap(out.interior,a,[-1,0,0],ri,R,color,32);ringCap(out.interior,b,[1,0,0],ri,R,color,32);}else axisFrustum(out.interior,a,b,R,R,color,true,false,28);return;}
    if(d.shape==='cube'){if(p.room||p._clip){roomMesh(ship,p,k==='hangar'&&ship.hatches.some(h=>h.bay===p.id)?out.hangar:out.interior,color);}else{const r=p.d/2;boxSolid(k==='hangar'&&ship.hatches.some(h=>h.bay===p.id)?out.hangar:out.interior,C.sub(p.c,[r,r,r]),C.add(p.c,[r,r,r]),color,32);}return;}
    const m=C.partDims(p),u=C.norm(p.dir||(k==='engine'?[-1,0,0]:[1,0,0])),a=C.sub(p.c,C.mul(u,m.l/2)),b=C.add(p.c,C.mul(u,m.l/2));
    if(k==='engine'){engineBell(out,p,a,b,u,color,glow,ship);return;}
    axisFrustum(C.isInternal(p)?out.interior:out.hyper,a,b,m.rad,m.rad,color,true);

}
// Pressure housings follow the paid route's exact flat-ended cylinders.
// Recess the shell between ribs; flanges reach, but never exceed, its radius.
// Segment-local collars also join bends without an oversized spherical elbow.
function driveHousingMesh(g,s,palette){
 const length=C.len(C.sub(s.b,s.a)),radius=Math.max(s.r0,s.r1);if(!(length>1e-8)||!Number.isFinite(length)||!(radius>0)||!Number.isFinite(radius))return;
 const end=Math.min(.12,radius*.45/length),bands=length>radius*2.5?Math.max(1,Math.min(24,Math.floor(length/(radius*.85))-1)):0,stations=[[0,1],[end*.7,1],[end,.92]];
 for(let i=0;i<bands;i++){const center=end+(1-2*end)*(i+1)/(bands+1),half=Math.min((1-2*end)/(4*(bands+1)),radius*.18/length);stations.push([center-half,.92],[center-half*.55,1],[center+half*.55,1],[center+half,.92]);}
 stations.push([1-end,.92],[1-end*.7,1],[1,1]);const u=C.mul(C.sub(s.b,s.a),1/length);
 for(let i=1;i<stations.length;i++){const [lo,r0]=stations[i-1],[hi,r1]=stations[i];if(hi-lo<1e-10)continue;const a=C.add(s.a,C.mul(u,length*lo)),b=C.add(s.a,C.mul(u,length*hi)),color=r0===1&&r1===1?palette.ring:r0===.92&&r1===.92?palette.shell:palette.shoulder;
  axisFrustum(g,a,b,C.lerp(s.r0,s.r1,lo)*r0,C.lerp(s.r0,s.r1,hi)*r1,color,[i===1,i===stations.length-1],false,Math.min(20,radialSegments(radius)));
 }
}
// The body and its connectors use the occupied segments themselves. Keep ribs
// inside that envelope so inspection, picking and dimension edits agree.
function machineryMesh(out,p,ship,color,opt={}){
 // 2026-12-10 #104 a hypermatter feed pipe (tank to reactor): a plain pipe, violet in the coded view.
 if(p.feedLine){for(const s of p.segments||[])if(s?.l>0)axisFrustum(out.interior,s.a,s.b,s.r0,s.r1,opt.coded?[168,120,214]:[134,128,150],true,false,16);return;}
 if(p.transmission||p.drivetrain){for(const s of p.segments||[p.seg])if(s?.l>0){
  const external=s.exteriorEntry===true,target=external?out.engine:out.interior,diagnostic=p.ok===false?[240,91,85]:opt.coded?(p.drivetrain?[218,162,72]:[107,177,198]):null;
  if(p.drivetrain)driveHousingMesh(target,s,diagnostic?{shell:diagnostic,ring:diagnostic,shoulder:diagnostic}:{shell:[110,124,137],ring:[166,178,188],shoulder:[136,150,162]});
  else axisFrustum(target,s.a,s.b,s.r0,s.r1,diagnostic||(external?[155,165,170]:[125,137,148]),true,false,16);
 }return;}
 // A stock refit can enlarge the paid external machine beyond its original
 // visual casing. Keep that explicit body visible beside the unchanged skin.
 const owner=ship.parts.find(e=>e.id===p.nozzle),external=owner?.exposedMachinery===true&&C.equipmentSpec(owner)?.engineStyle==='exposed',target=owner?.skinAsset&&!external?out.plant:out.engine,segments=p.segments||[p.seg],body=p.machinerySegment||segments.at(-1);
 for(const s of segments)if(s!==body)axisFrustum(target,s.a,s.b,s.r0,s.r1,color,false);
 if(!body||body.l<=0)return;
 const half=Math.min(1.2,body.r1*.3,body.l*.025)/body.l,bands=Array.from({length:5},(_,i)=>[(i+.6)/5-half,(i+.6)/5+half]),ts=[0,...bands.flat(),1];
 for(let i=0;i<ts.length-1;i++){const lo=ts[i],hi=ts[i+1],a=C.add(body.a,C.mul(body.u,body.l*lo)),b=C.add(body.a,C.mul(body.u,body.l*hi));axisFrustum(target,a,b,C.lerp(body.r0,body.r1,lo),C.lerp(body.r0,body.r1,hi),i%2?[120,132,142]:color,[i===0,i===ts.length-2]);}
}
// Independent machinery uses its own position and cylinder, regardless of how
// many outlets are connected. The collars stay within its occupied envelope.
function engineCoreMesh(target,p,color){
 const m=C.partDims(p),u=C.norm(p.dir||[1,0,0]);if(!(m.l>0)||!Number.isFinite(m.l)||m.l>C.DESIGN_LIMITS.engineLength||!(m.rad>0)||!Number.isFinite(m.rad)||m.rad>C.DESIGN_LIMITS.engineDiameter||!p.c?.every(v=>Number.isFinite(v)&&Math.abs(v)<=C.DESIGN_LIMITS.coordinate)||!u.every(Number.isFinite)||C.len(u)<.99)return;
 const a=C.sub(p.c,C.mul(u,m.l/2)),half=Math.min(m.l*.025,m.rad*.18)/m.l,ts=[0,...Array.from({length:5},(_,i)=>[(i+.5)/5-half,(i+.5)/5+half]).flat(),1];
 for(let i=0;i+1<ts.length;i++){const lo=ts[i],hi=ts[i+1],rib=i%2===1,r=m.rad*(rib?1:.97);axisFrustum(target,C.add(a,C.mul(u,m.l*lo)),C.add(a,C.mul(u,m.l*hi)),r,r,rib?[117,134,145]:color,[i===0||rib,i===ts.length-2||rib],false,radialSegments(m.rad));}
}
// Index ranges per part let the editor hide a part while it previews an edit.
function geoMarks(out){const m={};for(const k in out)m[k]=out[k].ni;return m;}
function markRanges(ranges,id,before,out){for(const k in out){const n=out[k].ni-(before[k]||0);if(n>0)(ranges[id]||(ranges[id]=[])).push([k,before[k]||0,n]);}}

function hullBayCapFilter(ship,owner=null){
 const local=owner?C.hullStructureShip(ship,owner):ship,caps=[];
 for(const h of local.hatches||[]){if(!h.portal)continue;const handle=owner?ship.hatches.find(q=>q.hullOwner===owner.id&&q.hullHatch===h.id):h,bay=ship.parts.find(p=>p.id===handle?.bay&&p.k==='hangar'),b=bay&&C.openingBounds(local,h);if(b)caps.push({h,b,bay});}
 if(!caps.length)return null;
 const point=q=>owner?C.hullLocalPoint(owner,q):q,world=q=>owner?C.hullWorldPoint(owner,q):q;
 return tri=>{const q=[point(Array.from(tri.slice(0,3))),point(Array.from(tri.slice(3,6))),point(Array.from(tri.slice(6,9)))],p=[0,1,2].map(a=>(q[0][a]+q[1][a]+q[2][a])/3);return caps.some(({h,b,bay})=>{const axis=C.hatchAxes(h).axis,plane=b[axis+(h.n[axis]>0?0:3)];return q.every(v=>Math.abs(v[axis]-plane)<.001)&&p.every((v,a)=>v>=b[a]-.001&&v<=b[a+3]+.001)&&C.inPart(bay,world(C.add(p,C.mul(h.n,.05))))&&C.inPart(bay,world(C.sub(p,C.mul(h.n,.05))));});};
}
function renderHullTriangles(ship,T,owner=null){const skip=hullBayCapFilter(ship,owner);if(!skip)return T;const out=[];for(let i=0;i<T.length;i+=9){const tri=T.subarray(i,i+9);if(!skip(tri))for(const v of tri)out.push(v);}return out.length===T.length?T:Float32Array.from(out);}
// 2026-12-11 (user「運用甲板内に外壁が入り込んで甲板が見えない」, the Dreadnought's deck inside the mesh structure 111): Core
// pierces a structure only by the hatch's opening box (mouth to sill) and closes the cut with walls on that box's faces, so
// the structure stays a closed solid for its material. Drawn, those walls stand inside the deck: a tunnel the size of the
// mouth whose end wall at the sill and floor hid the deck behind it. As hullBayCapFilter drops a hull's sill cap, a wall lying
// on a face of a portal hatch's opening box, within that box, with the bay's room on both sides of it, is not drawn: the
// room's own walls (roomMesh) close the deck. Only the drawing changes; the structure's material and the opening do not.
function structureBayWallFilter(ship){
 const walls=[];for(const h of ship.hatches||[]){if(!h.portal||h.hullOwner)continue;const bay=ship.parts.find(p=>p.id===h.bay&&p.k==='hangar'),b=bay&&C.openingBounds(ship,h);if(b)walls.push({b,bay});}
 if(!walls.length)return null;
 return tri=>{const q=[Array.from(tri.slice(0,3)),Array.from(tri.slice(3,6)),Array.from(tri.slice(6,9))],c=[0,1,2].map(a=>(q[0][a]+q[1][a]+q[2][a])/3);
  return walls.some(({b,bay})=>c.every((v,a)=>v>=b[a]-.001&&v<=b[a+3]+.001)&&[0,1,2].some(a=>[b[a],b[a+3]].some(plane=>q.every(v=>Math.abs(v[a]-plane)<.001)&&C.inPart(bay,c.map((v,k)=>k===a?v+.05:v))&&C.inPart(bay,c.map((v,k)=>k===a?v-.05:v)))));};
}
function renderStructureTriangles(ship,T){const skip=structureBayWallFilter(ship);if(!skip)return T;const out=[];for(let i=0;i+8<T.length;i+=9){const tri=T.slice(i,i+9);if(!skip(tri))for(const v of tri)out.push(v);}return out.length===T.length?T:Float32Array.from(out);}
function meshHull(ship){
  if(ship.hullSkin?.enabled||ship.hull.assembly)return new Geo(16);
  const equipment=equipmentSkinPatches(ship,'hull');if(!equipment.length&&!launcherRecessHost(ship,'hull')&&!ship.solidCuts?.length&&!ship.trenches?.some(t=>t.mode==='split')&&!ship.hull.stations?.length&&!ship.hatches.some(h=>h.portal)&&ship.hull.sec!=='warship')return v3MeshHull(ship);
  const skipBayCap=hullBayCapFilter(ship);
  const T=equipmentSkinTriangles(ship,'hull',C.hullGeo(ship).tris),g=new Geo(T.length/3+100),openings=ship.hatches.map(h=>C.openingBounds(ship,h)).filter(Boolean),paint=ship.paint==='dark'?[103,116,129]:ship.paint==='cis'?HULL_CIS:[189,193,192];
  for(let i=0;i<T.length;i+=9){const tri=T.slice(i,i+9),p=[(T[i]+T[i+3]+T[i+6])/3,(T[i+1]+T[i+4]+T[i+7])/3,(T[i+2]+T[i+5]+T[i+8])/3],n=C.norm(C.cross(C.sub(Array.from(tri.slice(3,6)),Array.from(tri.slice(0,3))),C.sub(Array.from(tri.slice(6)),Array.from(tri.slice(0,3)))));
    // Core closes the aperture at its sill for the material/volume model.
    // In the rendered ship that cap lies inside the real bay: its clipped
    // ceiling/walls below already close the room, so the extra sheet hides it.
    if(skipBayCap?.(tri))continue;
    let color=paint;
    if(openings.some(b=>p.every((v,a)=>v>=b[a]-.1&&v<=b[a+3]+.1)&&[0,1,2].some(a=>[b[a],b[a+3]].some(v=>Math.abs(T[i+a]-v)<.1&&Math.abs(T[i+3+a]-v)<.1&&Math.abs(T[i+6+a]-v)<.1))))color=[48,60,67];
    hullTriangleMesh(g,tri,color,42);
    // v19 painted bands across the hull's upper surface (the Invisible Hand's yellow bow stripes).
    if(ship.hullBands?.length&&n[1]>.35&&color===paint){const triangle=[Array.from(tri.slice(0,3)),Array.from(tri.slice(3,6)),Array.from(tri.slice(6,9))];for(const [x0,x1,col] of ship.hullBands){const out=[];C.triangulateFan(C.clipOpening(triangle,[ship.hull.L*x0,-10000,-10000,ship.hull.L*x1,10000,10000]).map(q=>C.add(q,C.mul(n,.16))),out);if(out.length)triangleMesh(g,out,col?hex(col):BAND_PAINT,42);}}
    if(ship.paint==='republic'&&!ship.livery/* the ship's own bands instead */&&n[1]>.5&&color===paint){
      const triangle=[Array.from(tri.slice(0,3)),Array.from(tri.slice(3,6)),Array.from(tri.slice(6,9))],h=ship.hull,start=h.L*.520,end=h.L*.996,w0=h.W*.084,w1=h.W*.014;
      const bands=[[start,-10000,-w0,end,10000,w0,w0,w1]];
      for(const sign of [-1,1])for(const t of [.222,.241,.260])bands.push([h.L*t,-10000,sign<0?-h.W*.52:h.W*.33,h.L*(t+.010),10000,sign<0?-h.W*.33:h.W*.52]);
      for(const b of bands){const red=[];C.triangulateFan(C.clipOpening(triangle,b).map(q=>C.add(q,C.mul(n,.16))),red);triangleMesh(g,red,[132,48,56],42);}
    }
  }
  if(!ship.solidCuts?.length&&!equipment.length)plateDetail(ship,g);return g;
}
function roomMesh(ship,p,g,col){
  if(p.placement?.pendingGeometry||p.placement?.validationFailed){triangleMesh(g,C.structTriangles(C.roomShape(p)),col,36);return;}
  let T=p._clip?.tris||C.structTriangles(C.roomShape(p));const T0=T;for(const h of ship.hatches.filter(h=>h.bay===p.id)){const b=C.openingBounds(ship,h);if(b)T=C.subtractBoxMesh(T,b);}
  let front=T,back=T;
  if(ship.hatches.some(h=>h.bay===p.id&&h.hullOwner)){
    // The clipped room and its owning hull share aperture walls. Retain the
    // room's inward face while the hull supplies the coincident outer face.
    const a=[],b=[];for(let i=0;i<T.length;i+=9){const tri=T.subarray(i,i+9),q=[Array.from(tri.slice(0,3)),Array.from(tri.slice(3,6)),Array.from(tri.slice(6,9))],n=C.norm(C.cross(C.sub(q[1],q[0]),C.sub(q[2],q[0]))),at=[0,1,2].map(k=>(q[0][k]+q[1][k]+q[2][k])/3),plus=C.inHull(ship,C.add(at,C.mul(n,.025))),minus=C.inHull(ship,C.sub(at,C.mul(n,.025)));if(plus||!minus)for(const v of tri)a.push(v);if(minus||!plus)for(const v of tri)b.push(v);}front=Float32Array.from(a);back=Float32Array.from(b);
  }
  triangleMesh(g,front,col,36);
  // Interior surfaces remain visible through a mouth, with a deck beneath the opening.
  const rev=Float32Array.from(back);for(let i=0;i<rev.length;i+=9)for(let j=0;j<3;j++){const a=rev[i+3+j];rev[i+3+j]=rev[i+6+j];rev[i+6+j]=a;}
  const run=deckRunway(ship,p);
  if(!run){triangleMesh(g,rev,col.map(v=>Math.round(v*.52)),36);return;}
  // 2026-12-06 (user「下面は滑走路のスキンになり」「滑走路は発艦方向に線が引かれるように」): the operations deck's floor is its runway —
  // the inward faces that lie on the deck's own lower face take the runway's colour, and lines run along the way craft go out.
  const wall=[],floor=[],{fr,c,h}=run;for(let i=0;i<rev.length;i+=9){const at=[0,1,2].map(k=>(rev[i+k]+rev[i+3+k]+rev[i+6+k])/3),e=[rev[i+3]-rev[i],rev[i+4]-rev[i+1],rev[i+5]-rev[i+2]],f=[rev[i+6]-rev[i],rev[i+7]-rev[i+1],rev[i+8]-rev[i+2]],n=C.norm(C.cross(e,f)),low=C.dot(C.sub(at,c),fr.up)<-h[1]+Math.max(.05,h[1]*.02)&&C.dot(n,fr.up)>.9;const to=low?floor:wall;for(let j=0;j<9;j++)to.push(rev[i+j]);}
  triangleMesh(g,Float32Array.from(wall),col.map(v=>Math.round(v*.52)),36);triangleMesh(g,Float32Array.from(floor),RUNWAY_FLOOR,36);
  // The paint lies just over the floor, cut to the floor that is really there (the room as the hull and the cuts leave it): each floor triangle is
  // drawn again in the runway's colour (under a mouth the hull draws the bottom of the opening in its own plating at the floor's height), and each
  // line is the part of its strip that lies on a floor triangle. (Review 2026-12-06: pieces tested by their centre stood out past a clipped room.)
  const {A,B,lift,rects}=run,up=fr.up,put=(poly,y,colr)=>{if(poly.length<3)return;g.room(poly.length);const b0=g.n;for(const q of poly){const v=[0,1,2].map(k=>c[k]+A[k]*q[0]+B[k]*q[1]+up[k]*(q[2]+y));g.v(v[0],v[1],v[2],up[0],up[1],up[2],RUNWAY_UV[0],RUNWAY_UV[1],colr,255);}for(let k=1;k+1<poly.length;k++)g.tri(b0,b0+k,b0+k+1);};
  const cut=(poly,ax,lim,sg)=>{const out=[];for(let i=0;i<poly.length;i++){const P=poly[i],Q=poly[(i+1)%poly.length],dp=sg*(lim-P[ax]),dq=sg*(lim-Q[ax]);if(dp>=0)out.push(P);if((dp>=0)!==(dq>=0)){const t=dp/(dp-dq);out.push([P[0]+(Q[0]-P[0])*t,P[1]+(Q[1]-P[1])*t,P[2]+(Q[2]-P[2])*t]);}}return out;};
  /* the paint goes on the whole floor of the room as it is (T0, before the mouths are taken out of the mesh: under a mouth overhead the room's own floor face is cut away and the hull draws the opening's bottom there) */
  const paint=[];for(let i=0;i<T0.length;i+=9){const at=[0,1,2].map(k=>(T0[i+k]+T0[i+3+k]+T0[i+6+k])/3),e=[T0[i+3]-T0[i],T0[i+4]-T0[i+1],T0[i+5]-T0[i+2]],f=[T0[i+6]-T0[i],T0[i+7]-T0[i+1],T0[i+8]-T0[i+2]],n=C.norm(C.cross(e,f));if(C.dot(C.sub(at,c),fr.up)<-h[1]+Math.max(.05,h[1]*.02)&&C.dot(n,fr.up)<-.9)paint.push(T0[i],T0[i+1],T0[i+2],T0[i+6],T0[i+7],T0[i+8],T0[i+3],T0[i+4],T0[i+5]);}
  for(let i=0;i<paint.length;i+=9){const tri=[0,3,6].map(o=>{const d=[paint[i+o]-c[0],paint[i+o+1]-c[1],paint[i+o+2]-c[2]];return [C.dot(d,A),C.dot(d,B),C.dot(d,up)];}),lo=[Math.min(tri[0][0],tri[1][0],tri[2][0]),Math.min(tri[0][1],tri[1][1],tri[2][1])],hi=[Math.max(tri[0][0],tri[1][0],tri[2][0]),Math.max(tri[0][1],tri[1][1],tri[2][1])];
   put(tri,lift*.5,RUNWAY_FLOOR);
   for(const r of rects){if(r.a1<=lo[0]||r.a0>=hi[0]||r.b1<=lo[1]||r.b0>=hi[1])continue;let poly=cut(tri,0,r.a0,-1);if(poly.length)poly=cut(poly,0,r.a1,1);if(poly.length)poly=cut(poly,1,r.b0,-1);if(poly.length)poly=cut(poly,1,r.b1,1);put(poly,lift,r.col);}}
}
// The runway of an operations deck (not of a hangar zone's room): its own frame, centre and half sizes, and the strips of paint on its floor
// (in the deck's own frame: a along the way out, b across it). The lines run along the way out — toward the deck's first mouth on a side or
// an end; with only a mouth overhead (or none), along the deck's longer side. Lane edges are solid, lane centres dashed. roomMesh draws the
// strips only on the floor that is really there (a deck the hull or a cut takes part of keeps its figures — the floor is counted whole — but
// is shown cut: user「外見的に切り抜かれ」).
const RUNWAY_FLOOR=[62,66,72],RUNWAY_EDGE=[226,230,234],RUNWAY_CENTRE=[224,186,92],RUNWAY_UV=[.5,31.5/256]/* on a lit bar of the hangar texture */;
function deckRunway(ship,p){
 if(p.k!=='hangar'||p._zone||!Array.isArray(p.c))return null;
 const r=Array.isArray(p.room)&&p.room.length>=3?p.room:p.d>0?[p.d,p.d,p.d]/* an older deck is a cube of its side (roomShape) */:null;if(!r||!r.every(v=>v>0))return null;
 const fr=C.structFrame(C.roomShape(p)),h=[r[0]/2,r[2]/2,r[1]/2],c=p.c;let along=null;
 for(const m of ship.hatches||[]){if(m.bay!==p.id||!m.n)continue;const a=Math.abs(C.dot(m.n,fr.fw)),b=Math.abs(C.dot(m.n,fr.rt));if(Math.max(a,b)>.5){along=a>=b?0:1;break;}}
 if(along==null)along=r[0]>=r[1]?0:1;
 const A=along?fr.rt:fr.fw,B=along?fr.fw:fr.rt,ha=along?h[2]:h[0],hb=along?h[0]:h[2],lanes=Math.max(1,Math.min(16,Math.round(2*hb/12))),w=Math.max(.3,Math.min(1.4,hb/40)),seg=Math.max(2,Math.min(12,ha/20)),ns=Math.max(1,Math.ceil(2*ha/seg)),lift=Math.max(.04,h[1]*.006),rects=[];
 for(let i=0;i<=lanes;i++){const b=-hb+2*hb*i/lanes,e=Math.max(-hb+w,Math.min(hb-w,b));rects.push({a0:-ha,a1:ha,b0:e-w/2,b1:e+w/2,col:RUNWAY_EDGE});
  if(i<lanes){const m=b+hb/lanes;for(let k=0;k<ns;k+=2)rects.push({a0:-ha+2*ha*k/ns,a1:-ha+2*ha*(k+1)/ns,b0:m-w/2,b1:m+w/2,col:RUNWAY_CENTRE});}}
 return {fr,c,h,along,A,B,lift,rects};
}
// Surface visuals read the installed design. Detail quality changes only the
// decorative pass; armour and equipment ports are always derived from the same
// physical patches and installed common parts used by the simulation.
function surfaceTriangles(patch,exposed=true){
 // Core keeps the full semantic surface for physical armour and stable IDs.
 // Rendering uses only its camera-independent exposed fragments, including
 // an explicitly empty mask for a completely buried face.
 const T=exposed&&patch?.exposedTriangles!=null?patch.exposedTriangles:patch?.triangles;if(!T)return [];
 if(ArrayBuffer.isView(T)||typeof T[0]==='number')return Array.from(T);
 return T.flat(Infinity);
}
function equipmentSkinPatches(ship,host){
 if(ship.surfaces?.armorOnly===1)return [];
 if(!ship.surfaces?.patches?.some(p=>p.functionMode==='equipment'))return [];
 return C.surfacePatches(ship).filter(p=>p.host===host&&p.exposed&&p.config?.functionMode==='equipment');
}
// Remove only the chosen equipment skin, retaining the neighbouring roof,
// underside and split-patch armour. Payload coordinates (reference UVs) are
// interpolated with the vertices; an authored atlas is never reprojected.
function equipmentSkinCutters(patches){
 const out=[];out.bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];out.normalBounds=out.bounds.slice();out.key=poly=>poly.map(p=>p.slice(0,3).map(v=>Math.round(v*1e4)).join(',')).sort().join('|');out.exact=new Set();for(const patch of patches){const T=surfaceTriangles(patch);for(let i=0;i+8<T.length;i+=9){const q=[T.slice(i,i+3),T.slice(i+3,i+6),T.slice(i+6,i+9)],n=C.norm(C.cross(C.sub(q[1],q[0]),C.sub(q[2],q[0]))),bounds=[0,1,2].map(k=>Math.min(...q.map(p=>p[k]))).concat([0,1,2].map(k=>Math.max(...q.map(p=>p[k]))));for(let k=0;k<3;k++){out.bounds[k]=Math.min(out.bounds[k],bounds[k]);out.bounds[k+3]=Math.max(out.bounds[k+3],bounds[k+3]);out.normalBounds[k]=Math.min(out.normalBounds[k],n[k]);out.normalBounds[k+3]=Math.max(out.normalBounds[k+3],n[k]);}out.exact.add(out.key(q));out.push({q,n,bounds,planes:q.map((a,j)=>{const pn=C.norm(C.cross(C.sub(q[(j+1)%3],a),n));return {n:pn,d:C.dot(pn,a)};})});}}return out;
}
function equipmentSkinFragments(poly,cutters){
 if(cutters.exact.has(cutters.key(poly)))return [];
 let fragments=[poly];const normal=C.norm(C.cross(C.sub(poly[1],poly[0]),C.sub(poly[2],poly[0]))),lo=[0,1,2].map(k=>Math.min(...poly.map(p=>p[k]))),hi=[0,1,2].map(k=>Math.max(...poly.map(p=>p[k])));
 // Necessary conditions for any cutter to pass the exact tests below. For
 // unit normals dot>=1-1e-5 implies component distance<=sqrt(2e-5); .00448
 // rounds that bound outward. Unrelated caps/segments need no linear scan.
 for(let k=0;k<3;k++)if(hi[k]<cutters.bounds[k]-.001||lo[k]>cutters.bounds[k+3]+.001||normal[k]<cutters.normalBounds[k]-.00448||normal[k]>cutters.normalBounds[k+3]+.00448)return fragments;
 const area=p=>{let a=0;for(let i=1;i<p.length-1;i++)a+=C.len(C.cross(C.sub(p[i],p[0]),C.sub(p[i+1],p[0])));return a;};
 const side=(p,n,d,inside)=>{const out=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],da=d-C.dot(n,a),db=d-C.dot(n,b),ia=inside?da>=-1e-7:da<=1e-7,ib=inside?db>=-1e-7:db<=1e-7;if(ia)out.push(a);if(ia!==ib){const t=da/(da-db);out.push(a.map((x,k)=>x+(b[k]-x)*t));}}return out;};
 for(const c of cutters){if(Math.abs(C.dot(normal,c.n)-1)>1e-5||[0,1,2].some(k=>hi[k]<c.bounds[k]-.001||lo[k]>c.bounds[k+3]+.001)||poly.some(p=>Math.abs(C.dot(c.n,C.sub(p,c.q[0])))>.003))continue;
  const next=[];for(const original of fragments){let rest=original;for(const {n,d}of c.planes){const outside=side(rest,n,d,false);if(outside.length>=3&&area(outside)>1e-8)next.push(outside);rest=side(rest,n,d,true);if(rest.length<3)break;}}fragments=next;if(!fragments.length)break;
 }return fragments;
}
function equipmentSkinTriangles(ship,host,T){
 const patches=equipmentSkinPatches(ship,host);let result=T;
 if(patches.length){const cutters=equipmentSkinCutters(patches),out=[];for(let i=0;i+8<T.length;i+=9)for(const p of equipmentSkinFragments([Array.from(T.slice(i,i+3)),Array.from(T.slice(i+3,i+6)),Array.from(T.slice(i+6,i+9))],cutters))C.triangulateFan(p,out);result=out;}
 return C.launcherRecessTriangles?.(ship,host,result)||result;
}
function launcherRecessHost(ship,host){return !!ship?.fits?.some(f=>C.assetLauncherSunk?.(f)?C.launcherRecessHostKey(f)===String(host).replace(/^p/,''):C.isShipLauncher?.(f)&&f.launcherEmbedded&&!f.float&&(String(f.host??'hull')===String(host)||'p'+f.host===String(host)));}
// The shared physical cutter clips world positions. Interpolate the source
// triangle's UVs for every retained point so reference textures keep their atlas.
function launcherReferenceSkin(ship,host,data){
 if(!C.launcherRecessTriangles||!launcherRecessHost(ship,host))return data;
 const vertices=[];
 for(let i=0;i<data.idx.length;i+=3){
  const ids=[data.idx[i],data.idx[i+1],data.idx[i+2]],points=ids.map(k=>Array.from(data.pos.subarray(k*3,k*3+3))),uvs=ids.map(k=>Array.from(data.uv.subarray(k*2,k*2+2))),edge0=C.sub(points[1],points[0]),edge1=C.sub(points[2],points[0]),aa=C.dot(edge0,edge0),ab=C.dot(edge0,edge1),bb=C.dot(edge1,edge1),den=aa*bb-ab*ab,T=C.launcherRecessTriangles(ship,host,points.flat());
  for(let j=0;j<T.length;j+=3){const point=Array.from(T.slice(j,j+3)),delta=C.sub(point,points[0]),da=C.dot(delta,edge0),db=C.dot(delta,edge1),b=Math.abs(den)>1e-20?(bb*da-ab*db)/den:0,c=Math.abs(den)>1e-20?(aa*db-ab*da)/den:0,a=1-b-c;vertices.push([...point,...[0,1].map(k=>uvs[0][k]*a+uvs[1][k]*b+uvs[2][k]*c)]);}
 }
 return{pos:Float32Array.from(vertices.flatMap(p=>p.slice(0,3))),uv:Float32Array.from(vertices.flatMap(p=>p.slice(3,5))),idx:Uint32Array.from(vertices.map((_,i)=>i))};
}
function equipmentReferenceSkin(data,patches){
 if(!patches.length)return data;const cutters=equipmentSkinCutters(patches),vertices=[];
 for(let i=0;i<data.idx.length;i+=3){const poly=[0,1,2].map(j=>{const k=data.idx[i+j];return [...data.pos.slice(k*3,k*3+3),...data.uv.slice(k*2,k*2+2)];});for(const p of equipmentSkinFragments(poly,cutters))for(let j=1;j<p.length-1;j++)vertices.push(p[0],p[j],p[j+1]);}
 return {pos:Float32Array.from(vertices.flatMap(p=>p.slice(0,3))),uv:Float32Array.from(vertices.flatMap(p=>p.slice(3,5))),idx:Uint32Array.from(vertices.map((_,i)=>i))};
}
const SURFACE_RECESS_DATA=new WeakMap();
function surfaceRecess(ship,patch,requested){
 const n=C.norm(patch.normal),T=surfaceTriangles(patch),recessDepth=Math.max(.02,Math.min(requested,patch.depth||requested)),backingTriangles=[],depths=new Map(),hints=new Map(),key=p=>p.map(v=>Math.round(v*1e6)).join(',');
 for(let i=0;i<T.length;i+=9){const ps=[T.slice(i,i+3),T.slice(i+3,i+6),T.slice(i+6,i+9)],center=C.mul(ps.reduce((a,b)=>C.add(a,b),[0,0,0]),1/3);for(const p of ps){const k=key(p);hints.set(k,C.add(hints.get(k)||[0,0,0],C.sub(center,p)));}}
 const hintAt=p=>{const h=hints.get(key(p))||C.sub(patch.center,p);return C.norm(C.sub(h,C.mul(n,C.dot(h,n))));};
 const depthAt=p=>{const k=key(p);if(depths.has(k))return depths.get(k);let depth=C.surfaceInwardDepth?.(ship,patch,p)??patch.depth;
  // Float32 boundary vertices can lie micrometres beyond a neighbouring cap.
  // Query from the adjacent face interior, without borrowing another host.
  if(!(depth>0))depth=C.surfaceInwardDepth?.(ship,patch,C.add(p,C.mul(hintAt(p),.001)))||0;
  const amount=Math.max(0,Math.min(recessDepth,depth-.012));depths.set(k,amount);return amount;};
 const pointAt=p=>C.sub(C.add(p,C.mul(hintAt(p),.0001)),C.mul(n,depthAt(p)));
 // Raw wedge corners can all have zero depth while their shared diagonal
 // has room for the full recess. Centroid fans retain that false ridge.
 // Refine whole passes with shared edge midpoints so adjacent triangles
 // agree; full-depth walls retain their exact original tessellation.
 let faces=[];for(let i=0;i<T.length;i+=9)faces.push([T.slice(i,i+3),T.slice(i+3,i+6),T.slice(i+6,i+9)]);
 const threshold=Math.max(.025,recessDepth*.18),midpoints=new Map(),midpoint=(a,b)=>{const ka=key(a),kb=key(b),k=ka<kb?ka+'|'+kb:kb+'|'+ka;let p=midpoints.get(k);if(!p){p=C.mul(C.add(a,b),.5);midpoints.set(k,p);}return p;};let splits=0;
 const needsRefinement=([a,b,c])=>{const ds=[depthAt(a),depthAt(b),depthAt(c)];if(Math.min(...ds)>=recessDepth-threshold)return false;
  const ps=[a,b,c];for(let j=0;j<3;j++)if(Math.abs(depthAt(midpoint(ps[j],ps[(j+1)%3]))-(ds[j]+ds[(j+1)%3])/2)>threshold)return true;
  return Math.abs(depthAt(C.mul(C.add(C.add(a,b),c),1/3))-(ds[0]+ds[1]+ds[2])/3)>threshold;};
 // At most three conforming passes and 192 four-way triangle splits.
 for(let level=0;level<3&&splits+faces.length<=192&&faces.some(needsRefinement);level++){splits+=faces.length;const next=[];for(const [a,b,c]of faces){const ab=midpoint(a,b),bc=midpoint(b,c),ca=midpoint(c,a);next.push([a,ab,ca],[ab,b,bc],[ca,bc,c],[ab,bc,ca]);}faces=next;}
 const frontTriangles=faces.flat(2);
 for(let i=0;i<frontTriangles.length;i+=3)backingTriangles.push(...pointAt(frontTriangles.slice(i,i+3)));
 const result={recessDepth,backingTriangles,frontTriangles,depthAt,pointAt};SURFACE_RECESS_DATA.set(backingTriangles,result);return result;
}
function surfaceBoundary(patch){
 const T=surfaceTriangles(patch),edges=new Map(),key=p=>p.map(v=>Math.round(v*1e6)).join(',');
 for(let i=0;i+8<T.length;i+=9){const p=[T.slice(i,i+3),T.slice(i+3,i+6),T.slice(i+6,i+9)];for(let j=0;j<3;j++){const a=p[j],b=p[(j+1)%3],ka=key(a),kb=key(b),k=ka<kb?ka+'|'+kb:kb+'|'+ka,q=edges.get(k);if(q)q.n++;else edges.set(k,{a,b,n:1});}}
 if(!T.length&&patch?.exposedTriangles==null&&patch?.polygon?.length>2)for(let i=0;i<patch.polygon.length;i++)edges.set(String(i),{a:patch.polygon[i],b:patch.polygon[(i+1)%patch.polygon.length],n:1});
 // Exposure clipping can leave a whole triangle edge opposite several
 // shorter edges. Exact endpoint cancellation alone makes that T-junction
 // look like an opening, extruding a false reveal through the equipment.
 const boundary=[...edges.values()].filter(e=>e.n===1);
 return surfaceUncoveredEdges(boundary,boundary,1e-6);
}
function surfaceUncoveredEdges(edges,covering,eps){
 const out=[];
 for(const e of edges){const d=C.sub(e.b,e.a),length2=C.dot(d,d),length=Math.sqrt(length2);if(length<=eps)continue;const tolerance=eps/length;let spans=[[0,1]];
  for(const f of covering){if(e===f)continue;const a=C.sub(f.a,e.a),b=C.sub(f.b,e.a),ta=C.dot(a,d)/length2,tb=C.dot(b,d)/length2,lo=Math.max(0,Math.min(ta,tb)),hi=Math.min(1,Math.max(ta,tb));if(hi-lo<=tolerance||C.len(C.sub(a,C.mul(d,ta)))>eps||C.len(C.sub(b,C.mul(d,tb)))>eps)continue;
   const next=[];for(const p of spans){if(p[0]<lo-tolerance)next.push([p[0],Math.min(p[1],lo)]);if(p[1]>hi+tolerance)next.push([Math.max(p[0],hi),p[1]]);}spans=next;if(!spans.length)break;
  }
  for(const [a,b]of spans)if(b-a>tolerance)out.push({a:C.add(e.a,C.mul(d,a)),b:C.add(e.a,C.mul(d,b))});
 }return out;
}
function surfaceSelectionLines(ship,ids){
 const out=lineSet();if(!ship||!ids?.length||typeof C.surfacePatches!=='function')return out.out();
 const selected=new Set(ids);
 for(const patch of C.surfacePatches(ship)){if(!selected.has(patch.id)||!patch.exposed)continue;const lift=C.mul(patch.normal,ship.surfaces?.armorOnly===1?.02:Math.max(.02,(patch.config?.armor?.thickness||0)+.02));
  for(const e of surfaceBoundary(patch))out.seg(C.add(e.a,lift),C.add(e.b,lift),[104,230,255,255]);
 }
 return out.out();
}
// Initial placement chooses its parent from the tapped real surface. The
// explicit-parent variant remains available for subsequent face resolution:
// its miss stays a miss. Both use Core's semantic IDs and actual triangles.
function placementParentPatches(ship,parentStructureId){
 const host=parentStructureId==null?null:parentStructureId==='hull'?'hull':'p'+parentStructureId;
 if(ship._client){
  // The renderer must never launch the full ship's exposure survey from a
  // pointer event. Use the latest Worker survey, filtered before copying any
  // descriptors; a cold/mismatched survey waits for its asynchronous result.
  const proxy=ship._geoProxy;if(!Array.isArray(proxy?.surfaces)||proxy.surfacePartitions!==undefined&&proxy.surfacePartitions!==JSON.stringify(ship.surfaces?.partitions||null))return [];
  return host?proxy.surfaces.filter(p=>p.host===host):proxy.surfaces;
 }
 const patches=C.surfacePatches(ship,true);return host?patches.filter(p=>p.host===host):patches;
}
function placementSurfaceHits(ship,o,d,parents,patches,options){
 if(!o?.every(Number.isFinite)||!d?.every(Number.isFinite)||C.len(d)<1e-12)return [];
 const direction=C.norm(d),hits=[];
 for(const patch of patches){
  if(!parents.has(patch.host)||options.surfaceId&&patch.id!==options.surfaceId)continue;
  if(!options.includeOccluded&&!patch.exposed)continue;
  const T=options.includeOccluded?patch.triangles:patch.exposedTriangles??patch.triangles;
  const hit=C.rayTris(T,o,direction,options.maxDistance);
  if(!hit||options.maxDistance!=null&&hit.t>options.maxDistance)continue;
  const parent=parents.get(patch.host),parentStructureId=parent?.id??'hull';
  hits.push({...patch,point:hit.p,p:hit.p,n:hit.n,t:hit.t,distance:hit.t,part:parent,
   kind:parent?'part':'hull',parentStructureId,hostSurfaceId:patch.id});
 }
 hits.sort((a,b)=>a.distance-b.distance||a.id.localeCompare(b.id));
 return hits;
}
function placementSurveyReady(ship){const proxy=ship?._geoProxy;return Array.isArray(proxy?.surfaces)&&(proxy.surfacePartitions===undefined||proxy.surfacePartitions===JSON.stringify(ship.surfaces?.partitions||null));}
function placementAuthoringHullKey(ship){return C.publicJSON([ship.hull,ship.cuts||[],ship.subs||[],ship.trenches||[],ship.solidCuts||[],ship.hatches||[],(ship.fits||[]).filter(f=>C.isShipLauncher(f)&&C.shipLauncherConfig(f).embedded)]);}
function placementRayBeforeBounds(o,d,b,limit){return b?.length===6&&b.every(Number.isFinite)&&(fitRayStartsInside(o,b)||((C.rayAABB(o,d,b)?.t??Infinity)<limit));}
function placementAuthoringOccluded(ship,o,d,limit,options){
 // A cold pick must not construct hundreds of weapon meshes on the input
 // thread. Warm exact meshes decide visibility; a potentially closer cold
 // mesh conservatively waits rather than selecting through its bounds.
 for(const fit of ship.fits||[]){
  if(noModelFit(fit)||!C.FITS[fit.k])continue;
  const key=JSON.stringify([fit,C.fitSpec(fit),fit._store],(k,v)=>k.startsWith('_')?undefined:v),cached=FIT_RAY_CACHE.get(fit),known=FIT_RAY_BOUNDS.get(fit),bounds=known?.key===key?known.bounds:fitRayColdBounds(fit);
  if(!placementRayBeforeBounds(o,d,bounds,limit))continue;
  if(cached?.key!==key)return true;
  if(C.rayTris(cached.T,o,d,limit))return true;
 }
 for(const part of ship.parts||[]){
  if(part.id===options.excludePartId||C.isShapePart?.(part)||isStructuralPart(part)||!C.PARTS[part.k]||!part.c)continue;
  let bounds=C.partAABB(part);
  if(part.k==='engine'){
   // The skin may extend beyond the physical cylinder. Its authored corner
   // transform is cheap; decoding/building that skin on a pointer is not.
   const appearance=C.engineAppearance?.(part)||part,asset=meshAsset(appearance.skinAsset);
   if(asset&&C.referenceEnginePoint)for(const x of [-.50004,.50004])for(const y of [-.50004,.50004])for(const z of [-.50004,.50004]){const p=C.referenceEnginePoint(appearance,[x,y,z],asset);for(let a=0;a<3;a++){bounds[a]=Math.min(bounds[a],p[a]);bounds[a+3]=Math.max(bounds[a+3],p[a]);}}
  }
  if(!placementRayBeforeBounds(o,d,bounds,limit))continue;
  // Packed solids already have their real triangles. Ordinary primitives
  // have exact bounded ray tests; reference skins wait for their real mesh.
  const cached=part._packing?.tris||part._clip?.tris;
  if(cached){if(C.rayTris(cached,o,d,limit))return true;continue;}
  if(part.k==='engine'||part.skinAsset||part.weaponBody)return true;
  const hit=C.rayPart(o,d,part);if(hit&&hit.t<limit)return true;
 }
 return false;
}
const PLACEMENT_ACCEPTED_RAY_CACHE=new WeakMap();
const PLACEMENT_DRAFT_PREVIEWS=new WeakMap(),PLACEMENT_DRAFT_PREVIEW_RESULTS=new WeakMap();
function publishPlacementDraftPreview(ship,meshes){
 const prepared=PLACEMENT_DRAFT_PREVIEW_RESULTS.get(meshes);if(!prepared||prepared.source!==ship)return false;
 PLACEMENT_DRAFT_PREVIEWS.set(ship,prepared.entries);return true;
}
function placementRenderedDraftTriangles(ship,part){
 if(!part?.placement?.pendingGeometry||part.placement.validationFailed)return null;
 const record=PLACEMENT_DRAFT_PREVIEWS.get(ship)?.get(part.id);if(!record||record.inputKey!==C.placementPendingInputKey(part))return null;
 if(record.triangles)return record.triangles;
 const chunks=[record.value.preview,record.value.previewRef].filter(chunk=>chunk?.ni>0),count=chunks.reduce((n,chunk)=>n+chunk.ni*3,0);if(!count)return null;
 const triangles=new Float32Array(count);let cursor=0;
 for(const chunk of chunks)for(let i=0;i<chunk.ni;i++){const index=chunk.idx[i]*3;triangles[cursor++]=chunk.pos[index];triangles[cursor++]=chunk.pos[index+1];triangles[cursor++]=chunk.pos[index+2];}
 return record.triangles=triangles;
}

function placementAcceptedTriangles(ship,part){
 if(!C.placementCachedGeometryCurrent?.(ship,part))return null;
 const geometry=part._placementGeometry,key=JSON.stringify([part.c,part.yaw,part.pitch,part.roll,part.surfaceNormal]),old=PLACEMENT_ACCEPTED_RAY_CACHE.get(part);
 if(old?.geometry===geometry&&old.key===key)return old.triangles;
 const triangles=new Float64Array(geometry.local.length);for(let i=0;i<triangles.length;i+=3)triangles.set(C.worldStruct(part,Array.from(geometry.local.subarray(i,i+3))),i);
 PLACEMENT_ACCEPTED_RAY_CACHE.set(part,{geometry,key,triangles});return triangles;
}
function placementPendingBounds(part,ship){
 if(!part){const h=ship.hull;part={k:'struct',form:'hull',c:[h.L/2,h.H/2,0],s:[h.L,h.W,h.H],hullProfile:h};}
 if(!part.c?.every(Number.isFinite)||!part.s?.every(v=>Number.isFinite(v)&&v>0)||!isStructuralPart(part))return null;
 let points=[],local=null;const [l,w,h]=part.s,form=part.form||'trap';
 if(form==='mesh'&&Array.isArray(part.mesh?.v))local=part.mesh.v.map(v=>[v[0]*l,v[1]*h,v[2]*w]);
 else if(form==='reference')return C.refPartBounds?.(part)||null;
 else if(form==='hull'){
  const profile=part.hullProfile||{},rows=profile.stations||[],width=Math.max(1,profile.stern||0,profile.bowW||0,...rows.map(row=>Math.abs(row[1]||0))),height=Math.max(1,profile.bowH||0,...rows.map(row=>Math.abs(row[2]||0))),offset=Math.max(0,...rows.map(row=>Math.abs(row[3]||0)));
  for(const x of [-l/2,l/2])for(const y of [-h*(height/2+offset),h*(height/2+offset)])for(const z of [-w*width/2,w*width/2])points.push(C.worldStruct(part,[x,y,z]));
 }else if(['box','trap','wedge','cylinder','cone','dome','ellipsoid'].includes(form)){
  const angles=(part.angles||[]).map(v=>Math.abs(Math.tan(v*Math.PI/180))),x=l/2+Math.abs(part.offsetX||0)+h*Math.max(0,...angles.slice(0,2)),z=w/2+Math.abs(part.offsetZ||0)+h*Math.max(0,...angles.slice(2));
  for(const a of [-x,x])for(const b of [-h/2,h/2])for(const c of [-z,z])points.push(C.worldStruct(part,[a,b,c]));
 }else return null;
 if(local)points=local.map(point=>C.worldStruct(part,point));if(!points.length||points.some(point=>!point.every(Number.isFinite)))return null;
 const bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];for(const point of points)for(let a=0;a<3;a++){bounds[a]=Math.min(bounds[a],point[a]);bounds[a+3]=Math.max(bounds[a+3],point[a]);}return bounds;
}
function placementAuthoringHits(ship,o,d,parents,patches,options){
 const source=ship._placementSource||ship,proxy=ship._geoProxy,survey=placementSurveyReady(ship),rows=proxy?.placementBodies;
 if(!ship._client||!source._editorGeometryContext&&!PLACEMENT_DRAFT_PREVIEWS.has(source)||!o?.every(Number.isFinite)||!d?.every(Number.isFinite)||C.len(d)<1e-12)return [];
 const currentContext=ship._placementGeometryContext==null||ship._placementGeometryContext===source._editorGeometryContext,direction=C.norm(d),bodies=new Map((rows||[]).map(body=>[body.parentStructureId,body])),hits=[],unknown=[];
 for(const [host,parent]of parents){
  const id=parent?.id??'hull',body=bodies.get(id),partContext=parent?._placementResolvedGeometryContext,accepted=parent&&(currentContext||partContext!=null&&partContext===ship._placementGeometryContext)?placementAcceptedTriangles(source,parent):null,provisional=parent?placementRenderedDraftTriangles(source,parent):null,bodyCurrent=!parent?.placement?.pendingGeometry&&!parent?.placement?.validationFailed&&source._editorGeometryContext!=null&&currentContext&&body?.triangles?.length&&(!parent||parent._editorGeometryContext===source._editorGeometryContext)&&(!parent?._placementGeometry||!parent.placement/* 2026-11-26 a structure with no placement record (the primary hull structure: it was never placed on anything) carries a solid that is not an accepted placement; the Worker's body with the same source key is its current shape. It was taken as unknown, and every placement tap whose line of sight met its bounds first was dropped: nothing could be placed on a hull structure's own skin (user report 2026-11-26「船体の曲面にタップしても配置できない」) */||!!accepted)&&body.sourceKey===(parent?C.publicJSON(parent):placementAuthoringHullKey(source));
  const semantic=!parent?.placement?.pendingGeometry&&!parent?.placement?.validationFailed&&source._editorGeometryContext!=null&&survey&&currentContext&&(bodyCurrent||!rows&&!accepted)&&(!parent?true:!parent._placementGeometry||!parent.placement||!!accepted),selected=semantic?patches.filter(patch=>patch.host===host):[];
  if(selected.length){hits.push(...placementSurfaceHits(ship,o,d,new Map([[host,parent]]),selected,options));continue;}
  // A complete survey with an unchanged known parent is authoritative even
  // if that parent has no exposed patch. New accepted solids are different:
  // their real Worker geometry is useful before the next survey catches up.
  if(options.surfaceId||semantic&&bodyCurrent)continue;
  // The Worker's body, when it is the current one, comes before the part's carried solid: the carried solid of a
  // structure is its shape before the ship-level cuts, and before the survey arrives a tap would land on a face a
  // cut has taken away (high review 2026-11-15). A newly accepted solid has no current body yet and is used as before.
  const triangles=provisional||(!survey&&bodyCurrent?body.triangles:null)||accepted;
  if(triangles){const hit=C.rayTris(triangles,o,direction,options.maxDistance);if(hit)hits.push({host,point:hit.p,p:hit.p,n:hit.n,t:hit.t,distance:hit.t,part:parent,kind:parent?'part':'hull',parentStructureId:id,semanticPending:true,...(provisional?{provisional:true}:{} )});}
  else if(!semantic||!selected.length&&!bodyCurrent)unknown.push(placementPendingBounds(parent,source));
 }
 hits.sort((a,b)=>a.distance-b.distance||String(a.parentStructureId).localeCompare(String(b.parentStructureId)));
 const distance=hits[0]?.distance??options.maxDistance??Infinity;
 if(unknown.some(bounds=>!bounds||placementRayBeforeBounds(o,direction,bounds,distance)))return [];
 if(hits[0]?.semanticPending&&!options.includeOccluded&&placementAuthoringOccluded(source,o,direction,distance,options))return [];
 return hits;
}
function structureSurfaceCandidates(ship,o,d,parentStructureId,options={}){
 if(!ship||parentStructureId==null||parentStructureId===options.excludePartId)return [];
 const source=ship._placementSource||ship,parent=parentStructureId==='hull'?null:source.parts.find(p=>p.id===parentStructureId&&(C.isShapePart?.(p)||isStructuralPart(p)));
 if(parentStructureId!=='hull'&&!parent||parentStructureId==='hull'&&ship.hull.assembly)return [];
 const parents=new Map([[parent?'p'+parent.id:'hull',parent]]),patches=placementParentPatches(ship,parentStructureId);
 if(ship._client&&(Array.isArray(ship._geoProxy?.placementBodies)||!placementSurveyReady(ship)||parent?._placementGeometry||parent?.placement?.pendingGeometry))return placementAuthoringHits(ship,o,d,parents,patches,options);
 return placementSurfaceHits(ship,o,d,parents,patches,options);
}
function placementSurfaceCandidates(ship,o,d,options={}){
 if(!ship)return [];const source=ship._placementSource||ship,parents=new Map();
 if(!ship.hull.assembly&&options.excludePartId!=='hull')parents.set('hull',null);
 for(const part of source.parts)if(part.id!==options.excludePartId&&part.k!=='thruster'/* 2026-12-10 see-through: nothing is mounted on a thruster (extra review) */&&(C.isShapePart?.(part)||isStructuralPart(part)))parents.set('p'+part.id,part);
 const patches=placementParentPatches(ship);
 if(ship._client&&(Array.isArray(ship._geoProxy?.placementBodies)||!placementSurveyReady(ship)||[...parents.values()].some(part=>part?._placementGeometry||part?.placement?.pendingGeometry)))return placementAuthoringHits(ship,o,d,parents,patches,options);
 return placementSurfaceHits(ship,o,d,parents,patches,options);
}
const PLACEMENT_COLORS=Object.freeze({pending:[105,195,220,255],valid:[95,196,138,255],invalid:[236,106,92,255],disconnected:[236,106,92,255]});
const PLACEMENT_FIT_MESH_CACHE=new WeakMap();
function placementFittingMesh(ship,fit){
 const empty=()=>new Geo(16);if(!fit||!C.FITS[fit.k]||noModelFit(fit))return empty();
 const key=JSON.stringify([fit,C.fitSpec(fit),fit._store],(k,v)=>k.startsWith('_')?undefined:v),cached=PLACEMENT_FIT_MESH_CACHE.get(fit);if(cached?.key===key)return cached.mesh;
 // Use the installed-fitting mesh builders, including automatic foundations,
 // manual pedestals, authored turret joints and command pods. A fleet draw's
 // temporary skip sets must not remove a body or pedestal from the ghost.
 const model=ship||{fits:[fit],parts:[],paint:'imperial'},body=FIT_SKIP_BODY,ped=FIT_SKIP_PED,mesh=empty();let sources;
 try{FIT_SKIP_BODY=FIT_SKIP_PED=null;sources=[meshFits(model,null,null,[fit]),meshReferenceFits(model,null,[fit])];}finally{FIT_SKIP_BODY=body;FIT_SKIP_PED=ped;}
 for(const source of sources)if(source.ni)appendGeo(mesh,source);
 PLACEMENT_FIT_MESH_CACHE.set(fit,{key,mesh});FIT_RAY_SOURCES.set(fit,{key,meshes:sources});return mesh;
}
function placementDiagnosticLines(ship,diagnostics){
 const lines=lineSet();if(!ship||!diagnostics)return lines.out();
 const {parentStructureId,part,effectivePart,surfaceId,contactSide}=diagnostics;
 const item=effectivePart||part,fit=diagnostics.fit||(diagnostics.list==='fits'||diagnostics.entityKind==='fit'||item&&!C.PARTS[item.k]&&C.FITS[item.k]?item:null);
 const color=PLACEMENT_COLORS[diagnostics.status]||PLACEMENT_COLORS.pending;let selectedPatch=null;
 if(parentStructureId!=null)for(const patch of placementParentPatches(ship,parentStructureId)){
  if(patch.host!==(parentStructureId==='hull'?'hull':'p'+parentStructureId)||!patch.exposed)continue;
  const selected=patch.id===surfaceId,tone=selected?[255,202,104,255]:[115,170,240,200];if(selected)selectedPatch=patch;
  for(const edge of surfaceBoundary(patch))lines.seg(edge.a,edge.b,tone);
 }
 const preview=fit?null:effectivePart||part,T=diagnostics.effectiveTriangles;
 if(fit)lines.fit(fit,color,ship);else if(T?.length)lines.triangles(T,color);else if(preview)lines.part(preview,color,ship);
 // Only the requested contact side is emphasized. This is an orientation aid,
 // not a fabricated contact surface; connectivity is the strict Core result.
 if(preview&&contactSide&&C.isShapePart(preview)){
  const local={bottom:[0,-1,0],top:[0,1,0],fore:[1,0,0],aft:[-1,0,0],port:[0,0,-1],stbd:[0,0,1],front:[1,0,0],back:[-1,0,0],left:[0,0,-1],right:[0,0,1]}[contactSide];
  if(local||diagnostics.contactNormal||contactSide==='side'&&selectedPatch){const frame=C.structFrame(preview),normal=diagnostics.contactNormal||(local?C.add(C.add(C.mul(frame.fw,local[0]),C.mul(frame.up,local[1])),C.mul(frame.rt,local[2])):C.mul(selectedPatch.normal,-1)),triangles=T||C.structTriangles(preview);
   const faces=[];for(let i=0;i+8<triangles.length;i+=9){const a=triangles.slice(i,i+3),b=triangles.slice(i+3,i+6),c=triangles.slice(i+6,i+9),n=C.norm(C.cross(C.sub(b,a),C.sub(c,a)));if(C.dot(n,normal)>.5)faces.push([a,b,c]);}for(const [a,b] of featureEdges(faces))lines.seg(a,b,[255,202,104,255]);/* 2026-11-30 the contact face's outline: each shared edge once, none between faces within 1° (regression review) */
  }
 }
 if(diagnostics.contactTriangles?.length)lines.triangles(diagnostics.contactTriangles,[135,234,195,255]);
 for(const polygon of diagnostics.contactRegions||diagnostics.contact?.regions||[]){if(!Array.isArray(polygon)||polygon.length<3||!polygon.every(p=>p?.length===3&&p.every(Number.isFinite)))continue;for(let i=0;i<polygon.length;i++)lines.seg(polygon[i],polygon[(i+1)%polygon.length],[135,234,195,255]);}
 const extent=fit?C.fitAABB(fit):preview?C.partAABB(preview):null,radius=extent?Math.max(.01,Math.min(...[0,1,2].map(i=>extent[i+3]-extent[i]))*.025):.1;
 for(const p of diagnostics.contactPoints||[])if(p?.length===3&&p.every(Number.isFinite))lines.cross(p,radius,[135,234,195,255]);
 for(const p of diagnostics.disconnectedParts||[]){const item=typeof p==='object'?p:ship.parts.find(q=>q.id===p);if(item)lines.part(item,PLACEMENT_COLORS.disconnected,ship);}
 for(const f of diagnostics.disconnectedFits||[]){const item=typeof f==='object'?f:ship.fits.find(q=>q.id===f);if(item)lines.fit(item,PLACEMENT_COLORS.disconnected,ship);}
 return lines.out();
}
function placementGhostMesh(ship,diagnostics){
 const mesh=new Geo(64);if(!ship||!diagnostics||diagnostics.showMesh===false)return mesh;
 const item=diagnostics.effectivePart||diagnostics.part,fit=diagnostics.fit||(diagnostics.list==='fits'||diagnostics.entityKind==='fit'||item&&!C.PARTS[item.k]&&C.FITS[item.k]?item:null);
 if(fit){appendGeo(mesh,placementFittingMesh(ship,fit));const color=PLACEMENT_COLORS[diagnostics.status]||PLACEMENT_COLORS.pending;for(let i=0;i<mesh.n;i++)mesh.col.set(color,i*4);return mesh;}
 const p=diagnostics.effectivePart||diagnostics.part,color=(PLACEMENT_COLORS[diagnostics.status]||PLACEMENT_COLORS.pending).slice(0,3);
 const T=diagnostics.effectiveTriangles||p?._packing?.tris||p?._clip?.tris||(p&&C.isShapePart(p)?C.structTriangles(p):null);
 if(T?.length){triangleMesh(mesh,T,color,36);return mesh;}
 // Fixed machinery uses the very same part mesher as the installed model.
 // Do not substitute its clearance box for the apparatus itself.
 if(p){const groups={};for(const k of ['struct','plate','gen','shield','hyper','interior','engine','plant','nozzle','hangar'])groups[k]=mesh;meshOnePart(groups,p,ship,{coded:true,preview:false},[]);const reference=meshReferenceParts(ship,null,[p]);for(const name of ['refStruct','refEngine','refPlant'])if(reference[name].ni)appendGeo(mesh,reference[name]);for(let i=0;i<mesh.n;i++)mesh.col.set([...color,255],i*4);}
 return mesh;
}
function surfaceSeed(id,seed){let h=(seed||0)|0;for(const ch of String(id))h=Math.imul(h^ch.charCodeAt(0),16777619);return h>>>0;}
function surfaceHostPaint(ship,patch){
 const p=patch._part||(/^p\d+$/.test(patch.host)?ship.parts.find(p=>p.id===+patch.host.slice(1)):null);
 if(p?.paint)return hex(p.paint);
 if(p)return (ship.paint==='dark'?STRUCT_DARK:ship.paint==='cis'?STRUCT_CIS:STRUCT_PAINT).slice();
 return (ship.paint==='dark'?[103,116,129]:ship.paint==='cis'?HULL_CIS:PAINT).slice();
}
function surfacePaintTone(paint,factor){return paint.map(c=>Math.round(C.clamp(c*factor,0,255)));}
function surfaceEquipmentPaint(paint,color,feature,port){
 if(port)return color;
 if(/recess/.test(feature))return surfacePaintTone(paint,.52);
 const brightness=(color[0]+color[1]+color[2])/3;
 return surfacePaintTone(paint,C.clamp(.92+(brightness-113)*.0019,.79,1.04));
}
// A semantic split does not create a structural wall. Remove only the
// collinear shared interval when both siblings expose the same recessed space.
function surfaceEquipmentReveals(row,plans){
 const neighbors=plans.filter(q=>q!==row&&q.host===row.host&&q.config.functionMode==='equipment'&&Math.abs(q.visualDepth-row.visualDepth)<1e-5&&C.dot(q.patch.normal,row.patch.normal)>1-1e-6);
 return surfaceUncoveredEdges(row.boundary,neighbors.flatMap(q=>q.boundary),1e-4);
}
function surfaceLayerFrame(patch){
 const normal=C.norm(patch.normal),up=C.sub([0,1,0],C.mul(normal,normal[1])),vertical=C.len(up)>.08,v=vertical?C.norm(up):C.norm(C.sub([0,0,1],C.mul(normal,normal[2])));let u=C.norm(C.cross(v,normal));
 if(Math.abs(u[0])>.05?u[0]<0:u[2]<0)u=C.mul(u,-1);
 return {u,v,normal,vertical};
}
function surfaceLayerBases(patches){
 const out=new Map();for(const p of patches){const id=p.baseId||p.id;let b=out.get(id);if(!b){const f=surfaceLayerFrame(p);out.set(id,b={...f,minU:Infinity,maxU:-Infinity,minV:Infinity,maxV:-Infinity,minY:Infinity,maxY:-Infinity});}const T=surfaceTriangles(p,false);for(let i=0;i<T.length;i+=3){const q=T.slice(i,i+3),x=C.dot(q,b.u),y=C.dot(q,b.v);b.minU=Math.min(b.minU,x);b.maxU=Math.max(b.maxU,x);b.minV=Math.min(b.minV,y);b.maxV=Math.max(b.maxV,y);b.minY=Math.min(b.minY,q[1]);b.maxY=Math.max(b.maxY,q[1]);}}
 return out;
}
// Allocate a bounded visual budget before drawing any face. A small floor and
// area-weighted remainder keep late/short/aft faces from being starved by a
// large earlier wall. Largest-remainder rounding preserves the global cap.
function surfaceVisualShares(patches,total,floor){
 const out=new Map();if(!patches.length||!total)return out;const base=Math.min(floor,Math.floor(total/patches.length)),remaining=total-base*patches.length,weight=patches.reduce((n,p)=>n+Math.max(.001,p.exposedArea??p.area),0),fractions=[];let used=0;
 for(let i=0;i<patches.length;i++){const p=patches[i],exact=remaining*Math.max(.001,p.exposedArea??p.area)/weight,q=base+Math.floor(exact);out.set(p.id,q);used+=q;fractions.push({id:p.id,rest:exact-Math.floor(exact),i});}
 fractions.sort((a,b)=>b.rest-a.rest||a.i-b.i);for(let i=0;i<total-used;i++){const id=fractions[i%fractions.length].id;out.set(id,out.get(id)+1);}return out;
}
// Physical service cells never form visible tiles. This face-wide service field
// is neutral scenery: its shelves, cases and conduits add zero capacity. Small
// working faces are owned by the installed common device beside them, so local
// damage, selection and S-foil ownership still refer to real design entities.
function surfaceEquipmentField(ship,patch,cells,style,detail,extraBudget,fieldBudget,config,face,base){
 const frame=base||surfaceLayerFrame(patch),{u,v,normal}=frame,T=surfaceTriangles(patch),origin=patch.center,uv=p=>{const q=C.sub(p,origin);return [C.dot(q,u),C.dot(q,v),C.dot(q,normal)];},tris=[],baseHeight=base?base.maxV-base.minV:Math.sqrt(patch.area),relief=Math.max(.02,Math.min(patch.depth||30,style.depth>0?Math.min(30,style.depth):Math.min(16,Math.max(1.2,baseHeight*.16),(patch.depth||30)*.32))),recess=surfaceRecess(ship,patch,relief),frontT=recess.frontTriangles;
 for(let i=0;i+8<frontT.length;i+=9){const t=[frontT.slice(i,i+3),frontT.slice(i+3,i+6),frontT.slice(i+6,i+9)].map(p=>[...uv(p),uv(recess.pointAt(p))[2]]);t.bounds=[Math.min(...t.map(p=>p[0])),Math.min(...t.map(p=>p[1])),Math.max(...t.map(p=>p[0])),Math.max(...t.map(p=>p[1]))];tris.push(t);}
 const points=tris.flat(),lo=[Math.min(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1]))],hi=[Math.max(...points.map(p=>p[0])),Math.max(...points.map(p=>p[1]))],blocked=[],host=/^p\d+$/.test(patch.host)?+patch.host.slice(1):patch.host,random=rng(surfaceSeed(patch.id+'|field',style.seed)),field=[],boxes=[],devices=[],paint=surfaceHostPaint(ship,patch);
 const at=(x,y,z)=>C.add(origin,C.add(C.add(C.mul(u,x),C.mul(v,y)),C.mul(normal,z)));
 const clip=(poly,axis,limit,sign)=>{const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=(a[axis]-limit)*sign,db=(b[axis]-limit)*sign;if(da>=-1e-8)out.push(a);if((da<0)!==(db<0)){const t=da/(da-db);out.push(a.map((q,j)=>q+(b[j]-q)*t));}}return out;};
 const reserve=(b,pad=0,rotation=false)=>{if(!b?.every(Number.isFinite))return;const P=[];for(let i=0;i<8;i++)P.push(uv([b[i&1?3:0],b[i&2?4:1],b[i&4?5:2]]));if(Math.min(...P.map(p=>p[2]))>6||Math.max(...P.map(p=>p[2]))<-.1)return;let a=[Math.min(...P.map(p=>p[0]))-pad,Math.min(...P.map(p=>p[1]))-pad,Math.max(...P.map(p=>p[0]))+pad,Math.max(...P.map(p=>p[1]))+pad];if(rotation){const cx=(a[0]+a[2])/2,cy=(a[1]+a[3])/2,r=Math.max(a[2]-a[0],a[3]-a[1])*.56;a=[cx-r,cy-r,cx+r,cy+r];}blocked.push(a);};
 for(const f of surfaceRenderFits(ship))if(!f.float&&!f.surfaceUnplaced)reserve(C.fitAABB(f),embeddedSurfaceFit(f)?.12:.24,!embeddedSurfaceFit(f));
 for(const h of ship.hatches||[])reserve(C.openingBounds(ship,h),.18);
 for(const p of ship.parts||[])if(!p.surfacePatch&&['engine','nozzle','sensor'].includes(p.k))reserve(C.partAABB(p),.25);
 // Integrating clipped triangle area, rather than checking only four corners,
 // keeps even a small internal opening clear of a much larger service shelf.
 const space=b=>{if(!(b[2]>b[0]&&b[3]>b[1])||b[0]<lo[0]-1e-6||b[1]<lo[1]-1e-6||b[2]>hi[0]+1e-6||b[3]>hi[1]+1e-6||blocked.some(a=>b[2]>a[0]&&b[0]<a[2]&&b[3]>a[1]&&b[1]<a[3]))return null;let area=0,height=-Infinity,ceiling=Infinity,floor=-Infinity;
  for(const tri of tris){const a=tri.bounds;if(a[2]<b[0]||a[0]>b[2]||a[3]<b[1]||a[1]>b[3])continue;let p=tri;for(const [axis,limit,sign]of [[0,b[0],1],[0,b[2],-1],[1,b[1],1],[1,b[3],-1]]){p=clip(p,axis,limit,sign);if(p.length<3)break;}if(p.length<3)continue;let area2=0;for(let i=0;i<p.length;i++){const q=p[i],r=p[(i+1)%p.length];area2+=q[0]*r[1]-q[1]*r[0];height=Math.max(height,q[2]);ceiling=Math.min(ceiling,q[2]);floor=Math.max(floor,q[3]);}area+=Math.abs(area2)*.5;}
  if(area<(b[2]-b[0])*(b[3]-b[1])*(1-1e-6))return null;
  if(patch.exposedTriangles==null&&patch.exposedArea<patch.area*.999){for(const [x,y]of [[b[0],b[1]],[b[2],b[1]],[b[0],b[3]],[b[2],b[3]],[(b[0]+b[2])/2,(b[1]+b[3])/2]]){const p=C.add(origin,C.add(C.add(C.mul(u,x),C.mul(v,y)),C.mul(normal,height+2))),hit=C.surfacePick(ship,p,C.mul(normal,-1));if(hit?.id!==patch.id)return null;}}
  return {height,ceiling:ceiling-.012,floor:floor+.008};
 };
 const checkOwner=ship.solidCuts?.length||patch._part?.mesh||['outline','shell','arc'].includes(patch._part?.form),inside=p=>patch._part?C.inPart(patch._part,p):C.inHull(ship,p);
 const piece=(target,feature,x,y,w,h,z,d,color,ownerId=host,role=null,type='box',opts={})=>{if(target===field&&field.length>=fieldBudget)return null;const bounds=[x-w/2,y-h/2,x+w/2,y+h/2],s=space(bounds);if(!s||s.ceiling-s.floor<.006)return null;d=Math.min(d,s.ceiling-s.floor);const center=C.clamp(s.height-relief+z,s.floor+d/2,s.ceiling-d/2),q={feature,type,ownerId,role,center:at(x,y,center),u,v,normal,size:[w,h,d],bounds,color:surfaceEquipmentPaint(paint,color,feature,opts.port),...opts};
  if(checkOwner)for(const a of [-1,1])for(const b of [-1,1])for(const c of [-1,1])if(!inside(at(x+a*w/2,y+b*h/2,center+c*d/2)))return null;
  target.push(q);return q;};
 const grey=()=>{const a=Math.round(90+random()*35);return [a,a+5,a+10];};
 // Coarse face regions guide category inlays without defining real parts.
 const strata=[],pitch=C.clamp(6.4+Math.log2(Math.max(1,ship.hull.L/80))*.9,6.4,12.6),slab=C.clamp(pitch*.06,.14,.38),worldU=C.dot(origin,u),worldV=C.dot(origin,v);
 const mergeIntervals=list=>{list.sort((a,b)=>a[0]-b[0]);const out=[];for(const p of list){const q=out.at(-1);if(q&&p[0]<=q[1]+1e-5)q[1]=Math.max(q[1],p[1]);else out.push(p.slice());}return out;};
 const slice=y=>{const list=[];for(const tri of tris){const xs=[];for(let j=0;j<3;j++){const a=tri[j],b=tri[(j+1)%3];if(Math.abs(a[1]-y)<1e-7)xs.push(a[0]);if((a[1]<y)!==(b[1]<y)){const t=(y-a[1])/(b[1]-a[1]);xs.push(a[0]+(b[0]-a[0])*t);}}if(xs.length>1)list.push([Math.min(...xs),Math.max(...xs)]);}return mergeIntervals(list);};
 const band=(y,h)=>{const low=y-h/2,high=y+h/2,ys=[low+1e-5,high-1e-5,y];for(const tri of tris)for(const p of tri)if(p[1]>low&&p[1]<high)ys.push(p[1]-1e-5,p[1]+1e-5);let spans=null;for(const yy of ys){const row=slice(yy),next=[];if(spans==null){spans=row;continue;}for(const a of spans)for(const b of row){const l=Math.max(a[0],b[0]),r=Math.min(a[1],b[1]);if(r-l>.04)next.push([l,r]);}spans=mergeIntervals(next);if(!spans.length)break;}for(const q of blocked)if(q[3]>low&&q[1]<high){const next=[];for(const p of spans||[]){if(q[0]>p[0])next.push([p[0],Math.min(p[1],q[0])]);if(q[2]<p[1])next.push([Math.max(p[0],q[2]),p[1]]);}spans=next.filter(p=>p[1]-p[0]>.08);}return spans||[];};
 // Relief follows the face's own tangent frame. Even a tilted block carries
 // long, shallow horizontal courses rather than projecting deep shelves from
 // its normal. The backing and bevel facets form one opened low-poly skin.
 const deck=(feature,x,Y,w,h,back,front,color)=>{
  const y=frame.vertical?(Y-origin[1])/Math.max(.08,v[1]):Y-worldV;
  return piece(field,feature,x,y,w,h,(back+front)/2,front-back,color,host,null,'relief',{stratum:true,level:Y});
 };
 const lowLevel=base?(frame.vertical?base.minY:base.minV):lo[1]+(frame.vertical?origin[1]:worldV),highLevel=base?(frame.vertical?base.maxY:base.maxV):hi[1]+(frame.vertical?origin[1]:worldV),levels=[];
 for(let Y=Math.ceil((lowLevel+slab)/pitch)*pitch;Y<highLevel-slab;Y+=pitch)levels.push(Y);for(const Y of [lowLevel+slab/2,highLevel-slab/2])if(!levels.some(q=>Math.abs(q-Y)<slab*2))levels.push(Y);levels.sort((a,b)=>a-b);
 const floorRows=[];
 if(fieldBudget>0){
  const baseMinU=base?.minU??lo[0]+worldU,baseMaxU=base?.maxU??hi[0]+worldU,macro=C.clamp(ship.hull.L*.08,24,80),maxFloor=Math.max(levels.length,Math.floor(fieldBudget*.48));
  for(const Y of levels){const y=frame.vertical?(Y-origin[1])/Math.max(.08,v[1]):Y-worldV,extent=slab,spans=band(y,extent),R=rng(surfaceSeed((patch.baseId||patch.id)+'|floor|'+Y.toFixed(4),style.seed)),profiles=[];let a=baseMinU;
   while(a<baseMaxU-.01){const b=Math.min(baseMaxU,a+macro*(.7+R()*.7)),front=(.67+R()*.28)*relief;profiles.push([a,b,front]);a=b;}
   for(const span of spans){const parts=[];for(const profile of profiles){const a=Math.max(span[0],profile[0]-worldU)+.012,b=Math.min(span[1],profile[1]-worldU)-.012;if(b-a>.12)parts.push([a,b,profile[2]]);}if(field.length+parts.length>maxFloor&&span[1]-span[0]>.2){parts.length=0;parts.push([span[0]+.012,span[1]-.012,relief*.82]);}
    for(const [a,b,front]of parts){const q=deck('stratum-floor',(a+b)/2,Y,b-a,slab,relief*.025,front,[130,139,147]);if(q){strata.push({level:Y,width:b-a,center:q.center.slice(),front});floorRows.push({Y,y,a,b,front});}}
   }
  }
  // Long floor edges carry a narrow lip; the bays behind remain genuinely open.
  for(const p of floorRows){if(field.length>=fieldBudget*.60)break;deck('stratum-lip',(p.a+p.b)/2,p.Y+slab*.24,p.b-p.a,slab*.44,Math.max(relief*.03,p.front-.14),p.front+.025,[144,151,157]);}
  // Irregular machine banks occupy most bays near their deck fronts. Some
  // banks step far inward, leaving real recesses between the machinery itself.
  const minY=lo[1]+.12,maxY=hi[1]-.12,localPitch=frame.vertical?pitch/Math.max(.08,v[1]):pitch;
  for(let y=minY+localPitch*.49;y<maxY-localPitch*.22;y+=localPitch){const h=Math.min(localPitch*.82,maxY-y+localPitch*.28),spans=band(y,h),R=rng(surfaceSeed((patch.baseId||patch.id)+'|bay|'+Math.round((y+worldV)/localPitch),style.seed));
   for(const span of spans){let x=span[0]+.12;while(x<span[1]-.7&&field.length<fieldBudget*.86){x+=.18+R()*localPitch*.35;const w=Math.min((2.0+R()*4.2)*localPitch,span[1]-x-.14);if(w<.6)break;const ht=h*(.66+R()*.33),cy=y+(R()-.5)*(h-ht),back=relief*(.05+R()*.17),front=relief*(R()<.20?.43+R()*.19:.79+R()*.19);piece(field,'stratum-machinery',x+w/2,cy,w,ht,(back+front)/2,front-back,grey(),host,null,'box',{recess:true});
    x+=w+.18+R()*localPitch*.35;
   }}
  }
  // Broad raised plateaus interrupt the courses with larger machinery masses.
  for(let x=lo[0]+macro*.32;x<hi[0]-localPitch&&field.length<fieldBudget*.96;x+=macro*(.70+random()*.85)){const h=Math.min(localPitch*(.65+random()*.55),(hi[1]-lo[1])*.78),w=Math.min(localPitch*(2.4+random()*2.6),hi[0]-x-.12),y=lo[1]+h/2+.12+random()*Math.max(0,hi[1]-lo[1]-h-.24),back=relief*(.10+random()*.16),front=relief*(.87+random()*.11);piece(field,'stratum-core',x+w/2,y,w,h,(back+front)/2,front-back,[128,136,144],host,null,'box',{recess:true});}

 }
 if(face?.aggregate){
  // Functional paint is distributed across the generated face, not repeated
  // once per saved slot or common-network adapter. Capacity stays in Core.
  const roles=['cooling','sensors','habitation'].map(role=>({role,...face.categories?.[role]})).filter(q=>q.occupiedArea>0&&Number.isFinite(q.roleid)),cases=field.filter(q=>['stratum-machinery','stratum-core'].includes(q.feature)&&q.recess).map(q=>({q,rank:surfaceSeed(q.bounds.join('|'),style.seed)})).sort((a,b)=>a.rank-b.rank).map(p=>p.q),total=roles.reduce((n,q)=>n+q.occupiedArea,0),coverage=C.clamp(total/Math.max(.001,patch.exposedArea??patch.area),0,1),count=Math.min(96,cases.length,Math.max(roles.length,Math.round(cases.length*coverage))),weights=roles.map(()=>0);
  cells=[];for(let i=0;i<count&&roles.length;i++){let pick=i<roles.length?i:0;if(i>=roles.length){for(let j=0;j<roles.length;j++){weights[j]+=roles[j].occupiedArea/total;if(weights[j]>weights[pick])pick=j;}weights[pick]-=1;}const role=roles[pick],q=cases[i],point=q.center.slice();cells.push({id:role.roleid,aggregate:true,cell:'visual:'+role.role+':'+i,role:role.role,k:role.role==='cooling'?config.equipment.kind:role.role==='sensors'?'sensor':'habitat',point,w:q.size[0]*.85,h:q.size[1]*.85,depth:relief});}
 }
 const frontAt=b=>field.reduce((z,p)=>p.bounds[2]>b[0]&&p.bounds[0]<b[2]&&p.bounds[3]>b[1]&&p.bounds[1]<b[3]?Math.max(z,C.dot(C.sub(p.center,origin),normal)+(Math.abs(C.dot(p.u,normal))*p.size[0]+Math.abs(C.dot(p.v,normal))*p.size[1]+Math.abs(C.dot(p.normal,normal))*p.size[2])/2):z,-Infinity);
 for(const cell of cells){if(!cell.point?.every(Number.isFinite)||!(cell.w>0&&cell.h>0))continue;const point=cell.point.slice(),local=uv(point),r=rng(surfaceSeed(patch.id+'|'+cell.cell,style.seed)),hardware=[],variant=Math.floor(r()*4),item={id:cell.id,cell:cell.cell,role:cell.role,kind:cell.k||cell.kind,variant,point,center:point.slice(),u,v,normal,size:[cell.w,cell.h,cell.depth],depth:cell.depth,hardware,micro:[]};devices.push(item);
  // Guns use only the compact embedded apertures in meshFits. The surrounding
  // field leaves their actual opening clear without drawing a turret body.
  if(cell.role==='weapons')continue;
  let workLift=0,cueScale=1,cueCenter=local;const group=(w,h)=>{cueScale=cell.aggregate?Math.min(3.2,cell.w*.9/w,cell.h*.9/h):1;const W=w*cueScale,H=h*cueScale;for(let k=0;k<14;k++){const x=local[0]+(r()-.5)*Math.max(.02,cell.w-W-.04),y=local[1]+(r()-.5)*Math.max(.02,cell.h-H-.04),b=[x-W/2,y-H/2,x+W/2,y+H/2],s=space(b);if(s){workLift=Math.max(0,frontAt(b)-s.height+relief-.62);cueCenter=[x,y];return [x,y];}}return null;};
  const add=(feature,x,y,w,h,z,d,color,type='box',opts={})=>piece(hardware,feature,cueCenter[0]+(x-cueCenter[0])*cueScale,cueCenter[1]+(y-cueCenter[1])*cueScale,w*cueScale,h*cueScale,z+workLift,d,color,cell.id,cell.role,'inlay',{...opts,...(opts.radius?{radius:opts.radius*cueScale}:{})});
  if(cell.role==='cooling')for(let q=0;q<1+variant%2;q++){const w=.65+r()*1.25,h=.35+r()*.9,p=group(w,h);if(!p)continue;const [x,y]=p;add('cooling-recess',x,y,w,h,.74,.08,[60,74,85]);const count=4+Math.floor(r()*5),vertical=variant===2;for(let i=0;i<count;i++)add('cooling-grille',x+(vertical?(i/(count-1)-.5)*w*.87:0),y+(vertical?0:(i/(count-1)-.5)*h*.80),vertical?w/count*.30:w*.90,vertical?h*.90:h/count*.31,.81,.07,[127,141,151]);}
  else if(cell.role==='sensors'){const size=.55+r()*.95,p=group(size,size);if(p){const [x,y]=p;if(variant===0||variant===3)add('sensor-array',x,y,size,size,.86,.30,[139,153,164],'dish',{radius:size/2});else{add('sensor-array',x,y,size,size*(variant===1?.57:1),.76,.10,[72,90,106]);const count=variant===1?4:3;for(let i=0;i<count;i++)add('sensor-element',x+(i-(count-1)/2)*size/count*.9,y,size/count*.47,size*(variant===1?.37:.72),.84,.065,[138,154,168]);}}}
  else if(cell.role==='habitation')for(let bank=0;bank<1+variant%3;bank++){const width=1.1+r()*1.35,p=group(width,.32);if(!p)continue;const [x,y]=p;add('window-recess',x,y,width,.27,.78,.05,[46,59,70]);const count=3+Math.floor(r()*4);for(let i=0;i<count;i++){const lit=r()>.22;add('habitation-window',x+(i-(count-1)/2)*width*.84/count,y,width*.64/count,.17,.825,.025,lit?[232,218,169]:[75,84,92],'box',{port:lit});}}
 }
 // Density controls only a few large surface inlays, independently of
 // functional capacity and the continuous base relief.
 const housings=field.filter(p=>['stratum-machinery','stratum-core'].includes(p.feature)),extras=Math.min(extraBudget,Math.round(housings.length*C.clamp(style.density??0,0,1)*detail*.6));
 for(let i=0;i<extras*3&&boxes.length<extras&&housings.length;i++){const parent=housings[Math.floor(random()*housings.length)],b=parent.bounds,w=Math.min(10,(b[2]-b[0])*(.35+random()*.35)),h=Math.min(3,(b[3]-b[1])*(.25+random()*.35)),x=b[0]+w/2+random()*(b[2]-b[0]-w),y=b[1]+h/2+random()*(b[3]-b[1]-h),d=.055+random()*.12;
  const s=space([x-w/2,y-h/2,x+w/2,y+h/2]);if(s)piece(boxes,'service-detail',x,y,w,h,C.dot(C.sub(parent.center,origin),normal)+parent.size[2]/2-s.height+relief+d/2,d,grey(),host,null,'relief');
 }
 // Irregular stacked deck blocks carry the silhouette. The space between
 // them is a single recessed machinery panel, detailed by a shared texture,
 // not hundreds of individually tessellated cabinets, fins and pipes.
 const reliefFaces=[],skinBuckets=new Map(),gridSeed=patch.baseId||patch.id,targetCells=Math.max(4,Math.floor((base?.fieldBudget??fieldBudget)/28));let gridHeight=pitch,gridWidth=gridHeight*4.5;
 const axisAt=(i,axis)=>i*(axis?gridHeight:gridWidth);
 const axisIndex=(x,axis)=>Math.floor(x/(axis?gridHeight:gridWidth));
 const gridCells=()=> (axisIndex(base?.maxU??hi[0]+worldU,0)-axisIndex(base?.minU??lo[0]+worldU,0)+1)*(axisIndex(base?.maxV??hi[1]+worldV,1)-axisIndex(base?.minV??lo[1]+worldV,1)+1);
 for(let step=0;step<80&&gridCells()>targetCells;step++){const scale=Math.max(1.08,Math.sqrt(gridCells()/targetCells));gridHeight*=scale;gridWidth=gridHeight*4.5;}
 const terrain=new Map(),lengthPhase=surfaceSeed(gridSeed+'|deck-length-phase',style.seed)%5;
 const bary=(T,x,y)=>{const [a,b,c]=T,det=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(det)<1e-14)return null;const A=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/det,B=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/det,D=1-A-B;if(Math.min(A,B,D)<-1e-6)return null;return a[2]*A+b[2]*B+c[2]*D;};
 const terrainCell=(i,j)=>{const key=i+'|'+j,old=terrain.get(key);if(old)return old;
  // Each plate owns its seeded position, thickness and setback. Cell edges
  // remain on the common recessed backing, so semantic splits and clipped
  // holes cannot restart a pattern or open cracks between adjacent plates.
  const r=rng(surfaceSeed(gridSeed+'|staggered-deck|'+key,style.seed)),x0=axisAt(i,0),x1=axisAt(i+1,0),y0=axisAt(j,1),y1=axisAt(j+1,1),W=x1-x0,H=y1-y0,back=.04,peak=.28+r()*.70,
   category=((i+2*j+lengthPhase)%5+5)%5,
   width=W*(category<2?.45+r()*.20:category<4?.70+r()*.20:.92+r()*.06),thickness=H*(.78+r()*.18),cx=x0+width/2+W*.01+r()*(W-width-W*.02),cy=y0+H*.5+(r()-.5)*(H*.98-thickness),bevelX=Math.min(W*.006,.18),bevelY=H*.004,
   left=cx-width/2,right=cx+width/2,bottom=cy-thickness/2,top=cy+thickness/2,shapes=[],rect=(l,b,r,t,z)=>[[l,b,z],[r,b,z],[r,t,z],[l,t,z]],
   boundary=rect(x0,y0,x1,y1,back),shoulder=rect(left-bevelX,bottom-bevelY,right+bevelX,top+bevelY,back),front=rect(left,bottom,right,top,peak);
  const quad=(p,tone,machinery=false)=>shapes.push({points:[p[0],p[1],p[2]],tone,machinery},{points:[p[0],p[2],p[3]],tone,machinery});
  // Four large texture-backed polygons replace all small machinery models.
  // The narrow bevels are the actual upper, lower and end faces of each plate.
  for(let k=0;k<4;k++){const next=(k+1)%4;quad([boundary[k],boundary[next],shoulder[next],shoulder[k]],.75,true);quad([shoulder[k],shoulder[next],front[next],front[k]],k===0?.62:k===2?.98:.78);}
  quad(front,.86);
  const tops=[{bounds:[left,cy-H*.34,right,cy+H*.34],height:peak,kind:'deck-shoulder'}],cell={shapes,tops,bounds:[x0,y0,x1,y1]};terrain.set(key,cell);return cell;
 };
 const gridAt=(x,y)=>{const X=x+worldU,Y=y+worldV,cell=terrainCell(axisIndex(X,0),axisIndex(Y,1));for(const shape of cell.shapes){const h=bary(shape.points,X,Y);if(h!=null)return h;}return .075;};
 const hostCenter=patch._part?.c||[ship.hull.L/2,ship.hull.H/2,0],safePoints=new Map();
 const safePoint=(p,front,hint)=>{const key=p.map(v=>v.toFixed(7)).join(','),old=safePoints.get(key);if(old)return old;const float=q=>Array.from(Float32Array.from(q));let q=float(p);
  if(!inside(q)){const candidates=[C.add(p,C.mul(C.sub(hostCenter,p),1e-5)),... [hint||C.sub(patch.center,p),C.sub(patch.center,p),C.mul(normal,-1),C.sub(hostCenter,p)].map(d=>C.add(p,C.mul(C.norm(d),.003)))];let found=candidates.find(v=>inside(float(v)));
   // At an oblique CSG boundary the interpolated backing can be deeper than
   // the local material. Shorten that ray toward its actual exterior skin.
   if(!found&&front){let inner=float(hint?C.sub(C.add(front,C.mul(C.norm(hint),.005)),C.mul(normal,.0005)):C.add(front,C.mul(C.sub(hostCenter,front),1e-5)));if(!inside(inner))inner=float(C.add(front,C.mul(C.norm(C.sub(patch.center,front)),.003)));if(inside(inner)){let outer=p;for(let step=0;step<14;step++){const mid=C.mul(C.add(inner,outer),.5);if(inside(float(mid)))inner=mid;else outer=mid;}found=inner;}}
   if(found)q=float(found);
  }safePoints.set(key,q);return q;};
 // Lamps and category marks sit on the final clipped Float32 facets,
 // including tapered recesses; they never sample a smoother analytic skin.
 const skinHeight=(x,y)=>{const i=axisIndex(x+worldU,0),j=axisIndex(y+worldV,1);for(const [dx,dy]of [[0,0],[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]])for(const T of skinBuckets.get((i+dx)+'|'+(j+dy))||[]){const h=bary(T,x,y);if(h!=null)return h;}return null;};
 const clipLine=(poly,A,B,sign)=>{const out=[],distance=p=>((B[0]-A[0])*(p[1]-A[1])-(B[1]-A[1])*(p[0]-A[0]))*sign;for(let k=0;k<poly.length;k++){const a=poly[k],b=poly[(k+1)%poly.length],da=distance(a),db=distance(b);if(da>=-1e-8)out.push(a);if((da<0)!==(db<0)){const t=da/(da-db);out.push(a.map((v,j)=>v+(b[j]-v)*t));}}return out;};
 const withoutBlocked=poly=>{let list=[poly];for(const b of blocked){const next=[];for(const p of list){let rest=p;for(const [axis,limit,sign]of [[0,b[0],1],[0,b[2],-1],[1,b[1],1],[1,b[3],-1]]){const outside=clip(rest,axis,limit,-sign);if(outside.length>2)next.push(outside);rest=clip(rest,axis,limit,sign);if(rest.length<3)break;}}list=next;}return list;};
 const visibleTops=[];
 if((base?.fieldBudget??fieldBudget)>0)for(let j=axisIndex(lo[1]+worldV,1);j<=axisIndex(hi[1]+worldV,1);j++)for(let i=axisIndex(lo[0]+worldU,0);i<=axisIndex(hi[0]+worldU,0);i++){
  const cell=terrainCell(i,j);visibleTops.push(...cell.tops);for(const shape of cell.shapes){const grid=shape.points.map(p=>[p[0]-worldU,p[1]-worldV]),minX=Math.min(...grid.map(p=>p[0])),maxX=Math.max(...grid.map(p=>p[0])),minY=Math.min(...grid.map(p=>p[1])),maxY=Math.max(...grid.map(p=>p[1])),triangles=[];
   for(const t of tris){if(t.bounds[2]<minX||t.bounds[0]>maxX||t.bounds[3]<minY||t.bounds[1]>maxY)continue;let poly=t;for(let k=0;k<3;k++){poly=clipLine(poly,grid[k],grid[(k+1)%3],1);if(poly.length<3)break;}if(poly.length<3)continue;
    for(const p of withoutBlocked(poly)){const hint=C.mul(t.reduce((a,q)=>C.add(a,at(q[0],q[1],q[2])),[0,0,0]),1/3),points=p.map(q=>{const h=bary(shape.points,q[0]+worldU,q[1]+worldV)??gridAt(q[0],q[1]),front=at(q[0],q[1],q[2]);return safePoint(at(q[0],q[1],q[3]+(q[2]-q[3])*h),front,C.sub(hint,front));});for(let k=1;k<points.length-1;k++){const tri=[points[0],points[k],points[k+1]],n=C.cross(C.sub(tri[1],tri[0]),C.sub(tri[2],tri[0]));if(C.len(n)<1e-8)continue;if(C.dot(n,normal)<0)tri.reverse();triangles.push(...tri.flat());const key=i+'|'+j,bucket=skinBuckets.get(key)||[];bucket.push(tri.map(p=>uv(p)));skinBuckets.set(key,bucket);}}
   }if(triangles.length)reliefFaces.push({triangles,color:surfacePaintTone(paint,shape.tone),machinery:shape.machinery});
  }
 }
 const seatInlay=q=>{const b=q.bounds,ps=[[b[0],b[1]],[b[2],b[1]],[b[2],b[3]],[b[0],b[3]]],points=ps.map(([x,y])=>{const z=skinHeight(x,y);if(z==null)return null;return safePoint(at(x,y,z+.002),at(x,y,0));});if(points.some(p=>!p))return false;q.type='inlay';q.points=points;q.center=C.mul(points.reduce((a,b)=>C.add(a,b),[0,0,0]),.25);return true;};
 for(const device of devices)device.hardware=device.hardware.filter(seatInlay);for(let i=boxes.length-1;i>=0;i--){if(!seatInlay(boxes[i]))boxes.splice(i,1);else boxes[i].color=surfacePaintTone(paint,i%3===0?.50:i%3===1?.70:.94);}
 // Navigation/service lamps belong to the skin, independently of the
 // habitation allocation. They are tiny emissive faces, never extra devices.
 const lights=[];for(const q of field)q.type='relief';
 const lampSurfaces=visibleTops.filter(q=>q.bounds[2]-q.bounds[0]>2&&q.bounds[3]-q.bounds[1]>1.2),lampCount=Math.min(192,Math.max(6,Math.round(Math.sqrt(patch.exposedArea??patch.area)/12)*6));
 for(let i=0;i<lampCount&&lampSurfaces.length;i++){
  const bank=Math.floor(i/6),r=rng(surfaceSeed(gridSeed+'|lamps|'+bank,style.seed)),q=lampSurfaces[Math.floor(r()*lampSurfaces.length)],B=q.bounds,b=[B[0]-worldU,B[1]-worldV,B[2]-worldU,B[3]-worldV],w=Math.min(.95,(b[2]-b[0])/7),h=Math.min(.65,(b[3]-b[1])/5),x=(b[0]+b[2])/2+(r()-.5)*Math.max(0,b[2]-b[0]-w*6)+(i%3-1)*w*1.8,y=(b[1]+b[3])/2+(r()-.5)*Math.max(0,b[3]-b[1]-h*3.3)+(Math.floor(i/3)%2-.5)*h*1.9,s=space([x-w/2,y-h/2,x+w/2,y+h/2]);if(!s)continue;
  const z=skinHeight(x,y);if(z==null)continue;
  if(z>s.ceiling)continue;const lamp={feature:'service-light',type:'inlay',ownerId:host,role:null,center:at(x,y,z),u,v,normal,size:[w,h,.002],bounds:[x-w/2,y-h/2,x+w/2,y+h/2],color:bank%4===0?[166,205,238]:[242,226,184],port:true};if(seatInlay(lamp))lights.push(lamp);
 }
 return {field,reliefFaces,attachmentSites:visibleTops,gridCells:gridCells(),boxes,devices,lights,paint,frame:{u,v,normal},strata,layerPitch:pitch,visualDepth:relief,functionalDepth:config.equipment.depth,recessDepth:recess.recessDepth,backingTriangles:recess.backingTriangles};
}
// Attached round machinery and small walks share the host's surface batches.
// Build them once over a base face's exposed union: a semantic split never
// chops a cylinder into capped halves or duplicates a projecting railing.
function surfaceProjectionShares(groups,budget){
 const out=new Map(groups.map(g=>[g.id,0])),limit=Math.min(groups.length*3,Math.floor(Math.max(0,budget)/40)),rank=new Map(groups.map(g=>[g.id,surfaceSeed(g.id+'|projection-quota',0)]));
 // Allocate the fractional whole-ship budget before applying the per-face
 // ceiling. Hundreds of small faces still receive a varied, bounded sample.
 // Clipping round-off counts as equal weight when a face is partitioned.
 for(let slot=0;slot<limit;slot++){let chosen=null,best=-Infinity;for(const g of groups){const count=out.get(g.id);if(count>=3)continue;const score=Math.max(.001,g.area)/(count+1),tie=chosen&&Math.abs(score-best)<=Math.max(1e-8,Math.abs(best)*1e-6);if(!chosen||score>best&&!tie||tie&&rank.get(g.id)<rank.get(chosen.id)){chosen=g;best=score;}}if(!chosen)break;out.set(chosen.id,out.get(chosen.id)+1);}return out;
}
function surfaceEquipmentProjections(ship,rows,quota){
 if(!quota||!rows.length)return;
 const first=rows[0],{u,v,normal:n}=first.frame,baseId=first.patch.baseId||first.id,seed=first.config.style?.seed,D=C.dot(first.patch.center,n),paint=first.paint,T=rows.flatMap(r=>surfaceTriangles(r.patch)),skin=rows.flatMap(r=>r.reliefFaces.flatMap(q=>q.triangles)),host=/^p\d+$/.test(first.host)?+first.host.slice(1):first.host;
 // Projecting machinery needs one actual mounting plane. Curved hull
 // collections retain their interior skin until a planar face is selected.
 let minPlane=Infinity,maxPlane=-Infinity;for(let i=0;i<T.length;i+=9){const a=T.slice(i,i+3),b=T.slice(i+3,i+6),c=T.slice(i+6,i+9),sn=C.norm(C.cross(C.sub(b,a),C.sub(c,a)));if(Math.abs(C.dot(sn,n))<.995)return;for(const p of [a,b,c]){const d=C.dot(p,n);minPlane=Math.min(minPlane,d);maxPlane=Math.max(maxPlane,d);}}if(maxPlane-minPlane>.05)return;
 const uv=p=>[C.dot(p,u),C.dot(p,v)],at=(x,y,z)=>C.add(C.add(C.mul(u,x),C.mul(v,y)),C.mul(n,D+z)),normalAt=p=>C.dot(p,n)-D,clip=(poly,axis,limit,sign)=>{const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],da=(a[axis]-limit)*sign,db=(b[axis]-limit)*sign;if(da>=-1e-8)out.push(a);if((da<0)!==(db<0)){const t=da/(da-db);out.push(a.map((q,j)=>q+(b[j]-q)*t));}}return out;},source=[];
 for(let i=0;i<T.length;i+=9){const q=[uv(T.slice(i,i+3)),uv(T.slice(i+3,i+6)),uv(T.slice(i+6,i+9))];q.bounds=[Math.min(...q.map(p=>p[0])),Math.min(...q.map(p=>p[1])),Math.max(...q.map(p=>p[0])),Math.max(...q.map(p=>p[1]))];source.push(q);}
 const blocked=[],occupied=[],reserve=b=>{if(!b?.every(Number.isFinite))return;const ps=[];for(let i=0;i<8;i++)ps.push([b[i&1?3:0],b[i&2?4:1],b[i&4?5:2]]);const zs=ps.map(normalAt);if(Math.min(...zs)>5||Math.max(...zs)<-1)return;const q=ps.map(uv);blocked.push([Math.min(...q.map(p=>p[0]))-.2,Math.min(...q.map(p=>p[1]))-.2,Math.max(...q.map(p=>p[0]))+.2,Math.max(...q.map(p=>p[1]))+.2]);};
 for(const f of surfaceRenderFits(ship))if(!f.float&&!f.surfaceUnplaced)reserve(C.fitAABB(f));for(const h of ship.hatches||[])reserve(C.openingBounds(ship,h));
 for(const p of ship.parts||[])if(p.id!==host&&!p.surfacePatch&&['sensor','engine','nozzle'].includes(p.k))reserve(C.partAABB(p));
 const fits=b=>{if(!(b[2]>b[0]&&b[3]>b[1])||[...blocked,...occupied].some(a=>b[2]>a[0]&&b[0]<a[2]&&b[3]>a[1]&&b[1]<a[3]))return false;let area=0;
  for(const t of source){if(t.bounds[2]<b[0]||t.bounds[0]>b[2]||t.bounds[3]<b[1]||t.bounds[1]>b[3])continue;let p=t;for(const [axis,limit,sign]of [[0,b[0],1],[0,b[2],-1],[1,b[1],1],[1,b[3],-1]]){p=clip(p,axis,limit,sign);if(p.length<3)break;}for(let k=1;k<p.length-1;k++)area+=Math.abs((p[k][0]-p[0][0])*(p[k+1][1]-p[0][1])-(p[k][1]-p[0][1])*(p[k+1][0]-p[0][0]))/2;
  }return area>=(b[2]-b[0])*(b[3]-b[1])*(1-2e-5);
 };
 const sites=new Map();for(const row of rows)for(const site of row.attachmentSites||[]){if(site.height<.15)continue;const key=site.bounds.map(x=>x.toFixed(5)).join('|');if(!sites.has(key))sites.set(key,{...site,key,rank:surfaceSeed(baseId+'|attached|'+key,seed)});}
 const candidates=[...sites.values()].sort((a,b)=>a.rank-b.rank),order=['turbine','round-housing','catwalk'],shift=quota<3?surfaceSeed(baseId+'|attachment-kind',seed)%3:0,kinds=order.slice(shift).concat(order.slice(0,shift));let placed=0;
 for(const kind of kinds){if(placed>=quota)break;if(kind==='catwalk'&&Math.abs(n[1])>.55)continue;
  for(const site of candidates){const b=site.bounds,W=b[2]-b[0],H=b[3]-b[1],x=(b[0]+b[2])/2,y=(b[1]+b[3])/2;if(W<5||H<3)continue;
   const hit=C.rayTris(skin,at(x,y,12),C.mul(n,-1));if(!hit)continue;const anchor=hit.p,z=normalAt(anchor),batches=[];
   const batch=(factor,build)=>{const color=surfacePaintTone(paint,factor),g=new Geo(128);build(g,color);const triangles=[];for(let j=0;j<g.ni;j++){const k=g.idx[j]*3;triangles.push(g.pos[k],g.pos[k+1],g.pos[k+2]);}if(triangles.length)batches.push({triangles,color});};
   const boxAt=(g,c,a,out,w,d,h,col)=>box(g,[...a,...out,...C.cross(a,out)],c,0,0,0,w,d,h,col);
   let center=anchor,axis=n,dimensions,catwalkWidth=null,attachmentReach=0,maxAttachmentReach=0;
   if(kind==='turbine'){
    const radius=Math.min(2.8,H*.20,W*.11),length=Math.min(19,W*.70);if(radius<.7||length<5)continue;const cz=Math.min(.15,Math.max(-.18,z+radius*.42));attachmentReach=Math.max(0,cz-radius*.6-z);maxAttachmentReach=Math.min(2,radius*.8);if(attachmentReach>maxAttachmentReach)continue;center=at(x,y,cz);axis=u;dimensions=[length,radius*2,radius*2];
    batch(.88,(g,col)=>{const profiles=[[-.5,.72],[-.38,1],[.34,1],[.5,.78]];for(let k=1;k<profiles.length;k++)axisFrustum(g,C.add(center,C.mul(u,length*profiles[k-1][0])),C.add(center,C.mul(u,length*profiles[k][0])),radius*profiles[k-1][1],radius*profiles[k][1],col,false,false,8);});
    batch(.97,(g,col)=>{for(const t of [-.27,.18])axisFrustum(g,C.add(center,C.mul(u,length*t-radius*.055)),C.add(center,C.mul(u,length*t+radius*.055)),radius*1.08,radius*1.08,col,false,false,8);});
    batch(.66,(g,col)=>{for(const side of [-1,1]){const end=C.add(center,C.mul(u,length*.5*side)),f=C.frameAxis(u),outer=radius*(side<0?.72:.78),inner=outer*.52,point=(r,t)=>C.add(end,C.add(C.mul(f.v,r*Math.cos(t)),C.mul(f.w,r*Math.sin(t))));for(let k=0;k<8;k++){const a=k*Math.PI/4,b=(k+1)*Math.PI/4,ps=[point(outer,a),point(outer,b),point(inner,b),point(inner,a)];if(side<0)ps.reverse();hullQuad(g,ps,C.mul(u,side),col,30);}const cap=C.sub(end,C.mul(u,side*radius*.14));for(let k=0;k<8;k++){const a=C.sub(point(inner,k*Math.PI/4),C.mul(u,side*radius*.14)),b=C.sub(point(inner,(k+1)*Math.PI/4),C.mul(u,side*radius*.14)),ps=[cap,a,b];if(C.dot(C.cross(C.sub(a,cap),C.sub(b,cap)),C.mul(u,side))<0)ps.reverse();triangleMesh(g,ps.flat(),col,30);}}});
    batch(.77,(g,col)=>{for(const t of [-.28,.28]){const foot=C.add(at(x,y,(z+cz-radius*.6)/2),C.mul(u,length*t));boxAt(g,foot,u,n,length*.12,Math.max(.15,cz-radius*.6-z),radius*.65,col);}});
   }else if(kind==='round-housing'){
    const radius=Math.min(4.1,W*.25,H*.32);if(radius<.9)continue;const top=Math.max(.65,z+Math.min(2.6,radius*.85)),lift=top-z;attachmentReach=lift;maxAttachmentReach=Math.min(3.5,radius*1.5);if(lift>maxAttachmentReach)continue;center=at(x,y,z+lift*.5);dimensions=[radius*2,radius*2,lift];
    const rings=[[0,.70],[.25,1],[.78,.74],[1,.28]],point=(level,r,t)=>at(x+radius*r*Math.cos(t),y+radius*r*Math.sin(t),z+lift*level);
    batch(.92,(g,col)=>{for(let j=1;j<rings.length;j++)for(let k=0;k<10;k++){const a=k*Math.PI/5,b=(k+1)*Math.PI/5,ps=[point(...rings[j-1],a),point(...rings[j-1],b),point(...rings[j],b),point(...rings[j],a)],sn=C.norm(C.cross(C.sub(ps[1],ps[0]),C.sub(ps[2],ps[0]))),radial=C.add(C.mul(u,Math.cos((a+b)/2)),C.mul(v,Math.sin((a+b)/2))),flip=C.dot(sn,radial)<0;hullQuad(g,flip?ps.reverse():ps,flip?C.mul(sn,-1):sn,col,30);}for(let k=0;k<10;k++){const a=point(1,.28,k*Math.PI/5),b=point(1,.28,(k+1)*Math.PI/5),c=at(x,y,top),T=[c,a,b];if(C.dot(C.cross(C.sub(a,c),C.sub(b,c)),n)<0)T.reverse();triangleMesh(g,T.flat(),col,30);}});
   }else{
    // A walk is horizontal in ship space. Only a short one-metre lip lies
    // outside the hull; its web brackets reach back to the real recessed wall.
    const horizontal=C.norm([n[0],0,n[2]]),k=C.dot(n,horizontal),width=Math.min(20,W*.72),depth=1.05,thick=.16,up=[0,1,0],back=C.add(anchor,C.mul(horizontal,(-.035-z)/k)),front=C.add(back,C.mul(horizontal,depth));if(width<6||H<4)continue;attachmentReach=Math.max(0,(-.035-z)/k);maxAttachmentReach=depth*2;if(attachmentReach>maxAttachmentReach)continue;catwalkWidth=depth;center=C.add(back,C.mul(horizontal,depth/2));axis=u;dimensions=[width,depth,1.05];
    batch(.88,(g,col)=>boxAt(g,C.sub(center,[0,thick/2,0]),u,horizontal,width,depth,thick,col));
    batch(.79,(g,col)=>{const railY=.95;boxAt(g,C.add(front,[0,railY,0]),u,horizontal,width,.075,.075,col);for(let k=0;k<5;k++)boxAt(g,C.add(C.add(front,C.mul(u,width*(k/4-.5))),[0,railY/2,0]),u,horizontal,.085,.085,railY,col);});
    batch(.72,(g,col)=>{for(const t of [-.38,0,.38]){const offset=C.mul(u,width*t),a=C.add(C.sub(anchor,[0,1.25,0]),offset),b=C.add(C.sub(back,[0,thick,0]),offset),c=C.add(C.sub(front,[0,thick,0]),offset),e=C.mul(u,.085),A=C.sub(a,e),B=C.sub(b,e),Q=C.sub(c,e),a2=C.add(a,e),b2=C.add(b,e),c2=C.add(c,e);const centroid=C.mul(C.add(C.add(a,b),c),1/3);for(const [ps,wanted]of [[[A,Q,B],C.mul(u,-1)],[[a2,b2,c2],u]]){if(C.dot(C.cross(C.sub(ps[1],ps[0]),C.sub(ps[2],ps[0])),wanted)<0)ps.reverse();triangleMesh(g,ps.flat(),col,30);}for(const ps of [[A,B,b2,a2],[B,Q,c2,b2],[Q,A,a2,c2]]){const sn=C.norm(C.cross(C.sub(ps[1],ps[0]),C.sub(ps[2],ps[0]))),mid=C.mul(ps.reduce((a,b)=>C.add(a,b),[0,0,0]),.25),flip=C.dot(sn,C.sub(mid,centroid))<0;hullQuad(g,flip?ps.reverse():ps,flip?C.mul(sn,-1):sn,col,30);}}});
   }
   const triangles=batches.flatMap(q=>q.triangles);if(!triangles.length)continue;const points=[];for(let i=0;i<triangles.length;i+=3)points.push(triangles.slice(i,i+3));const P=points.map(uv),footprint=[Math.min(...P.map(p=>p[0])),Math.min(...P.map(p=>p[1])),Math.max(...P.map(p=>p[0])),Math.max(...P.map(p=>p[1]))];if(!fits(footprint))continue;
   const normalRange=[Math.min(...points.map(normalAt)),Math.max(...points.map(normalAt))],maxOutset=kind==='catwalk'?1.65:kind==='turbine'?3.2:3.0;if(normalRange[1]>maxOutset+.001)continue;
   const bounds=[0,1,2].map(k=>Math.min(...points.map(p=>p[k]))).concat([0,1,2].map(k=>Math.max(...points.map(p=>p[k])))),row=rows.find(r=>C.rayTris(r.triangles,at(x,y,12),C.mul(n,-1)))||first,id=baseId+'|'+kind+'|'+site.key;
   (row.projections||(row.projections=[])).push({id,kind,ownerId:host,baseId,patchId:row.id,anchor:anchor.slice(),center,axis,u,v,normal:n,footprint,bounds,normalRange,maxOutset,dimensions,catwalkWidth,attachmentReach,maxAttachmentReach,batches,triangles});occupied.push(footprint);placed++;break;
  }
 }
}

const SURFACE_VISUAL_CACHE=new Map(),SURFACE_MESH_CACHE=new Map();
function surfaceVisualKey(ship,opt={}){
 const nativeParts=(ship.parts||[]).filter(p=>!p.surfacePatch),nativeFits=(ship.fits||[]).filter(f=>!f.surfacePatch),geometry=C.surfaceRenderKey?.(ship)||[ship.hull,ship.hullSkin,ship.cuts,ship.trenches,ship.subs,ship.solidCuts,ship.hatches,nativeParts,nativeFits,ship.surfaces];
 return JSON.stringify([geometry,ship.paint,C.hullLights(ship),ship.surfaces?.armorOnly,nativeParts.map(p=>[p.id,p.paint]),ship.detail,opt.detail??ship.detail??1,opt.maxDetails??1800,opt.maxField??12000,!!opt.coded],(k,v)=>k[0]==='_'?undefined:v);
}
function surfaceCachePut(cache,key,value,limit){cache.delete(key);cache.set(key,value);while(cache.size>limit)cache.delete(cache.keys().next().value);return value;}
const THIN_ARMOR_LIGHT_CACHE=new Map();
// Tiny emissive quads sit on the original skin; armor thickness is inward.
// Sampling the exposed fragments keeps holes and buried walls unlit. This is
// one bounded mesh batch, with no additional scene lights or draw calls.
function thinArmorLights(ship,key){
 if(!ship||C.hullLights(ship)==='off'||typeof C.surfacePatches!=='function')return [];
 const baseline=ship.surfaces?.armorOnly===1?(ship.surfaces.legacyArmor??ship.armor?.hull??0):ship.armor?.hull??0,thin=t=>t>=0&&t<=.3;
 if(baseline>.3&&!ship.surfaces?.patches?.some(p=>p.functionMode==='equipment'||thin(p.armor?.thickness))&&!ship.parts?.some(p=>p.faceArmor&&Object.values(p.faceArmor).some(v=>thin(v&&typeof v==='object'?v.t:v))/* 2026-12-22 #186 a structure keeps the plating of its faces itself */))return [];
 key=key||surfaceVisualKey(ship);const found=THIN_ARMOR_LIGHT_CACHE.get(key);if(found)return found;
 const out=[],parts=ship.parts||[],blockers=[],hostCounts=new Map(),hostFaces=new Map();
 const patches=C.surfacePatches(ship).filter(patch=>{const host=patch._part||parts.find(p=>'p'+p.id===patch.host),config=patch.config||C.surfaceConfig(ship,patch.id),t=config.functionMode==='equipment'?0:config.armor?.thickness??baseline,visible=(patch.host==='hull'||isStructuralPart(host)&&host.k!=='strut'/* 2026-12-27 nobody lives in a landing leg */)&&patch.exposed&&(patch.exposedArea??patch.area)>0&&t>=0&&t<=.3;if(visible){const id=host?.id??'hull';hostFaces.set(id,(hostFaces.get(id)||0)+1);}return visible;}).sort((a,b)=>a.id.localeCompare(b.id)),faceBudget=Math.max(1,Math.floor(640/Math.max(1,patches.length)));
 for(const p of parts)if(!C.isShapePart(p)&&!p.surfaceUnplaced&&!p.surfacePatch){const b=C.partAABB(p);if(b?.every(Number.isFinite))blockers.push({b});}
 for(const f of surfaceRenderFits(ship))if(!f.surfaceUnplaced){const b=C.fitAABB(f);if(b?.every(Number.isFinite))blockers.push({b});}
 for(const h of ship.hatches||[]){const b=C.openingBounds(ship,h);if(b?.every(Number.isFinite))blockers.push({b});}
 for(const patch of patches){
  if(out.length>=640)break;const host=patch._part||parts.find(p=>'p'+p.id===patch.host);
  if(patch.host!=='hull'&&!isStructuralPart(host)||!patch.exposed||!(patch.exposedArea??patch.area))continue;
  const config=patch.config||C.surfaceConfig(ship,patch.id),thickness=config.functionMode==='equipment'?0:config.armor?.thickness??ship.armor?.hull??0;
  if(!(thickness>=0&&thickness<=.3))continue;
  const T=surfaceTriangles(patch),triangles=[],weights=[];let area=0;
  for(let i=0;i+8<T.length;i+=9){const a=T.slice(i,i+3),b=T.slice(i+3,i+6),c=T.slice(i+6,i+9),normal=C.cross(C.sub(b,a),C.sub(c,a)),ar=C.len(normal)/2;if(!(ar>1e-8))continue;area+=ar;triangles.push({a,b,c,normal:C.norm(normal)});weights.push(area);}
  if(!(area>.04))continue;
  const own=host?.id??'hull',random=rng(surfaceSeed(patch.id+'|thin-armor-lights',271828)),count=Math.min(32,faceBudget,Math.max(1,Math.floor(128/hostFaces.get(own))),640-out.length,128-(hostCounts.get(own)||0),Math.max(1,Math.ceil(area/600))),radius=C.clamp(Math.sqrt(area)/150,.035,.55);
  let placed=0;
  for(let attempt=0;attempt<count*8&&placed<count;attempt++){
   const at=random()*area,index=Math.max(0,weights.findIndex(w=>at<=w)),{a,b,c,normal}=triangles[index],s=Math.sqrt(random()),t=random(),point=C.add(C.add(C.mul(a,1-s),C.mul(b,s*(1-t))),C.mul(c,s*t)),u=C.norm(C.sub(b,a)),v=C.norm(C.cross(normal,u)),lift=C.mul(normal,.02);
   if(blockers.some(q=>point.every((n,i)=>n>=q.b[i]-radius&&n<=q.b[i+3]+radius)))continue;
   const edgeDistance=(a,b)=>C.len(C.cross(C.sub(b,a),C.sub(point,a)))/Math.max(1e-9,C.len(C.sub(b,a))),r=Math.min(radius,Math.min(edgeDistance(a,b),edgeDistance(b,c),edgeDistance(c,a))*.45);
   if(r<.012)continue;const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>C.add(C.add(point,lift),C.add(C.mul(u,x*r),C.mul(v,y*r))));
   out.push({id:patch.id+'|light|'+placed,patch:patch.id,host:own,point:C.add(point,lift),normal,points});placed++;
  }
  hostCounts.set(own,(hostCounts.get(own)||0)+placed);
 }
 return surfaceCachePut(THIN_ARMOR_LIGHT_CACHE,key,out,4);
}
function surfaceVisualPlan(ship,opt={},key){
 if(ship.surfaces?.armorOnly===1)return [];
 if(!ship?.surfaces?.patches?.length)return [];
 key=key||surfaceVisualKey(ship,opt);const found=SURFACE_VISUAL_CACHE.get(key);if(found){SURFACE_VISUAL_CACHE.delete(key);SURFACE_VISUAL_CACHE.set(key,found);return found;}
 return surfaceCachePut(SURFACE_VISUAL_CACHE,key,surfaceBuildVisualPlan(ship,opt),4);
}
function surfaceBuildVisualPlan(ship,opt={}){
 if(!ship?.surfaces?.patches?.length||typeof C.surfacePatches!=='function')return [];
 const configured=new Set(ship.surfaces.patches.map(p=>p.id)),detail=C.clamp(opt.detail??ship.detail??1,0,2),cap=Math.max(0,Math.floor(opt.maxDetails??1800)),out=[];
 const equipmentReports=new Map((C.surfaceRenderFaces?C.surfaceRenderFaces(ship):ship.surfaces.patches.some(p=>p.functionMode==='equipment')?C.surfaceReport(ship).patches:[]).map(p=>[p.id,p])),patches=C.surfacePatches(ship),eligible=patches.filter(p=>configured.has(p.id)&&p.exposed&&(p.exposedArea??p.area)>0&&p.config?.functionMode==='equipment'),fieldShares=surfaceVisualShares(eligible,Math.max(0,Math.floor(opt.maxField??12000)),30),detailShares=surfaceVisualShares(eligible,cap,4);let budget=cap;
 const layerBases=surfaceLayerBases(patches),fieldGroups=new Map();
 for(const p of eligible){const id=p.baseId||p.id,group=fieldGroups.get(id)||{id,area:0};group.area+=p.exposedArea??p.area;fieldGroups.set(id,group);}
 const groupShares=surfaceVisualShares([...fieldGroups.values()],Math.max(0,Math.floor(opt.maxField??12000)),30);
 for(const [id,budget]of groupShares){const base=layerBases.get(id);if(base)base.fieldBudget=budget;}
 for(const patch of patches){
  if(!configured.has(patch.id)||!patch.exposed||!(patch.exposedArea??patch.area))continue;
  const config=patch.config||C.surfaceConfig(ship,patch.id),style=config.style||{},normal=C.norm(patch.normal),u=C.norm(patch.u),v=C.norm(patch.v),T=surfaceTriangles(patch),triangles=[],weights=[];let area=0;
  for(let i=0;i+8<T.length;i+=9){const a=T.slice(i,i+3),b=T.slice(i+3,i+6),c=T.slice(i+6,i+9),ar=C.len(C.cross(C.sub(b,a),C.sub(c,a)))/2;if(!(ar>1e-10))continue;area+=ar;triangles.push([a,b,c]);weights.push(area);}
  if(!triangles.length)continue;
  const random=rng(surfaceSeed(patch.id,style.seed)),density=C.clamp(style.density??0,0,1),size=C.clamp(Math.sqrt(area)/18,.04,6),n=Math.min(budget,Math.ceil(Math.sqrt(area)*density*detail*2)),boxes=[],devices=[];
  if(config.functionMode==='equipment'){
   const report=equipmentReports.get(patch.id),cells=report?.cells||[...ship.parts,...ship.fits].filter(p=>p.surfacePatch===patch.id&&!p.surfaceUnplaced&&p.surfaceRole).map(p=>({id:p.id,cell:p.surfaceCell,role:p.surfaceRole,k:p.k,point:p.surfacePoint,footprint:p.surfaceFootprint,w:p.surfaceFootprint?.[0],h:p.surfaceFootprint?.[1],depth:p.surfaceDepth}));
   const plan=surfaceEquipmentField(ship,patch,cells,style,detail,Math.min(budget,detailShares.get(patch.id)||0),fieldShares.get(patch.id)||0,config,report,layerBases.get(patch.baseId||patch.id));budget-=plan.boxes.length;
   out.push({id:patch.id,host:patch.host,patch,config,triangles:T,boundary:surfaceBoundary(patch),...plan});continue;
  }
  if(config.functionMode==='armor'){out.push({id:patch.id,host:patch.host,patch,config,triangles:T,boundary:surfaceBoundary(patch),paint:surfaceHostPaint(ship,patch),boxes,devices});continue;}
  // Project both endpoints of an obstruction's box onto this patch's frame.
  // No ornament may cover an actual muzzle, opening or nozzle.
  const blocked=[];
  const reserve=(b,pad=0)=>{if(!b||!b.every(Number.isFinite))return;const points=[];for(let i=0;i<8;i++)points.push([b[i&1?3:0],b[i&2?4:1],b[i&4?5:2]]);const n0=Math.min(...points.map(p=>C.dot(C.sub(p,patch.center),normal))),n1=Math.max(...points.map(p=>C.dot(C.sub(p,patch.center),normal)));if(n0>size*4||n1< -size*4)return;blocked.push([Math.min(...points.map(p=>C.dot(C.sub(p,patch.center),u)))-pad,Math.min(...points.map(p=>C.dot(C.sub(p,patch.center),v)))-pad,Math.max(...points.map(p=>C.dot(C.sub(p,patch.center),u)))+pad,Math.max(...points.map(p=>C.dot(C.sub(p,patch.center),v)))+pad]);};
  for(const f of surfaceRenderFits(ship))reserve(C.fitAABB(f),size*1.3);
  for(const h of ship.hatches||[])reserve(C.openingBounds(ship,h),size*1.2);
  for(const p of ship.parts||[])if(p.k==='engine'||p.k==='nozzle'||p.surfacePatch===patch.id)reserve(C.partAABB(p),size);
  const free=(p,r)=>{const d=C.sub(p,patch.center),x=C.dot(d,u),y=C.dot(d,v);return !blocked.some(b=>x+r>b[0]&&x-r<b[2]&&y+r>b[1]&&y-r<b[3]);};
  for(let i=0;i<n*4&&boxes.length<n;i++){
   const ar=random()*area;let ti=weights.findIndex(w=>ar<=w);if(ti<0)ti=weights.length-1;const [a,b,c]=triangles[ti],s=Math.sqrt(random()),t=random(),point=C.add(C.add(C.mul(a,1-s),C.mul(b,s*(1-t))),C.mul(c,s*t)),width=size*(.45+random()*.55),height=size*(.25+random()*.35),depth=size*(.12+random()*.25);
   // Test the footprint against the whole semantic patch. Tessellation edges
   // are not physical obstructions, while a cutout or patch boundary is.
   if(!free(point,Math.max(width,height)))continue;
   const reach=Math.max(2,patch.depth||0),corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>C.add(point,C.add(C.mul(u,x*width*.6),C.mul(v,y*height*.6))));if(corners.some(q=>!C.rayTris(T,C.add(q,C.mul(normal,reach)),C.mul(normal,-1))))continue;
   const lift=(config.armor?.thickness||0)+.015,center=C.add(point,C.mul(normal,lift+depth/2));boxes.push({center,u,v,normal,size:[width,height,depth],rounded:style.kind==='rounded',color:style.kind==='slab'?[143,151,160]:style.kind==='machinery'?[99,119,128]:[120,133,143]});
  }
  for(const p of ship.parts||[]){if(p.surfacePatch!==patch.id||p.surfaceUnplaced||!(p.surfaceCell!=null))continue;const b=C.partAABB(p),span=C.sub(b.slice(3),b.slice(0,3)),width=p.surfaceFootprint?.[0]||Math.max(.02,Math.min(...span.filter(x=>x>0))),height=p.surfaceFootprint?.[1]||width;
   const point=Array.isArray(p.surfacePoint)?p.surfacePoint:C.sub(p.c,C.mul(normal,C.dot(C.sub(p.c,patch.center),normal))),kind=p.k==='radiator'?'radiator':p.k==='hdis'?'hdis':'machinery';devices.push({id:p.id,kind,center:C.add(point,C.mul(normal,(config.armor?.thickness||0)+.025)),u,v,normal,size:[width,height,Math.max(.025,Math.min(width,height)*.035)]});
  }
  const legacy=equipmentReports.get(patch.id);if(legacy?.aggregate)for(const role of ['cooling','sensors','habitation']){const category=legacy.categories?.[role];if(!(category?.occupiedArea>0)||!Number.isFinite(category.roleid))continue;
   // Old mixed armour/equipment faces retain one interface per common role,
   // without restoring every legacy reservation as an editable part/model.
   const r=rng(surfaceSeed(patch.id+'|legacy-interface|'+role,style.seed)),width=Math.min(6,Math.sqrt(category.occupiedArea)*.45,(patch._max[0]-patch._min[0])*.6),height=Math.min(width*.6,(patch._max[1]-patch._min[1])*.6),depth=Math.max(.025,Math.min(width,height)*.035);
   for(let attempt=0;attempt<32;attempt++){const ar=r()*area,index=Math.max(0,weights.findIndex(w=>ar<=w)),[a,b,c]=triangles[index],s=Math.sqrt(r()),t=r(),point=C.add(C.add(C.mul(a,1-s),C.mul(b,s*(1-t))),C.mul(c,s*t));if(!free(point,Math.max(width,height)*.55))continue;const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>C.add(point,C.add(C.mul(u,x*width*.55),C.mul(v,y*height*.55))));if(corners.some(q=>!C.rayTris(T,C.add(q,C.mul(normal,Math.max(2,patch.depth))),C.mul(normal,-1))))continue;
    devices.push({id:category.roleid,role,aggregate:true,kind:role==='cooling'?config.equipment.kind:'machinery',center:C.add(point,C.mul(normal,(config.armor?.thickness||0)+.025+depth/2)),u,v,normal,size:[width,height,depth]});break;
   }
  }
  budget-=boxes.length;out.push({id:patch.id,host:patch.host,patch,config,triangles:T,boundary:surfaceBoundary(patch),boxes,devices});
 }
 const projectionGroups=new Map();for(const row of out)if(row.config.functionMode==='equipment'){row.revealBoundary=surfaceEquipmentReveals(row,out);const id=row.patch.baseId||row.id,group=projectionGroups.get(id)||[];group.push(row);projectionGroups.set(id,group);}
 const projectionQuotas=surfaceProjectionShares([...fieldGroups.values()],opt.maxField??12000);for(const [id,rows]of projectionGroups)surfaceEquipmentProjections(ship,rows,projectionQuotas.get(id)||0);
 return out;
}
function meshSurfaceLayers(ship,ranges={},opt={}){
 const key=surfaceVisualKey(ship,opt),found=SURFACE_MESH_CACHE.get(key),merge=rows=>{for(const [id,spans]of Object.entries(rows))for(const row of spans)(ranges[id]||(ranges[id]=[])).push(row.slice());};
 if(found){SURFACE_MESH_CACHE.delete(key);SURFACE_MESH_CACHE.set(key,found);merge(found.ranges);return {...found.meshes};}
 const localRanges={},meshes=buildSurfaceLayers(ship,localRanges,opt,key);surfaceCachePut(SURFACE_MESH_CACHE,key,{meshes,ranges:localRanges},2);merge(localRanges);return {...meshes};
}
function buildSurfaceLayers(ship,ranges,opt,key){
 const armor=new Geo(64),devices=new Geo(64),detail=new Geo(64),plans=surfaceVisualPlan(ship,opt,key);
 const addBox=(g,item,col)=>{const {center:c,u,normal:n,size:s}=item;box(g,[...u,...n,...C.cross(u,n)],c,0,0,0,s[0],s[2],s[1],col||item.color);};
 const addHardware=(g,item)=>{const begin=g.n,{center:c,u,v,normal:n,size:s}=item;
  if(item.type==='inlay'){
   const p=(x,y)=>C.add(c,C.add(C.mul(u,x),C.mul(v,y))),ps=item.points?item.points.slice():[p(-s[0]/2,-s[1]/2),p(s[0]/2,-s[1]/2),p(s[0]/2,s[1]/2),p(-s[0]/2,s[1]/2)];if(C.dot(C.cross(C.sub(ps[1],ps[0]),C.sub(ps[2],ps[0])),n)<0)ps.reverse();hullQuad(g,ps,n,item.color,30,249);
  }else addBox(g,item);
  if(item.port)for(let i=begin;i<g.n;i++)g.col[i*4+3]=253;
 };
 const record=(id,name,g,start,metadata)=>{if((Number.isFinite(id)||id==='hull'&&metadata?.projection)&&g.ni>start)(ranges[id]||(ranges[id]=[])).push(metadata?[name,start,g.ni-start,metadata]:[name,start,g.ni-start]);};
 const struts=new Set((ship.parts||[]).filter(p=>p.k==='strut').map(p=>'p'+p.id));for(const row of plans){const begin=armor.n,start=[armor.ni,devices.ni,detail.ni],{patch,config}=row,n=C.norm(patch.normal),thickness=config.functionMode==='equipment'?0:config.armor?.thickness||0,material=config.armor?.material,paint=row.paint||surfaceHostPaint(ship,patch),col=surfacePaintTone(paint,material==='dense'?.94:material==='light'?1.02:1);
  // Equipment is the opened structure itself: the selected outer skin is
  // replaced by an inward backing, with reveal walls under its armour caps.
  if(config.functionMode==='equipment'){
   // Byte252 keeps machinery backing/reveals on their existing material even
   // though they share a draw batch with true armored faces (byte251).
   hullTriangleMesh(armor,row.backingTriangles,surfacePaintTone(paint,.52),30,252);const recess=SURFACE_RECESS_DATA.get(row.backingTriangles)||surfaceRecess(ship,patch,row.recessDepth);
   for(const e of row.revealBoundary||row.boundary){const a=recess.pointAt(e.a),b=recess.pointAt(e.b),sn=C.norm(C.cross(n,C.sub(e.b,e.a)));hullQuad(armor,[e.a,e.b,b,a],sn,surfacePaintTone(paint,.85),30,252);}
  }else if(config.functionMode==='armor'&&thickness===0){const lift=C.mul(n,.012);hullTriangleMesh(armor,row.triangles.map((q,i)=>q+lift[i%3]),col,30);}
  if(thickness>0){const lift=C.mul(n,thickness+.01),T=row.triangles.map((q,i)=>q+lift[i%3]);hullTriangleMesh(armor,T,col,30);for(const e of row.boundary){const a=C.add(e.a,lift),b=C.add(e.b,lift),sn=C.norm(C.cross(C.sub(b,a),n));hullQuad(armor,[e.a,e.b,b,a],sn,col,30);}}
  if(config.functionMode==='equipment'){
   const host=/^p\d+$/.test(row.host)?+row.host.slice(1):row.host==='hull'?'hull':null,a=devices.ni,b=detail.ni;for(const q of row.reliefFaces||[]){const start=devices.n;triangleMesh(devices,q.triangles,q.color,30,q.machinery?250:249);if(q.machinery)for(let i=start;i<devices.n;i++){const p=Array.from(devices.pos.slice(i*3,i*3+3));devices.uv[i*2]=C.dot(p,row.frame.u)/30;devices.uv[i*2+1]=C.dot(p,row.frame.v)/30;}}for(const q of row.lights||[])addHardware(devices,q);for(const q of row.boxes)addHardware(detail,q);record(host,'surfaceDevices',devices,a);record(host,'surfaceDetail',detail,b);
   for(const q of row.projections||[]){const start=devices.ni;for(const batch of q.batches)triangleMesh(devices,batch.triangles,batch.color,30,249);record(host,'surfaceDevices',devices,start,{projection:true,id:q.id,kind:q.kind,ownerId:q.ownerId,baseId:q.baseId,patchId:q.patchId,anchor:q.anchor,center:q.center,axis:q.axis,normal:q.normal,footprint:q.footprint,bounds:q.bounds,normalRange:q.normalRange,maxOutset:q.maxOutset,dimensions:q.dimensions,catwalkWidth:q.catwalkWidth,attachmentReach:q.attachmentReach,maxAttachmentReach:q.maxAttachmentReach});}
   for(const item of row.devices){const a=devices.ni;for(const q of item.hardware)addHardware(devices,q);record(item.id,'surfaceDevices',devices,a);}
   if(/^p\d+$/.test(row.host))record(+row.host.slice(1),'surfaceArmor',armor,start[0]);continue;
  }
  for(const item of row.devices){addBox(devices,item,surfacePaintTone(paint,.92));const strips=Math.max(2,Math.min(12,Math.floor(item.size[1]/Math.max(.04,item.size[0]*.12))));for(let i=0;i<strips;i++){const c=C.add(item.center,C.add(C.mul(item.v,(i/(strips-1)-.5)*item.size[1]*.78),C.mul(item.normal,item.size[2]*.6)));addBox(devices,{...item,center:c,size:[item.size[0]*.8,item.size[1]/strips*.25,item.size[2]*.35]},surfacePaintTone(paint,.52));}}
  for(const item of row.boxes)if(item.rounded){const half=C.mul(item.u,item.size[0]/2);axisFrustum(detail,C.sub(item.center,half),C.add(item.center,half),item.size[2]/2,item.size[2]/2,item.color,true,false,8);}else addBox(detail,item);
  if(!opt.coded&&struts.has(row.host))bareRange(armor,begin);
  if(/^p\d+$/.test(row.host)){const id=+row.host.slice(1);for(const [name,g,i]of [['surfaceArmor',armor,0],['surfaceDevices',devices,1],['surfaceDetail',detail,2]])if(g.ni>start[i])(ranges[id]||(ranges[id]=[])).push([name,start[i],g.ni-start[i]]);}
 }
 for(const lamp of thinArmorLights(ship,key)){const start=devices.ni;quad(devices,lamp.points,lamp.normal,UV_WHITE,WHITE,253);record(lamp.host,'surfaceDevices',devices,start);}
 for(const g of [devices,detail])for(let i=3;i<g.n*4;i+=4)if(g.col[i]===255)g.col[i]=249;
 if(opt.coded)for(let i=3;i<armor.n*4;i+=4)if(armor.col[i]===251)armor.col[i]=255;
 return {surfaceArmor:armor,surfaceDevices:devices,surfaceDetail:detail};
}
function meshParts(ship,opt){
  const result=v3MeshParts(ship,opt);Object.assign(result.g,meshReferenceParts(ship,result.ranges));structureDetails(ship,result);
  routeBuriedApparatus(ship,result);
  Object.assign(result.g,meshSurfaceLayers(ship,result.ranges,{coded:!!opt.coded}));
  if(opt.coded)for(const g of Object.values(result.g))for(let i=3;i<g.n*4;i+=4)if(g.col[i]===251)g.col[i]=255;
  return result;
}
// 2026-11-12 Structures first (user request: settle the moved structure before the compartments and
// equipment). The struct, plate and refStruct groups exactly as meshParts builds them, from the parts
// that can write to them (structures, engine foundations, external sensors, canopies, astromechs),
// with the same details and buried-apparatus routing, but without re-deriving compartments: the
// Worker sends these right after placement resolution and the full meshes follow.
const STRUCTURE_GROUPS=Object.freeze(['struct','plate','refStruct']),STRUCTURE_WRITERS=new Set(['engine','sensor','cockpit','astromech']);
function meshStructures(ship,opt={}){
  const run=()=>{
    const out={struct:new Geo(2048),plate:new Geo(1024),gen:new Geo(64),shield:new Geo(64),hyper:new Geo(64),interior:new Geo(64),engine:new Geo(64),plant:new Geo(64),nozzle:new Geo(64),hangar:new Geo(64)},glow=[],ranges={};
    for(const p of ship.parts){if(!C.isShapePart(p)&&!STRUCTURE_WRITERS.has(p.k))continue;const before=geoMarks(out);meshOnePart(out,p,ship,opt,glow);markRanges(ranges,p.id,before,out);}
    const result={g:out,glow,ranges};Object.assign(result.g,meshReferenceParts(ship,result.ranges));structureDetails(ship,result);routeBuriedApparatus(ship,result);
    const g={},kept={};for(const k of STRUCTURE_GROUPS)g[k]=result.g[k];
    for(const [id,list] of Object.entries(result.ranges)){const r=list.filter(([k])=>STRUCTURE_GROUPS.includes(k));if(r.length)kept[id]=r;}
    if(opt.coded)for(const geo of Object.values(g))for(let i=3;i<geo.n*4;i+=4)if(geo.col[i]===251)geo.col[i]=255;
    return {g,ranges:kept,groups:STRUCTURE_GROUPS.slice()};
  };
  return C.withHullCacheScope?C.withHullCacheScope(run):run();
}
function structureDetails(ship,result){
  const g=result.g.struct,detail=ship.detail??1,managed=ship.surfaces?.armorOnly!==1&&ship.surfaces?.patches?.some(p=>p.functionMode==='equipment')?C.surfacePatches(ship).filter(p=>p.config?.functionMode==='equipment'):[];
  if(detail){
    // Deck edging and repeating stiffeners make scale legible; the editor controls their pitch.
    for(const p of ship.parts.filter(isStructuralPart)){const before=g.ni;try{structDetailFor(p);}finally{const n=g.ni-before;if(n>0)(result.ranges[p.id]||(result.ranges[p.id]=[])).push(['struct',before,n]);}}
    function structDetailFor(p){
      if(launcherRecessHost(ship,'p'+p.id))return;
      if(ship.solidCuts?.some(c=>ship.hull.assembly||c.structures))return;
      if(p.form==='reference'||p.plate||measuredHullSolid(ship,p))return;
      if(p.form==='ellipsoid'){if(!ship.hullSkin?.enabled)bulbDetail(p,g);return;}
      if(p.form==='dome'||p.form==='cylinder'||p.form==='cone')return;
      structuralDetail(p,g,Math.max(1,ship.hull.L/3200),managed.filter(q=>q.host==='p'+p.id));const col=p.paint?hex(p.paint):ship.paint==='dark'?[92,103,114]:ship.paint==='cis'?DETAIL_CIS:[156,163,166];
      if(p.ribSpacing){const spacing=Math.max(5,p.ribSpacing),[l,w,h]=p.s;
        for(let x=-l/2+spacing;x<l/2-spacing;x+=spacing)for(const sg of [-1,1]){
          const local=[x,-h*.1,sg*w*.5],c=C.worldStruct(p,local);if(p.form==='box'){const f=C.structFrame(p);box(g,[...f.fw,...f.up,...f.rt],c,0,0,0,1.3,h*.64,1.6,col);}
        }
      }
    }
    // Service equipment and transverse frames recessed inside the side trench.
    for(const tr of (ship.hullSkin?.enabled||ship.solidCuts?.length?[]:ship.trenches||[]))for(let t=tr.from+.012;t<tr.to-.012;t+=.019/detail){const x=t*ship.hull.L,s=C.sectionBase(ship.hull,x),depth=Math.min(s.hw*.8,tr.depth*(tr.taper?s.pw:1));const y=s.ybot+s.h*tr.level;
      for(const sign of tr.side==='both'?[-1,1]:[tr.side==='port'?-1:1]){const wall=C.originalSurface(ship,x,2,y,sign);if(wall==null)continue;const z=wall+sign*1.8;if(ship.hatches.some(h=>{const b=C.openingBounds(ship,h);return b&&x>b[0]-8&&x<b[3]+8&&y>b[1]-tr.height/2&&y<b[4]+tr.height/2&&z>b[2]-8&&z<b[5]+8;}))continue;boxSolid(g,[x-1.4,y-tr.height*.34,z-1],[x+1.4,y+tr.height*.34,z+1],[92,107,114],20);const seed=Math.sin(x*.13)*.5+.5;boxSolid(g,[x+2,y-tr.height*.26,z-2],[x+5+seed*6,y+tr.height*.14,z+2],[130,137,139],20);}
    }
  }
}
// Open machinery scenery must not reveal coloured bodies that are still
// enclosed by the original ship. Keep these bodies in the diagnostic mesh;
// genuinely exposed apparatus, structures and hangar mouths remain exterior.
function routeBuriedApparatus(ship,result){
 const native=new Set(['struct','gen','shield','hyper','engine','nozzle','refStruct','refEngine']),remove=new Map(),moved=[];
 for(const p of ship.parts||[]){if(C.isShapePart(p)||p.surfacePatch||p.k==='hangar')continue;const spans=(result.ranges[p.id]||[]).filter(([name,,count])=>native.has(name)&&count>0);if(!spans.length)continue;let enclosed=true;
  for(const [name,start,count]of spans){const g=result.g[name],seen=new Set();for(let i=start;i<start+count&&enclosed;i++){const k=g.idx[i];if(seen.has(k))continue;seen.add(k);const point=[0,1,2].map(a=>g.pos[k*3+a]+g.nor[k*3+a]/127*.001);if(!C.insideOriginalEnvelope(ship,point))enclosed=false;}
   // Vertices on separate pieces of a concave envelope cannot hide a bridge
   // spanning an actual external gap between them.
   for(let i=start;i<start+count&&enclosed;i+=3){const point=[0,1,2].map(a=>(g.pos[g.idx[i]*3+a]+g.pos[g.idx[i+1]*3+a]+g.pos[g.idx[i+2]*3+a])/3);if(!C.insideOriginalEnvelope(ship,point))enclosed=false;}if(!enclosed)break;
  }if(!enclosed)continue;
  for(const span of spans){const [name,start,count]=span,g=result.g[name],inside=result.g.interior,begin=inside.ni;inside.room(count,count);
   for(let i=start;i<start+count;i+=3){const base=inside.n;for(let j=0;j<3;j++){const k=g.idx[i+j],col=Array.from(g.col.subarray(k*4,k*4+3),v=>name.startsWith('ref')?Math.min(255,v*2):v);inside.v(...g.pos.subarray(k*3,k*3+3),...Array.from(g.nor.subarray(k*3,k*3+3),v=>v/127),g.uv[k*2],g.uv[k*2+1],col,g.col[k*4+3]);}inside.tri(base,base+1,base+2);}
   (remove.get(name)||remove.set(name,[]).get(name)).push([start,count]);moved.push({id:p.id,range:['interior',begin,count]});
  }
 }
 for(const [name,spans]of remove){const g=result.g[name],drop=new Uint8Array(g.ni),prefix=new Uint32Array(g.ni+1);for(const [start,count]of spans)drop.fill(1,start,start+count);for(let i=0;i<g.ni;i++)prefix[i+1]=prefix[i]+!drop[i];for(let i=0;i<g.ni;i++)if(!drop[i])g.idx[prefix[i]]=g.idx[i];g.ni=prefix[prefix.length-1];
  for(const id in result.ranges)result.ranges[id]=result.ranges[id].flatMap(r=>r[0]!==name?[r]:prefix[r[1]+r[2]]>prefix[r[1]]?[[name,prefix[r[1]],prefix[r[1]+r[2]]-prefix[r[1]]]]:[]);
 }
 for(const q of moved)(result.ranges[q.id]||(result.ranges[q.id]=[])).push(q.range);
}
// 2026-12-27 A door with a colour of its own (h.paint): its leaves take it, its frame a darker shade, and leaves and frame are as thick and as wide as the opening is large, not the two metres of a ship's gate (a shuttle's door is no larger than that).
const doorCol=h=>typeof h.paint==='string'&&/^#[0-9a-f]{6}$/i.test(h.paint)?[1,3,5].map(i=>parseInt(h.paint.slice(i,i+2),16)):null;
const doorScale=b=>{const s=[0,1,2].map(i=>b[i+3]-b[i]).sort((a,c)=>a-c)[1];return C.clamp(s/24,.05,1);};
function meshSlidingHatchPanel(ship,h,panel,open=0){
  const own=doorCol(h),ob=own&&C.openingBounds(ship,h),sc=ob?doorScale(ob):1,shade=k=>own.map(v=>Math.round(v*k));
  const g=new Geo(panel.tris.length/3+100),T=panel.tris,offset=[0,0,0],edges=new Map(),face=own?own:ship.paint==='republic'&&h.face==='top'?[132,48,56]:ship.paint==='dark'?[103,116,129]:ship.paint==='cis'?PANEL_CIS:[174,180,184];if(!panel.flap)offset[panel.axis]=panel.side*panel.travel*C.clamp(open,0,1);
  const flap=panel.flap/* #87 a flap leaf turns about its hinge instead of sliding */,point=(i,lift)=>{const q=[T[i],T[i+1],T[i+2]].map((v,k)=>v+offset[k]+h.n[k]*lift);return flap?C.flapPoint(q,flap,open):q;},thick=flap&&T.length?C.sub(C.flapPoint(C.add([T[0],T[1],T[2]],h.n),flap,open),C.flapPoint([T[0],T[1],T[2]],flap,open)):h.n,key=p=>p.map(v=>Math.round(v*1000)).join(',');
  for(let i=0;i<T.length;i+=9){const q=[0,3,6].map(j=>point(i+j,.18*sc)),back=[0,6,3].map(j=>point(i+j,-.8*sc));triangleMesh(g,q.flat(),face,42);triangleMesh(g,back.flat(),own?shade(.6):[93,105,113],42);
    for(let j=0;j<3;j++){const a=q[j],b=q[(j+1)%3],ak=key(a),bk=key(b),edge=ak<bk?ak+'|'+bk:bk+'|'+ak,old=edges.get(edge);if(old)old.count++;else edges.set(edge,{a,b,count:1});}
  }
  // The exposed panel edges retain thickness as the two halves slide apart.
  for(const edge of edges.values())if(edge.count===1){const a=edge.a,b=edge.b,down=C.mul(thick,-.98*sc),ab=C.add(a,down),bb=C.add(b,down),n=C.norm(C.cross(C.sub(b,a),down));quad(g,[a,b,bb,ab],n,UV_WHITE,own?shade(.7):[105,117,123],255);axisFrustum(g,a,b,.18*sc,.18*sc,own?shade(.62):[89,98,104],false);}
  return g;
}
function appendGeo(target,g){
 // Cached meshes already contain the packed GPU attributes. Copy their active
 // ranges directly instead of unpacking every normal/colour into temporary
 // arrays and packing the same values again through Geo.v.
 target.room(g.n,g.ni);const base=target.n;
 target.pos.set(g.pos.subarray(0,g.n*3),base*3);
 target.nor.set(g.nor.subarray(0,g.n*3),base*3);
 target.uv.set(g.uv.subarray(0,g.n*2),base*2);
 target.col.set(g.col.subarray(0,g.n*4),base*4);
 for(let i=0;i<g.ni;i++)target.idx[target.ni+i]=base+g.idx[i];
 target.n+=g.n;target.ni+=g.ni;
}
function meshHatches(ship){
  const out=v3MeshHatches({...ship,hatches:ship.hatches.filter(h=>!h.portal&&!h.skinAsset)});
  for(const h of ship.hatches.filter(h=>h.portal&&!h.skinAsset)){
    const b=C.openingBounds(ship,h);if(!b)continue;
    const {axis,longAxis:l,widthAxis:u}=C.hatchAxes(h),step=Math.max(1,Math.ceil((b[l+3]-b[l])/16)),g=out.open,open=h.open??1;
    const sample=(x,v)=>C.openingFieldPoint(ship,h,x,v),edges=[b[u],b[u+3]],own=doorCol(h),rimW=own?2*doorScale(b):2,col=own?own.map(v=>Math.round(v*.7)):ship.paint==='republic'?[138,47,54]:[173,178,179];
    for(let i=0;i<step;i++){
      const x0=C.lerp(b[l],b[l+3],i/step),x1=C.lerp(b[l],b[l+3],(i+1)/step);
      for(let side=0;side<2;side++){
        const mid=(b[u]+b[u+3])/2,sg=side?1:-1,e0=mid+sg*C.openingHalf(b,x0,u),e1=mid+sg*C.openingHalf(b,x1,u),rim=sg*rimW;
        const ps=[sample(x0,e0+rim),sample(x1,e1+rim),sample(x1,e1),sample(x0,e0)];if(ps.every(Boolean))quad(g,ps,h.n,UV_WHITE,col,255);

      }
      // Landing deck centerline and bay-side guidance lamps, located down inside the mouth.
      if(axis===1&&h.n[1]>0){const zmid=(b[2]+b[5])/2,y=b[1]+.5;boxSolid(g,[x0,y,zmid-.4],[x1-2,y+.18,zmid+.4],[218,183,94],8);for(const z of [zmid-C.openingHalf(b,x0)+2,zmid+C.openingHalf(b,x0)-2])boxSolid(g,[x0+2,y,z-.4],[x0+3,y+.7,z+.4],[140,206,214],2);}
    }
    if(h.k==='ray'&&open>0&&(!h._doorDetached||h._rayOnly))meshRayField(out.ray,ship,h,b,open);
    if(C.isSlidingHatch(ship,h)&&!h._doorDetached)for(const panel of C.slidingHatchPanels(ship,h))appendGeo(out.open,meshSlidingHatchPanel(ship,h,panel,open));
  }
  return out;
}
// Ray shield over an open mouth, drawn by FS_RAY. The field (vertex alpha 255)
// carries uv.x = 0 on its boundary rising to 1 one rim width inside, so the
// shader can light the emitter edge; the halo (vertex alpha 0) is a strip on the
// plating around the mouth with uv.x = 0 at the edge and 1 at its outer border.
const RAY_FIELD_COL=[150,205,255],RAY_HALO_COL=[110,180,255];
function meshRayField(g,ship,h,b,open){
  const {longAxis:l,widthAxis:u}=C.hatchAxes(h),x0=b[l],x1=b[l+3],len=x1-x0;if(!(len>0))return;
  const mid=(b[u]+b[u+3])/2,slide=C.slidingHatchSpec(ship,h),full=x=>C.openingHalf(b,x,u),half=x=>slide&&!slide.swapped&&!slide.flap?Math.min(full(x),slide.travel*open):full(x)*open/* #87 a door that parts along the other axis, or a flap, narrows the field evenly while it moves */;
  const R=C.clamp(Math.min(len,2*Math.max(full(x0),full(x1)))*.1,2.5,12),r=Math.min(R,len/2),sample=(x,v)=>C.openingFieldPoint(ship,h,x,v),inset=h._rayInset||0;
  const xs=[x0,x0+r],inner=len-2*r,n=Math.ceil(inner/16);for(let i=1;i<n;i++)xs.push(x0+r+inner*i/n);if(inner>1e-6)xs.push(x1-r);xs.push(x1);
  const put=(ps,ts,col,a)=>{if(ps.every(Boolean))quad(g,ps,h.n,ts.map(t=>[C.clamp(t,0,1),0]),col,a);};
  // Field: four columns across (edge, one rim width in, mirrored) at every station.
  const rows=xs.map(x=>{const hw=half(x),rr=Math.min(R,hw),dx=Math.min(x-x0,x1-x),vs=[-hw,-hw+rr,hw-rr,hw],dv=[0,rr,rr,0];return vs.map((v,j)=>{const p=sample(x,mid+v);return {p:p&&inset?C.sub(p,C.mul(h.n,inset)):p,t:Math.min(dx,dv[j])/R};});});
  for(let i=0;i+1<rows.length;i++)for(let j=0;j<3;j++){const q=[rows[i][j],rows[i+1][j],rows[i+1][j+1],rows[i][j+1]];put(q.map(o=>o.p),q.map(o=>o.t),RAY_FIELD_COL,255);}
  // Halo on the plating along both sides, across both ends and round the corners.
  // A strip that would bridge a step in the plating is left out.
  const W=C.clamp(R*1.6,4,20),rim=(x,v)=>C.openingRimPoint(ship,h,x,v),axis=C.hatchAxes(h).axis;
  const halo=(ps,ts)=>{if(!ps.every(Boolean))return;const lo=Math.min(...ps.map(p=>p[axis])),hi=Math.max(...ps.map(p=>p[axis]));if(hi-lo<=W*.9)quad(g,ps,h.n,ts.map(t=>[t,0]),RAY_HALO_COL,0);};
  for(const s of [-1,1]){
    for(let i=0;i+1<xs.length;i++){const xa=xs[i],xb=xs[i+1],ea=mid+s*full(xa),eb=mid+s*full(xb);halo([rim(xa,ea),rim(xb,eb),rim(xb,eb+s*W),rim(xa,ea+s*W)],[0,0,1,1]);}
    const x=s<0?x0:x1,hw=full(x),m=Math.max(1,Math.ceil(2*hw/16));
    for(let j=0;j<m;j++){const va=mid-hw+2*hw*j/m,vb=mid-hw+2*hw*(j+1)/m;halo([rim(x,va),rim(x,vb),rim(x+s*W,vb),rim(x+s*W,va)],[0,0,1,1]);}
    for(const c of [-1,1]){const e=mid+c*hw;halo([rim(x,e),rim(x+s*W,e),rim(x+s*W,e+c*W),rim(x,e+c*W)],[0,1,1,1]);}
  }
}


function engineBell(out,p,a,b,u,color,glow,ship){
 const hasSkin=!!meshAsset(C.engineAppearance(p)?.skinAsset),r=p.d/2,on=!p.placement?.pendingGeometry&&!p.placement?.validationFailed&&C.engineVented(ship,p)&&!!C.reactorFor(ship,p),f=C.frameAxis(u),throat=C.clamp(p.throatRatio??.34,.18,.8),tip=C.add(a,C.mul(u,C.len(C.sub(b,a))*.16));
 if(!hasSkin){
 axisFrustum(out.engine,a,b,r*.6,r,color,false);
 // The inside of the bell must face inward; reversing the axis alone is insufficient.
 axisFrustum(out.engine,b,tip,r*.94,r*throat,[53,67,76],false,true);
 // (v21 ribs and collar scale down with a small engine, so they do not stand out of a craft's hull)
 for(let i=0;i<20;i++){const angle=i/20*Math.PI*2,radial=C.add(C.mul(f.v,Math.cos(angle)),C.mul(f.w,Math.sin(angle)));axisFrustum(out.engine,C.add(a,C.mul(radial,r*.62)),C.add(b,C.mul(radial,r*1.015)),Math.min(Math.max(.25,r*.016),r*.05),Math.min(Math.max(.25,r*.018),r*.05),[105,117,125],false);}
 axisFrustum(out.engine,C.sub(b,C.mul(u,Math.min(.6,r*.15))),C.add(b,C.mul(u,Math.min(.6,r*.15))),r*1.02,r*1.02,[170,180,184],false);
 }
 const g=on?out.nozzle:out.engine,N=radialSegments(r*throat);g.room(N+2,N*3);const base=g.n;g.v(...tip,...u,.5,.5,on?WHITE:[33,42,47],255);
 for(let i=0;i<=N;i++){const t=i/N*Math.PI*2,q=C.add(tip,C.add(C.mul(f.v,Math.cos(t)*r*throat),C.mul(f.w,Math.sin(t)*r*throat)));g.v(...q,...u,.5+.5*Math.cos(t),.5+.5*Math.sin(t),on?WHITE:[33,42,47],255);}for(let i=0;i<N;i++)g.tri(base,base+i+1,base+i+2);
 if(on)glow.push(...C.add(b,C.mul(u,r*(hasSkin ? .5 : .12))),r*.8);
}
// Large staggered armor plates; only thin joints are dark, never rows of windows.
function plateDetail(ship,g){
 const detail=ship.detail??1;if(!detail)return;
 const h=ship.hull,ds=Math.max(1,h.L/3200),R=rng(7103),mouths=ship.hatches.map(a=>C.openingBounds(ship,a)).filter(Boolean);
 for(const sign of [1,-1]){let x=Math.max(4,(h.start||0)*h.L+1);
 while(x<h.L-8){const l=(38+R()*67)*ds,x1=Math.min(h.L-5,x+l),hw=Math.min(C.sectionBase(h,x).hw,C.sectionBase(h,x1).hw)-2;
  for(let z=-hw;z<hw-5;){const w=(18+R()*44)*ds,z1=Math.min(hw,z+w),val=Math.round(188+R()*9);const point=(xx,zz)=>{const y=C.originalSurface(ship,xx,1,zz,sign);return y==null?null:[xx,y+sign*.22,zz];};
   const ps=[[x,z],[x1,z],[x1,z1],[x,z1]].map(([xx,zz])=>point(xx,zz));
   const opening=mouths.some(b=>x1>b[0]&&x<b[3]&&z1>b[2]-2&&z<b[5]+2&&sign*(b[1]+b[4]-h.H)>0);
   const red=ship.paint==='republic'&&!ship.livery&&((x>h.L*.52&&Math.abs((z+z1)/2)<C.sectionBase(h,x).hw*.28)||(x<h.L*.29&&x1>h.L*.22));
   if(ps.every(Boolean)&&!opening&&!red){const n=C.norm(C.cross(C.sub(ps[3],ps[0]),C.sub(ps[1],ps[0]))),order=sign>0?[0,3,2,1]:[0,1,2,3];quad(g,order.map(i=>ps[i]),C.mul(n,sign),[[0,0],[0,1],[1,1],[1,0]],[val,val+3,val+4],251);
    // Narrow, non-repeating joints rather than isolated checkerboard squares.
    for(const edge of [[ps[0],ps[1]],[ps[1],ps[2]]]){const [a,b]=edge,v=C.norm(C.cross(C.sub(b,a),n)),q=[a,b,C.add(b,C.mul(v,.38)),C.add(a,C.mul(v,.38))].map(p=>C.add(p,[0,sign*.06,0]));quad(g,sign>0?q:q.reverse(),C.mul(n,sign),UV_WHITE,[143,152,158],255);}
   }
   z=z1;
  }x=x1;
 }}
}
// v24 The measured solids of the STL-rebuilt CIS examples (buildMeasuredSolids in core.js) carry ids from 100000.
const MEASURED_HULL_REFERENCES=new Set(['recusant','recusantDn','munificent','providence','providenceDn','lucrehulk','lh3210']);
function measuredHullSolid(ship,p){return p?.id>=100000&&MEASURED_HULL_REFERENCES.has(ship?.reference)&&['loft','roundloft','outline'].includes(p.form);}
function structuralDetail(p,g,ds=1,managed=[]){
 if(p.skin==='plain'||p.s[2]<10||p.s[0]<30)return;
 const T=C.structTriangles(p),service=p.skin==='service';
 const owned=(point,normal)=>managed.some(p=>C.dot(p.normal,normal)>.98&&Math.abs(C.dot(C.sub(point,p.center),p.normal))<1&&C.rayTris(surfaceTriangles(p),C.add(point,C.mul(p.normal,2)),C.mul(p.normal,-1)));
 // Mechanical bays on the walls are actual shallow geometry, with no glass or emission.
 for(let i=0;i<T.length;i+=9){const a=Array.from(T.slice(i,i+3)),b=Array.from(T.slice(i+3,i+6)),c=Array.from(T.slice(i+6,i+9)),n=C.norm(C.cross(C.sub(b,a),C.sub(c,a)));
  if(Math.abs(n[1])>.6)continue;
  const fw=C.norm(C.cross([0,1,0],n)),up=C.norm(C.cross(n,fw)),M=[...fw,...n,...up],q=[a,b,c].map(v=>[C.dot(v,fw),C.dot(v,up)]),step=(service?12:34)*ds;
  const minX=Math.min(...q.map(v=>v[0])),maxX=Math.max(...q.map(v=>v[0])),minY=Math.min(...q.map(v=>v[1])),maxY=Math.max(...q.map(v=>v[1]));
  const inside=(x,y)=>{const cross=(a,b)=>(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]),v=[cross(q[0],q[1]),cross(q[1],q[2]),cross(q[2],q[0])];return v.every(v=>v>=.5)||v.every(v=>v<=-.5);};
  for(let y=Math.ceil(minY/(23*ds))*(23*ds)+7;y<maxY-2;y+=23*ds)for(let x=Math.ceil(minX/step)*step+3;x<maxX-2;x+=step){const seed=(Math.sin(x*17.1+y*12.7)+1)/2,w=step*(.4+seed*.32),ht=(service?12+seed*10:5+seed*3)*ds;if(![[x-w/2,y-ht/2],[x+w/2,y-ht/2],[x+w/2,y+ht/2],[x-w/2,y+ht/2]].every(([x,y])=>inside(x,y)))continue;
   const o=C.add(C.add(C.mul(fw,x),C.mul(up,y)),C.mul(n,C.dot(a,n)+.12));
   if(owned(o,n))continue;
   if(service){box(g,M,o,0,.28,0,w,.55,ht,[155,166,172]);box(g,M,o,w*.12,.9,ht*.1,w*.54,1.3,ht*.58,[184,192,197]);if(seed>.35){for(const xx of [-w*.31,-w*.20]){const start=C.add(o,C.add(C.mul(fw,xx),C.mul(up,-ht*.4))),end=C.add(start,C.mul(up,ht*.8));axisFrustum(g,C.add(start,C.mul(n,1)),C.add(end,C.mul(n,1)),.43,.43,[111,127,137],false,false,8);}}}
   else if(seed>.45)box(g,M,o,0,.28,0,w,.55,ht,[192,199,202]);
  }
 }
 // Roof plate edges are intersections with ship X/Z planes. They stay
 // fore-and-aft/transverse in plan view even on a doubly tilted structure.
 for(let i=0;i<T.length;i+=9){const tri=[Array.from(T.slice(i,i+3)),Array.from(T.slice(i+3,i+6)),Array.from(T.slice(i+6,i+9))],n=C.norm(C.cross(C.sub(tri[1],tri[0]),C.sub(tri[2],tri[0])));if(n[1]<.6||owned(C.mul(tri.reduce((a,b)=>C.add(a,b),[0,0,0]),1/3),n))continue;
  const xs=tri.map(q=>q[0]),zs=tri.map(q=>q[2]),pitchX=68*ds,pitchZ=46*ds;
  for(let x=Math.floor(Math.min(...xs)/pitchX)*pitchX;x<Math.max(...xs);x+=pitchX)for(let z=Math.floor(Math.min(...zs)/pitchZ)*pitchZ;z<Math.max(...zs);z+=pitchZ){const R=rng(surfaceSeed(x+'|'+z,37)),l=(17+R()*23)*ds,w=(12+R()*21)*ds,dx=8*ds+R()*7*ds,dz=5*ds+R()*6*ds;let poly=tri;for(const [axis,lim,sign]of [[0,x+dx,true],[0,x+dx+l,false],[2,z+dz,true],[2,z+dz+w,false]])poly=C.clipPoly(poly,axis,lim,sign);if(poly.length<3)continue;const out=[];C.triangulateFan(poly.map(q=>C.add(q,C.mul(n,.23))),out);hullTriangleMesh(g,out,[200,205,208],48);}
 }
}
function bulbDetail(p,g){
 if(p.skin==='plain')return;const point=(a,b,e=.25)=>C.worldStruct(p,[(p.s[0]/2+e)*Math.sin(a)*Math.cos(b),(p.s[2]/2+e)*Math.cos(a),(p.s[1]/2+e)*Math.sin(a)*Math.sin(b)]);
 for(let row=1;row<12;row++)for(let col=0;col<32;col++){const a=row/12*Math.PI,b=col/32*Math.PI*2,a1=a+.005,b1=(col+1)/32*Math.PI*2,ps=[point(a,b),point(a1,b),point(a1,b1),point(a,b1)],n=C.norm(C.sub(ps[0],p.c));quad(g,[ps[3],ps[2],ps[1],ps[0]],n,UV_WHITE,[157,168,174],255);}
 for(let col=0;col<16;col++)for(let row=0;row<24;row++){const a=row/24*Math.PI,a1=(row+1)/24*Math.PI,b=col/16*Math.PI*2,ps=[point(a,b),point(a1,b),point(a1,b+.006),point(a,b+.006)],n=C.norm(C.sub(ps[0],p.c));quad(g,[ps[3],ps[2],ps[1],ps[0]],n,UV_WHITE,[157,168,174],255);}
}

function sensorShell(g,p,color){
 const rigid=C.seatedOnBody(p),size=p.skinSize||[p.d,p.d,p.d],scale=p.d/Math.max(...size),point=q=>rigid?C.worldStruct(p,q.map((n,i)=>n*size[i]*scale/p.d)):C.add(p.c,q);
 const phi=(1+Math.sqrt(5))/2,v=[[-1,phi,0],[1,phi,0],[-1,-phi,0],[1,-phi,0],[0,-1,phi],[0,1,phi],[0,-1,-phi],[0,1,-phi],[phi,0,-1],[phi,0,1],[-phi,0,-1],[-phi,0,1]].map(C.norm);
 const faces=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
 const draw=(a,b,c,depth)=>{if(depth){const ab=C.norm(C.add(a,b)),bc=C.norm(C.add(b,c)),ca=C.norm(C.add(c,a));draw(a,ab,ca,depth-1);draw(ab,b,bc,depth-1);draw(ca,bc,c,depth-1);draw(ab,bc,ca,depth-1);return;}const center=C.mul(C.add(C.add(a,b),c),1/3),f=.96,T=[a,b,c].flatMap(q=>point(C.mul(C.add(center,C.mul(C.sub(q,center),f)),p.d/2)));triangleMesh(g,T,color.map(x=>Math.round(x*(.92+Math.abs(center[1])*.07))),30);};
 for(const f of faces)draw(...f.map(i=>v[i]),2);
}

function structureBands(p,g,T=C.structTriangles(p)){for(let i=0;i<T.length;i+=9){const world=[Array.from(T.slice(i,i+3)),Array.from(T.slice(i+3,i+6)),Array.from(T.slice(i+6,i+9))],poly=world.map(q=>C.localStruct(p,q)),n=C.norm(C.cross(C.sub(world[1],world[0]),C.sub(world[2],world[0])));for(const [a,b] of p.bands){const q=C.clipPoly(C.clipPoly(poly,0,(a-.5)*p.s[0],true),0,(b-.5)*p.s[0],false).map(v=>C.add(C.worldStruct(p,v),C.mul(n,.3))),out=[];C.triangulateFan(q,out);triangleMesh(g,out,bandColor(p),42);}}}

// Paint stripes running a curved shell plate's length, just proud of its outer face.
function shellStripes(p,g){
 const rows=C.structRows(p),n=Math.max(8,Math.min(48,rows.length*6)),T=[];
 for(const [a,b] of p.stripes)for(let i=0;i<n;i++)for(let j=0;j<3;j++){
  const u0=i/n,u1=(i+1)/n,v0=a+(b-a)*j/3,v1=a+(b-a)*(j+1)/3,q=[[u0,v0],[u0,v1],[u1,v1],[u1,v0]].map(([u,v])=>C.shellPoint(p,u,v,.3)),up=C.sub(C.shellPoint(p,(u0+u1)/2,(v0+v1)/2,1.3),C.shellPoint(p,(u0+u1)/2,(v0+v1)/2,.3));
  for(const [x,y,z] of [[q[0],q[1],q[2]],[q[0],q[2],q[3]]]){const nn=C.cross(C.sub(y,x),C.sub(z,x));if(C.dot(nn,up)>=0)T.push(...x,...y,...z);else T.push(...x,...z,...y);}
 }
 triangleMesh(g,Float32Array.from(T),bandColor(p),42);
}
function arcPaintBands(p,g){
 const {start,sweep}=C.arcParameters(p),N=Math.ceil(sweep*22),paint={...p,s:[p.s[0]+.7,p.s[1]+.7,p.s[2]+.7]},T=[];
 for(const band of p.arcBands)for(let i=0;i<N;i++)for(let j=0;j<3;j++){
  const a=start+i/N*sweep,an=start+(i+1)/N*sweep,b=C.lerp(...band,j/3)*Math.PI*2,bn=C.lerp(...band,(j+1)/3)*Math.PI*2;
  const ps=[[a,b],[a,bn],[an,bn],[an,b]].map(([a,b])=>C.arcPoint(paint,a,b));C.triangulateFan(ps,T);
 }
 let tris=Float32Array.from(T);for(const m of p._apertures||[])tris=C.subtractBoxMesh(tris,m.b);
 triangleMesh(g,tris,bandColor(p),42);
}

// Indexed, textured modules from the two CC BY reference models.
// Reference meshes store half of the colour factor; the shader doubles it, so
// a model's tone correction may brighten as well as darken its texture.
const REF_ONE=[128,128,128];
function refTone(id,base=WHITE){const f=C.REFERENCE_TONE[id]||[1,1,1];return [0,1,2].map(i=>Math.max(0,Math.min(255,Math.round(base[i]/255*128*f[i]))));}
function plainFitAsset(f){return meshAsset(f.skinAsset||C.FITS[f.k]?.asset)?.plainMetal;}
function familyReferenceAsset(f){const id=f.skinAsset||C.FITS[f.k]?.asset,a=meshAsset(id);return C.FITS[f.k]?.cat==='w'/* 2026-12-17 R24: the octuple is an R24 model now and takes the shared paint like the others */&&a&&!a.paletteCodes/* regression review 2026-12-17: an R24 model keeps its own skin and colours (the family paint set every vertex to one tone, alpha 255) and its distant-view mesh, even under an old key */&&['imperial-photo-family','light-photo-family','capital-photo-family','moncal-photo-family','point-defense-photo','cis-photo-family'].includes(a.nativeCalibration)?a:null;}
function sharedProceduralTurret(f){return ['pd','ionL','cturret'].includes(f.k)&&!C.FITS[f.k]?.asset;}
// The supplied FBX has no texture atlas. Keep its indexed normals and geometry,
// but render it with the ordinary fitting metal in the editor and fleet alike.
// A fitting's reference transform is affine for its complete static pose.
// Resolve the frame, archive levelling and pitch once instead of rebuilding
// those vectors and trigonometric terms for every decoded vertex.
function fitReferenceTransform(f){
 const origin=C.referenceFitPoint(f,[0,0,0]),x=C.sub(C.referenceFitPoint(f,[1,0,0]),origin),y=C.sub(C.referenceFitPoint(f,[0,1,0]),origin),z=C.sub(C.referenceFitPoint(f,[0,0,1]),origin);
 return v=>[origin[0]+v[0]*x[0]+v[1]*y[0]+v[2]*z[0],origin[1]+v[0]*x[1]+v[1]*y[1]+v[2]*z[1],origin[2]+v[0]*x[2]+v[1]*y[2]+v[2]*z[2]];
}
const PLAIN_FIT_CACHE=new WeakMap();
// 2026-12-17 the distant-view mesh of an R24 model (asset.lod), split at its own level indices.
const PLAIN_FIT_FAR_CACHE=new WeakMap();
function appendPlainFitFar(g,f){
 const id=f.skinAsset||C.FITS[f.k].asset,a=meshAsset(id),l=a?.lod,d=l&&C.decodeReferenceLod?.(id);if(!d)return false;
 const key=JSON.stringify([f,C.fitSpec(f)],(k,v)=>k.startsWith('_')?undefined:v);let item=PLAIN_FIT_FAR_CACHE.get(f);
 if(!item||item.key!==key){const mesh=new Geo(l.n);appendReference(mesh,id,fitReferenceTransform(f),null,a.paletteCodes?STRUCT_PAINT:FC.body,[],[],null,null,{asset:{...a,n:l.n,faces:l.faces},mesh:d});
  mesh.drawElevationIndexStart=l.elevationIndexStart;mesh.drawTraverseIndexStart=l.traverseIndexStart;item={key,mesh};PLAIN_FIT_FAR_CACHE.set(f,item);}
 appendGeo(g,item.mesh);if(g.ni===item.mesh.ni){g.drawElevationIndexStart=item.mesh.drawElevationIndexStart;g.drawTraverseIndexStart=item.mesh.drawTraverseIndexStart;}return true;
}
function appendPlainFit(g,f){
 const key=JSON.stringify([f,C.fitSpec(f)],(k,v)=>k.startsWith('_')?undefined:v);let item=PLAIN_FIT_CACHE.get(f);
 if(!item||item.key!==key){const id=f.skinAsset||C.FITS[f.k].asset,mesh=new Geo(meshAsset(id).n);appendReference(mesh,id,fitReferenceTransform(f),null,meshAsset(id).paletteCodes?STRUCT_PAINT:FC.body);
  // These models have no fitting atlas. Keep their UVs within its metal panel,
  // so triangle interiors cannot sample the separate dark window band.
  if(!meshAsset(id).paletteCodes)for(let i=0;i<mesh.n;i++){mesh.uv[i*2]=UV_WHITE[0]+C.clamp(mesh.uv[i*2],0,1)*(UV_WHITE[2]-UV_WHITE[0]);mesh.uv[i*2+1]=UV_WHITE[1]+C.clamp(mesh.uv[i*2+1],0,1)*(UV_WHITE[3]-UV_WHITE[1]);}
  item={key,mesh};PLAIN_FIT_CACHE.set(f,item);}
 appendGeo(g,item.mesh);
}
// Every gun uses the existing ISD octuple's paint. Keep the original octuple
// untouched; recolor only cached draw copies, never decoded or archived assets.
const FAMILY_REFERENCE_CACHE=new WeakMap();
// Drawing uses a separate, cached copy of the authored geometry. The original
// reference remains the authority for dimensions, equipment space and physics.
// Preserve every barrel profile station; only circular sampling is reduced.
const TURRET_RENDER_ASSET_CACHE=new WeakMap();
function turretDrawCompact(pos,uv,indices){
 const used=new Set(indices),map=new Int32Array(pos.length/3).fill(-1),P=[],U=[];
 for(let i=0;i<map.length;i++)if(used.has(i)){map[i]=P.length/3;P.push(pos[i*3],pos[i*3+1],pos[i*3+2]);U.push(uv[i*2],uv[i*2+1]);}
 return {pos:Float32Array.from(P),uv:Float32Array.from(U),idx:Uint32Array.from(indices,i=>map[i]),sourceVertexMap:map};
}
function turretDrawPart(a,raw,row){
 const first=row.firstVertex,last=first+row.vertices,start=row.firstIndex,end=start+row.indices;
 if(![first,last,start,end].every(Number.isInteger)||first<0||last>a.n||start<0||end>raw.idx.length||start%3||end%3)return null;
 const idx=Array.from(raw.idx.subarray(start,end),i=>i-first);if(idx.some(i=>i<0||i>=row.vertices))return null;
 return {pos:raw.pos.slice(first*3,last*3),uv:raw.uv.slice(first*2,last*2),idx};
}
function turretDrawSphere(a,row,ns=20,nl=10){
 const range=a.sphereMeshRange,c=a.sphereCenterM,R=a.sphereRadiusM;
 if(row.normalMode!=='sphere'||!range||row.firstIndex!==range.firstIndex||row.indices!==range.indices||!(R>0)||!Array.isArray(c)||c.length!==3||!c.every(Number.isFinite))return null;
 // Complete balls only: clipped domes and their hard floors keep their exact
 // authored surfaces. Smooth radial normals are applied after the fit pose.
 if(Number.isFinite(row.floorYM))return null;
 const pos=[],uv=[],idx=[];
 const vertex=(x,y,z,u,v)=>{pos.push((x-a.c[0])/a.size[0],(y-a.c[1])/a.size[1],(z-a.c[2])/a.size[2]);uv.push(u,v);};
 vertex(c[0],c[1]-R,c[2],.5,0);
 for(let j=1;j<nl;j++){const t=-Math.PI/2+Math.PI*j/nl;for(let i=0;i<ns;i++){const p=i*Math.PI*2/ns;vertex(c[0]+R*Math.cos(t)*Math.cos(p),c[1]+R*Math.sin(t),c[2]+R*Math.cos(t)*Math.sin(p),i/ns,j/nl);}}
 const top=pos.length/3;vertex(c[0],c[1]+R,c[2],.5,1);
 for(let i=0;i<ns;i++)idx.push(0,1+(i+1)%ns,1+i);
 for(let j=0;j<nl-2;j++){const b=1+j*ns,n=b+ns;for(let i=0;i<ns;i++){const k=(i+1)%ns;idx.push(b+i,b+k,n+k,b+i,n+k,n+i);}}
 for(let i=0;i<ns;i++)idx.push(1+(nl-2)*ns+i,1+(nl-2)*ns+(i+1)%ns,top);
 for(let i=0;i<idx.length;i+=3){const t=idx[i+1];idx[i+1]=idx[i+2];idx[i+2]=t;}
 return {pos:Float32Array.from(pos),uv:Float32Array.from(uv),idx:Uint32Array.from(idx)};
}
function turretDrawClosed(mesh){
 const edges=new Map(),keys=Array.from({length:mesh.pos.length/3},(_,i)=>Array.from(mesh.pos.subarray(i*3,i*3+3)).join(','));
 for(let i=0;i<mesh.idx.length;i+=3){const t=Array.from(mesh.idx.slice(i,i+3),j=>keys[j]);for(let j=0;j<3;j++){const x=t[j],y=t[(j+1)%3];if(x===y)return false;const k=x<y?x+'|'+y:y+'|'+x;edges.set(k,(edges.get(k)||0)+1);}}
 return edges.size>0&&[...edges.values()].every(n=>n===2);
}
function turretDrawBarrel(a,raw,row,barrel){
 if(!barrel||!Array.isArray(barrel.root)||!Array.isArray(barrel.axis)||Math.abs(barrel.axis[0]-1)>1e-5||Math.abs(barrel.axis[1])+Math.abs(barrel.axis[2])>1e-5)return null;
 const mesh=turretDrawPart(a,raw,row);if(!mesh||!turretDrawClosed(mesh))return null;
 const tol=Math.max(...a.size)/65532*2.2,cy=barrel.root[1],cz=barrel.root[2],points=Array.from({length:row.vertices},(_,i)=>[0,1,2].map(k=>mesh.pos[i*3+k]*a.size[k]+a.c[k])),map=Int32Array.from(points,(_,i)=>i),rings=[];
 // The generated barrels store their profile in axial order. An unfamiliar
 // imported mesh deliberately falls back to its original draw geometry.
 for(let first=0;first<points.length;){
  const p=points[first],radius=Math.hypot(p[1]-cy,p[2]-cz);let end=first+1;
  while(end<points.length&&Math.abs(points[end][0]-p[0])<=tol&&Math.abs(Math.hypot(points[end][1]-cy,points[end][2]-cz)-radius)<=tol)end++;
  const n=end-first;if(radius<=tol){if(n!==1)return null;rings.push({first,end,n});first=end;continue;}
  if(n<8||n%4)return null;
  const angles=Array.from({length:n},(_,j)=>({id:first+j,angle:(Math.atan2(points[first+j][2]-cz,points[first+j][1]-cy)+Math.PI*2)%(Math.PI*2)})).sort((x,y)=>x.angle-y.angle);
  for(let j=0;j<n;j++){const gap=(angles[(j+1)%n].angle-angles[j].angle+Math.PI*2)%(Math.PI*2);if(Math.abs(gap-Math.PI*2/n)>Math.max(.012,tol/Math.max(radius,tol)*4))return null;}
  const byColumn=new Map();for(const v of angles){const column=Math.round(v.angle*n/(Math.PI*2))%n,error=Math.abs(Math.atan2(Math.sin(v.angle-column*Math.PI*2/n),Math.cos(v.angle-column*Math.PI*2/n)));if(byColumn.has(column)||error>Math.max(.012,tol/Math.max(radius,tol)*4))return null;byColumn.set(column,v);}
  if(n>12){const target=n===16?8:12,keep=new Set();for(let j=0;j<target;j++)keep.add(Math.round(j*n/target)%n);
   // Always retain the original four silhouette extrema, even for a ring
   // whose angular origin differs from the standard generated profile.
   for(const column of [0,n/4,n/2,n*3/4])keep.add(column);
   for(const [column,v]of byColumn){let best=0,distance=Infinity;for(const q of keep){const d=Math.min((column-q+n)%n,(q-column+n)%n);if(d<distance||d===distance&&q<best){distance=d;best=q;}}map[v.id]=byColumn.get(best).id;}
  }
  rings.push({first,end,n});first=end;
 }
 if(rings.length<3||!map.some((v,i)=>v!==i))return null;
 const indices=[],seen=new Set();for(let i=0;i<mesh.idx.length;i+=3){const t=[map[mesh.idx[i]],map[mesh.idx[i+1]],map[mesh.idx[i+2]]];if(new Set(t).size<3)continue;const min=Math.min(...t),j=t.indexOf(min),key=[t[j],t[(j+1)%3],t[(j+2)%3]].join(',');if(!seen.has(key)){seen.add(key);indices.push(...t);}}
 const result=turretDrawCompact(mesh.pos,mesh.uv,indices);if(result.idx.length>=mesh.idx.length||!turretDrawClosed(result))return null;
 return result;
}
// Point defence is a tiny repeated silhouette at ship scale. Keep the two
// side-mounted lasers or the three-port ball, but omit rails, collars and
// decorative rings from its cached draw copy. The full source still defines
// equipment, charging space, muzzle axes and saved designs.
function turretMinimumPointDefense(a,raw,id){
 if(!['pd_twin_side_laser','moncal_pd_triple'].includes(id))return null;
 const pos=[],uv=[],idx=[],components=[],barrels=[],world=p=>p.map((v,k)=>(v-a.c[k])/a.size[k]);
 const add=(row,mesh)=>{const firstVertex=pos.length/3,firstIndex=idx.length;pos.push(...mesh.pos);uv.push(...mesh.uv);for(const i of mesh.idx)idx.push(firstVertex+i);const next={...row,firstVertex,vertices:mesh.pos.length/3,firstIndex,indices:mesh.idx.length};components.push(next);return next;};
 const bounds=row=>{const b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];for(let i=row.firstVertex;i<row.firstVertex+row.vertices;i++)for(let k=0;k<3;k++){const v=raw.pos[i*3+k]*a.size[k]+a.c[k];b[k]=Math.min(b[k],v);b[k+3]=Math.max(b[k+3],v);}return b;};
 const mesh=(points,faces)=>({pos:Float32Array.from(points.flatMap(world)),uv:Float32Array.from(points.flatMap(()=>[.5,.5])),idx:Uint32Array.from(faces.flat())});
 const box=(row,b)=>{const [x,y,z,X,Y,Z]=b,P=[[x,y,z],[X,y,z],[X,Y,z],[x,Y,z],[x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z]];return add(row,mesh(P,[[0,3,2],[0,2,1],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[3,7,6],[3,6,2],[0,4,7],[0,7,3],[1,2,6],[1,6,5]]));};
 const cylinder=(row,axis,b)=>{const u=(axis+1)%3,v=(axis+2)%3,c=[0,1,2].map(k=>(b[k]+b[k+3])/2),r=(b[u+3]-b[u])/2,P=[],F=[],N=6;
  for(const end of [b[axis],b[axis+3]])for(let i=0;i<N;i++){const p=c.slice(),t=i/N*Math.PI*2;p[axis]=end;p[u]+=Math.cos(t)*r;p[v]+=Math.sin(t)*r;P.push(p);}
  for(let i=0;i<N;i++){const j=(i+1)%N;F.push([i,j,N+j],[i,N+j,N+i]);}for(let i=1;i<N-1;i++)F.push([0,i+1,i],[N,N+i,N+i+1]);return add(row,mesh(P,F));};
 const barrel=b=>{if(!b.root?.every(Number.isFinite)||!b.muzzle?.every(Number.isFinite)||!b.axis?.every(Number.isFinite)||Math.abs(b.axis[0]-1)>1e-8||Math.abs(b.axis[1])+Math.abs(b.axis[2])>1e-8||!(b.outerRadiusM>b.boreRadiusM&&b.boreRadiusM>0&&b.muzzleRecessM>0))return false;
  const P=[],F=[],N=4,rings=[[b.root[0],b.outerRadiusM],[b.muzzle[0],b.outerRadiusM],[b.muzzle[0],b.boreRadiusM],[b.muzzle[0]-b.muzzleRecessM,b.boreRadiusM]];
  for(const [x,r]of rings)for(let i=0;i<N;i++){const t=i/N*Math.PI*2;P.push([x,b.root[1]+r*Math.cos(t),b.root[2]+r*Math.sin(t)]);}
  for(let ring=0;ring<3;ring++)for(let i=0;i<N;i++){const j=(i+1)%N,x=ring*N+i,y=ring*N+j,X=x+N,Y=y+N;F.push([x,y,Y],[x,Y,X]);}F.push([0,3,2],[0,2,1],[12,13,14],[12,14,15]);barrels.push(add(b,mesh(P,F)));return true;};
 let elevationIndexStart=0,elevationVertexStart=0,sphereMeshRange;
 // 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」「砲塔モデルは読み込みの軽量化もかけて」): an R24 point
 // defence has no component rows, only its layers (fixed base, traverse, elevation, barrels). Its cached draw copy
 // keeps one box per layer and a four-sided solid tube per barrel, with the same layer boundaries.
 if(!a.components?.length&&Number.isInteger(a.traverseVertexStart)&&Number.isInteger(a.elevationVertexStart)&&a.barrelCenters?.length){
  const range=(v0,v1)=>({firstVertex:v0,vertices:v1-v0}),b0=a.barrelCenters.reduce((m,b)=>Math.min(m,b.firstVertex),a.n),solid=b=>{if(!b.root?.every(Number.isFinite)||!b.muzzle?.every(Number.isFinite)||Math.abs((b.axis||[])[0]-1)>1e-8||!(b.outerRadiusM>0))return false;
   const P=[],F=[],N=4;for(const x of [b.root[0],b.muzzle[0]])for(let i=0;i<N;i++){const t=(i+.5)/N*Math.PI*2;P.push([x,b.root[1]+b.outerRadiusM*Math.cos(t),b.root[2]+b.outerRadiusM*Math.sin(t)]);}
   for(let i=0;i<N;i++){const j=(i+1)%N;F.push([i,j,N+j],[i,N+j,N+i]);}F.push([0,2,1],[0,3,2],[4,5,6],[4,6,7]);barrels.push(add(b,mesh(P,F)));return true;};
  if(!(a.traverseVertexStart<=a.elevationVertexStart&&a.elevationVertexStart<=b0))return null;
  let traverseIndexStart=0,traverseVertexStart=0;
  if(a.traverseVertexStart>0)box({label:'R24 fixed base'},bounds(range(0,a.traverseVertexStart)));traverseIndexStart=idx.length;traverseVertexStart=pos.length/3;
  if(a.elevationVertexStart>a.traverseVertexStart)box({label:'R24 traverse'},bounds(range(a.traverseVertexStart,a.elevationVertexStart)));elevationIndexStart=idx.length;elevationVertexStart=pos.length/3;
  if(b0>a.elevationVertexStart)box({label:'R24 elevation'},bounds(range(a.elevationVertexStart,b0)));
  for(const b of a.barrelCenters)if(!solid(b))return null;
  if(idx.length>=a.faces*3)return null;
  const asset={...a,n:pos.length/3,faces:idx.length/3,components:[],barrelCenters:barrels,traverseIndexStart,traverseVertexStart,elevationIndexStart,elevationVertexStart,housingVertices:elevationVertexStart,housingFaces:elevationIndexStart/3,renderOnly:true,minimumPointDefense:true};delete asset.data;delete asset.dataFrom;
  return {asset,mesh:{pos:Float32Array.from(pos),uv:Float32Array.from(uv),idx:Uint32Array.from(idx)},source:{vertices:a.n,faces:a.faces},reduced:true};
 }
 if(id==='moncal_pd_triple'){
  const sphere=a.components.find(r=>r.normalMode==='sphere'),part=sphere&&turretDrawSphere(a,sphere,8,4);if(!part||a.barrelCenters?.length!==3)return null;sphereMeshRange=add(sphere,part);
 }else{
  const byRole=role=>a.components.filter(r=>r.componentRole===role),base=byRole('intrinsic-bearing-ring')[0],body=byRole('fixed-gunhouse')[0],axles=byRole('fixed-transverse-axle'),bearings=byRole('moving-bearing'),receivers=byRole('moving-side-laser-receiver'),rails=byRole('moving-top-rail');
  if(!base||!body||axles.length!==2||bearings.length!==2||receivers.length!==2||a.barrelCenters?.length!==2)return null;
  cylinder(base,1,bounds(base));box(body,bounds(body));for(const r of axles)box(r,bounds(r));elevationIndexStart=idx.length;elevationVertexStart=pos.length/3;
  for(let i=0;i<2;i++){const b=bounds(receivers[i]),rail=rails[i];if(rail)b[4]=Math.max(b[4],bounds(rail)[4]);cylinder(bearings[i],2,bounds(bearings[i]));box(receivers[i],b);}
 }
 for(const b of a.barrelCenters)if(!barrel(b))return null;
 const mapRange=row=>{const next=components.find(c=>c.label===row.label);return next?{...row,firstVertex:next.firstVertex,vertices:next.vertices,firstIndex:next.firstIndex,indices:next.indices}:row;};
 const asset={...a,n:pos.length/3,faces:idx.length/3,components,barrelCenters:barrels,elevationIndexStart,elevationVertexStart,housingVertices:elevationVertexStart,housingFaces:elevationIndexStart/3,drivePivots:(a.drivePivots||[]).map(mapRange),renderOnly:true,minimumPointDefense:true};
 if(sphereMeshRange)asset.sphereMeshRange=sphereMeshRange;delete asset.data;delete asset.dataFrom;
 return {asset,mesh:{pos:Float32Array.from(pos),uv:Float32Array.from(uv),idx:Uint32Array.from(idx)},source:{vertices:a.n,faces:a.faces},reduced:true};
}
function turretRenderAsset(id){
 const source=meshAsset(id);if(!source)return null;let result=TURRET_RENDER_ASSET_CACHE.get(source);if(result)return result;
 const raw=C.decodeReference(id);if(!raw)return null;
 const original=()=>({asset:source,mesh:raw,source:{vertices:source.n,faces:source.faces},reduced:false});
 // 2026-12-17 R24 models (user「角は取らずに外見上構造物とほぼ同じに」, no lossy reduction): an R24 model is drawn whole in the fittings mesh with its own skin and colours, so its render asset is the model itself (the minimum point-defence proxy and the draw spheres and barrels belonged to the replaced models)
 if(source.paletteCodes){result=original();TURRET_RENDER_ASSET_CACHE.set(source,result);return result;}
 const pointDefense=turretMinimumPointDefense(source,raw,id);if(pointDefense){TURRET_RENDER_ASSET_CACHE.set(source,pointDefense);return pointDefense;}
 if(!['imperial-photo-family','light-photo-family','capital-photo-family','moncal-photo-family','point-defense-photo','cis-photo-family'].includes(source.nativeCalibration)||!source.components?.length){result=original();TURRET_RENDER_ASSET_CACHE.set(source,result);return result;}
 const rows=source.components.slice().sort((x,y)=>x.firstIndex-y.firstIndex||y.indices-x.indices),partition=[];let end=0;
 // Some authored houses also record a parent component around several small
 // cells. Draw those triangles once while retaining every nested metadata row.
 for(const row of rows){if(row.firstIndex<end){if(row.firstIndex+row.indices>end){result=original();TURRET_RENDER_ASSET_CACHE.set(source,result);return result;}continue;}partition.push(row);end=row.firstIndex+row.indices;}
 const pos=[],uv=[],idx=[],mapped=new Map(),rangeKey=r=>r.firstIndex+':'+r.indices,indexBoundary=new Map([[0,0]]),vertexBoundary=new Map([[0,0]]);let cursor=0,changed=false;
 for(const row of partition){
  if(row.firstIndex!==cursor){result=original();TURRET_RENDER_ASSET_CACHE.set(source,result);return result;}
  const barrel=(source.barrelCenters||[]).find(b=>b.firstIndex===row.firstIndex&&b.indices===row.indices),replacement=turretDrawSphere(source,row)||turretDrawBarrel(source,raw,row,barrel),part=replacement||turretDrawPart(source,raw,row);
  if(!part){result=original();TURRET_RENDER_ASSET_CACHE.set(source,result);return result;}
  const mesh=turretDrawCompact(part.pos,part.uv,part.idx),firstVertex=pos.length/3,firstIndex=idx.length,range={firstVertex,vertices:mesh.pos.length/3,firstIndex,indices:mesh.idx.length};
  pos.push(...mesh.pos);uv.push(...mesh.uv);for(const i of mesh.idx)idx.push(firstVertex+i);mapped.set(rangeKey(row),range);cursor+=row.indices;indexBoundary.set(row.firstIndex,firstIndex);indexBoundary.set(cursor,idx.length);vertexBoundary.set(row.firstVertex,firstVertex);vertexBoundary.set(row.firstVertex+row.vertices,pos.length/3);changed=changed||!!replacement;
  if(!replacement)for(const nested of rows){if(nested===row||nested.firstIndex<row.firstIndex||nested.firstIndex+nested.indices>cursor)continue;const lo=nested.firstVertex-row.firstVertex,hi=lo+nested.vertices;if(lo<0||hi>mesh.sourceVertexMap.length)continue;const used=Array.from(mesh.sourceVertexMap.subarray(lo,hi)).filter(i=>i>=0);if(!used.length)continue;const r={firstVertex:firstVertex+used[0],vertices:used.length,firstIndex:firstIndex+nested.firstIndex-row.firstIndex,indices:nested.indices};mapped.set(rangeKey(nested),r);indexBoundary.set(nested.firstIndex,r.firstIndex);indexBoundary.set(nested.firstIndex+nested.indices,r.firstIndex+r.indices);vertexBoundary.set(nested.firstVertex,r.firstVertex);vertexBoundary.set(nested.firstVertex+nested.vertices,r.firstVertex+r.vertices);}
 }
 if(cursor!==raw.idx.length||!indexBoundary.has(source.elevationIndexStart)){result=original();TURRET_RENDER_ASSET_CACHE.set(source,result);return result;}
 if(!changed){result=original();TURRET_RENDER_ASSET_CACHE.set(source,result);return result;}
 const remap=value=>{if(Array.isArray(value))return value.map(remap);if(!value||typeof value!=='object')return value;const range=mapped.get(rangeKey(value)),next={...value};if(range)Object.assign(next,range);for(const k of Object.keys(next))if(next[k]&&typeof next[k]==='object')next[k]=remap(next[k]);return next;};
 const asset={...source,n:pos.length/3,faces:idx.length/3,components:source.components.map(remap),barrelCenters:(source.barrelCenters||[]).map(remap),sphereMeshRange:source.sphereMeshRange&&remap(source.sphereMeshRange),drivePivots:(source.drivePivots||[]).map(remap),fixedDriveShoulders:(source.fixedDriveShoulders||[]).map(remap),machineryMeshRanges:(source.machineryMeshRanges||[]).map(remap),elevationIndexStart:indexBoundary.get(source.elevationIndexStart),elevationVertexStart:vertexBoundary.get(source.elevationVertexStart)??0,renderOnly:true};
 delete asset.data;delete asset.dataFrom;
 result={asset,mesh:{pos:Float32Array.from(pos),uv:Float32Array.from(uv),idx:Uint32Array.from(idx)},source:{vertices:source.n,faces:source.faces},reduced:true};TURRET_RENDER_ASSET_CACHE.set(source,result);return result;
}
// Interior non-emissive texel matching the area-weighted original octuple roof
// (2048px atlas). One sample avoids stretching panel rectangles into camouflage.
const TURRET_PAINT_UV=[.046142578125,.153564453125];
function applyTurretPaint(mesh){const color=refTone('isd_heavy_octuple');for(let i=0;i<mesh.n;i++){mesh.uv[i*2]=TURRET_PAINT_UV[0];mesh.uv[i*2+1]=TURRET_PAINT_UV[1];mesh.col.set(color,i*4);mesh.col[i*4+3]=255;}}
const PROCEDURAL_TURRET_PAINT_CACHE=new WeakMap();
function appendProceduralTurret(g,f){const key=JSON.stringify([f,C.fitSpec(f)],(k,v)=>k.startsWith('_')?undefined:v);let item=PROCEDURAL_TURRET_PAINT_CACHE.get(f);
 if(!item||item.key!==key){const body=FIT_SKIP_BODY,ped=FIT_SKIP_PED;let mesh;
  try{FIT_SKIP_BODY=null;FIT_SKIP_PED=new Set([f.id]);mesh=meshFits({fits:[f]},null,null,[f],true);}finally{FIT_SKIP_BODY=body;FIT_SKIP_PED=ped;}
  applyTurretPaint(mesh);item={key,mesh};PROCEDURAL_TURRET_PAINT_CACHE.set(f,item);}appendGeo(g,item.mesh);
}
function appendFamilyReference(g,f){
 const id=f.skinAsset||C.FITS[f.k].asset,render=turretRenderAsset(id),a=render.asset,key=JSON.stringify([f,C.fitSpec(f)],(k,v)=>k.startsWith('_')?undefined:v);let item=FAMILY_REFERENCE_CACHE.get(f);
 if(!item||item.key!==key){const mesh=new Geo(a.n),raw=render.mesh,point=fitReferenceTransform(f);appendReference(mesh,id,point,null,WHITE,[],[],null,null,render);applyTurretPaint(mesh);
  for(const part of a.components||[]){if(part.normalMode!=='sphere'||!Array.isArray(part.normalCenterM)||part.normalCenterM.length!==3||!part.normalCenterM.every(Number.isFinite))continue;
   const c=part.normalCenterM.map((v,k)=>(v-a.c[k])/a.size[k]),center=point(c),up=C.norm(C.sub(point([c[0],c[1]+1/a.size[1],c[2]]),center)),eps=Math.max(.002,(a.maxQuantizationErrorM||0)*3);
   for(let i=part.firstVertex;i<part.firstVertex+part.vertices;i++){const v=Array.from(raw.pos.subarray(i*3,i*3+3)),n0=Array.from(mesh.nor.subarray(i*3,i*3+3));
    // The cap has its own duplicated vertices: preserve its hard lower rim,
    // while the coincident vertices on the curved dome receive radial normals.
    if(Number.isFinite(part.floorYM)&&Math.abs(v[1]*a.size[1]+a.c[1]-part.floorYM)<=eps&&C.dot(n0,up)<-63.5)continue;
    const n=C.norm(C.sub(point(v),center));for(let j=0;j<3;j++)mesh.nor[i*3+j]=n[j]*127;}}
  for(const part of a.components||[]){if(part.normalMode!=='ellipsoid'||!Array.isArray(part.normalCenterM)||!Array.isArray(part.normalRadiiM)||part.normalCenterM.length!==3||part.normalRadiiM.length!==3||!part.normalCenterM.every(Number.isFinite)||!part.normalRadiiM.every(v=>Number.isFinite(v)&&v>0))continue;
   const c=part.normalCenterM,worldCenter=point(c.map((v,k)=>(v-a.c[k])/a.size[k]));
   // A flattened cast shell follows the ellipsoid gradient. Only explicitly
   // marked curved faces are smoothed; armor cuts and socket caps stay sharp.
   for(let i=part.firstVertex;i<part.firstVertex+part.vertices;i++){
    const gradient=c.map((v,k)=>(raw.pos[i*3+k]*a.size[k]+a.c[k]-v)/(part.normalRadiiM[k]**2)),tip=c.map((v,k)=>(v+gradient[k]-a.c[k])/a.size[k]),n=C.norm(C.sub(point(tip),worldCenter));
    for(let j=0;j<3;j++)mesh.nor[i*3+j]=n[j]*127;
   }}
  mesh.drawElevationIndexStart=a.elevationIndexStart;if(Number.isInteger(a.traverseIndexStart))mesh.drawTraverseIndexStart=a.traverseIndexStart;item={key,mesh};FAMILY_REFERENCE_CACHE.set(f,item);}
 if(g.ni===0){g.drawElevationIndexStart=item.mesh.drawElevationIndexStart;if(Number.isInteger(item.mesh.drawTraverseIndexStart))g.drawTraverseIndexStart=item.mesh.drawTraverseIndexStart;}
 appendGeo(g,item.mesh);
}
function appendReference(g,id,point,filter,color=WHITE,cuts=[],skinPatches=[],ship=null,host=null,drawAsset=null){
 const a=drawAsset?.asset||meshAsset(id);if(a?.paletteCodes){const start=g.n;appendReferenceMesh(g,id,point,filter,color,cuts,skinPatches,ship,host,drawAsset);applyPaletteCodes(g,start,a,color);return;}
 appendReferenceMesh(g,id,point,filter,color,cuts,skinPatches,ship,host,drawAsset);
}
// 2026-12-17 R24 models (user「白いところは構造物と同じスキンでそのまま色も変えられるように。黒いところや色がついてるとこは実際にその色で実装して」,
// 「武装やレーダー系には窓を書かないようにして」): each vertex's u holds its part's colour code (0: the skin in the given tone, which the
// player's paint changes; k: the model's palette[k-1], fixed). Skin vertices take the structures' plating (247), fixed ones their colour
// (249); neither shows windows or lit ports, and both sample a plain spot of any atlas.
// Equipment drawn among the structures (sensors, radar, fire control): its own texture and colours, but never ports or lit windows.
// 2026-12-27 A landing leg: plated as the hull, in its own colour, without windows.
function bareRange(g,start){for(let i=start;i<g.n;i++){g.uv[i*2]=TURRET_PAINT_UV[0];g.uv[i*2+1]=TURRET_PAINT_UV[1];g.col[i*4+3]=247;}}
function noWindowRange(g,start){for(let i=start;i<g.n;i++){const k=i*4+3;if(g.col[k]!==247&&g.col[k]!==249)g.col[k]=250;}}
function applyPaletteCodes(g,start,a,tone){
 const pal=(a.palette||[]).map(hex);
 for(let i=start;i<g.n;i++){const code=Math.round(g.uv[i*2]*65535),c=code>0?pal[code-1]:null,col=c||tone;g.uv[i*2]=TURRET_PAINT_UV[0];g.uv[i*2+1]=TURRET_PAINT_UV[1];g.col[i*4]=col[0];g.col[i*4+1]=col[1];g.col[i*4+2]=col[2];g.col[i*4+3]=c?249:247;}
}
function appendReferenceMesh(g,id,point,filter,color,cuts,skinPatches,ship,host,drawAsset){
 const a=drawAsset?.asset||meshAsset(id),d=drawAsset?.mesh||C.decodeReference(id);if(!a||!d)return;if(!a.plainMetal)color=refTone(id,color);
 const pos=new Float32Array(d.pos.length),nor=new Float32Array(d.pos.length),indices=[];
 for(let i=0;i<d.pos.length;i+=3)pos.set(point([d.pos[i],d.pos[i+1],d.pos[i+2]],a),i);
 // 2026-12-20 (user「大型統合艦橋は配置した当初細かく出てくるけど計算が終わるとディティールが無くなる」):
 // keep only the opening boxes that reach this model. A portal hatch anywhere on the ship used to send
 // every reference model through the clipping path, which splits each triangle apart and loses the shared
 // smooth normals, so engraved lines and soft relief drawn at placement vanished once the ship was computed.
 if(cuts.length){let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;for(let i=0;i<pos.length;i+=3){const x=pos[i],y=pos[i+1],z=pos[i+2];if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;if(z<z0)z0=z;if(z>z1)z1=z;}cuts=cuts.filter(b=>b[0]<=x1&&b[3]>=x0&&b[1]<=y1&&b[4]>=y0&&b[2]<=z1&&b[5]>=z0);}
 // The common uncut reference keeps every source index. Accumulate the
 // same area-weighted normals directly in the packed arrays; allocating
 // three point arrays and two vector arrays per triangle dominates dense
 // capital-ship previews.
 if(!filter&&!cuts.length&&!skinPatches.length&&!launcherRecessHost(ship,host)){
  for(let i=0;i<d.idx.length;i+=3){const a=d.idx[i]*3,b=d.idx[i+1]*3,c=d.idx[i+2]*3,ux=pos[b]-pos[a],uy=pos[b+1]-pos[a+1],uz=pos[b+2]-pos[a+2],vx=pos[c]-pos[a],vy=pos[c+1]-pos[a+1],vz=pos[c+2]-pos[a+2],nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
   nor[a]+=nx;nor[a+1]+=ny;nor[a+2]+=nz;nor[b]+=nx;nor[b+1]+=ny;nor[b+2]+=nz;nor[c]+=nx;nor[c+1]+=ny;nor[c+2]+=nz;
  }
  g.room(a.n,d.idx.length);const base=g.n;
  for(let i=0;i<a.n;i++){const k=i*3,nx=nor[k],ny=nor[k+1],nz=nor[k+2],length=Math.hypot(nx,ny,nz)||1,unit=Math.abs(length-1)<1e-12;g.v(pos[k],pos[k+1],pos[k+2],unit?nx:nx/length,unit?ny:ny/length,unit?nz:nz/length,d.uv[i*2],d.uv[i*2+1],color,255);}
  for(let i=0;i<d.idx.length;i+=3)g.tri(base+d.idx[i],base+d.idx[i+1],base+d.idx[i+2]);return;
 }
 for(let i=0;i<d.idx.length;i+=3){const ids=[d.idx[i],d.idx[i+1],d.idx[i+2]];
  if(filter&&!filter(ids.map(k=>[d.pos[k*3],d.pos[k*3+1],d.pos[k*3+2]]),a))continue;
  indices.push(...ids);const [A,B,D]=ids.map(k=>Array.from(pos.subarray(k*3,k*3+3))),n=C.cross(C.sub(B,A),C.sub(D,A));for(const k of ids)for(let j=0;j<3;j++)nor[k*3+j]+=n[j];
 }
 if(cuts.length||skinPatches.length||launcherRecessHost(ship,host)){let d2={pos,uv:d.uv,idx:Uint32Array.from(indices)};for(const b of cuts)d2=C.clipReferenceBox(d2,b);indexedReference(g,launcherReferenceSkin(ship,host,equipmentReferenceSkin(d2,skinPatches)),color);return;}
 g.room(a.n,indices.length);const base=g.n;
 for(let i=0;i<a.n;i++){const n=C.norm(Array.from(nor.subarray(i*3,i*3+3)));g.v(...pos.subarray(i*3,i*3+3),...n,d.uv[i*2],d.uv[i*2+1],color,255);}
 for(let i=0;i<indices.length;i+=3)g.tri(base+indices[i],base+indices[i+1],base+indices[i+2]);
}
// v24 Vertex normals of an indexed mesh are computed once per position array;
// engine casings are shared between design states (core's skin-mesh cache).
const INDEXED_NORMALS=new WeakMap();
function indexedNormals(d){
 const old=INDEXED_NORMALS.get(d.pos);if(old&&old.idx===d.idx)return old.normal;
 const P=d.pos,I=d.idx,normal=new Float32Array(P.length);
 for(let i=0;i<I.length;i+=3){const a=I[i]*3,b=I[i+1]*3,c=I[i+2]*3,ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2],nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;for(const k of [a,b,c]){normal[k]+=nx;normal[k+1]+=ny;normal[k+2]+=nz;}}
 for(let i=0;i<normal.length;i+=3){const n=C.norm([normal[i],normal[i+1],normal[i+2]]);normal[i]=n[0];normal[i+1]=n[1];normal[i+2]=n[2];}
 INDEXED_NORMALS.set(d.pos,{idx:d.idx,normal});return normal;
}
function indexedReference(g,d,color=REF_ONE){
 const normal=indexedNormals(d),P=d.pos;
 g.room(P.length/3,d.idx.length);const base=g.n;for(let i=0;i<P.length/3;i++)g.v(P[i*3],P[i*3+1],P[i*3+2],normal[i*3],normal[i*3+1],normal[i*3+2],d.uv[i*2],d.uv[i*2+1],color,255);
 for(let i=0;i<d.idx.length;i+=3)g.tri(base+d.idx[i],base+d.idx[i+1],base+d.idx[i+2]);
}
function meshReferenceHull(ship){const g=new Geo(16),d=C.referenceHullGeometry(ship);if(d)indexedReference(g,launcherReferenceSkin(ship,'hull',equipmentReferenceSkin(d,equipmentSkinPatches(ship,'hull'))),refTone(ship.hullSkin?.asset||(ship.reference==='imperial'?'isd_hull':'ven_hull')));return g;}
function appendEngineSplit(outside,inside,ship,p){
 const entry=C.engineHullEntry(ship,p),d=C.engineSkinMesh(p);if(!d)return;
 if(entry==null){indexedReference(outside,d,refTone(d.skinAsset));return;}
 const forward=C.mul(C.norm(p.dir||[-1,0,0]),-1),polys=[[],[]];
 for(let i=0;i<d.idx.length;i+=3){const poly=[];for(let j=0;j<3;j++){const k=d.idx[i+j],q=Array.from(d.pos.subarray(k*3,k*3+3));poly.push([C.dot(C.sub(q,p.c),forward),...q,d.uv[k*2],d.uv[k*2+1]]);}
  for(let side=0;side<2;side++){const clipped=C.clipPoly(poly,0,entry,!!side);for(let j=1;j<clipped.length-1;j++)polys[side].push(clipped[0],clipped[j],clipped[j+1]);}
 }
 for(let side=0;side<2;side++){const verts=polys[side],data={pos:Float32Array.from(verts.flatMap(v=>v.slice(1,4))),uv:Float32Array.from(verts.flatMap(v=>v.slice(4))),idx:Uint32Array.from(verts.map((v,i)=>i))};indexedReference(side?inside:outside,data,refTone(d.skinAsset));}
}
function meshReferenceParts(ship,ranges,only,opt={}){
 const refStruct=new Geo(16),refEngine=new Geo(16),refPlant=new Geo(16),out={refStruct,refEngine,refPlant};
 const one=(p,a)=>{
  if(p.k==='engine'){if(opt.preview){const d=C.engineSkinMesh(p);if(d)indexedReference(refEngine,d,refTone(d.skinAsset));}else appendEngineSplit(refEngine,refPlant,ship,p);return;}
  if(isStructuralPart(p)&&!opt.preview&&ship.solidCuts?.some(c=>ship.hull.assembly||c.structures)){p._solidCutShip=ship;hullTriangleMesh(refStruct,equipmentSkinTriangles(ship,'p'+p.id,C.structTriangles(p)),(p.paint?hex(p.paint):[205,211,216]).map(v=>Math.round(v/2)),40);return;}
  if(isStructuralPart(p)){const v0=refStruct.n;appendReference(refStruct,p.skinAsset,v=>C.referencePartPoint(p,v),null,p.paint?hex(p.paint):WHITE,opt.preview?[]:ship.hatches.filter(h=>h.portal&&!h.referenceMouth).map(h=>C.openingBounds(ship,h)).filter(Boolean),opt.preview?[]:equipmentSkinPatches(ship,'p'+p.id),opt.preview?null:ship,'p'+p.id);if(p.fireControl)noWindowRange(refStruct,v0);return;}
  const size=p.skinSize||a.size,scale=p.d/Math.max(...size),r=(p.yaw||0)*Math.PI/180,rigid=C.seatedOnBody(p),v0=refStruct.n;
  appendReference(refStruct,p.skinAsset,v=>{const x=v[0]*size[0]*scale,y=v[1]*size[1]*scale,z=v[2]*size[2]*scale;return rigid?C.worldStruct(p,[x,y,z]):C.add(p.c,[x*Math.cos(r)-z*Math.sin(r),y,x*Math.sin(r)+z*Math.cos(r)]);});
  if(p.k==='sensor'||C.FITS[p.k]||p.fireControl)noWindowRange(refStruct,v0);
 };
 for(const p of only||ship.parts){if(p._placementGeometry&&C.isShapePart(p))continue;if(C.isHullStructure?.(p)){const data=p.hullData?.hullSkin?.enabled?C.hullStructureGeometry(ship,p).referenceSkin:null;if(data){const before=geoMarks(out);indexedReference(refStruct,data,refTone(data.asset||p.hullData.hullSkin.asset,p.paint?hex(p.paint):WHITE)/* 2026-11-27 the hull structure's paint colour, as a structure's */);if(ranges)markRanges(ranges,p.id,before,out);}continue;}const a=meshAsset((p.k==='engine'?C.engineAppearance(p):p)?.skinAsset);if(!a||isStructuralPart(p)&&a.plainMetal)continue;const before=geoMarks(out);one(p,a);if(p.paint&&!isStructuralPart(p))for(const k in out)tintFitRange(out[k],before[k]||0,p);/* 2026-11-22 equipment drawn from a reference model takes its own colour */if(ranges)markRanges(ranges,p.id,before,out);}
 return {refStruct,refEngine,refPlant};
}
function meshReferenceFits(ship,ranges,only){
  const g=new Geo(16);for(const f of only||surfaceRenderFits(ship)){const d=C.FITS[f.k];if(noModelFit(f)||embeddedSurfaceFit(f)||!(d.asset||d.pod||sharedProceduralTurret(f))||f.float&&!sharedProceduralTurret(f)||plainFitAsset(f)&&!familyReferenceAsset(f))continue;const before=g.ni;
  if(sharedProceduralTurret(f))appendProceduralTurret(g,f);else if(familyReferenceAsset(f))appendFamilyReference(g,f);else if(d.pod)appendReference(g,C.POD_ASSET,v=>C.podPoint(f,v));else appendReference(g,f.skinAsset||d.asset,v=>C.referenceFitPoint(f,v));
  tintFitRange(g,before,f);if(ranges&&g.ni>before)(ranges[f.id]||(ranges[f.id]=[])).push(['refFits',before,g.ni-before]);
 }return g;
}
// Live preview of edited parts and fittings, built in the editor from their
// requested shapes while the engine recomputes clipped, merged geometry.
const PREVIEW_SHIPS=new WeakMap(),PREVIEW_PARTS=new WeakMap(),PREVIEW_PLACEMENT_GEOMETRY_IDS=new WeakMap();
let previewPlacementGeometryId=0;
const previewKey=value=>JSON.stringify(value,(k,v)=>k.startsWith('_')?undefined:v);
function previewPlacementGeometry(part){return part._placementGeometry&&C.placementCachedGeometryInputCurrent?.(part)?part._placementGeometry:null;}
function previewPlacementGeometryKey(part){const geometry=previewPlacementGeometry(part);if(!geometry)return 0;let id=PREVIEW_PLACEMENT_GEOMETRY_IDS.get(geometry);if(!id){id=++previewPlacementGeometryId;PREVIEW_PLACEMENT_GEOMETRY_IDS.set(geometry,id);}return id;}
// The editor supplies the same authored proxy used by pending picking. The
// fallback also retains the local hull cache instead of cloning it per frame.
function previewRequestedPart(p){
 const key=previewKey(p),geometry=previewPlacementGeometry(p),old=PREVIEW_PARTS.get(p);if(old?.key===key&&old.geometry===geometry)return old.part;
 const part={...p,_placementGeometry:geometry||undefined,_packing:undefined,_clip:undefined,_solidCutShip:undefined,_apertures:undefined,_pierced:undefined};PREVIEW_PARTS.set(p,{key,geometry,part});return part;
}
function compactPreviewGeo(g){const bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];for(let i=0;i<g.n*3;i++){const a=i%3;bounds[a]=Math.min(bounds[a],g.pos[i]);bounds[a+3]=Math.max(bounds[a+3],g.pos[i]);}return {n:g.n,ni:g.ni,pos:g.pos.slice(0,g.n*3),nor:g.nor.slice(0,g.n*3),uv:g.uv.slice(0,g.n*2),col:g.col.slice(0,g.n*4),idx:g.idx.slice(0,g.ni),bounds:g.n?bounds:null};}
function compactPreviewMeshes(value){const out={glow:value.glow};for(const k of ['preview','previewRef','previewFits','previewRefFits'])out[k]=compactPreviewGeo(value[k]);return out;}
function previewFitBounds(f,key,meshes){
 if(FIT_SKIP_BODY?.has(f.id)||FIT_SKIP_PED?.has(f.id))return;
 const bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];for(const g of [meshes.previewFits,meshes.previewRefFits])for(let i=0;i<g.n*3;i++){const a=i%3;bounds[a]=Math.min(bounds[a],g.pos[i]);bounds[a+3]=Math.max(bounds[a+3],g.pos[i]);}
 if(bounds.every(Number.isFinite)){FIT_RAY_BOUNDS.set(f,{key,bounds});FIT_RAY_SOURCES.set(f,{key,meshes:[meshes.previewFits,meshes.previewRefFits]});}
}
function buildPreviewMeshes(ship,parts,fits,opt={}){
 const g=new Geo(2048),out={struct:g,plate:g,gen:g,shield:g,hyper:g,interior:g,engine:g,plant:g,nozzle:g,hangar:g},glow=[];
 // Requested internal envelopes can extend outside the ship. Keep their editor
 // outlines until the engine returns the clipped solid, in every view mode.
 // Surface-role volumes are diagnostic too, even when backed by an adapter.
 const plain=parts.filter(p=>(p.placement?.pendingGeometry||p.placement?.validationFailed||p.k==='engineCore'||!C.isInternal(p))&&!(p.surfaceRole&&p.surfaceRole!=='weapons'&&p.surfacePatch)).map(p=>(opt.requestedPart||previewRequestedPart)(p));
 for(const p of plain)meshOnePart(out,p,ship,{coded:!!opt.coded,preview:true},glow);
 const engines=new Set(plain.filter(p=>p.k==='engine'&&!p.placement?.pendingGeometry&&!p.placement?.validationFailed).map(p=>p.id));
 if(engines.size){const replacements=new Map(plain.map(p=>[p.id,p])),model={...ship,parts:ship.parts.map(p=>replacements.get(p.id)||p)};for(const p of plain)if(!model.parts.some(q=>q.id===p.id))model.parts.push(p);for(const p of C.engineMachineryPaths(model))if(engines.has(p.nozzle))meshOnePart(out,p,model,{coded:!!opt.coded,preview:true},glow);}
 if(opt.coded)for(let i=3;i<g.n*4;i+=4)if(g.col[i]===251)g.col[i]=255;
 const ref=meshReferenceParts(ship,null,plain,{preview:true}),refG=new Geo(64);for(const k of ['refStruct','refEngine','refPlant'])if(ref[k].ni)appendGeo(refG,ref[k]);
 const fitG=fits.length?meshFits(ship,null,null,fits,false,{rounds:false}):new Geo(16),refFitG=fits.length?meshReferenceFits(ship,null,fits):new Geo(16);
 return {preview:g,previewRef:refG,previewFits:fitG,previewRefFits:refFitG,glow};
}
// Keep the unchanged draft on screen while adding only the newly edited
// geometry. Initial large designs must not be triangulated again per gun.
const PREVIEW_GROUPS=['preview','previewRef','previewFits','previewRefFits'];
function previewRanges(ranges){const out=[];for(const [start,count]of ranges.sort((a,b)=>a[0]-b[0])){if(!count)continue;const last=out[out.length-1];if(last&&last[0]+last[1]>=start)last[1]=Math.max(last[1],start+count-last[0]);else out.push([start,count]);}return out;}
function uploadPreviewGeo(renderer,m,g){
 const gl=renderer.gl,count=g.previewActiveIndices===0?0:g.ni;
 if(m.previewToken===g.previewToken&&m.previewRevision===g.previewRevision){if(m.count!==count){m.count=count;m.ver=(m.ver||0)+1;}return;}
 const full=m.previewToken!==g.previewToken||m.previewCap!==g.cap||m.previewIcap!==g.icap||m.previewRevision!==g.previewFromRevision;
 for(const [key,width]of [['pos',3],['nor',3],['uv',2],['col',4]]){const source=g[key];if(!full&&!g.previewVertices.length)continue;gl.bindBuffer(gl.ARRAY_BUFFER,m[key]);if(full)gl.bufferData(gl.ARRAY_BUFFER,source,gl.DYNAMIC_DRAW);else for(const [start,length]of g.previewVertices)gl.bufferSubData(gl.ARRAY_BUFFER,start*width*source.BYTES_PER_ELEMENT,source.subarray(start*width,(start+length)*width));}
 if(full||g.previewIndices.length){gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.idx);if(full)gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,renderer.u32?g.idx:Uint16Array.from(g.idx),gl.DYNAMIC_DRAW);else for(const [start,length]of g.previewIndices)gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,start*(renderer.u32?4:2),renderer.u32?g.idx.subarray(start,start+length):Uint16Array.from(g.idx.subarray(start,start+length)));}
 m.flat=false;m.type=renderer.u32?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT;m.count=count;m.bb=g.previewBounds;m.ver=(m.ver||0)+1;m.previewToken=g.previewToken;m.previewRevision=g.previewRevision;m.previewCap=g.cap;m.previewIcap=g.icap;
}
function incrementalPreviewMeshes(cache,entries,glow){
 let state=cache.incremental;
 // A finished full draft followed by one edited gun must not keep millions
 // of obsolete degenerate indices in the small overlay.
 if(state&&state.size>32&&entries.length<state.size/4)state=null;
 if(!state){state={groups:{},blocks:{},size:0};for(const name of PREVIEW_GROUPS){const g=new Geo(64);g.previewToken={};g.previewRevision=0;g.previewFromRevision=-1;g.previewVertices=[];g.previewIndices=[];g.previewBounds=null;g.previewActiveIndices=0;state.groups[name]=g;state.blocks[name]=new Map();}cache.incremental=state;}
 state.size=entries.length;
 for(const name of PREVIEW_GROUPS){const g=state.groups[name],blocks=state.blocks[name],seen=new Set(),vertices=[],indices=[],retire=b=>{g.idx.fill(b.base,b.first,b.first+b.count);indices.push([b.first,b.count]);b.active=false;};
  for(const entry of entries){const chunk=entry.value[name];if(!chunk.ni)continue;seen.add(entry.token);let block=blocks.get(entry.token);if(block?.active&&block.geo===chunk)continue;
   if(!block||block.n!==chunk.n||block.count!==chunk.ni){if(block?.active)retire(block);block={base:g.n,first:g.ni,n:chunk.n,count:chunk.ni};appendGeo(g,chunk);blocks.set(entry.token,block);}else{for(const [key,width]of [['pos',3],['nor',3],['uv',2],['col',4]])g[key].set(chunk[key],block.base*width);for(let i=0;i<chunk.ni;i++)g.idx[block.first+i]=block.base+chunk.idx[i];}
   block.geo=chunk;block.active=true;vertices.push([block.base,chunk.n]);indices.push([block.first,chunk.ni]);
  }
  for(const [token,block]of blocks)if(block.active&&!seen.has(token))retire(block);
  if(vertices.length||indices.length){g.previewFromRevision=g.previewRevision;g.previewRevision++;g.previewVertices=previewRanges(vertices);g.previewIndices=previewRanges(indices);const bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];let active=0;for(const block of blocks.values())if(block.active){active+=block.count;const b=block.geo.bounds;if(b)for(let a=0;a<3;a++){bounds[a]=Math.min(bounds[a],b[a]);bounds[a+3]=Math.max(bounds[a+3],b[a+3]);}}g.previewActiveIndices=active;g.previewBounds=active?bounds:null;}
 }
 return {...state.groups,glow};
}
function clearPreviewCache(ship){
 for(const f of ship?.fits||[])FIT_RAY_SOURCES.delete(f);PREVIEW_SHIPS.delete(ship);PLACEMENT_DRAFT_PREVIEWS.delete(ship);
}
// Keep unchanged draft chunks and GPU buffers while the worker builds. New
// or edited items take priority; the remaining initial draft fills while idle.
function meshPreview(ship,parts,fits,opt={}){
 parts=parts.filter(p=>!isHiddenEngineFeed(p));
 let cache=PREVIEW_SHIPS.get(ship);if(!cache){cache={parts:new Map(),fits:new Map(),visible:new Map(),contextVersion:0,environmentVersion:0};PREVIEW_SHIPS.set(ship,cache);}
 const revision=opt.progressive&&Number.isFinite(opt.revision)?opt.revision:null,stamp=revision==null?null:revision+':'+!!opt.coded+':'+parts.length+':'+fits.length;
 let plan=stamp!=null&&cache.plan?.stamp===stamp?cache.plan:null;
 // A Worker may replace only derived fitting data while public input and the
 // caller's revision stay equal. Reuse unchanged plans without hashing meshes.
 if(plan&&!parts.every((p,i)=>{const old=plan.placementInputs?.[i];return old?.part===p&&old.geometry===p._placementGeometry&&old.self===p._placementSelfKey&&old.request===p._placementRequestKey;}))plan=null;
 if(!plan){const context=previewKey([ship.paint,ship.detail,ship.reference,ship.hullSkin,ship.hatches,ship.armor]);if(cache.context!==context){cache.context=context;cache.contextVersion++;}
  const engineParts=parts.filter(p=>p.k==='engine'),needsEnvironment=engineParts.length||parts.some(p=>p.room||p.k==='machinery');
  if(needsEnvironment){const key=previewKey([ship.hull,ship.cuts,ship.subs,ship.trenches,ship.solidCuts,ship.parts]);if(cache.environment!==key){cache.environment=key;cache.environmentVersion++;}}
  const tasks=[],add=(token,key,store,id,build,after,sourceParts)=>tasks.push({token,key,store,id,build,after,sourceParts});
  for(const p of parts)if(p.k!=='engine'){const id=p.id??p,key=previewKey([p,!!opt.coded,cache.contextVersion,p.room||p.k==='machinery'?cache.environmentVersion:0,previewPlacementGeometryKey(p)]);add(p.id==null?p:'p'+id,key,cache.parts,id,()=>buildPreviewMeshes(ship,[p],[],opt),null,[p]);}
  if(engineParts.length){const key=previewKey([engineParts,!!opt.coded,cache.contextVersion,cache.environmentVersion]);add('engines',key,cache.parts,'engines',()=>buildPreviewMeshes(ship,engineParts,[],opt),null,engineParts);}
  for(const f of fits){const geometryKey=JSON.stringify([f,C.fitSpec(f),f._store],(k,v)=>k.startsWith('_')?undefined:v),key=geometryKey+':'+cache.contextVersion+':'+!!FIT_SKIP_BODY?.has(f.id)+':'+!!FIT_SKIP_PED?.has(f.id),id=f.id??f;add(f.id==null?f:'f'+id,key,cache.fits,id,()=>buildPreviewMeshes(ship,[],[f],opt),value=>previewFitBounds(f,geometryKey,value));}
  const current=new Map(tasks.map(task=>[task.token,task]));for(const [token,value]of cache.visible)if(current.get(token)?.key!==value.key)cache.visible.delete(token);
  const partIds=new Set(ship.parts.map(p=>p.id??p)),fitIds=new Set(ship.fits.map(f=>f.id??f));for(const id of cache.parts.keys())if(id!=='engines'&&!partIds.has(id))cache.parts.delete(id);for(const id of cache.fits.keys())if(!fitIds.has(id))cache.fits.delete(id);
  plan={stamp,tasks,current,placementInputs:parts.map(part=>({part,geometry:part._placementGeometry,self:part._placementSelfKey,request:part._placementRequestKey}))};cache.plan=plan;
 }
 const urgentParts=opt.priorityParts||[],urgentFits=opt.priorityFits||[],urgent=new Set();
 if(urgentParts.length+urgentFits.length<=8){for(const p of urgentParts)urgent.add(p.k==='engine'?'engines':p.id==null?p:'p'+p.id);for(const f of urgentFits)urgent.add(f.id==null?f:'f'+f.id);}
 const clock=()=>typeof performance!=='undefined'?performance.now():Date.now(),deadline=clock()+Math.max(0,opt.budgetMs??6),tasks=plan.tasks.filter(task=>!cache.visible.has(task.token)).sort((a,b)=>Number(urgent.has(b.token))-Number(urgent.has(a.token)));let processed=0;
 for(const task of tasks){const priority=urgent.has(task.token);if(opt.progressive&&!priority&&(opt.deferBackground||processed>=8||processed>0&&clock()>=deadline))continue;let item=task.store.get(task.id);if(item?.key!==task.key){if(task.sourceParts&&opt.canMeshPart&&!task.sourceParts.every(opt.canMeshPart))continue;item={key:task.key,value:compactPreviewMeshes(task.build()),placementPendingInputKey:task.sourceParts?.length===1&&task.sourceParts[0].placement?.pendingGeometry?C.placementPendingInputKey(task.sourceParts[0]):null};task.store.set(task.id,item);if(task.after)task.after(item.value);}cache.visible.set(task.token,{token:task.token,key:task.key,value:item.value});processed++;}
 const entries=plan.tasks.map(task=>cache.visible.get(task.token)).filter(Boolean),glow=[];for(const entry of entries)if(entry.value.glow?.length)for(const n of entry.value.glow)glow.push(n);
 let result;if(opt.incremental)result=incrementalPreviewMeshes(cache,entries,glow);else{
  const groups={};for(const k of PREVIEW_GROUPS){groups[k]=new Geo(64);groups[k].bounds=null;}
  for(const entry of entries)for(const k of PREVIEW_GROUPS)if(entry.value[k].ni){
   const g=groups[k],block=entry.value[k];appendGeo(g,block);
   // Keep the exact bounds already measured for each cached geometry block.
   // Catalogue cameras must include manual pedestals outside a turret's body.
   if(block.bounds){if(!g.bounds)g.bounds=block.bounds.slice();else for(let a=0;a<3;a++){g.bounds[a]=Math.min(g.bounds[a],block.bounds[a]);g.bounds[a+3]=Math.max(g.bounds[a+3],block.bounds[a+3]);}}
  }
  result={...groups,glow};
 }
 if(opt.placementDraftPickable){
  const visible=new Map();for(const task of plan.tasks){if(task.sourceParts?.length!==1)continue;const part=ship.parts.find(part=>part.id===task.id),item=task.store.get(task.id),entry=cache.visible.get(task.token);if(!part?.placement?.pendingGeometry||part.placement.validationFailed||!item?.placementPendingInputKey||entry?.value!==item.value||item.placementPendingInputKey!==C.placementPendingInputKey(part)||!(item.value.preview.ni||item.value.previewRef.ni))continue;visible.set(part.id,{inputKey:item.placementPendingInputKey,value:item.value});}
  PLACEMENT_DRAFT_PREVIEW_RESULTS.set(result,{source:ship,entries:visible});
 }
 if(opt.progressive)result.pending=entries.length<plan.tasks.length;return result;
}

function meshReferenceHatches(ship,owned=false){
 const g=new Geo(16);
 for(const h of ship.hatches){if(!h.skinAsset||h._doorDetached||h.hullOwner&&!owned)continue;const bay=ship.parts.find(p=>p.id===h.bay)||(owned?{c:h.skinBayAnchor||[0,0,0]}:null);if(!bay)continue;const delta=C.sub(bay.c,h.skinBayAnchor||bay.c),open=h.open??0,side=h.face==='port'?-1:1,spec=C.slidingHatchSpec(ship,h),mid=spec?(spec.b[spec.slideAxis]+spec.b[spec.slideAxis+3])/2:0;
  appendReference(g,h.skinAsset,(v,a)=>{const p=v.map((n,i)=>n*a.size[i]+a.c[i]+delta[i]);if(spec)p[spec.slideAxis]+=Math.sign(p[spec.slideAxis]-mid)*spec.travel*open;else if(h.face==='top'||h.face==='bottom')p[2]+=Math.sign(p[2]-delta[2])*a.size[2]*.52*open;else p[0]-=a.size[0]*open;return p;},(v,a)=>(!['port','stbd'].includes(h.face)||v.reduce((s,q)=>s+q[2],0)*side>0)&&(!h._slideSide||!spec||h._slideSide*(v.reduce((s,q)=>s+q[spec.slideAxis]*a.size[spec.slideAxis]+a.c[spec.slideAxis]+delta[spec.slideAxis],0)/3-mid)>=0));
 }
 // Ventral approach bay belongs to the hull skin; its doors are independently operated.
 if(!ship._referenceDoorOnly&&ship.hullSkin?.enabled&&ship.reference==='venator')appendReference(g,'ven_bay',(v,a)=>v.map((n,i)=>n*a.size[i]+a.c[i]));
 if(!owned)for(const p of ship.parts.filter(q=>C.isHullStructure?.(q))){const local=C.hullStructureShip(ship,p),part=meshReferenceHatches(ship._referenceDoorOnly?{...local,_referenceDoorOnly:true}:local,true),origin=C.hullWorldPoint(p,[0,0,0]);for(let i=0;i<part.n;i++){const point=C.hullWorldPoint(p,Array.from(part.pos.subarray(i*3,i*3+3))),normal=C.norm(C.sub(C.hullWorldPoint(p,Array.from(part.nor.subarray(i*3,i*3+3),v=>v/127)),origin));part.pos.set(point,i*3);part.nor.set(normal.map(v=>v*127),i*3);}if(p.hullMirrorZ)for(let i=0;i<part.ni;i+=3)[part.idx[i+1],part.idx[i+2]]=[part.idx[i+2],part.idx[i+1]];appendGeo(g,part);}
 return g;
}

// A blueprint is uploaded once and reused by every ship in the fleet.
Renderer.prototype.prepareFleet=function(key,ship){
 this.fleetCache=this.fleetCache||new Map();if(this.fleetCache.has(key))return this.fleetCache.get(key);
 return this.loadFleet(key,fleetGeometry(ship));
};
// Rigid S-foil articulation uses the original design coordinates, including a custom hinge.
// The same transform is used by the renderers and by the trial's weapon aiming code.
function foilTransform(foil,d){
 const fraction=Number.isFinite(d)?C.clamp(d,0,1):1,a=((foil.stow??0)-(foil.open??15))*(1-fraction)*(foil.sg??1)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),axis=foil.axis||'x';
 const rot=Array.isArray(axis)?[[1,0,0],[0,1,0],[0,0,1]].flatMap(e=>C.rotAxis(axis,a,e)):axis==='y'?[c,0,-s,0,1,0,s,0,c]:axis==='z'?[c,s,0,-s,c,0,0,0,1]:[1,0,0,0,c,s,0,-s,c],pivot=foil.pivot||[0,0,0];
 const direction=v=>mat3Point(rot,v),point=v=>C.add(pivot,direction(C.sub(v,pivot)));
 return {rot,point,direction};
}
// Rotate the original fitting geometry about the same hinge as the trial model.
function meshFoilFitPreview(ship, groups, fraction) {
  const previewFits = new Geo(64), previewRefFits = new Geo(64);
  for (const {wing, fits} of groups) {
    const frame = C.foilFrame(ship, wing);
    const pose = foilTransform({...wing.wing, pivot: frame.pv, sg: frame.sg}, fraction);
    const batches = [[previewFits, meshFits(ship, null, null, fits)],
                     [previewRefFits, meshReferenceFits(ship, null, fits)]];
    for (const [target, geometry] of batches) {
      const first = target.n * 3;
      appendGeo(target, geometry);
      for (let i = first; i < target.n * 3; i += 3) {
        target.pos.set(pose.point(target.pos.subarray(i, i + 3)), i);
        target.nor.set(pose.direction(target.nor.subarray(i, i + 3)).map(Math.round), i);
      }
    }
  }
  return {previewFits, previewRefFits};
}
// 2026-12-17 (user「距離で切り替え」「砲のサイズにより距離を変えないと不自然なことになる」): a turret part's distant-view mesh
// once that mesh's own departure from the full model (lod.errorM, in metres; larger for a larger gun) is under half a pixel at
// this distance, so every gun switches where the change cannot be seen, whatever its size.
const LOD_SWITCH_PX=.5;
function turretFarMesh(asset,name,dist,focal){
 if(!asset._farMap){const map={};for(const t of asset.turrets||[])if(t.lod){map[t.mesh]=[t.lod.mesh,t.lod.errorM];if(t.bodyMesh&&t.lod.bodyMesh)map[t.bodyMesh]=[t.lod.bodyMesh,t.lod.errorM];if(t.baseMesh&&t.lod.baseMesh)map[t.baseMesh]=[t.lod.baseMesh,t.lod.errorM];}asset._farMap=map;}
 const f=asset._farMap[name];return f&&asset.meshes?.[f[0]]&&f[1]*focal/Math.max(1,dist)<LOD_SWITCH_PX?f[0]:name;
}
function fleetTurretList(asset,unit){
 if(unit.turrets)return unit.turrets;if(!asset.surfaceTurrets)return [];
 return (asset.turrets||[]).filter(t=>t.mesh).flatMap(t=>{const foil=asset.foils?.find(f=>f.id===t.foilId),X=foil?foilTransform(foil,unit.foils?.[foil.id]):t.link!=null&&unit.links?linkTransform(unit.links[t.link]):null,part=(mesh,pivot)=>({mesh,pivot:X?X.point(pivot):pivot,restPivot:pivot,rot:X?X.rot:MAT3_I});return [...(t.baseMesh?[part(t.baseMesh,t.basePivot)]:[]),...(t.bodyMesh?[part(t.bodyMesh,t.bodyPivot)]:[]),part(t.mesh,t.pivot)];});
}
// ---------- links: what joints and traverse mounts move (Core.Motion) ----------
// 2026-12-24 (user「実際にこうやって動かされるAT-ATとできるように各パーツを実装して」): the model keeps one mesh for each kind; a link is a set of index spans of those meshes.
// asset.links: [{spans:{mesh:[[start,count],…]}, box, glow}] in the order of asset.rig.links (Motion.rig). unit.links: for each of them the placement {R,t} it stands in, in the
// model's own frame (a point p of the link at R·p+t; Motion.pose, place and aim give them). A unit without unit.links is drawn as built, in one call for each mesh.
function spanJoin(a,b){return a?.length&&b?.length?[...a,...b].sort((p,q)=>p[0]-q[0]):a?.length?a:b;}
function spanRest(spans,total){const o=[];let c=0;for(const [s,n]of spans){if(s>c)o.push([c,s-c]);c=Math.max(c,s+n);}if(c<total)o.push([c,total-c]);return o;}
// The spans of each link, from the ranges the parts and guns were meshed into ({id:[[mesh,start,count],…]}) and the link each of them goes with.
function linkSpans(ranges,carried,links){
 for(const [id,rows]of Object.entries(ranges||{})){const l=links[carried.get(+id)];if(l)for(const [name,s,n]of rows)if(n>0)(l.spans[name]||(l.spans[name]=[])).push([s,n]);}
 for(const l of links)for(const k in l.spans){const r=[];for(const [s,n]of l.spans[k].sort((a,b)=>a[0]-b[0])){const t=r[r.length-1];if(t&&t[0]+t[1]>=s)t[1]=Math.max(t[1],s+n-t[0]);else r.push([s,n]);}l.spans[k]=r;}
 return links;
}
// A link's placement as the S-foils' hinge gives it (foilTransform): guns, their muzzles and the seat go with either in the same way.
function linkTransform(T){const R=T?.R||MAT3_I,t=T?.t||[0,0,0],direction=v=>mat3Point(R,v);return {rot:R,direction,point:v=>C.add(direction(v),t)};}
// What a posed unit needs for one frame: the spans that move, and every link's place in the world (place: the unit's own turn, position and centre).
// only: the links that are drawn (-1: the body they hang on), for a piece of a wreck; without it, all of them.
function linkSet(asset,at,place,only=null){
 if(!at||!asset.links?.length)return null;const S=asset._linkSpans||(asset._linkSpans=(()=>{const moving={},rest=asset.links.map(l=>{const o={};for(const n in l.spans){const count=asset.meshes[n]?.count??asset.meshes[n]?.geo?.ni;if(!count)continue;o[n]=spanRest(l.spans[n],count);(moving[n]||(moving[n]=[])).push(...l.spans[n]);}return o;});for(const n in moving)moving[n].sort((a,b)=>a[0]-b[0]);return {moving,rest};})());
 const list=asset.links.map((l,i)=>{const R=at[i]?.R||MAT3_I,t=at[i]?.t||[0,0,0];return {i,rest:S.rest[i],box:l.box,R,t,center:[0,0,0],rot:mat3Mul(place.rot,R),off:C.add(place.off,mat3Point(place.rot,C.sub(t,place.center))),model:[R[0],R[1],R[2],0,R[3],R[4],R[5],0,R[6],R[7],R[8],0,t[0],t[1],t[2],1]};});
 return {moving:S.moving,list,at,...(only?{only}:{})};
}
// The box the light's map is fitted to: the model's own and every place a link has been in. It only grows: one that breathed with each step would make the shadow's edge crawl.
function linkBounds(asset,set){
 const b=asset._linkBox||(asset._linkBox=asset.bounds.slice());for(const l of set.list)if(l.box)for(let k=0;k<8;k++){const q=C.add(mat3Point(l.R,[l.box[k&1?3:0],l.box[k&2?4:1],l.box[k&4?5:2]]),l.t);for(let i=0;i<3;i++){if(q[i]<b[i])b[i]=q[i]-.25;if(q[i]>b[i+3])b[i+3]=q[i]+.25;}}
 return b;
}
function mat3Point(R,v){return [R[0]*v[0]+R[3]*v[1]+R[6]*v[2],R[1]*v[0]+R[4]*v[1]+R[7]*v[2],R[2]*v[0]+R[5]*v[1]+R[8]*v[2]];}
function fleetFoilPose(asset,unit,foil,center=asset.center){
 const T=foilTransform(foil,unit.foils?.[foil.id]),R=unit.rot||yawMatrix(unit.yaw||0),sx=unit.stretch||1,S=[sx,0,0,0,1,0,0,0,1],p=foil.pivot;
 const offset=mat3Point(R,[p[0]*sx-center[0],p[1]-center[1],p[2]-center[2]]);
 return {off:C.add(unit.pos,offset),center:p,rot:mat3Mul(R,mat3Mul(S,T.rot))};
}
// 2026-12-28 The wings of a unit as they stand on their hinges, for the light's map (a unit asks for it: foilShade): {own: every mesh that moves, list: [{id, own, model}], box: the design's own with them in it, at: the pose, folded}.
function foilShade(asset,unit){
 const own=new Set(),box=asset.bounds.slice(),list=asset.foils.map(f=>{const T=foilTransform(f,unit.foils?.[f.id]),R=T.rot,t=T.point([0,0,0]),mine=new Set(f.meshes);for(const n of f.meshes){own.add(n);const b=asset.meshes[n]?.bb;if(b)for(let k=0;k<8;k++){const q=T.point([b[k&1?3:0],b[k&2?4:1],b[k&4?5:2]]);for(let i=0;i<3;i++){box[i]=Math.min(box[i],q[i]);box[i+3]=Math.max(box[i+3],q[i]);}}}
  return {id:f.id,own:mine,model:[R[0],R[1],R[2],0,R[3],R[4],R[5],0,R[6],R[7],R[8],0,t[0],t[1],t[2],1]};}),at=asset.foils.map(f=>(unit.foils?.[f.id]??1).toFixed(3)).join();
 return {own,list,box,at,folded:asset.foils.every(f=>unit.foils?.[f.id]===(f.land?0:1))};
}
// 2026-12-26 A flap door's leaf at an opening of 0 … 1, as Core.flapPoint turns its points: its normals turn with it. T: the same as a matrix in the model's own frame, for the light's map.
function flapPose(place,flap,opening){
 const at=v=>C.flapPoint(v,{...flap,u0:0,ax0:0},opening),D=[...at([1,0,0]),...at([0,1,0]),...at([0,0,1])],p=[0,0,0];p[flap.u]=flap.u0;p[flap.ax]=flap.ax0;const t=C.sub(p,mat3Point(D,p));
 return {off:C.add(place.off,mat3Point(place.rot,C.sub(p,place.center))),center:p,rot:mat3Mul(place.rot,D),T:[D[0],D[1],D[2],0,D[3],D[4],D[5],0,D[6],D[7],D[8],0,...t,1]};
}
function fleetFoilMoving(asset,unit){return (asset.foils||[]).some(f=>Math.abs(((f.stow??0)-(f.open??15)))*(1-(Number.isFinite(unit.foils?.[f.id])?C.clamp(unit.foils[f.id],0,1):1))>1e-8);}
// The box of what no link moves, as built (the body a walker's legs carry): null when every part of the model moves.
function bodyBox(geometry){
 if(geometry._bodyBox!==undefined)return geometry._bodyBox;const b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
 for(const [name,m]of Object.entries(geometry.meshes||{})){const g=m?.geo;if(!g?.ni||!g.pos||name==='trialTarget')continue;const taken=(geometry.links||[]).flatMap(l=>l.spans[name]||[]).sort((p,q)=>p[0]-q[0]);
  for(const [s,n]of spanRest(taken,g.ni))for(let i=s;i<s+n;i++)for(let a=0,v=g.idx[i]*3;a<3;a++){const x=g.pos[v+a];if(x<b[a])b[a]=x;if(x>b[a+3])b[a+3]=x;}}
 return geometry._bodyBox=b[0]<=b[3]?b:null;
}
// What falls when a walker is shot down: the underside of that body (the lowest point on either side in each of six lengths of it, and the four corners of its top) and the area of the skin of every link, the body's own last.
function bodyKeel(geometry,most=6){
 if(geometry._bodyKeel!==undefined)return geometry._bodyKeel;const b=bodyBox(geometry);if(!b)return geometry._bodyKeel=null;const n=Math.max(1,most),low=new Array(n*2).fill(null),mid=(b[2]+b[5])/2,links=geometry.links||[],areas=new Array(links.length+1).fill(0);
 for(const [name,m]of Object.entries(geometry.meshes||{})){const g=m?.geo;if(!g?.ni||!g.pos||name==='trialTarget')continue;const P=g.pos,I=g.idx,skin=(spans,k)=>{for(const [s,c]of spans)for(let i=s;i+2<s+c;i+=3){const a=I[i]*3,b=I[i+1]*3,c=I[i+2]*3,ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2];areas[k]+=Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)/2;}};
  const rest=spanRest(links.flatMap(l=>l.spans[name]||[]).sort((p,q)=>p[0]-q[0]),g.ni);links.forEach((l,k)=>skin(l.spans[name]||[],k));skin(rest,links.length);
  for(const [s,c]of rest)for(let i=s;i<s+c;i++){const v=I[i]*3,x=P[v],y=P[v+1],z=P[v+2],k=Math.min(n-1,Math.floor((x-b[0])/Math.max(1e-9,b[3]-b[0])*n))*2+(z>mid?1:0);if(!low[k]||y<low[k][1])low[k]=[x,y,z];}}
 return geometry._bodyKeel={points:[...low.filter(Boolean),...[0,3].flatMap(i=>[2,5].map(j=>[b[i],b[4],b[j]]))],areas};
}
// 2026-12-27 The underside of a hull that is to stand on the ground: [x, lowest y, z] for each cell of a grid over its plan (n of them along its longer side), in the model's own frame; what moves on its own (legs, mounts, turrets) is left out.
function bodyUnder(geometry,n=28){
 if(geometry._bodyUnder)return geometry._bodyUnder;const b=bodyBox(geometry);if(!b)return [];const s=Math.max(.5,Math.max(b[3]-b[0],b[5]-b[2])/n),nx=Math.max(1,Math.ceil((b[3]-b[0])/s)),nz=Math.max(1,Math.ceil((b[5]-b[2])/s)),low=new Float64Array(nx*nz).fill(Infinity),put=(x,y,z)=>{const k=Math.min(nz-1,Math.max(0,Math.floor((z-b[2])/s)))*nx+Math.min(nx-1,Math.max(0,Math.floor((x-b[0])/s)));if(y<low[k])low[k]=y;};
 for(const [name,m]of Object.entries(geometry.meshes||{})){const g=m?.geo;if(!g?.ni||!g.pos||/^(trialTarget|hatchRay|tur)/.test(name))continue;const taken=(geometry.links||[]).flatMap(l=>l.spans[name]||[]).sort((p,q)=>p[0]-q[0]),P=g.pos,I=g.idx;
  for(const [a,c]of spanRest(taken,g.ni))for(let i=a;i+2<a+c;i+=3){const A=I[i]*3,B=I[i+1]*3,C=I[i+2]*3,k=Math.min(60,Math.ceil(Math.max(Math.abs(P[B]-P[A]),Math.abs(P[C]-P[A]),Math.abs(P[C]-P[B]),Math.abs(P[B+2]-P[A+2]),Math.abs(P[C+2]-P[A+2]),Math.abs(P[C+2]-P[B+2]))/s*1.5)||1);
   for(let u=0;u<=k;u++)for(let v=0;v<=k-u;v++){const p=u/k,q=v/k,r=1-p-q;put(P[A]*r+P[B]*p+P[C]*q,P[A+1]*r+P[B+1]*p+P[C+1]*q,P[A+2]*r+P[B+2]*p+P[C+2]*q);}}}
 const out=[];for(let j=0;j<nz;j++)for(let i=0;i<nx;i++)if(low[j*nx+i]<Infinity)out.push([b[0]+(i+.5)*s,low[j*nx+i],b[2]+(j+.5)*s]);return geometry._bodyUnder=out;
}
// Points spread over a model's skin, as built, each with the link it moves with (-1: none): where flames stand and blasts break out.
function skinPoints(geometry,most=360){
 if(geometry._skinPoints)return geometry._skinPoints;const sets=[],out=[];let total=0;
 for(const name of ['hull','refHull','struct','plate','refStruct']){const m=geometry.meshes?.[name]?.geo;if(!m?.ni||!m.pos)continue;const add=(spans,i)=>{for(const [s,n]of spans){sets.push({m,s,n,i});total+=n;}},links=geometry.links||[];
  links.forEach((l,i)=>add(l.spans[name]||[],i));add(spanRest(links.flatMap(l=>l.spans[name]||[]).sort((p,q)=>p[0]-q[0]),m.ni),-1);}
 const step=Math.max(1,total/most);let at=step/2,done=0;for(const {m,s,n,i}of sets){for(;at<done+n;at+=step){const v=m.idx[s+Math.floor(at-done)]*3;out.push({p:[m.pos[v],m.pos[v+1],m.pos[v+2]],i});}done+=n;}
 return geometry._skinPoints=out;
}
// 2026-12-25 A ship parted into pieces, by what wreckParts found: seeds, the middles of the cells its great structures are torn into (up to 8, model frame); whole [{to, spans}], what goes whole with a piece (piece numbers from
// seeds.length up are pieces of their own, without a cell); out: what is left out, the links that go by themselves. The rest is parted by the cells. amp, glow: how far a tear wanders and how far it glows, as shares of the half length.
const BREAK_SKIP=/^(tur|refTur|trialTarget|slide|refSlide|hatchRay|hatchOpen)/;
function breakUp(...a){const it=breakSteps(...a);let r;do r=it.next();while(!r.done);return r.value;}
// The same in steps of 4,096 triangles: the page takes them a few at a time while the ship still burns.
function* breakSteps(geometry,{seeds,whole=[],out=[],count=0},{amp=.034,glow=.007}={}){
 const b=geometry.bounds,h=Math.max(b[3]-b[0],b[4]-b[1],b[5]-b[2])/2,O=[(b[0]+b[3])/2,(b[1]+b[4])/2,(b[2]+b[5])/2,1/h],K=seeds.length,S=seeds.map(s=>[0,1,2].map(i=>(s[i]-O[i])*O[3])),N=Math.max(K,count),lists={},reach=amp*1.87*.866/* the longest push of torn(): (1.05+.42+.40) × half a cube's diagonal */,near=reach+glow*3.2;
 const W=new Float64Array(K*K);for(let i=0;i<K;i++)for(let j=0;j<K;j++)if(i!==j)W[i*K+j]=1/(2*Math.max(1e-6,Math.hypot(S[i][0]-S[j][0],S[i][1]-S[j][1],S[i][2]-S[j][2])));/* (|x-sj|² - |x-si|²)·W: how far x lies on i's side of the plane midway */
 const SX=Float64Array.from(S,q=>q[0]),SY=Float64Array.from(S,q=>q[1]),SZ=Float64Array.from(S,q=>q[2]),k0=O[3],o0=O[0],o1=O[1],o2=O[2],box=new Float64Array(N*6),area=new Float64Array(N),mid=new Float64Array(N*3),pts=Array.from({length:N},()=>[]),told=new Uint32Array(N);for(let p=0;p<N;p++)for(let i=0;i<3;i++){box[p*6+i]=1e9;box[p*6+3+i]=-1e9;}
 const nearest=(x,y,z)=>{let best=0,bd=1e9;for(let i=0;i<K;i++){const dx=x-SX[i],dy=y-SY[i],dz=z-SZ[i],d=dx*dx+dy*dy+dz*dz;if(d<bd){bd=d;best=i;}}return best;};
 const grow=(p,x,y,z,w)=>{const q=p*6;if(x<box[q])box[q]=x;if(y<box[q+1])box[q+1]=y;if(z<box[q+2])box[q+2]=z;if(x>box[q+3])box[q+3]=x;if(y>box[q+4])box[q+4]=y;if(z>box[q+5])box[q+5]=z;if(told[p]++%97===0){const l=pts[p];if(l.length<24)l.push([x,y,z]);else l[(told[p]*7919>>>5)%24]=[x,y,z];}area[p]+=w;mid[p*3]+=x*w;mid[p*3+1]+=y*w;mid[p*3+2]+=z*w;};
 const DA=new Float64Array(K),DB=new Float64Array(K),DC=new Float64Array(K);
 for(const [name,mesh] of Object.entries(geometry.meshes)){const g=mesh?.geo;if(!g?.ni||BREAK_SKIP.test(name))continue;const T=g.ni/3,I=g.idx,V=g.pos,own=new Int16Array(T).fill(-1),code=new Uint8Array(T),count=new Uint32Array(N*2);// count: for each piece the triangles wholly inside, and the torn ones
  for(const q of whole)for(const [s,n]of q.spans[name]||[])own.fill(q.to,s/3,(s+n)/3);
  for(const i of out)for(const [s,n]of geometry.links[i].spans[name]||[])own.fill(-3,s/3,(s+n)/3);/* the links go as parts of their own (unit.only) */
  for(let t=0;t<T;t++){if((t&4095)===4095)yield;if(own[t]===-3)continue;const a=I[t*3]*3,e=I[t*3+1]*3,c=I[t*3+2]*3,ax=V[a],ay=V[a+1],az=V[a+2],bx=V[e],by=V[e+1],bz=V[e+2],cx=V[c],cy=V[c+1],cz=V[c+2],ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az,nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,w=Math.sqrt(nx*nx+ny*ny+nz*nz)/2;let at=own[t],inside=true;
   if(at<0){let bd=1e9;at=0;for(let i=0;i<K;i++){const sx=SX[i],sy=SY[i],sz=SZ[i];let dx=(ax-o0)*k0-sx,dy=(ay-o1)*k0-sy,dz=(az-o2)*k0-sz;const p=DA[i]=dx*dx+dy*dy+dz*dz;dx=(bx-o0)*k0-sx;dy=(by-o1)*k0-sy;dz=(bz-o2)*k0-sz;const q=DB[i]=dx*dx+dy*dy+dz*dz;dx=(cx-o0)*k0-sx;dy=(cy-o1)*k0-sy;dz=(cz-o2)*k0-sz;const r=DC[i]=dx*dx+dy*dy+dz*dz;if(p+q+r<bd){bd=p+q+r;at=i;}}
    for(let j=0;j<K;j++){if(j===at)continue;const u=near/W[at*K+j];if(DA[j]-DA[at]<u||DB[j]-DB[at]<u||DC[j]-DC[at]<u){inside=false;break;}}}
   if(inside){own[t]=at;count[at*2]++;grow(at,ax,ay,az,w/3);grow(at,bx,by,bz,w/3);grow(at,cx,cy,cz,w/3);continue;}
   // A cell is left out only when the triangle lies wholly beyond one of its planes, by more than the tear can wander.
   let mask=0;for(let i=0;i<K;i++){let out=false;for(let j=0;j<K;j++){if(i===j)continue;const u=-reach/W[i*K+j];if(DA[j]-DA[i]<u&&DB[j]-DB[i]<u&&DC[j]-DC[i]<u){out=true;break;}}if(!out){mask|=1<<i;count[i*2+1]++;}}
   code[t]=mask;const long=Math.sqrt(Math.max(ux*ux+uy*uy+uz*uz,vx*vx+vy*vy+vz*vz)),n=Math.max(1,Math.min(24,Math.ceil(long*k0/.08)));/* where the parts of a great triangle lie */
   for(let i=0;i<n;i++)for(let j=0;j<n-i;j++){const p=(i+1/3)/n,q=(j+1/3)/n,x=ax+ux*p+vx*q,y=ay+uy*p+vy*q,z=az+uz*p+vz*q;grow(nearest((x-o0)*k0,(y-o1)*k0,(z-o2)*k0),x,y,z,w*2/(n*(n+1)));}}
  let total=0;const runs=[],cur=new Uint32Array(N*2);for(let p=0;p<N;p++){const r=[total,count[p*2]*3];cur[p*2]=total;total+=r[1];r.push(total,count[p*2+1]*3);cur[p*2+1]=total;total+=r[3];runs.push(r);}
  const idx=new Uint32Array(total);for(let t=0;t<T;t++){const a=I[t*3],e=I[t*3+1],c=I[t*3+2];if(own[t]>=0){const k=own[t]*2,o=cur[k];idx[o]=a;idx[o+1]=e;idx[o+2]=c;cur[k]=o+3;}else if(own[t]===-1)for(let i=0,mask=code[t];mask;i++,mask>>=1)if(mask&1){const o=cur[i*2+1];idx[o]=a;idx[o+1]=e;idx[o+2]=c;cur[i*2+1]=o+3;}}
  lists[name]={idx,runs};yield;}
 // For each piece: its own seed, and the others with 1/(2 × the distance).
 const seedsOf=Array.from({length:N},(_,i)=>{const others=new Float32Array(28);if(i<K){let k=0;for(let j=0;j<K&&k<7;j++)if(j!==i){others.set([...S[j],W[i*K+j]],4*k++);}}return {own:i<K?S[i]:[0,0,0],others};});
 const pieces=Array.from({length:N},(_,i)=>{if(!(area[i]>0))return null;const q=Array.from(box.subarray(i*6,i*6+6));return {box:q,mid:[0,1,2].map(a=>mid[i*3+a]/area[i]),area:area[i],pts:pts[i],len:Math.max(q[3]-q[0],q[4]-q[1],q[5]-q[2])};});
 return {O,amp,glow,lists,seedsOf,pieces,seeds:S,has:(i,x,y,z)=>i>=K||nearest((x-o0)*k0,(y-o1)*k0,(z-o2)*k0)===i,cellOf:p=>{const q=[0,1,2].map(i=>(p[i]-O[i])*O[3]),i=nearest(...q);const D=S.map(s=>(q[0]-s[0])**2+(q[1]-s[1])**2+(q[2]-s[2])**2);let e=9;for(let j=0;j<K;j++)if(j!==i)e=Math.min(e,(D[j]-D[i])*W[i*K+j]);return {i,torn:e<reach*.6};}};/* cellOf: where a turret stands, and whether the tear runs under it */
}
// 2026-12-25 (user「輪切りでは無くパーツごとに分裂」) What a design comes apart into: its own parts, taken together as they lie on one another — a bridge, an engine, a wing — and what is far too big to be one part torn into cells.
// Measured on a grid of cells of the length/96, by those its surface passes through: nested shells and hidden faces count once, and what lies against what is seen from them. Shells that lie on one another, and boxes that
// are the same, are one; the smallest goes into the neighbour it lies against most until none is too small and there are at most `most` (an S-foil has a count of its own, moved). A piece that is longer than big or holds more
// than share of the cells is no single part: its cells are shared out among the seeds (k-means). What of it lies nine tenths in one cell goes there whole; the rest is torn.
// → {seeds, whole:[{to,spans}], out:[links], roots:[links that go by themselves], count, tur:{turret id: piece, -1 by the cell it stands in}, up, joint:[{p,r}]}: what each part piece hangs on, and where.
function wreckParts(geometry,{cells=96,most=geometry.length<60?7:11,moved=2,min=.012,shell=.6,big=.5,share=.2,chunk=geometry.length<60?.15:.085/* a small one in fewer, larger parts */}={}){
 const M={},B=geometry.bounds,links=geometry.links||[],N1=2048,N2=N1*N1,NEAR=[0,1,-1,N1,-N1,N2,-N2];for(const n in geometry.meshes){const g=geometry.meshes[n]?.geo;if(g?.ni)M[n]=g;}
 const rig=geometry.rig?.links||[],rootOf=i=>{while(rig[i].parent>=0)i=rig[i].parent;return i;},out=rig.map((_,i)=>i).filter(i=>rig[rootOf(i)].kind!=='gun'),roots=out.filter(i=>rig[i].parent<0),skip=/^(trialTarget|slide|refSlide|hatchRay|hatchOpen)/;
 // The items: each part (its id), by the foil it stands on, less what the links carry off; what has no part of its own by its mesh.
 const list=[],used={},foilOf=new Map(),add=(id,g,spans)=>list.push({id,g,spans});(geometry.foils||[]).forEach((f,i)=>{for(const id of [...(f.partIds||[]),...(f.fitIds||[])])foilOf.set(id,String(i));});
 for(const i of out)for(const n in links[i].spans)(used[n]||(used[n]=[])).push(...links[i].spans[n]);
 const taken=(n,s)=>out.some(i=>(links[i].spans[n]||[]).some(([a,c])=>s>=a&&s<a+c)),gone=new Set((geometry.turrets||[]).filter(t=>t.link!=null&&out.includes(t.link)).map(t=>t.id)),ids={};
 for(const q of geometry.parts||[])ids[q.id]={...q.spans};for(const t of geometry.turrets||[]){const q=ids[t.id]||(ids[t.id]={});for(const n of [t.mesh,t.bodyMesh,t.baseMesh])if(M[n])q[n]=[[0,M[n].ni]];}
 for(const id in ids){const by={};for(const n in ids[id])if(M[n]&&!skip.test(n))for(const q of ids[id][n]){if(taken(n,q[0]))continue;const tur=/^(tur|refTur)/.test(n);if(tur&&gone.has(+id))continue;(used[n]||(used[n]=[])).push(q);const g=/^foil_(-?\d+)_/.exec(n)?.[1]??(tur?foilOf.get(+id):null)??'',e=by[g]||(by[g]={});(e[n]||(e[n]=[])).push(q);}for(const g in by)add(+id,g,by[g]);}
 for(const n in M){if(skip.test(n)||/^(tur|refTur)/.test(n))continue;const rest=[];let c=0;for(const [s,k]of (used[n]||[]).slice().sort((a,b)=>a[0]-b[0])){if(s>c)rest.push([c,s-c]);c=Math.max(c,s+k);}if(c<M[n].ni)rest.push([c,M[n].ni-c]);if(rest.length)add(null,/^foil_(-?\d+)_/.exec(n)?.[1]??'',{[n]:rest});}
 const n=list.length;if(!n)return {seeds:[],whole:[],out,roots,count:0,tur:{},up:[],joint:[]};
 // The cells each item passes through: points .7 cells apart, by rows along each triangle's longest edge.
 const L0=Math.max(B[3]-B[0],B[4]-B[1],B[5]-B[2]),h=L0/cells,index=new Map(),keys=[],at=[],on=[],pos=c=>{const K=keys[c];return [(Math.floor(K/N2)-3.5)*h+B[0],(Math.floor(K/N1)%N1-3.5)*h+B[1],(K%N1-3.5)*h+B[2]];};let area=0;
 const cellsOf=(spans,set)=>{let sum=0;for(const n in spans){const P=M[n].pos,I=M[n].idx,e=(p,q)=>Math.hypot(P[p]-P[q],P[p+1]-P[q+1],P[p+2]-P[q+2]);for(const [s,l]of spans[n])for(let t=s;t<s+l;t+=3){let a=I[t]*3,b=I[t+1]*3,c=I[t+2]*3,u=e(a,b);const v=e(b,c),w=e(c,a);if(v>=u&&v>=w){const x=a;a=b;b=c;c=x;u=v;}else if(w>=u&&w>=v){const x=c;c=b;b=a;a=x;u=w;}
   const ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2],ar=Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx);if(!(ar>0))continue;sum+=ar/2;const rows=Math.min(400,Math.max(1,Math.ceil(ar/u/h/.7)));
   for(let j=0;j<rows;j++){const g=(j+.5)/rows,len=u*(1-g),k=Math.min(400,Math.max(1,Math.ceil(len/h/.7)));for(let i=0;i<k;i++){const f=(i+.5)/k*(1-g);set.add(((P[a]+ux*f+vx*g-B[0])/h+4|0)*N2+((P[a+1]+uy*f+vy*g-B[1])/h+4|0)*N1+((P[a+2]+uz*f+vz*g-B[2])/h+4|0));}}}}return sum;};
 for(let i=0;i<n;i++){const own=new Set(),ar=cellsOf(list[i].spans,own),set=new Set();area+=ar;for(const K of own){let c=index.get(K);if(c===undefined){index.set(K,c=keys.length);keys.push(K);at.push([]);}set.add(c);at[c].push(i);}on.push({m:[i],cells:set,area:ar,g:list[i].g,W:new Map()});}
 const total=keys.length||1,size=i=>Math.min(on[i].cells.size/total,on[i].area/(area||1)),seen=new Int32Array(n).fill(-1);/* the smaller of both: hidden faces make an area large, sparse struts a count of cells */
 // W: how many of its cells lie at each neighbour (another item's cell, or the one beside it).
 for(let i=0,mark=0;i<n;i++)for(const q of on[i].cells){mark++;for(const d of NEAR){const e=d?index.get(keys[q]+d):q;if(e===undefined)continue;for(const j of at[e])if(j!==i&&seen[j]!==mark&&on[j].g===on[i].g){seen[j]=mark;on[i].W.set(j,(on[i].W.get(j)||0)+1);}}}
 const alive=new Set(on.keys()),join=(a,b)=>{const A=on[a],T=on[b];alive.delete(a);T.m.push(...A.m);T.area+=A.area;for(const q of A.cells)T.cells.add(q);A.W.delete(b);T.W.delete(a);for(const [j,w]of A.W){T.W.set(j,Math.min(T.cells.size,(T.W.get(j)||0)+w));const J=on[j].W;J.set(b,Math.min(on[j].cells.size,(J.get(b)||0)+(J.get(a)||0)));J.delete(a);}A.W=A.cells=null;T.box=null;};
 const boxOf=c=>{if(c.box)return c.box;const b=[1/0,1/0,1/0,-1/0,-1/0,-1/0];for(const q of c.cells){const K=keys[q],v=[Math.floor(K/N2),Math.floor(K/N1)%N1,K%N1];for(let k=0;k<3;k++){if(v[k]<b[k])b[k]=v[k];if(v[k]>b[k+3])b[k+3]=v[k];}}return c.box=b;},gap=(a,b)=>Math.hypot(...[0,1,2].map(k=>Math.max(0,a[k]-b[k+3],b[k]-a[k+3])));
 const same=(a,b)=>{let i=1,p=1,q=1;for(let k=0;k<3;k++){i*=Math.max(0,Math.min(a[k+3],b[k+3])-Math.max(a[k],b[k])+1);p*=a[k+3]-a[k]+1;q*=b[k+3]-b[k]+1;}return i/(p+q-i);};
 for(;;){let best=null,bv=shell;for(const i of alive)for(const [j,w]of on[i].W){if(j<i)continue;const p=w/on[i].cells.size,q=(on[j].W.get(i)||0)/on[j].cells.size;let v=Math.min(p,q);if(v<=bv&&Math.max(p,q)>.5&&on[i].cells.size>.004*total&&on[j].cells.size>.004*total&&same(boxOf(on[i]),boxOf(on[j]))>.6)v=Math.max(p,q);if(v>bv){bv=v;best=[i,j];}}if(!best)break;const [i,j]=best;if(on[i].cells.size<=on[j].cells.size)join(i,j);else join(j,i);}
 for(let done=true;done;){done=false;const order=[...alive].sort((a,b)=>size(a)-size(b)),count={};for(const i of order)count[on[i].g]=(count[on[i].g]||0)+1;
  for(const i of order){const c=on[i];if(count[c.g]<=(c.g===''?most:moved)&&size(i)>=min)continue;let to=-1,v=0;for(const [j,w]of c.W)if(w>v||w===v&&to>=0&&on[j].cells.size<on[to].cells.size){v=w;to=j;}
   if(to<0){let bg=Infinity;for(const j of order)if(j!==i&&on[j].g===c.g){const d=gap(boxOf(c),boxOf(on[j]));if(d<bg){bg=d;to=j;}}}if(to<0)continue;/* alone on its foil */join(i,to);done=true;break;}}
 const rows=[...alive].map(i=>on[i]).sort((a,b)=>b.cells.size-a.cells.size),tooBig=c=>{const b=boxOf(c);return Math.hypot(b[3]-b[0]+1,b[4]-b[1]+1,b[5]-b[2]+1)/cells>big&&c.cells.size>.1*total||c.cells.size>share*total;};
 const great=rows.filter(tooBig),own=rows.filter(c=>!great.includes(c)),d2=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;let seeds=[];
 if(great.length){const P=[...new Set(great.flatMap(c=>[...c.cells]))].map(pos),k=Math.min(P.length,Math.max(2,Math.min(8,Math.round(P.length/total/chunk)))),mean=l=>[0,1,2].map(i=>l.reduce((s,p)=>s+p[i],0)/l.length),m=mean(P),near=new Float64Array(P.length).fill(Infinity);let far=P.reduce((b,p)=>d2(p,m)>d2(b,m)?p:b,P[0]);
  while(seeds.length<k){seeds.push(far);let bd=-1;P.forEach((p,i)=>{near[i]=Math.min(near[i],d2(p,seeds[seeds.length-1]));if(near[i]>bd){bd=near[i];far=p;}});}
  for(let it=0;it<10;it++){const sets=seeds.map(()=>[]);for(const p of P){let j=0,b=Infinity;for(let i=0;i<seeds.length;i++){const d=d2(p,seeds[i]);if(d<b){b=d;j=i;}}sets[j].push(p);}sets.forEach((l,i)=>{if(l.length)seeds[i]=mean(l);});}}
 const K=seeds.length,cellAt=p=>{let j=0,b=Infinity;for(let i=0;i<K;i++){const d=d2(p,seeds[i]);if(d<b){b=d;j=i;}}return j;},body=/^(?!tur|refTur)/,whole=[],tur={},put=(to,items)=>{const spans={};for(const q of items)for(const n in list[q].spans)if(body.test(n))(spans[n]||(spans[n]=[])).push(...list[q].spans[n]);for(const n in spans){const x=[];for(const [s,l]of spans[n].sort((a,b)=>a[0]-b[0])){const t=x[x.length-1];if(t&&t[0]+t[1]>=s)t[1]=Math.max(t[1],s+l-t[0]);else x.push([s,l]);}spans[n]=x;}if(Object.keys(spans).length)whole.push({to,spans});},fits=new Set((geometry.turrets||[]).map(t=>t.id));
 own.forEach((c,i)=>{put(K+i,c.m);for(const q of c.m)if(fits.has(list[q].id))tur[list[q].id]=K+i;});
 const mine=seeds.map(()=>[]);for(const c of great)for(const q of c.m){if(fits.has(list[q].id))tur[list[q].id]=-1;const set=new Set();cellsOf(list[q].spans,set);const n=seeds.map(()=>0);for(const k of set)n[cellAt(pos(index.get(k)))]++;const top=Math.max(...n);if(top>=.9*set.size)mine[n.indexOf(top)].push(q);}mine.forEach((l,i)=>put(i,l));
 // What each part piece hangs on, from the greatest outwards by the widest joint still open: a tree.
 const pieceAt=new Map(),of=rows.map((c,i)=>great.includes(c)?-1:K+own.indexOf(c));rows.forEach((c,i)=>{for(const q of c.cells){const l=pieceAt.get(keys[q]);if(l)l.push(i);else pieceAt.set(keys[q],[i]);}});
 const near=rows.map((c,i)=>{const by=new Map();for(const q of c.cells){const met=new Set();for(const d of NEAR)for(const j of pieceAt.get(keys[q]+d)||[])if(j!==i&&!met.has(j)){met.add(j);let e=by.get(j);if(!e)by.set(j,e={n:0,s:[0,0,0],q:0});const v=pos(q);e.n++;for(let k=0;k<3;k++){e.s[k]+=v[k];e.q+=v[k]*v[k];}}}return by;}),up=Array(K+own.length).fill(-1),joint=Array(K+own.length).fill(null),done=new Set([0]);
 while(done.size<rows.length){let b=null;rows.forEach((_,i)=>{if(!done.has(i))for(const [j,e]of near[i])if(done.has(j)&&(!b||e.n>b.e.n))b={i,j,e};});if(!b){done.add(rows.findIndex((_,i)=>!done.has(i)));continue;}done.add(b.i);if(of[b.i]<0)continue;const p=b.e.s.map(v=>v/b.e.n);joint[of[b.i]]={p,r:Math.sqrt(Math.max(0,b.e.q/b.e.n-p[0]*p[0]-p[1]*p[1]-p[2]*p[2]))};up[of[b.i]]=of[b.j]<0?cellAt(p):of[b.j];}
 return {seeds,whole,out,roots,count:K+own.length,tur,up,joint};
}
// Compact a partition of indexed triangles without changing its normals or materials.
function geoIndices(source,indices){
 const out=new Geo(Math.max(1,Math.min(source.n,indices.length))),vertices=new Map();
 for(const old of indices){let next=vertices.get(old);if(next==null){out.room(1,1);next=out.n++;vertices.set(old,next);out.pos.set(source.pos.subarray(old*3,old*3+3),next*3);out.nor.set(source.nor.subarray(old*3,old*3+3),next*3);out.uv.set(source.uv.subarray(old*2,old*2+2),next*2);out.col.set(source.col.subarray(old*4,old*4+4),next*4);}else out.room(0,1);out.idx[out.ni++]=next;}
 return out;
}
// A ship as its landing wings fold, at 0, 1/8 … 1 of the way from deployed to folded: how much higher its lowest point lies (y, m) and half its width (z, m).
function foilLandRise(meshes,foils,b){
 const moving=foils.filter(f=>f.land),own=new Set(moving.flatMap(f=>f.meshes)),mid=(b[2]+b[5])/2;
 const box=(g,X)=>{let y=Infinity,z=0;for(let i=0;i<g.ni;i++){const v=g.idx[i]*3,p=[g.pos[v],g.pos[v+1],g.pos[v+2]],q=X?X.point(p):p;y=Math.min(y,q[1]);z=Math.max(z,Math.abs(q[2]-mid));}return [y,z];};
 const still=Object.entries(meshes).filter(([n,m])=>!own.has(n)&&n!=='trialTarget'&&m?.geo?.ni&&m.geo.pos).map(([,m])=>box(m.geo)),out={y:[],z:[]};
 for(let i=0;i<=8;i++){const l=still.concat(moving.flatMap(f=>{const X=foilTransform(f,1-i/8);return f.meshes.filter(n=>meshes[n]?.geo?.ni).map(n=>box(meshes[n].geo,X));}));out.y.push(Math.max(0,Math.min(...l.map(q=>q[0]))-b[1]));out.z.push(Math.max(...l.map(q=>q[1])));}
 return out;
}
function splitFoilGeometry(meshes,ranges,foils,owners,links){
 const byMesh=new Map();
 for(const [id,rows] of Object.entries(ranges)){const owner=owners.get(Number(id));if(owner==null)continue;for(const [name,start,count] of rows){if(!meshes[name]?.geo?.ni)continue;if(!byMesh.has(name))byMesh.set(name,[]);byMesh.get(name).push({owner,start,count});}}
 for(const [name,rows] of byMesh){const original=meshes[name],g=original.geo,ownerAt=new Int32Array(g.ni),partitions=new Map();
  for(const row of rows)for(let i=row.start;i<Math.min(g.ni,row.start+row.count);i++)if(!ownerAt[i])ownerAt[i]=row.owner+1;
  const stationary=[];for(let i=0;i<g.ni;i+=3){const owner=ownerAt[i]-1,indices=owner<0?stationary:(partitions.get(owner)||(()=>{const a=[];partitions.set(owner,a);return a;})());indices.push(g.idx[i],g.idx[i+1],g.idx[i+2]);}
  meshes[name]={...original,geo:geoIndices(g,stationary)};
  if(links){const slot=new Int32Array(g.ni/3),n=new Int32Array(foils.length+1);for(let i=0;i<g.ni/3;i++)slot[i]=n[ownerAt[i*3]]++;
   for(const l of links)if(l.spans[name]){const by={};for(const [s,c]of l.spans[name])for(let i=s/3;i<(s+c)/3;i++){const o=ownerAt[i*3],r=by[o]||(by[o]=[]),t=r[r.length-1];if(t&&t[0]+t[1]===slot[i]*3)t[1]+=3;else r.push([slot[i]*3,3]);}delete l.spans[name];for(const o in by)l.spans[+o?'foil_'+foils[o-1].id+'_'+name:name]=by[o];}}
  for(const [owner,indices] of partitions){const foil=foils[owner],key='foil_'+foil.id+'_'+name;foil.meshes.push(key);foil.kinds[key]=name;meshes[key]={geo:geoIndices(g,indices),tex:original.tex||MESH_TEX[name]||'hull',emi:original.emi??MESH_EMI[name]??0,source:name};}
 }
}
// Fleet geometry is built by the background engine; the renderer only uploads it.
function fleetGeometry(ship,opts){
 const sliding=ship.hatches.some(h=>C.isSlidingHatch(ship,h)),model=sliding?C.surfaceRenderClone(ship):ship;
 if(sliding)for(const h of model.hatches)if(C.isSlidingHatch(model,h)){h.open=1;h._doorDetached=true;
  // Public owned-hull handles normally synchronize only editable settings.
  // Their render-only local counterparts must also omit the moving door skin.
  const local=h.hullOwner&&model.parts.find(p=>p.id===h.hullOwner)?.hullData?.hatches?.find(q=>q.id===h.hullHatch);if(local){local.open=1;local._doorDetached=true;}
 }
 const meshes={},b=shipBounds(ship),center=Array.isArray(opts?.center)&&opts.center.length===3&&opts.center.every(Number.isFinite)?opts.center.slice():[(b[0]+b[3])/2,(b[1]+b[4])/2,(b[2]+b[5])/2],doors=[],rays=[],put=(name,geo,tex,emi)=>{meshes[name]={geo,tex,emi};};
 const owners=new Map(),foils=model.parts.filter(C.isFoil).map((wing,i)=>{const members=C.wingMembers(model,wing),frame=C.foilFrame(model,wing),partIds=[],fitIds=[];for(const p of [wing,...members.structs,...members.parts])if(!owners.has(p.id)){owners.set(p.id,i);partIds.push(p.id);}for(const f of members.fits)if(!owners.has(f.id)){owners.set(f.id,i);fitIds.push(f.id);}return {id:wing.id,pivot:frame.pv,axis:frame.ax,sg:frame.sg,open:wing.wing.open,stow:wing.wing.stow,T:wing.wing.T,...(wing.wing.land?{land:true}:{}),partIds,fitIds,meshes:[],kinds:{},glow:[]};});
 if(model.surfaces?.patches?.length&&typeof C.surfacePatches==='function'){const patches=new Map(C.surfacePatches(model).map(p=>[p.id,p]));for(const [kind,list]of [['part',model.parts],['fit',surfaceRenderFits(model)]])for(const q of list){const host=patches.get(q.surfacePatch)?.host,owner=/^p\d+$/.test(host||'')?owners.get(+host.slice(1)):null;if(owner==null||owners.has(q.id))continue;owners.set(q.id,owner);foils[owner][kind==='part'?'partIds':'fitIds'].push(q.id);}}
 for(const row of surfaceVisualPlan(model)){const owner=/^p\d+$/.test(row.host)?owners.get(+row.host.slice(1)):null;if(owner==null)continue;for(const item of row.devices){if(owners.has(item.id))continue;owners.set(item.id,owner);foils[owner].partIds.push(item.id);}}
 // 2026-12-24 what each joint and traverse mount moves (Core.Motion.rig), with the devices that stand on it. A part of an S-foil stays with its foil.
 const rig=C.Motion?.rig?.(ship,true)||null,links=rig?.links.length?rig.links.map(()=>({spans:{},box:null,glow:[]})):null,carried=new Map(),decalRanges={};
 if(links){rig.links.forEach((l,i)=>{for(const id of [...l.parts,...l.fits])if(!owners.has(id)||l.kind==='gun'&&l.parent<0)carried.set(id,i);});for(const row of surfaceVisualPlan(model)){const l=/^p\d+$/.test(row.host)?carried.get(+row.host.slice(1)):null;if(l!=null)for(const item of row.devices)if(!owners.has(item.id)&&!carried.has(item.id))carried.set(item.id,l);}}
 put('hull',meshHull(model));const parts=meshParts(model,{coded:false});for(const name of ['struct','plate','surfaceArmor','surfaceDevices','surfaceDetail','refStruct','gen','shield','hyper','engine','refEngine','nozzle','hangar'])if(parts.g[name]&&(!name.startsWith('surface')||parts.g[name].ni))put(name,parts.g[name]);
 if(model.decals?.length||model.livery)put('decals',meshDecals(model,null,decalRanges),'decals');const h=meshHatches(model);put('hatchOpen',h.open);put('hatchRay',h.ray);put('refHatches',meshReferenceHatches(model));put('refHull',meshReferenceHull(model));
 const surfaceTurrets=!!model.surfaces,ranges=parts.ranges,both=!!opts?.variants&&surfaceTurrets,trial=!!opts?.trial||both,turrets=trial||surfaceTurrets?trialTurrets(model,put,ranges,opts):null,launchers=trial?[...surfaceRenderFits(model).filter(f=>C.FITS[f.k].msl&&!C.isConcussionLauncher(f)&&!f.float).map(f=>{const d=C.fitSpec(f),up=C.fitUp(f),port=C.surfaceBatteryGeometry?.(f);return {id:f.id,origin:port?port.mouth:C.add(C.fitOrigin(f),C.mul(up,d.hm)),axis:port?port.normal:up,salvo:8,cycle:20,tt:(d.msl||80)/8,ion:!!C.FITS[f.k].ionMsl};}),...craftLaunchers(model)]:null,targetRadius=C.clamp((b[3]-b[0])*.05,40,500);if(!turrets){put('fits',meshFits(model,null,ranges));put('refFits',meshReferenceFits(model,ranges));}else{put('trialTarget',trialTargetMesh(targetRadius),'fits',.6);for(const t of turrets){const owner=owners.get(t.id);if(owner!=null)t.foilId=foils[owner].id;else if(carried.has(t.id))t.link=carried.get(t.id);}}
 for(const hatch of model.hatches){const spec=C.slidingHatchSpec(model,hatch);if(!spec)continue;
  if(hatch.k==='ray'){const name='slideRay_'+hatch.id;put(name,meshHatches({...model,hatches:[{...hatch,_rayOnly:true,_rayInset:5}]}).ray,'ray',1);rays.push({name,hatchId:hatch.id});}
  if(hatch.skinAsset){for(const side of [-1,1]){const name='refSlideDoor_'+hatch.id+'_'+(side<0?'l':'r'),rest={open:0,_doorDetached:false,_slideSide:side},owner=hatch.hullOwner&&model.parts.find(p=>p.id===hatch.hullOwner),local=owner?.hullData?.hatches?.find(h=>h.id===hatch.hullHatch),source={...model,_referenceDoorOnly:true,hatches:[{...hatch,...rest}],...(local?{parts:[{...owner,hullData:{...owner.hullData,hatches:[{...local,...rest}]}}]}:{})};
   put(name,meshReferenceHatches(source),'reference',0);doors.push({name,hatchId:hatch.id,axis:spec.slideAxis,side,travel:spec.travel});}}
  else for(const panel of C.slidingHatchPanels(model,hatch)){if(panel.flap){/* #87 the flap turns: one leaf, shut as it is built, which the fleet view turns about its hinge (flapPose; until 2026-12-26 one of four at set angles) */const name='slideDoor_'+hatch.id+'_f';put(name,meshSlidingHatchPanel(model,hatch,panel),null,0);doors.push({name,hatchId:hatch.id,axis:0,side:0,travel:0,flap:{...panel.flap}});continue;}const name='slideDoor_'+hatch.id+'_'+(panel.side<0?'l':'r');put(name,meshSlidingHatchPanel(model,hatch,panel),null,0);doors.push({name,hatchId:hatch.id,axis:panel.axis,side:panel.side,travel:panel.travel});}
 }
 for(const launcher of launchers||[]){const owner=owners.get(launcher.id);if(owner!=null)launcher.foilId=foils[owner].id;else if(carried.has(launcher.id))launcher.link=carried.get(launcher.id);}
 if(links)linkSpans(decalRanges,carried,linkSpans(ranges,carried,links));
 const eyes=trial?trialEyes(ship,b,meshes,carried):null;const parts_=[...new Set([...Object.keys(ranges),...Object.keys(decalRanges)])].map(id=>{const l={id:+id,spans:{}};for(const [n,s,c] of [...(ranges[id]||[]),...(decalRanges[id]||[])])if(c>0)(l.spans[n]||(l.spans[n]=[])).push([s,c]);return l;});splitFoilGeometry(meshes,ranges,foils,owners,[...(links||[]),...parts_]);
 if(links)for(const t of turrets||[])if(t.link!=null&&t.mesh)for(const n of [t.mesh,t.bodyMesh,t.baseMesh,t.lod?.mesh,t.lod?.bodyMesh,t.lod?.baseMesh])if(meshes[n]?.geo?.ni)links[t.link].spans[n]=[[0,meshes[n].geo.ni]];
 for(const l of links||[])for(const name in l.spans){const g=meshes[name]?.geo;if(!g?.ni){delete l.spans[name];continue;}const q=l.box||(l.box=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]);for(const [s,n]of l.spans[name])for(let i=s;i<s+n;i++)for(let a=0,v=g.idx[i]*3;a<3;a++){const x=g.pos[v+a];if(x<q[a])q[a]=x;if(x>q[a+3])q[a+3]=x;}}
 const glowOwners=new Int32Array(parts.glow.length);for(const [id,[start,count]] of Object.entries(parts.glowRanges||{})){const owner=owners.get(Number(id));if(owner!=null)glowOwners.fill(owner+1,start,start+count);else if(carried.has(+id))glowOwners.fill(-1-carried.get(+id),start,start+count);}
 const glow=[];for(let i=0;i<parts.glow.length;i+=4)(glowOwners[i]>0?foils[glowOwners[i]-1].glow:glowOwners[i]<0?links[-1-glowOwners[i]].glow:glow).push(...parts.glow.slice(i,i+4));
 const districts=districtsOf(ship);
 const landRise=foils.some(f=>f.land)?foilLandRise(meshes,foils,b):null;
 const out={parts:parts_,meshes,doors,rays,foils,...(landRise?{landRise}:{}),...(links?{links,rig}:{}),...(districts?{districts}:{}),center,glow,bounds:b,paint:ship.paint,...(ship.decals?.length&&ship.decalImages?{decalImages:ship.decalImages}:{}),lights:C.hullLights(ship),engine:ship.engineGlow||null,...(ship.livery?{bands:true}:{}),reference:ship.reference,length:b[3]-b[0],turrets,surfaceTurrets,launchers,targetRadius,eyes};
 // opts.variants: the plain model and the trial model of a surface design differ only in the launchers and the
 // eye points (both carry the turret meshes), so one build serves both; they share the same mesh objects.
 if(opts?.variants)return both?{model:{...out,launchers:null,eyes:null},trial:out}:{model:out,trial:null};
 return out;
}
// ---------- trial turrets ----------
// Every gun turret becomes its own mesh with a pivot, a traverse axis and the
// direction its barrels point at rest; the pedestals stay with the ship.
const trialTurretFit=f=>{const d=C.FITS[f.k];return d.cat==='w'&&!!(d.tt||d.ion)&&!f.float&&!d.window;};
// Eigenvector of the largest eigenvalue of a symmetric 4x4 matrix (cyclic Jacobi).
function jacobiTop(M){
 const a=M.map(r=>r.slice()),v=[[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]];
 for(let sweep=0;sweep<50;sweep++){let off=0;for(let p=0;p<4;p++)for(let q=p+1;q<4;q++)off+=a[p][q]*a[p][q];if(off<1e-18)break;
  for(let p=0;p<4;p++)for(let q=p+1;q<4;q++){if(Math.abs(a[p][q])<1e-30)continue;const th=(a[q][q]-a[p][p])/(2*a[p][q]),t=Math.sign(th||1)/(Math.abs(th)+Math.sqrt(th*th+1)),c=1/Math.sqrt(t*t+1),s=t*c;
   for(let k=0;k<4;k++){const akp=a[k][p],akq=a[k][q];a[k][p]=c*akp-s*akq;a[k][q]=s*akp+c*akq;}
   for(let k=0;k<4;k++){const apk=a[p][k],aqk=a[q][k];a[p][k]=c*apk-s*aqk;a[q][k]=s*apk+c*aqk;}
   for(let k=0;k<4;k++){const vkp=v[k][p],vkq=v[k][q];v[k][p]=c*vkp-s*vkq;v[k][q]=s*vkp+c*vkq;}}}
 let best=0;for(let i=1;i<4;i++)if(a[i][i]>a[best][best])best=i;const q=[v[0][best],v[1][best],v[2][best],v[3][best]],l=Math.hypot(...q)||1;return q.map(x=>x/l);
}
// Least-squares rotation taking point set A onto B (Horn's quaternion method).
function hornFit(A,B){
 const n=A.length;if(!n)return null;const ma=[0,0,0],mb=[0,0,0];for(let i=0;i<n;i++)for(let k=0;k<3;k++){ma[k]+=A[i][k]/n;mb[k]+=B[i][k]/n;}
 const S=[[0,0,0],[0,0,0],[0,0,0]];for(let i=0;i<n;i++)for(let r=0;r<3;r++)for(let c=0;c<3;c++)S[r][c]+=(A[i][r]-ma[r])*(B[i][c]-mb[c]);
 const [[xx,xy,xz],[yx,yy,yz],[zx,zy,zz]]=S,N=[[xx+yy+zz,yz-zy,zx-xz,xy-yx],[yz-zy,xx-yy-zz,xy+yx,zx+xz],[zx-xz,xy+yx,-xx+yy-zz,yz+zy],[xy-yx,zx+xz,yz+zy,-xx-yy+zz]];
 const q=jacobiTop(N);
 const [w,x,y,z]=q,R=[1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y),2*(x*y-w*z),1-2*(x*x+z*z),2*(y*z+w*x),2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y)];// column-major
 const ap=v=>[R[0]*v[0]+R[3]*v[1]+R[6]*v[2],R[1]*v[0]+R[4]*v[1]+R[7]*v[2],R[2]*v[0]+R[5]*v[1]+R[8]*v[2]];
 let err=0;for(let i=0;i<n;i++){const a=ap(C.sub(A[i],ma));err+=C.len(C.sub(a,C.sub(B[i],mb)))**2;}
 return {R,ap,ma,mb,rms:Math.sqrt(err/n)};
}
// Example turrets keep the pose they had on the source model: fit the asset's
// canonical placement (barrels to +x, axis +y, pivot at 0) onto the instance.
function skinTurretPose(f){
 const d=C.FITS[f.k],ds=C.decodeReference(f.skinAsset),dc=C.decodeReference(d.asset);if(!ds||!dc||ds.pos.length!==dc.pos.length)return null;
 const fake={...f,skinAsset:undefined,p:[0,0,0],a:2,base:0,ped:0,low:0,assetYaw:0,mountAxis:undefined,localMount:undefined,mountOffset:0},A=[],B=[],stride=Math.max(1,Math.floor(ds.pos.length/3/600));
 for(let i=0;i<ds.pos.length/3;i+=stride){A.push(C.referenceFitPoint(fake,[dc.pos[i*3],dc.pos[i*3+1],dc.pos[i*3+2]]));B.push(C.referenceFitPoint(f,[ds.pos[i*3],ds.pos[i*3+1],ds.pos[i*3+2]]));}
 const size=Math.max(...meshAsset(f.skinAsset).size),plain=hornFit(A,B),mir=hornFit(A.map(v=>[v[0],v[1],-v[2]]),B);
 const best=[plain&&{...plain,m:1},mir&&{...mir,m:-1}].filter(Boolean).sort((a,b)=>a.rms-b.rms)[0];if(!best||best.rms>size*.08)return null;
 const ma=best.m<0?[best.ma[0],best.ma[1],-best.ma[2]]:best.ma,pivot=C.sub(best.mb,best.ap(ma));
 return {pivot,axis:C.norm(best.ap([0,1,0])),fw:C.norm(best.ap([1,0,0]))};
}
// Mirrored source copies list their vertices in another order; they take the
// pose of the copy they mirror across the centreline.
function mirroredTurretPose(f,fits,poses){
 const a=meshAsset(f.skinAsset);if(!a)return null;
 for(const g of fits){const b=meshAsset(g.skinAsset),pg=poses.get(g.id);if(!b||!pg||g===f||g.k!==f.k)continue;
  if(Math.abs(a.c[0]-b.c[0])>.5||Math.abs(a.c[1]-b.c[1])>.5||Math.abs(a.c[2]+b.c[2])>.5||a.size.some((v,i)=>Math.abs(v-b.size[i])>.05))continue;
  const og=C.fitOrigin(g),of=C.fitOrigin(f),m=v=>[v[0],v[1],-v[2]],rel=C.sub(pg.pivot,og);
  return {pivot:C.add(of,m(rel)),axis:m(pg.axis),fw:m(pg.fw)};}
 return null;
}
function turretPose(f){
 const d=C.FITS[f.k],fr=C.fitFrameOf(f);
 const bay=C.broadsideBatteryGeometry?.(f);if(bay)return {pivot:bay.pivot,axis:bay.v,fw:bay.normal};
 const embedded=C.surfaceBatteryGeometry?.(f);if(embedded)return {pivot:embedded.pivot,axis:embedded.v,fw:embedded.normal};
 if(d.asset&&f.skinAsset&&f.skinAsset!==d.asset){const k=skinTurretPose(f);if(k)return k;return null;}
 if(d.fixed)return {pivot:C.fitOrigin(f),axis:C.CRAFT_LASER_GEOMETRY?.[f.k]?fr.up:C.fitUp(f)/* 2026-11-24 an aircraft laser points forward whatever face it sits on: the face normal can be its own forward */,fw:fr.fw};
 if(d.casemate)return {pivot:C.fitOrigin(f),axis:[0,1,0],fw:C.AXES[f.a]};
 if(d.asset){const y=(f.assetYaw||0)*Math.PI/180;return {pivot:C.fitOrigin(f),axis:fr.up,fw:C.norm(C.add(C.mul(fr.fw,Math.cos(y)),C.mul(fr.rt,Math.sin(y))))};}
 return {pivot:C.fitOrigin(f),axis:fr.up,fw:fr.fw};
}
const TRIAL_BARRELS={pd:2,ltl:4,mtl:3,htl:2,stl:2,utl:2,ion:2,ionL:2};
function trialTurrets(model,put,ranges,opts=null){
 C.syncBeamFeed?.(model,opts?.beamFeed?{beamFeed:opts.beamFeed}:null);/* 2026-12-27 what its reactors and cells give a fed beam: the statistics' figures (without the parts out of use), or from the parts as they stand */
 const list=surfaceRenderFits(model).filter(trialTurretFit),turning=new Set(list.filter(f=>!noModelFit(f)&&!embeddedSurfaceFit(f)&&!C.FITS[f.k].casemate&&!C.FITS[f.k].fixed).map(f=>f.id)),out=[];
 FIT_SKIP_BODY=turning;try{put('fits',meshFits(model,null,ranges));}finally{FIT_SKIP_BODY=null;}
 put('refFits',meshReferenceFits(model,ranges,surfaceRenderFits(model).filter(f=>!turning.has(f.id))));
 const all=new Set(surfaceRenderFits(model).map(f=>f.id)),poses=new Map(),bulk=new Map(list.some(noModelFit)?(C.bulkTrenchGroups?.(model)||[]).map(row=>[row.id,row]):[]);
 for(const f of list){if(noModelFit(f))continue;const p=turretPose(f);if(p)poses.set(f.id,p);}
 for(const f of list)if(!noModelFit(f)&&!poses.has(f.id))poses.set(f.id,mirroredTurretPose(f,list,poses)||(()=>{const fr=C.fitFrameOf(f);return {pivot:C.fitOrigin(f),axis:fr.up,fw:fr.fw};})());
 for(const f of list){
  if(noModelFit(f)){
   const row=bulk.get(f.id),muzzles=(row?.muzzles||[]).slice(0,8).map(p=>Array.isArray(p)?p:p.p||p.point).filter(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)).map(p=>p.slice());if(row?.valid===false||!muzzles.length)continue;
   const d=C.fitSpec(f),spec=C.FITS[f.k],fr=C.fitFrameOf(f),volleyTT=Math.max(0,d.tt||0)+Math.max(0,d.ion||0);
   // The group aims from its wall, as fleet combat measures it (Core trenchProfileMount): forward is the
   // wall normal and the axis is the port's vertical, so the trench arc (±85° along the wall, ±20° across
   // it) is applied to the same directions. The fit frame's forward is the ship's bow, not the gun line.
   // The guns of a district stand free on the skin: they turn about the normal of the place they fire from.
   const free=f.trenchOpen&&muzzles.length?C.norm((row?.muzzles||[])[0]?.normal||f.n):null,ahead=free&&C.norm(C.cross(Math.abs(free[1])<.9?[0,1,0]:[1,0,0],free));
   const wall=C.norm(f.n||fr.up),along=row.u||f.frameForward||C.norm(C.cross([0,1,0],wall)),across=row.v||C.norm(C.cross(wall,along));
   // One logical firing descriptor represents the group. Bounded muzzle
   // effects do not expand its counted barrels into thousands of models.
   out.push({id:f.id,k:f.k,name:spec.short||spec.name,trenchAggregate:true,noModel:true,aggregateCount:row.count??f.aggregateCount,aggregateBarrels:d.barrels||1,volleyTT,mesh:null,broadsideBattery:true,muzzles,rowSpan:row.rowSpan,pivot:muzzles[0].slice(),axis:across,fw:wall,origin:muzzles[0].slice(),mount:fr.up,r:d.r,hm:0,embedded:true,fixed:true,casemate:true,barrels:muzzles.length,cycle:d.cycle||2.5,tt:volleyTT,yieldTT:((d.tt||0)+(d.ion||0))/Math.max(1,d.barrels||1),ion:!!d.ion&&!d.tt,rate:C.turretRate(f),power:d.power||0,...(d.genPowerK?{genPowerK:d.genPowerK}:{})/* 2026-12-27 */,cap:C.needsCapacitor(f),...(free?{axis:free,fw:ahead,mount:free,trenchOpen:true}:{})});continue;
  }
  const d=C.fitSpec(f),spec=C.FITS[f.k],pose=poses.get(f.id),axis=C.norm(pose.axis),fw=C.norm(C.sub(pose.fw,C.mul(axis,C.dot(pose.fw,axis)))),rot=turning.has(f.id);
  let mesh=null,bodyMesh=null,baseMesh=null,authored=null,farMeshes=null;const g=C.authoredTurretGeometry?.(f);if(rot){if(sharedProceduralTurret(f)||spec.asset&&(!plainFitAsset(f)||g)){const plain=plainFitAsset(f)&&!familyReferenceAsset(f),geo=plain?new Geo(16):meshReferenceFits(model,null,[f]),tex=plain?'fits':'reference',emi=plain?.6:null;if(plain){appendPlainFit(geo,f);tintFitRange(geo,0,f);}mesh=(plain?'tur_':'refTur_')+f.id;const split=Number.isInteger(geo.drawElevationIndexStart)?geo.drawElevationIndexStart:g?.indexStart;
   // 2026-12-17 R24 turrets: a fixed base (before traverseIndexStart) is a third mesh that never turns; a turret with no turning housing (a ball on its base) has no body mesh.
   const baseSplit=Number.isInteger(geo.drawTraverseIndexStart)?geo.drawTraverseIndexStart:g?.baseIndexStart,b0=Number.isInteger(split)&&Number.isInteger(baseSplit)&&baseSplit>0&&baseSplit<=split&&baseSplit%3===0?baseSplit:0;
   if(Number.isInteger(split)&&split>=0&&split<geo.ni&&split%3===0){authored=g;if(b0){baseMesh=(plain?'turBase_':'refTurBase_')+f.id;put(baseMesh,geoIndices(geo,geo.idx.subarray(0,b0)),tex,emi);}if(split>b0){bodyMesh=(plain?'turBody_':'refTurBody_')+f.id;put(bodyMesh,geoIndices(geo,geo.idx.subarray(b0,split)),tex,emi);}put(mesh,geoIndices(geo,geo.idx.subarray(split,geo.ni)),tex,emi);}else put(mesh,geo,tex,emi);
   // 2026-12-17 (user「距離で切り替え」「砲のサイズにより距離を変えないと不自然なことになる」): the same three parts from the model's
   // distant-view mesh; the fleet view draws them once the mesh's own departure (lod.errorM) is under half a pixel on screen.
   if(plain&&authored){const fg=new Geo(16);if(appendPlainFitFar(fg,f)){tintFitRange(fg,0,f);const fs=fg.drawElevationIndexStart,ft=fg.drawTraverseIndexStart,fb=Number.isInteger(ft)&&ft>0&&ft<=fs&&ft%3===0?ft:0;
    if(Number.isInteger(fs)&&fs>=0&&fs<fg.ni&&fs%3===0&&(!!b0)===(!!fb)&&(split>b0)===(fs>fb)){const fm={mesh:'turFar_'+f.id,errorM:meshAsset(f.skinAsset||spec.asset).lod.errorM};
     if(fb){fm.baseMesh='turFarBase_'+f.id;put(fm.baseMesh,geoIndices(fg,fg.idx.subarray(0,fb)),tex,emi);}if(fs>fb){fm.bodyMesh='turFarBody_'+f.id;put(fm.bodyMesh,geoIndices(fg,fg.idx.subarray(fb,fs)),tex,emi);}put(fm.mesh,geoIndices(fg,fg.idx.subarray(fs,fg.ni)),tex,emi);farMeshes=fm;}}}
  }else{mesh='tur_'+f.id;FIT_SKIP_PED=all;try{put(mesh,meshFits(model,x=>x===f),'fits',.6);}finally{FIT_SKIP_PED=null;}}}
  const embedded=C.surfaceBatteryGeometry?.(f),bay=C.broadsideBatteryGeometry?.(f);out.push({id:f.id,k:f.k,name:spec.short||spec.name,mesh,...(authored?{authored,bodyMesh,bodyPivot:authored.yawPivot,...(baseMesh?{baseMesh,basePivot:authored.yawPivot}:{}),...(farMeshes?{lod:farMeshes}/* not 'far': app.js keeps its own t.far (out of reach) on the trial's turret copies */:{})}:{}),...(bay?{broadsideBattery:true,muzzles:bay.muzzles.map(p=>p.slice())}:{}),pivot:authored?.elevationPivot||pose.pivot,axis:authored?.axis||axis,fw:authored?.fw||fw,origin:authored?.elevationPivot||C.turretOrigin(f),mount:C.fitUp(f),r:d.r,hm:embedded?embedded.height:d.hm,embedded:!!embedded,fixed:!!spec.fixed,portWidth:bay?.width??embedded?.width,portHeight:bay?.height??embedded?.height,port:bay?{width:bay.width,height:bay.height,depth:bay.depth}:embedded?{width:embedded.width,height:embedded.height,depth:embedded.depth}:undefined,casemate:bay?true:embedded?false:!!(spec.casemate||spec.fixed),barrels:d.barrels||(spec.fixed?1:TRIAL_BARRELS[f.k]||2),cycle:d.cycle||2.5,tt:d.tt||0,yieldTT:((d.tt||0)+(d.ion||0))/Math.max(1,d.barrels||1)/* 2026-12-25 one bolt */,ion:!!d.ion&&!d.tt,rate:C.turretRate(f),power:d.power||0,...(d.genPowerK?{genPowerK:d.genPowerK}:{})/* 2026-12-27 */,cap:C.needsCapacitor(f),rule:d.gunRule||null/* 2026-11-24 the placed gun's own rule (a craft laser's bore, barrel and rate) */,...(d.gunRule?.beam?C.beamDish(model,f.id):{})/* 2026-12-27 the plate round its mouth, for the look of its beam */,...(f.fire?{fire:{...f.fire}}:{})/* 2026-12-24 which trigger fires it, in turn or together, and its bolts' color */});
 }
 return out;
}
// v21.3 Where the trial's cockpit and bridge views sit (model coordinates):
// a craft's foremost cockpit seat and a ship's bridge — the highest bridge
// drum, just clear of its face. A ship without one looks out from the top of
// its fore half; a craft without a cockpit (a droid) from its nose.
// The highest point of the named meshes straight above or below each (xs[k], z), in one pass.
function meshTopsAt(meshes,names,xs,z){
 const top=xs.map(()=>-Infinity);
 for(const n of names){const g=meshes[n]?.geo;if(!g?.ni)continue;const P=g.pos,I=g.idx;
  for(let i=0;i+2<g.ni;i+=3){const a=I[i]*3,b=I[i+1]*3,c=I[i+2]*3,ax=P[a],az=P[a+2],bx=P[b],bz=P[b+2],cx=P[c],cz=P[c+2];
   if(z<az&&z<bz&&z<cz||z>az&&z>bz&&z>cz)continue;const x0=Math.min(ax,bx,cx),x1=Math.max(ax,bx,cx);
   const d=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);if(Math.abs(d)<1e-12)continue;
   for(let k=0;k<xs.length;k++){const x=xs[k];if(x<x0||x>x1)continue;
    const u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/d,v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/d,w=1-u-v;if(u<-1e-6||v<-1e-6||w<-1e-6)continue;
    const y=u*P[a+1]+v*P[b+1]+w*P[c+1];if(y>top[k])top[k]=y;}}}
 return top;
}
// carried: the link (Core.Motion) a part or fitting goes with; an eye in a head that turns moves with it (link).
function trialEyes(ship,b,meshes,carried){
 const goes=id=>carried?.has(id)?{link:carried.get(id)}:{};
 // A seat that nobody named goes with the structure it is in (the smallest one round it): taps on the outside of a head choose its shell alone.
 const rides=p=>{if(!carried?.size||carried.has(p.id))return goes(p.id);let on=null,least=Infinity;for(const q of ship.parts){if(!C.isShapePart(q)||q.surfaceUnplaced)continue;const b=C.partAABB(q);if(![0,1,2].every(i=>p.c[i]>=b[i]&&p.c[i]<=b[i+3]))continue;const v=(b[3]-b[0])*(b[4]-b[1])*(b[5]-b[2]);if(v<least){least=v;on=q;}}return on?goes(on.id):{};};
 const L=Math.max(.01,b[3]-b[0]),seat=ship.parts.filter(p=>p.k==='cockpit').sort((p,q)=>q.c[0]-p.c[0])[0],HULL=['hull','refHull'],SHELL=[...HULL,'struct','refStruct','plate'],z=(b[2]+b[5])/2,craft=C.isCraft(ship),near=C.clamp(L*.004,.1,6);
 let cockpit=null,bridge=null,top=null;
 // A canopy standing proud of the hull puts the eye on top of it (clear of the hull and the canopy's own
 // frame); a cockpit sunk in the hull (a TIE's ball) looks out through it, the hull's inside being unseen.
 if(seat){const r=C.clamp((seat.d||1.6)/2,.2,4),[sx,sy,sz]=seat.c,hull=meshTopsAt(meshes,HULL,[sx],sz)[0];let y=sy+r*.3;
  if(sy+r>hull)y=Math.max(y,Math.min(Math.max(hull,meshTopsAt(meshes,SHELL,[sx],sz)[0]),sy+r*2.5)+Math.max(.05,r*.1));
  cockpit={pos:[sx+r*.15,y,sz],near:C.clamp(r*.4,.1,1),kind:'cockpit',...rides(seat)};}
 // 2026-12-24 #209 (user「統合艦橋も廃止。」): the bridge is a structure filled with 指揮区画 (a post of its own had only the retired bridge body). The eye stands just
 // ahead of the highest one, at a height where a look aft from beyond the bow meets that structure, or the plating on its face, first.
 if(!craft)try{const far=b[3]+L,rooms=ship.parts.filter(p=>!p.surfaceUnplaced&&C.isStructuralPart(p)&&C.structureZoneFill(p)==='command').map(p=>[...C.partAABB(p),p.id]).sort((p,q)=>q[4]-p[4]||q[3]-p[3]);
  for(const q of rooms){const l=q[3]-q[0],h=q[4]-q[1],cz=(q[2]+q[5])/2;for(const k of [.6,.75,.45,.9,.3]){const y=q[1]+h*k,hit=C.rayEnv(ship,[far,y,cz],[-1,0,0]);
   if(hit&&Math.abs(hit.p[0]-q[3])<=l){bridge={pos:[hit.p[0]+1+Math.min(h,30)*.05,y,cz],near:C.clamp(h*.02,.5,6),kind:'bridge',...goes(q[6])};break;}}if(bridge)break;}}catch(e){}
 // No bridge: the eye stands on the highest structure of the fore half, above
 // everything ahead of it on the centreline (fittings and turrets included).
 if(!craft&&!bridge&&!cockpit){const xs=Array.from({length:16},(_,i)=>b[0]+(b[3]-b[0])*(.5+i*.031)),deck=meshTopsAt(meshes,SHELL,xs,z),all=meshTopsAt(meshes,[...SHELL,...Object.keys(meshes).filter(n=>/^(fits|refFits|tur_|refTur_)/.test(n))],xs,z);
  const m=Math.max(...deck);let k=0;for(let i=0;i<xs.length;i++)if(deck[i]>=m-L*.002)k=i;
  const y=Math.max(...all.slice(k)),Y=Number.isFinite(y)?y:b[4];top={pos:[xs[k],Y+Math.max(.3,L*.01),z],near,kind:'top'};}
 const nose={pos:[b[3]+Math.max(.2,L*.03),(b[1]+b[4])/2,z],near,kind:'nose'};
 return {cockpit:cockpit||(craft?nose:bridge||top),bridge:bridge||cockpit||top||nose,craft};
}
function trialTargetMesh(R){
 const g=new Geo(2048),I=[1,0,0,0,1,0,0,0,1],O=[0,0,0],org=hex('#e0782e'),wht=hex('#e6e9ec'),drk=hex('#30353b');
 cyl(g,I,O,0,0,0,R*.45,R*.45,R*.9,1,wht,24);cyl(g,I,O,0,R*.62,0,R*.45,R*.12,R*.34,1,org,24);cyl(g,I,O,0,-R*.62,0,R*.12,R*.45,R*.34,1,org,24);
 cyl(g,I,O,0,0,0,R,R,R*.07,1,org,40);cyl(g,I,O,0,0,0,R*.9,R*.9,R*.09,1,drk,40);
 for(const a of [0,1])box(g,I,O,0,0,0,a?R*.1:R*1.9,R*.05,a?R*1.9:R*.1,drk);
 return g;
}
Renderer.prototype.loadFleet=function(key,data){
 this.fleetCache=this.fleetCache||new Map();if(this.fleetCache.has(key))return this.fleetCache.get(key);
 const old=this.meshes,meshes={};this.meshes=meshes;
 try{for(const [name,m] of Object.entries(data.meshes)){if(m.tex)MESH_TEX[name]=m.tex;if(m.emi!=null)MESH_EMI[name]=m.emi;if(m.source)MESH_SOURCE[name]=m.source;if(m.geo)this.upload(name,m.geo);}
  const asset={meshes,doors:data.doors,rays:data.rays,foils:data.foils||[],links:data.links||[],rig:data.rig||null,turrets:data.turrets||[],surfaceTurrets:!!data.surfaceTurrets,center:data.center,glow:data.glow||[],bounds:data.bounds,paint:data.paint,bands:!!data.bands,lights:data.lights,engine:data.engine||null,reference:data.reference,length:data.length,...(data.districts?{districts:data.districts}:{})};if(meshes.decals)asset.decalTex=this.makeDecalTexture(data.decalImages);this.fleetCache.set(key,asset);return asset;}
 catch(e){for(const m of Object.values(meshes))for(const k of ['pos','nor','uv','col','idx'])this.gl.deleteBuffer(m[k]);throw e;}finally{this.meshes=old;}
};
Renderer.prototype.pruneFleet=function(keys){if(!this.fleetCache)return;for(const [k,a] of this.fleetCache)if(!keys.has(k)){for(const m of Object.values(a.meshes))for(const n of ['pos','nor','uv','col','idx'])this.gl.deleteBuffer(m[n]);if(a.decalTex){this.gl.deleteTexture(a.decalTex.a);this.ownedTextures.delete(a.decalTex.a);}this.fleetCache.delete(k);}};
// Runtime drive effects represent delivered propulsion output, never an idle
// brightness or an assumed command when the caller has no live result.
function fleetEngineOutput(u){return !u.wreck&&Number.isFinite(u.glow)?C.clamp(u.glow,0,1):0;}
function fleetHatchOpening(u,item,mode){const id=item.hatchId??/^(?:refSlideDoor|slideDoor|slideRay)_([^_]+)/.exec(item.name||'')?.[1],fallback=u.hatchOpenById&&!u.hatchLegacy?0:u.hatchOpen??0;return mode==='review'?0:C.clamp(u.hatchOpenById?.[id]??fallback,0,item.flap?C.FLAP_OPEN_MOST||1:1);}
// User request 2026-11-17「普通にもっと遠くからでも確認できるようにして／大型艦であるほど遠くから見えるように、デススターサイズは
// ほぼ惑星と同レベルで」: a speck lasts down to minPx of projected length (0.15 before, 7.5 times nearer), and a ship of
// alwaysL or more (a battle station) never fades out, like a planet; its speck keeps at least floorAlpha.
const FLEET_SPECK=Object.freeze({px:2.5,minPx:.02,modelPx:2.2,maxPx:6,farMargin:1.2,alwaysL:10000,floorAlpha:.55,color:[214,222,232],wreck:[150,140,130]});
// The far plane of a fleet view reaches every ship large enough on screen to be drawn as its model (2026-11-17, user report
// 「デススターが遠距離でただの四角になってる」: the trial's far plane is 90 km, and a 160 km station 195 km off was drawn as a
// speck of its projected size, a square hundreds of pixels wide). Depth resolution depends on the near plane, not on this.
function fleetFarPlane(r,fleet){
 const c=r.cam||{},base=c.far||(c.r||1)*8+6000;if(!fleet?.length||c.ortho||typeof r.eye!=='function')return base;
 const eye=r.eye(),t=c.target||[0,0,0],d=[t[0]-eye[0],t[1]-eye[1],t[2]-eye[2]],l=Math.hypot(...d)||1,focal=(r.canvas?.height||700)/(2*Math.tan((c.fov||.72)/2));let far=base;
 for(const u of fleet){if(!u||u.dead||u.hidden)continue;const a=r.fleetCache?.get(u.key);if(!a)continue;
  const L=(a.length||300)*(u.stretch||1),rx=u.pos[0]-eye[0],ry=u.pos[1]-eye[1],rz=u.pos[2]-eye[2],dist=Math.hypot(rx,ry,rz);
  const need=(dist+L)*FLEET_SPECK.farMargin;if(Number.isFinite(need)&&(rx*d[0]+ry*d[1]+rz*d[2])/l>-L&&L/Math.max(1,dist)*focal>=FLEET_SPECK.modelPx)far=Math.max(far,need);}
 return far;
}
// ---------- Asteroids (2026-12-27, user「小惑星も始める」; docs/asteroid-field-2026-12-27.md) ----------
// Where the rocks are is Core's (Rocks); here is how they look. Four shapes, each at five finenesses, drawn as many copies in one go; a rock gets the fineness its size on screen asks for.
// px: a rock at least so many pixels across is drawn with so many cuts of the twenty-sided ball (20 · 4^cuts triangles).
const ROCK_LOOK = Object.freeze({shapes: 4, px: Object.freeze([[340, 4], [120, 3], [34, 2], [9, 1], [0, 0]]), least: .7/* px: smaller ones are not drawn */, out: 1.35/* the most a shape stands out beyond its radius */});
const VS_ROCK = `attribute vec3 aPos;attribute vec3 aNor;attribute vec4 aI;attribute vec4 aJ;attribute vec3 aK;uniform mat4 uVP;uniform vec3 uEye;varying vec3 vP;varying vec3 vN;varying vec3 vO;varying vec4 vJ;varying vec4 vK;
vec3 spin(vec3 v,vec4 q){float c=cos(q.w),s=sin(q.w);return v*c+cross(q.xyz,v)*s+q.xyz*dot(q.xyz,v)*(1.0-c);}
void main(){vN=aNor;vO=aPos*aI.w;vJ=aJ;vK=vec4(aK,length(aPos));vP=aI.xyz+spin(vO,aJ);gl_Position=uVP*vec4(uEye+vP,1.0);}`;
const FS_ROCK = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 uSun;uniform vec3 uC1;uniform vec3 uSky;uniform vec3 uGnd;uniform float uPix;varying vec3 vP;varying vec3 vN;varying vec3 vO;varying vec4 vJ;varying vec4 vK;
vec3 spin(vec3 v,vec4 q){float c=cos(q.w),s=sin(q.w);return v*c+cross(q.xyz,v)*s+q.xyz*dot(q.xyz,v)*(1.0-c);}
float h3(vec3 p){p=fract(p*0.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
// Value noise and which way it rises (x: the value, yzw: the slope).
vec4 nd(vec3 x){vec3 i=floor(x),w=x-i,u=w*w*(3.0-2.0*w),d=6.0*w*(1.0-w);float a=h3(i),b=h3(i+vec3(1,0,0)),c=h3(i+vec3(0,1,0)),e=h3(i+vec3(1,1,0)),f=h3(i+vec3(0,0,1)),g=h3(i+vec3(1,0,1)),h=h3(i+vec3(0,1,1)),k=h3(i+vec3(1,1,1));
 float k1=b-a,k2=c-a,k3=f-a,k4=a-b-c+e,k5=a-c-f+h,k6=a-b-f+g,k7=-a+b+c-e+f-g-h+k;return vec4(a+k1*u.x+k2*u.y+k3*u.z+k4*u.x*u.y+k5*u.y*u.z+k6*u.z*u.x+k7*u.x*u.y*u.z,d*vec3(k1+k4*u.y+k6*u.z+k7*u.y*u.z,k2+k5*u.z+k4*u.x+k7*u.z*u.x,k3+k6*u.x+k5*u.y+k7*u.x*u.y));}
void main(){
 float foot=uPix*length(vP),v=0.0,amp=1.0,c=190.0;vec3 n=normalize(vN),g=vec3(0.0),q=vO+vK.x*917.0;
 // roughness from boulders down to gravel (sizes in metres), each only while it is wider than the picture's points
 for(int i=0;i<4;i++){float on=1.0-smoothstep(c*0.12,c*0.4,foot);if(on>0.0){vec4 r=nd(q/c);v+=(r.x-0.5)*amp*on;g+=r.yzw*amp*on;}c*=0.29;q=q.yzx+13.7;amp*=0.72;}
 vec3 M=spin(n,vJ);g-=n*dot(g,n);vec3 N=spin(normalize(n-g*0.42),vJ);float low=smoothstep(0.66,1.10,vK.w)/* the hollows are darker */,sun=min(max(0.0,dot(N,uSun)),max(0.0,dot(M,uSun)+0.10)*4.0);
 vec3 col=mix(mix(vec3(0.20,0.187,0.172),vec3(0.265,0.225,0.185),vK.y),vec3(0.165,0.17,0.18),step(0.72,vK.y))*(0.82+0.5*fract(vK.x*7.3))*(1.0+0.55*v)*(0.70+0.44*low);
 vec3 lit=uC1*sun+mix(uGnd,uSky,0.5+0.5*N.y)*(0.5+0.5*low)*1.6;
 gl_FragColor=vec4(1.0-exp(-(col*lit*1.25+vec3(4.2,1.35,0.32)*vK.z*(0.45+0.9*max(0.0,v+0.35)))),1.0);}`;
// One shape: a ball pushed in and out by broad swells, flat broken faces and craters. The same surface at every fineness, its slope taken from the surface itself, so that a coarser copy is lit as the fine one.
const rockMeshes = new Map();
function rockRadius(shape) {
 let a = 0x9E3779B9 * (shape + 3) >>> 0; const rand = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, dir = () => { const z = rand() * 2 - 1, f = rand() * 6.2832, r = Math.sqrt(1 - z * z); return [r * Math.cos(f), z, r * Math.sin(f)]; }, dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
 const waves = Array.from({length: 26}, (_, i) => ({d: dir(), f: 1.6 + i * .42, p: rand() * 6.28, a: .085 / (1 + i * .22)})), cuts = Array.from({length: 13}, () => ({d: dir(), h: .74 + rand() * .22})), pits = Array.from({length: 15}, (_, i) => ({d: dir(), w: i < 3 ? .42 + rand() * .22 : .09 + rand() * .2})), long = [1.14 + rand() * .12, .82 + rand() * .12, .9 + rand() * .12];
 return n => { let r = 1 / Math.hypot(n[0] / long[0], n[1] / long[1], n[2] / long[2]); for (const w of waves) r += w.a * Math.sin(dot(n, w.d) * w.f * 2.1 + w.p);
  for (const c of cuts) { const k = dot(n, c.d); if (k > .3) { const h = c.h / k, d = r - h; if (d > -.05) r = h - .012 + Math.max(0, .05 - Math.abs(d)) * .1 + Math.max(0, d) * .16; } }
  for (const p of pits) { const e = Math.acos(Math.max(-1, Math.min(1, dot(n, p.d)))) / p.w; if (e < 1.5) r += p.w * (e < 1 ? .34 * (e * e - 1) + .05 : .05 * (1.5 - e) * 2); }
  return Math.max(.5, Math.min(ROCK_LOOK.out, r)); };
}
function rockMesh(shape, cuts) {
 const key = shape + ':' + cuts, have = rockMeshes.get(key); if (have) return have; let B = rockMeshes.get(shape); if (!B) { const t = (1 + Math.sqrt(5)) / 2; rockMeshes.set(shape, B = {R: rockRadius(shape), at: [], V: [], F: [[[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]]}); for (const p of [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]) rockPoint(B, p); }
 // each fineness halves the edges of the one before and keeps its points; the slope at a point is the mean of the faces about it, one fineness finer for the coarse ones
 const cut = k => { if (B.F[k]) return; cut(k - 1); const mid = new Map(), m = (a, b) => { const q = a < b ? a * 65536 + b : b * 65536 + a; let i = mid.get(q); if (i == null) mid.set(q, i = rockPoint(B, [0, 1, 2].map(j => B.V[a][j] + B.V[b][j]))); return i; }, G = []; for (const [a, b, c] of B.F[k - 1]) { const x = m(a, b), y = m(b, c), z = m(c, a); G.push([a, x, z], [b, y, x], [c, z, y], [x, y, z]); } B.F[k] = G; };
 const fine = Math.max(2, cuts); cut(fine); const F = B.F[cuts], n = 10 * Math.pow(4, cuts) + 2, D = new Float32Array(n * 6), N = new Float64Array(B.V.length * 3); for (const [a, b, c] of B.F[fine]) { const p = B.at[a], q = B.at[b], r = B.at[c], u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const i of [a, b, c]) for (let j = 0; j < 3; j++) N[i * 3 + j] += w[j]; }
 for (let i = 0; i < n; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let j = 0; j < 3; j++) { D[i * 6 + j] = B.at[i][j]; D[i * 6 + 3 + j] = N[i * 3 + j] / l; } }
 const out = {D, I: new Uint16Array(F.flat())}; rockMeshes.set(key, out); return out;
}
function rockPoint(B, p) { const l = Math.hypot(...p), n = p.map(v => v / l), r = B.R(n); B.V.push(n); B.at.push(n.map(v => v * r)); return B.V.length - 1; }
// R: {list: [{pos, r, shape, axis, spin, phase, tone, heat?}] in the battle's frame, O, E: where that frame lies about the picture's middle, t: its clock}. Those beyond the picture's far plane go first, with a depth
// of their own, as the great ring of the yards does.
Renderer.prototype.drawRocks = function (m, R) {
 this.rocksDrawn = null; const gl = this.gl; if (!R?.list?.length) return; if (this.inst === undefined) this.inst = gl.getExtension?.('ANGLE_instanced_arrays') || null; const X = this.inst; if (!X) return; if (this.prock === undefined) { try { this.prock = compile(gl, VS_ROCK, FS_ROCK); } catch (e) { console.error(e); this.prock = null; } } const p = this.prock; if (!p) return;
 const Q = this.rockSet || (this.rockSet = {mesh: new Map(), buf: gl.createBuffer(), F: new Float32Array(0)}), eye = m.eye, O = R.O, E = R.E, V = m.VP, focal = this.canvas.height / (2 * Math.tan(this.cam.fov / 2)), far = Math.max(this.cam.far || this.cam.r * 8 + 6000, this._fleetFar || 0) * .92;
 const planes = [[1, 0], [-1, 0], [1, 1], [-1, 1]].map(([s, k]) => { const q = [0, 1, 2, 3].map(c => V[3 + 4 * c] + s * V[k + 4 * c]), l = Math.hypot(q[0], q[1], q[2]) || 1; return q.map(x => x / l); }), sets = new Map(), T = this.cam.target, tx = T[0] - eye[0], ty = T[1] - eye[1], tz = T[2] - eye[2], TL = tx * tx + ty * ty + tz * tz; let n = 0, near = Infinity, most = 0, built = false;
 for (const k of R.list) { const a = k.pos, x = O[0] + E[0] * a[0] + E[3] * a[1] + E[6] * a[2] - eye[0], y = O[1] + E[1] * a[0] + E[4] * a[1] + E[7] * a[2] - eye[1], z = O[2] + E[2] * a[0] + E[5] * a[1] + E[8] * a[2] - eye[2], d = Math.hypot(x, y, z), r = k.r * ROCK_LOOK.out, px = 2 * k.r / Math.max(k.r * .3, d - k.r) * focal; if (px < ROCK_LOOK.least || d < k.r * 1.3/* the eye is in it */) continue;
  if (d * d < TL) { const u = (x * tx + y * ty + z * tz) / TL; if (u > 0 && u < 1 && d * d - u * u * TL < k.r * k.r) continue; }/* between the eye and what it looks at: left out, so that a ship followed is never lost behind a rock */
  const wx = x + eye[0], wy = y + eye[1], wz = z + eye[2]; if (planes.some(q => q[0] * wx + q[1] * wy + q[2] * wz + q[3] < -r)) continue; const back = d + r > far; if (back) { near = Math.min(near, d - r); most = Math.max(most, d + r); }
  const cuts = ROCK_LOOK.px.find(q => px >= q[0])[1], key = (back ? 100 : 0) + (k.shape % ROCK_LOOK.shapes) * 10 + cuts; let l = sets.get(key); if (!l) sets.set(key, l = []); l.push(k, x, y, z); n++; }
 if (!n) return; if (Q.F.length < n * 11) Q.F = new Float32Array(Math.ceil(n * 1.4) * 11); const F = Q.F, runs = []; let at = 0, tris = 0;
 for (const [key, l] of [...sets].sort((a, b) => b[0] - a[0])) { runs.push([key, at, l.length / 4]); for (let i = 0; i < l.length; i += 4, at++) { const k = l[i], a = k.axis; F.set([l[i + 1], l[i + 2], l[i + 3], k.r, E[0] * a[0] + E[3] * a[1] + E[6] * a[2], E[1] * a[0] + E[4] * a[1] + E[7] * a[2], E[2] * a[0] + E[5] * a[1] + E[8] * a[2], (k.phase + k.spin * R.t) % 6.2831853, k.phase * .159, k.tone, k.heat || 0], at * 11); } }
 gl.bindBuffer(gl.ARRAY_BUFFER, Q.buf); gl.bufferData(gl.ARRAY_BUFFER, F.subarray(0, n * 11), gl.DYNAMIC_DRAW);
 const L = this.look || LOOKS.space, a = p.a, all = ['aPos', 'aNor', 'aI', 'aJ', 'aK'], many = [['aI', 4, 0], ['aJ', 4, 16], ['aK', 3, 32]]; gl.useProgram(p.p); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); for (const k of all) gl.enableVertexAttribArray(a[k]); for (const [k] of many) X.vertexAttribDivisorANGLE(a[k], 1);
 gl.uniform3fv(p.u.uEye, eye); gl.uniform3fv(p.u.uSun, L.L1); gl.uniform3fv(p.u.uC1, L.C1); gl.uniform3fv(p.u.uSky, L.sky); gl.uniform3fv(p.u.uGnd, L.gnd); gl.uniform1f(p.u.uPix, 1 / focal);
 let deep = runs.length && runs[0][0] >= 100; if (deep) gl.uniformMatrix4fv(p.u.uVP, false, M4.mul(M4.persp(this.cam.fov, this.canvas.width / Math.max(1, this.canvas.height), Math.max(20, near * .9), most * 1.02), m.V)); else gl.uniformMatrix4fv(p.u.uVP, false, V);
 for (const [key, first, count] of runs) { if (deep && key < 100) { deep = false; gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniformMatrix4fv(p.u.uVP, false, V); } let id = key % 100; if (!Q.mesh.has(id) && id % 10 > 1) { let k = id - 1; while (k % 10 && !Q.mesh.has(k)) k--; if (!Q.mesh.has(k)) id += 1 - id % 10; else if (built) id = k; }/* one new fine mesh a picture; till it is there a coarser one of the same shape stands in, the first of which is quick to make */ let M = Q.mesh.get(id); if (!M) { built = built || id % 10 > 1; const g = rockMesh(Math.floor(id / 10), id % 10); M = {v: gl.createBuffer(), i: gl.createBuffer(), n: g.I.length}; gl.bindBuffer(gl.ARRAY_BUFFER, M.v); gl.bufferData(gl.ARRAY_BUFFER, g.D, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, M.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.I, gl.STATIC_DRAW); Q.mesh.set(id, M); }
  gl.bindBuffer(gl.ARRAY_BUFFER, M.v); gl.vertexAttribPointer(a.aPos, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(a.aNor, 3, gl.FLOAT, false, 24, 12); gl.bindBuffer(gl.ARRAY_BUFFER, Q.buf); for (const [k, w, o] of many) gl.vertexAttribPointer(a[k], w, gl.FLOAT, false, 44, first * 44 + o); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, M.i); X.drawElementsInstancedANGLE(gl.TRIANGLES, M.n, gl.UNSIGNED_SHORT, 0, count); tris += M.n / 3 * count; }
 if (deep) gl.clear(gl.DEPTH_BUFFER_BIT);
 for (const [k] of many) X.vertexAttribDivisorANGLE(a[k], 0); for (const k of all) gl.disableVertexAttribArray(a[k]); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null); this.rocksDrawn = {rocks: n, tris, calls: runs.length};
};
Renderer.prototype.dropRocks = function () { const Q = this.rockSet, gl = this.gl; if (!Q) return; for (const M of Q.mesh.values()) { gl.deleteBuffer(M.v); gl.deleteBuffer(M.i); } gl.deleteBuffer(Q.buf); this.rockSet = null; };
// ---------- The districts of a great hull (Core districtMap) ----------
// 2026-12-27 (user「要塞は惑星と同じ仕組みを使えないか …場所場所にある数をバイオームとして生成させる。細部のトレンチなども同様に」): as in the planet's city, what stands at a place follows from the place's numbers (cityRand) and is made only
// where the eye is near. The skin is cut into ever smaller squares: over the whole hull great slabs (level 0), then, nearer and nearer, pieces of 4 × 4 cells a quarter as large each time; the coarser ones stay under the finer.
// The shapes are our own ★: rows of banks along a channel (trench), blocks and towers (tower), low works between the guns (battery), sunken yards with lamps (dock), broad plates (plate).
// The guns are those of the counts, each where Core says it stands (districtPlace); near by they are the gun's own model. D: Core.districtDraw.
const DISTRICT = Object.freeze({cell: 450/* m: cells no longer divided */, reach: 3.7/* pieces: how far off a level is made */, ms: 6, keep: 420, near: 26/* guns drawn as their own model */, nearM: 1700, dots: 24000/* as many guns are seen as blocks from anywhere */});
const districtLevels = D => { const l = [D.size / D.cuts]; do l.push(l[l.length - 1] / 4); while (l[l.length - 1] > DISTRICT.cell); return l; };// the side of a cell by the level
// The skin over a place of a side: its height along the side's axis, or null.
function districtSkin(D, S, x, y) {
  const k = D.size / D.skin, a = (x - S.u0) / k - .5, b = (y - S.v0) / k - .5, i = Math.floor(a), j = Math.floor(b), at = (p, q) => S.H[Math.max(0, Math.min(S.h - 1, q)) * S.w + Math.max(0, Math.min(S.w - 1, p))], h = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)], hi = Math.max(...h), lo = Math.min(...h);
  if (hi < -1e29) return null; const s = a - i, t = b - j; if (hi - lo > k * 2.2) { const q = at(Math.round(a), Math.round(b)); return q < -1e29 ? null : q; }// a step of the hull: the nearer side of it
  return (h[0] * (1 - s) + h[1] * s) * (1 - t) + (h[2] * (1 - s) + h[3] * s) * t;
}
const districtAt = (S, x, y, h) => { const p = [0, 0, 0]; p[S.axis] = S.sign * h; p[S.u] = x; p[S.v] = y; return p; };
// The frame of the skin at a place: {p, n, a, b} (a, b along it), null where the ground belongs to another side.
function districtFrame(D, S, x, y, reach, steep = 1.04) {
  const h = districtSkin(D, S, x, y); if (h == null) return null; const e = Math.max(reach, D.size / D.skin * .5), g = (dx, dy) => { const p = districtSkin(D, S, x + dx, y + dy), q = districtSkin(D, S, x - dx, y - dy); return p == null && q == null ? 0 : p == null ? (h - q) / e : q == null ? (p - h) / e : (p - q) / (2 * e); }, gx = g(e, 0), gy = g(0, e); if (Math.abs(gx) > steep || Math.abs(gy) > steep) return null;
  const n = [0, 0, 0], a = [0, 0, 0]; n[S.axis] = S.sign; n[S.u] = -gx; n[S.v] = -gy; const l = Math.hypot(1, gx, gy); for (let i = 0; i < 3; i++) n[i] /= l; a[S.u] = 1; a[S.axis] = S.sign * gx; const m = Math.hypot(1, gx); a[S.u] /= m; a[S.axis] /= m;
  const b = [a[1] * n[2] - a[2] * n[1], a[2] * n[0] - a[0] * n[2], a[0] * n[1] - a[1] * n[0]]; return {p: districtAt(S, x, y, h), n, a, b, way: b[S.v] < 0 ? -1 : 1};
}
// A body on the skin: a box, its top narrower by `in` of its half sizes; F its frame, (x, y) from the frame's middle, w × d, from `sunk` under the skin to h over it.
function districtBox(g, F, x, y, w, d, h, sunk, col, a = 251, taper = 0) {
  const P = (i, j, z, k) => [0, 1, 2].map(c => F.p[c] + F.a[c] * (x + i * w / 2 * k) + F.b[c] * (y + j * d / 2 * k) + F.n[c] * z), k = 1 - taper, lo = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(q => P(q[0], q[1], -sunk, 1)), hi = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(q => P(q[0], q[1], h, k)), uv = [[.25, .5], [.25, .5], [.25, .5], [.25, .5]];
  const face = (p, q, r, s, n) => { const e = [0, 1, 2].map(c => q[c] - p[c]), f = [0, 1, 2].map(c => r[c] - p[c]), t = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2]; quad(g, t > 0 ? [p, q, r, s] : [p, s, r, q], n, uv, col, a); }, mix = (v, s) => { const q = [0, 1, 2].map(c => v[c] * s + F.n[c] * taper * .5), l = Math.hypot(...q); return q.map(c => c / l); };
  face(hi[0], hi[1], hi[2], hi[3], F.n); face(lo[0], lo[1], hi[1], hi[0], mix(F.b, -1)); face(lo[2], lo[3], hi[3], hi[2], mix(F.b, 1)); face(lo[1], lo[2], hi[2], hi[1], mix(F.a, 1)); face(lo[3], lo[0], hi[0], hi[3], mix(F.a, -1));
}
// What stands in one cell, in shares of it: put(x, y, w, d, h, tone, {alpha, taper}). The middle is 0, 0; r: the cell's own numbers; way: how the square's trenches run.
function districtCell(kind, r, way, put) {
  // Broad plates, two or three to a cell, seams between them, a hatch or a mast now and then.
  if (kind === 'plate') { const c = .3 + .4 * r(0), e = .3 + .4 * r(1), g = .012, across = r(2) < .5, P = (x0, y0, x1, y1, i) => { const w = x1 - x0 - g, d = y1 - y0 - g, X = (x0 + x1) / 2 - .5, Y = (y0 + y1) / 2 - .5; if (r(i + 3) < .2) return; across ? put(X, Y, w, d, .006 + .012 * r(i + 8), .97 + .07 * r(i + 13)) : put(Y, X, d, w, .006 + .012 * r(i + 8), .97 + .07 * r(i + 13)); }; P(0, 0, c, e, 0); P(c, 0, 1, e, 1); P(0, e, c, 1, 2); P(c, e, 1, 1, 3); for (let i = 0; i < 4; i++) if (r(i + 20) < .45) put((r(i + 25) - .5) * .8, (r(i + 30) - .5) * .8, .03 + .08 * r(i + 35), .02 + .05 * r(i + 40), .018 + .02 * r(i + 45), .84 + .2 * r(i + 50), {taper: .2}); if (r(60) < .12) put((r(61) - .5) * .7, (r(62) - .5) * .7, .018, .018, .09 + .1 * r(63), .7, {taper: .4}); }
  // Blocks beside blocks, some high, some with a second storey.
  else if (kind === 'tower') { const n = 11 + Math.floor(r(0) * 8); for (let i = 0; i < n; i++) { const w = .06 + .26 * Math.pow(r(i * 7 + 1), 1.8), d = .06 + .26 * Math.pow(r(i * 7 + 2), 1.8), x = (r(i * 7 + 3) - .5) * (1 - w), y = (r(i * 7 + 4) - .5) * (1 - d), tall = r(i * 7 + 5) < .13, h = tall ? .13 + .2 * r(i * 7 + 6) : .02 + .075 * Math.pow(r(i * 7 + 6), 1.6), t = .98 + (r(i * 7 + 7) - .5) * .18; put(x, y, w, d, h, t, {taper: r(i + 180) < .3 ? .18 : 0}); if (h > .05) put(x + (r(i + 200) - .5) * w * .4, y + (r(i + 220) - .5) * d * .4, w * .5, d * .5, h * (1.2 + .4 * r(i + 240)), t * .95); } }
  // Low works between the guns, joined by conduits.
  else if (kind === 'battery') { for (let i = 0; i < 7; i++) { const w = .08 + .16 * r(i * 5 + 1), d = .05 + .09 * r(i * 5 + 2), q = r(i + 40) < .5; put((r(i * 5 + 3) - .5) * (1 - w), (r(i * 5 + 4) - .5) * (1 - d), q ? w : d, q ? d : w, .016 + .03 * r(i * 5 + 5), .86 + .14 * r(i + 50), {taper: .24}); } for (let i = 0; i < 3; i++) { const y = -.33 + .33 * i + (r(i + 60) - .5) * .12; r(i + 64) < .5 ? put(0, y, 1.001, .014, .01, .74) : put(y, 0, .014, 1.001, .01, .74); } }
  // Two banks with a channel between them, which runs on through the cells beside this one.
  else if (kind === 'trench') { const lay = (x, y, w, d, h, t, o) => way ? put(y, x, d, w, h, t, o) : put(x, y, w, d, h, t, o); for (let i = 0; i < 4; i++) lay(-.375 + i * .25, 0, .2505, .25, .008, .42);/* the floor, in shade */ for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const q = i + (s > 0 ? 4 : 0); lay(-.375 + i * .25, s * .185, .247, .12, .075 + .02 * r(q), .92 + .1 * r(q + 8), {taper: .06}); lay(-.375 + i * .25, s * .122, .02, .02, .09, .7); if (r(q + 16) < .75) lay(-.375 + i * .25, s * .36, .08 + .14 * r(q + 24), .06 + .14 * r(q + 32), .015 + .045 * r(q + 40), .94 + .12 * r(q + 48)); }
    for (let i = 0; i < 9; i++) lay((r(60 + i) - .5) * .92, (r(70 + i) - .5) * .18, .02 + .09 * r(80 + i), .015 + .04 * r(90 + i), .01 + .032 * r(100 + i), .62 + .2 * r(110 + i)); for (const s of [-1, 1]) if (r(120 + s) < .7) lay((r(122 + s) - .5) * .5, s * .116, .4, .004, .03, 2.2, {light: true, alpha: 249}); }
  // A yard with a rim, its floor in shade, lamps along two sides, cargo and cranes on it.
  else { const w = .6 + .3 * r(1), d = .42 + .34 * r(2), h = .045 + .03 * r(3), x = (r(4) - .5) * (1 - w), y = (r(5) - .5) * (1 - d), t = .05; put(x, y, w, d, .005, .34); for (const s of [-1, 1]) { put(x + s * (w - t) / 2, y, t, d, h, .92, {taper: .06}); put(x, y + s * (d - t) / 2, w, t, h, .92, {taper: .06}); put(x, y + s * (d * .5 - t - .006), w * .8, .005, h * .6, 2.2, {alpha: 249, light: true}); } for (let i = 0; i < 10; i++) put(x + (r(10 + i) - .5) * w * .76, y + (r(24 + i) - .5) * d * .66, .03 + .07 * r(38 + i), .02 + .04 * r(52 + i), .01 + .03 * r(66 + i), .6 + .3 * r(80 + i)); for (let i = 0; i < 5; i++) put((r(94 + i) - .5) * .9, (r(100 + i) - .5) * .9, .04 + .1 * r(106 + i), .04 + .1 * r(112 + i), .015 + .04 * r(118 + i), .95 + .1 * r(124 + i)); }
}
const DISTRICT_TONE = Object.freeze({battery: [.94, .94, .95], trench: [.93, .95, .97], tower: [.98, .98, .98], dock: [.92, .95, 1], plate: [1, 1, 1]});
// The bodies of one cell of a level, each with the height it stands at: on what of the coarser levels is under its middle. Kept with the piece's owner (D._cells).
function districtBodies(D, S, side, level, gi, gj, cells) {
  const M = D._cells || (D._cells = new Map()), key = ((level * 6 + side) * 65536 + gi) * 65536 + gj, was = M.get(key); if (was !== undefined) return was; if (M.size > 12000) M.clear(); const cell = cells[level], x = S.u0 + (gi + .5) * cell, y = S.v0 + (gj + .5) * cell, a = Math.floor((x - S.u0) / D.size), b = Math.floor((y - S.v0) / D.size), s = districtFind(D, side, a, b), part = D.size / D.cuts; let out = null;
  if (s && s.ks.includes(Math.floor((x - S.u0 - a * D.size) / part) + D.cuts * Math.floor((y - S.v0 - b * D.size) / part))) { const F = districtFrame(D, S, x, y, cell / 2); if (F) { out = {F, s, l: []}; const own = gi * 8191 + side, low = level ? 1 : .3, way = cityRand(s.i * 7 + side, s.j, D.seed + 33) < .5; districtCell(s.kind, k => cityRand(own, gj, D.seed * 7 + level * 1009 + k), way, (px, py, w, d, h, t, o = {}) => { const bx = x + px * cell, by = y + py * cell; out.l.push({x: bx, y: by, w: w * cell, d: d * cell, h: h * cell * low, t, o, on: districtLift(D, S, side, level, bx, by, cells)}); }); } }
  M.set(key, out); return out;
}
// How high the bodies of the levels before `level` stand over the skin at a place. Bodies that a gun takes the room of are not there (districtClear).
function districtLift(D, S, side, level, x, y, cells) {
  let top = 0; for (let l = 0; l < level; l++) { const q = districtBodies(D, S, side, l, Math.floor((x - S.u0) / cells[l]), Math.floor((y - S.v0) / cells[l]), cells); if (q) for (const e of q.l) if (Math.abs(x - e.x) < e.w / 2 && Math.abs(y - e.y) < e.d / 2 && districtClear(D, q.s, e)) top = Math.max(top, e.on + e.h); } return top;
}
// Whether no gun of the square stands where a body is; the shade of a trench's floor or a yard's may lie under one.
function districtClear(D, s, e) { if (e.clear !== undefined) return e.clear; if (!s.guns.length || e.t < .5) return e.clear = true; const G = districtGrid(D, s), r = G.r, i0 = Math.floor((e.x - e.w / 2 - r - G.x) / G.k), i1 = Math.floor((e.x + e.w / 2 + r - G.x) / G.k), j0 = Math.floor((e.y - e.d / 2 - r - G.y) / G.k), j1 = Math.floor((e.y + e.d / 2 + r - G.y) / G.k); for (let i = Math.max(0, i0); i <= Math.min(G.n - 1, i1); i++) for (let j = Math.max(0, j0); j <= Math.min(G.n - 1, j1); j++) for (const q of G.l[j * G.n + i] || []) if (Math.abs(q[0] - e.x) < e.w / 2 + q[2] && Math.abs(q[1] - e.y) < e.d / 2 + q[2]) return e.clear = false; return e.clear = true; }
// The guns of a square by place.
function districtGrid(D, s) { if (s._grid) return s._grid; const S = D.sides[s.side], n = 48, k = D.size / n, x = S.u0 + s.i * D.size, y = S.v0 + s.j * D.size, l = new Array(n * n); let r = 0; for (const q of districtGuns(D, s)) { r = Math.max(r, q[2]); const i = Math.max(0, Math.min(n - 1, Math.floor((q[0] - x) / k))), j = Math.max(0, Math.min(n - 1, Math.floor((q[1] - y) / k))); (l[j * n + i] ||= []).push(q); } return s._grid = {n, k, x, y, l, r}; }
// The guns of a square: [x, y, half its width, row, which of the row]; made once.
function districtGuns(D, s) {
  if (s._guns) return s._guns; const l = []; for (const row of s.guns) { const G = D.guns[row.kind], r = Math.max(G.fm, G.wm) * .55; for (let g = 0; g < row.n; g++) { const q = C.districtPlace(D, s, row, g); l.push([q.u0 + q.du, q.v0 + q.dv, r, row, g, s]); } } return s._guns = l;
}
const districtFind = (D, side, i, j) => { let M = D._of; if (!M) { M = D._of = new Map(); for (const s of D.squares) M.set(s.side * 1e6 + s.i * 1000 + s.j, s); } return M.get(side * 1e6 + i * 1000 + j); };
const districtGoneAt = (D, s, row, g, left) => { const k = s.region + ':' + row.kind, e = left?.[D.ids[k]]; return e < 1 && C.districtGone(D.seed, s.region, row.no, D.counts[k], e, row.at + g); };
// The mesh of the piece (ci, cj) of n × n cells of a level on a side; col: the hull's own colour; guns 0 none, 1 as blocks, 2 with their barrels. gunAt: of each gun, where in the indices its block is and the black mark that takes its place when it is lost (districtShow): [first, block, mark].
function districtPiece(D, side, level, ci, cj, n, cells, col, guns) {
  const S = D.sides[side], g = new Geo(512), cell = cells[level], x0 = S.u0 + ci * n * cell, y0 = S.v0 + cj * n * cell, black = [26, 25, 25];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = districtBodies(D, S, side, level, ci * n + i, cj * n + j, cells); if (!q) continue; const tone = DISTRICT_TONE[q.s.kind];
    for (const e of q.l) { if (!districtClear(D, q.s, e)) continue; const z = districtSkin(D, S, e.x, e.y); if (z == null) continue; const c = e.o.light ? [255, 214, 150] : [0, 1, 2].map(k => Math.max(8, Math.min(250, col[k] * tone[k] * e.t))); const own = !level && Math.max(e.w, e.d) > cell * .2 && (e.F ||= districtFrame(D, S, e.x, e.y, Math.max(e.w, e.d) / 2)) || q.F;/* the great plates each lie along the skin under them */ districtBox(g, {...own, p: districtAt(S, e.x, e.y, z + e.on)}, 0, 0, e.w / own.a[S.u], e.d / Math.hypot(own.b[S.v], own.b[S.axis])/* the places are counted seen from the side: on slanting skin a body is as much longer */, e.h, cell * .025, c, e.o.alpha, e.o.taper); } }
  if (guns) for (let a = Math.floor((x0 - S.u0) / D.size + 1e-6); a * D.size + S.u0 < x0 + n * cell - 1e-6; a++) for (let b = Math.floor((y0 - S.v0) / D.size + 1e-6); b * D.size + S.v0 < y0 + n * cell - 1e-6; b++) { const s = districtFind(D, side, a, b); if (!s?.guns.length) continue; for (const q of districtGuns(D, s)) { if (q[0] < x0 || q[0] >= x0 + n * cell || q[1] < y0 || q[1] >= y0 + n * cell) continue; const F = districtFrame(D, S, q[0], q[1], D.pitch, 9/* a gun is never left out */); if (!F) continue; const G = D.guns[q[3].kind], turn = cityRand(s.i * 1000 + s.j, q[4], side + 91) < .5 ? 1 : -1;
      const i0 = g.ni;
      districtBox(g, F, -turn * G.fm * .1, 0, G.fm * .55, G.wm * .86, G.hm * .8, G.hm * .4, col.map(v => v * .8), 249, .16);
      if (guns > 1) { const m = Math.min(4, Math.max(1, G.barrels)), w = Math.min(G.wm * .1, G.hm * .22); for (let i = 0; i < m; i++) districtBox(g, {...F, p: F.p.map((v, k) => v + F.n[k] * G.hm * .45)}, turn * G.fm * .27, (i - (m - 1) / 2) * G.wm * .7 / m, G.fm * .5, w, w, 0, col.map(v => v * .5), 249); } const i1 = g.ni, at = (x, y) => [0, 1, 2].map(k => F.p[k] + F.a[k] * x * G.fm * .36 + F.b[k] * y * G.wm * .42 + F.n[k] * G.hm * .06), M = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], up = C.dot(C.cross(C.sub(M[1], M[0]), C.sub(M[2], M[0])), F.n) > 0; quad(g, up ? M : [M[0], M[3], M[2], M[1]], F.n, [[.25, .5], [.25, .5], [.25, .5], [.25, .5]], black, 249); (g.gunAt ||= new Map()).set(q, [i0, i1 - i0, g.ni - i1]); } }
  return g;
}
// What the picture needs of a design with districts (Core districtDraw), with the hull's own colour; null without any.
function districtsOf(ship) { const D = C.districtDraw?.(ship); if (!D) return null; const big = ship.parts.filter(p => C.isShapePart(p) && !p.exterior).sort((a, b) => b.s[0] * b.s[1] * b.s[2] - a.s[0] * a.s[1] * a.s[2])[0], own = ship.hull.assembly && typeof big?.paint === 'string' && /^#[0-9a-f]{6}$/i.test(big.paint) ? hex(big.paint) : null; D.col = own || (ship.paint === 'dark' ? [103, 116, 129] : ship.paint === 'cis' ? HULL_CIS : [189, 193, 192]).slice(); D.key += D.col.join(); return D; }
// Drawn after the hull, in the same pose. H: whose meshes they are (an asset of the fleet view, or the renderer in the design view); left: {fit id: what is left of a group, 0 … 1}. → whether pieces are still to be made.
// state: what a unit has lost, {unit, left: {fitting: what is left of it, 0 … 1}}: such a unit has a set of pieces of its own, so that two of one design do not show each other's loss.
Renderer.prototype.drawDistricts = function (m, D, H, state = null) {
  if (!D?.squares?.length) return false; const names = this.meshes, left = state?.left || null, tag = state ? String(state.unit) : '', all = H.districtSets ||= new Map(); let Q = all.get(tag); if (Q && (Q.D !== D || Q.meshes !== names)) { this.dropDistricts(H); return this.drawDistricts(m, D, H, state); }
  const now = this.districtTick = (this.districtTick || 0) + 1; if (!Q) all.set(tag, Q = {D, tag, meshes: names, made: new Map(), n: 0, cells: districtLevels(D), col: D.col || [189, 193, 192], total: Object.values(D.counts).reduce((a, b) => a + b, 0), own: new Set(), lost: ''}); Q.tick = now;
  if (all.size > 1) for (const [k, q] of all) if (now - q.tick > 600) this.dropDistrictSet(H, k);/* a unit that is gone */
  Q.n++; const R = this.modelRot || yawMatrix(this.modelYaw || 0), c = this.modelCenter || [0, 0, 0], d = [0, 1, 2].map(i => m.eye[i] - this.off[i]), E = [0, 1, 2].map(i => R[3 * i] * d[0] + R[3 * i + 1] * d[1] + R[3 * i + 2] * d[2] + c[i]), want = [], top = Q.cells.length - 1;
  const show = (level, side, i, j, n, dist) => { const key = level + ':' + side + ':' + i + ':' + j, e = Q.made.get(key); if (!e) want.push([dist / Q.cells[level], level, side, i, j, n, key]); else { e.used = Q.n; if (e.count) this.drawMesh(e.name, m, 1); } };
  // A gun that is lost, or drawn as its own model, has no block in the pieces.
  const near = this.districtNearGuns(D, E, left), own = new Set(near.map(q => q[4])), lost = left ? Object.keys(left).map(k => k + ':' + Math.round(left[k] * 1000)).join() : '', anew = lost !== Q.lost, state_ = q => left && districtGoneAt(D, q[5], q[3], q[4], left) ? 2 : own.has(q) ? 1 : 0;
  for (const e of Q.made.values()) if (e.guns) { if (anew) for (const q of e.guns.keys()) this.districtShow(names[e.name], e, q, state_(q)); else { for (const q of Q.own) if (!own.has(q)) this.districtShow(names[e.name], e, q, state_(q)); for (const q of own) if (!Q.own.has(q)) this.districtShow(names[e.name], e, q, state_(q)); } } Q.own = own; Q.lost = lost;
  D.sides.forEach((S, side) => { const h = E[S.axis] * S.sign, x = E[S.u], y = E[S.v]; show(0, side, 0, 0, 0, 0);
    for (let l = 1; l <= top; l++) { const p = Q.cells[l] * 4, reach = DISTRICT.reach * p, i0 = Math.max(0, Math.floor((x - reach - S.u0) / p)), i1 = Math.min(Math.ceil(S.nu * D.size / p) - 1, Math.floor((x + reach - S.u0) / p)), j0 = Math.max(0, Math.floor((y - reach - S.v0) / p)), j1 = Math.min(Math.ceil(S.nv * D.size / p) - 1, Math.floor((y + reach - S.v0) / p));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const px = S.u0 + (i + .5) * p, py = S.v0 + (j + .5) * p, s = districtFind(D, side, Math.floor((px - S.u0) / D.size), Math.floor((py - S.v0) / D.size)); if (!s) continue; const z = districtSkin(D, S, px, py); if (z == null) continue; const dist = Math.hypot(px - x, py - y, z - h); if (dist < reach) show(l, side, i, j, 4, dist); } } });
  want.sort((a, b) => a[0] - b[0]); let left_ = want.length; const end = performance.now() + DISTRICT.ms;
  for (const [, level, side, i, j, n, key] of want) { if (left_ < want.length && performance.now() > end) break;/* one at the least */ const guns = level === top ? 2 : level === top - 1 && level ? 1 : !level && Q.total <= DISTRICT.dots ? 1 : 0, name = 'district:' + Q.tag + ':' + key;
    const geo = level ? districtPiece(D, side, level, i, j, n, Q.cells, Q.col, guns) : districtWhole(Q, D, side, Q.cells, Q.col, guns, end); if (!geo) break; const e = {count: geo.ni, used: Q.n, name, guns: geo.gunAt || null, idx: geo.gunAt ? geo.idx.slice(0, geo.ni) : null, state: new Map()};
    if (e.guns) for (const [q, at] of e.guns) { const k = state_(q); if (k) { e.state.set(q, k); geo.idx.fill(0, at[0], at[0] + at[1]); } if (k !== 2) geo.idx.fill(0, at[0] + at[1], at[0] + at[1] + at[2]); }
    this.upload(name, geo); Q.made.set(key, e); left_--; if (geo.ni) this.drawMesh(name, m, 1); }
  if (Q.made.size > DISTRICT.keep) for (const [k, e] of [...Q.made].filter(([k, e]) => e.used !== Q.n && k[0] !== '0').sort((a, b) => a[1].used - b[1].used).slice(0, Q.made.size - DISTRICT.keep)) { this.dropDistrictMesh(names, e.name); Q.made.delete(k); }
  this.drawDistrictGuns(m, D, near, E); Q.missing = left_; return left_ > 0;
};
// Level 0 of a whole side, square by square as there is time: null until all of it is there.
function districtWhole(Q, D, side, cells, col, guns, end) {
  const S = D.sides[side]; let W = Q.whole; if (!W || W.side !== side) W = Q.whole = {side, at: 0, all: new Geo(4096)}; const all = W.all, N = S.nu * S.nv;
  do { const i = W.at % S.nu, j = W.at / S.nu | 0; W.at++; if (!districtFind(D, side, i, j)) continue; const g = districtPiece(D, side, 0, i, j, D.cuts, cells, col, guns), n0 = all.n; if (!g.ni) continue; all.room(g.n, g.ni); all.pos.set(g.pos.subarray(0, g.n * 3), n0 * 3); all.nor.set(g.nor.subarray(0, g.n * 3), n0 * 3); all.uv.set(g.uv.subarray(0, g.n * 2), n0 * 2); all.col.set(g.col.subarray(0, g.n * 4), n0 * 4); for (let k = 0; k < g.ni; k++) all.idx[all.ni + k] = g.idx[k] + n0; if (g.gunAt) for (const [q, [at, n, mark]] of g.gunAt) (all.gunAt ||= new Map()).set(q, [all.ni + at, n, mark]); all.n += g.n; all.ni += g.ni; } while (W.at < N && performance.now() < end);
  if (W.at < N) return null; Q.whole = null; return all;
}
// The guns nearest to the eye as their own model.
Renderer.prototype.districtNearGuns = function (D, E, left) {
  const reach = DISTRICT.nearM, list = []; D.sides.forEach((S, side) => { const x = E[S.u], y = E[S.v]; for (let i = Math.floor((x - reach - S.u0) / D.size); i <= Math.floor((x + reach - S.u0) / D.size); i++) for (let j = Math.floor((y - reach - S.v0) / D.size); j <= Math.floor((y + reach - S.v0) / D.size); j++) { const s = districtFind(D, side, i, j); if (!s?.guns.length) continue; const h0 = districtSkin(D, S, Math.max(S.u0 + i * D.size, Math.min(S.u0 + (i + 1) * D.size, x)), Math.max(S.v0 + j * D.size, Math.min(S.v0 + (j + 1) * D.size, y))); if (h0 != null && Math.abs(E[S.axis] * S.sign - h0) > reach * 2) continue; for (const q of districtGuns(D, s)) { const dx = q[0] - x, dy = q[1] - y; if (Math.abs(dx) > reach || Math.abs(dy) > reach) continue; const z = districtSkin(D, S, q[0], q[1]); if (z == null) continue; const l = Math.hypot(dx, dy, z - E[S.axis] * S.sign); if (l < reach) list.push([l, S, side, s, q]); } } });
  const out = []; list.sort((a, b) => a[0] - b[0]); for (const q of list) { if (out.length >= DISTRICT.near) break; if (!districtGoneAt(D, q[3], q[4][3], q[4][4], left) && this.districtGunModel(q[4][3].kind)) out.push(q); } return out;
};
// How a gun shows in a piece: 0 its block, 1 nothing (it is drawn as its own model), 2 the mark of a lost one. Only its own indices are written anew.
Renderer.prototype.districtShow = function (mesh, e, q, k) { const at = e.guns.get(q); if (!at || (e.state.get(q) || 0) === k || !mesh || mesh.flat) return; if (k) e.state.set(q, k); else e.state.delete(q); const gl = this.gl, T = mesh.type === gl.UNSIGNED_INT ? Uint32Array : Uint16Array, A = new T(at[1] + at[2]); if (k === 0) A.set(e.idx.subarray(at[0], at[0] + at[1])); if (k === 2) A.set(e.idx.subarray(at[0] + at[1], at[0] + at[1] + at[2]), at[1]); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, at[0] * T.BYTES_PER_ELEMENT, A); };
Renderer.prototype.drawDistrictGuns = function (m, D, list, E) {
  if (!list.length) return; const keep = {off: this.off, modelCenter: this.modelCenter, modelRot: this.modelRot, shTile: this.shTile}, R = keep.modelRot || yawMatrix(this.modelYaw || 0), c = keep.modelCenter || [0, 0, 0], gl = this.gl; gl.disable(gl.CULL_FACE); this.shTile = null;
  for (const [, S, side, s, q] of list) { const F = districtFrame(D, S, q[0], q[1], D.pitch, 9/* a gun is never left out */), names = F && this.districtGunModel(q[3].kind); if (!names) continue; const turn = cityRand(s.i * 1000 + s.j, q[4], side + 91) < .5 ? 1 : -1, fw = F.a.map(v => v * turn), up = F.n, rt = [fw[1] * up[2] - fw[2] * up[1], fw[2] * up[0] - fw[0] * up[2], fw[0] * up[1] - fw[1] * up[0]], p = F.p.map((v, k) => v - c[k]);
    this.off = [0, 1, 2].map(k => keep.off[k] + R[k] * p[0] + R[3 + k] * p[1] + R[6 + k] * p[2]); this.modelCenter = [0, 0, 0]; this.modelRot = mat3Mul(R, [...fw, ...up, ...rt]); const own = this.meshes; this.meshes = this.districtGunMeshes; for (const n of names) this.drawMesh(n, m, 1); this.meshes = own; }
  Object.assign(this, keep); gl.enable(gl.CULL_FACE);
};
// The model of a gun, standing at 0 with its bore along x and its up along y; null: it has none of its own.
Renderer.prototype.districtGunModel = function (kind) {
  const all = this.districtGunNames || (this.districtGunNames = new Map()); if (all.has(kind)) return all.get(kind); let out = null; this.districtGunMeshes ||= {};
  try { const f = {id: 1, k: kind, p: [0, 0, 0], a: 2, base: 0, low: 0, ped: 0, slope: 0, float: false}, put = (g, tex, emi) => { if (!g?.ni) return; const name = 'districtGun:' + kind + ':' + tex; MESH_TEX[name] = tex; MESH_EMI[name] = emi; MESH_SOURCE[name] = tex === 'fits' ? 'fits' : 'refFits'; const own = this.meshes; this.meshes = this.districtGunMeshes; try { this.upload(name, g); } finally { this.meshes = own; } (out ||= []).push(name); };
    if (plainFitAsset(f) && !familyReferenceAsset(f)) { const g = new Geo(64); appendPlainFit(g, f); tintFitRange(g, 0, f); put(g, 'fits', .6); } else if (C.FITS[kind].asset) put(meshReferenceFits({parts: [], fits: [f], hatches: [], hull: {L: 1, W: 1, H: 1, assembly: true}}, null, [f]), 'reference', 0); } catch (e) { out = null; }
  all.set(kind, out); return out;
};
Renderer.prototype.dropDistrictMesh = function (meshes, name) { const M = meshes[name], gl = this.gl; if (!M) return; for (const k of ['pos', 'nor', 'uv', 'col', 'idx']) if (M[k]) gl.deleteBuffer(M[k]); delete meshes[name]; };
Renderer.prototype.dropDistrictSet = function (H, tag) { const Q = H?.districtSets?.get(tag); if (!Q) return; for (const e of Q.made.values()) this.dropDistrictMesh(Q.meshes, e.name); H.districtSets.delete(tag); };
Renderer.prototype.dropDistricts = function (H) { if (!H?.districtSets) return; for (const [k, Q] of [...H.districtSets]) { this.dropDistrictSet(H, k); if (Q.D) Q.D._cells = null; } H.districtSets = null; };
Renderer.prototype.drawFleet=function(m,opt){
 const gl=this.gl,old=this.meshes,off=this.off,shields=[],specks=[],farPlane=this._fleetFar>0?this._fleetFar:fleetFarPlane(this,opt.fleet)/* draw() has it for this frame; a direct call computes it */,speckFar=farPlane*.9;gl.disable(gl.BLEND);gl.depthMask(true);gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);this.clip=null;
 // Distant ships draw only their outer shell, and specks or ships behind the eye are skipped.
 const eye=this.eye(),vd=(()=>{const t=this.cam.target||[0,0,0],d=[t[0]-eye[0],t[1]-eye[1],t[2]-eye[2]],l=Math.hypot(...d)||1;return [d[0]/l,d[1]/l,d[2]/l];})(),focal=this.canvas.height/(2*Math.tan((this.cam.fov||.72)/2)),SHELL=['hull','struct','plate','surfaceArmor','refHull','refStruct'],FULL=['hull','struct','plate','surfaceArmor','surfaceDevices','surfaceDetail','refHull','refStruct','refHatches','gen','shield','hyper','engine','refEngine','nozzle','hangar'],OUTER=FULL.filter(n=>!['gen','shield','hyper','hangar'].includes(n));this.lodSkipped=0;
 // v20.2 Key-light shadows for the ships largest on screen (not pieces of wrecks or ships in a jump).
 let shadows=null;if(this.look?.shadow&&!this.noShadow){const c=[];for(const u of opt.fleet){if(u.dead||u.hidden||u.clip||u.only||u.piece&&!u.piece.still||Math.abs((u.stretch||1)-1)>.02)continue;const a=this.fleetCache?.get(u.key);if(!a?.bounds)continue;const turned=fleetFoilMoving(a,u);if(turned&&(!u.foilShade||u.links))continue;const L=a.length||300,rx=u.pos[0]-eye[0],ry=u.pos[1]-eye[1],rz=u.pos[2]-eye[2],px=L/Math.max(1,Math.hypot(rx,ry,rz))*focal;if(px>=10&&rx*vd[0]+ry*vd[1]+rz*vd[2]>=-L)c.push({u,a,px,F:turned?foilShade(a,u):null,K:linkSet(a,u.links,{rot:u.rot||yawMatrix(u.yaw||0),off:u.pos,center:u.center||a.center})});}if(c.length)shadows=this.shadowFleet(c);}
 if(opt.rocks)this.drawRocks(m,opt.rocks);/* 2026-12-27, before the hulls: the far ones clear the depth */
 if(opt.ground)this.drawGround(m,opt.ground,shadows);/* #181 */
 if(this._post){gl.colorMask(false,false,false,true);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.colorMask(true,true,true,true);}
 this.blast=opt.blast||null;try{for(const u of opt.fleet){if(u.dead||u.hidden)continue;const a=this.fleetCache?.get(u.key);if(!a)continue;this.shTile=shadows?.get(u)||null;
  const L=(u.piece?u.piece.B.pieces[u.piece.i].len:a.length||300)*(u.stretch||1),rx=u.pos[0]-eye[0],ry=u.pos[1]-eye[1],rz=u.pos[2]-eye[2],dist=Math.hypot(rx,ry,rz),px=L/Math.max(1,dist)*focal,ahead=rx*vd[0]+ry*vd[1]+rz*vd[2];
  const beyond=dist>speckFar;if(opt.lod&&(px<2.2||ahead<-L||beyond)){this.lodSkipped++;if((px<2.2||beyond)&&ahead>0&&(px>=FLEET_SPECK.minPx||L>=FLEET_SPECK.alwaysL)&&!u.clip&&!(u.piece&&u.piece.i))specks.push(u.pos,L,px,dist,!!u.wreck);continue;}const lod=opt.lod&&px<44&&!u.piece/* a piece may be an engine alone */&&(!u.turrets||a.surfaceTurrets);
  this.meshes=a.meshes;this.off=u.pos;this.modelCenter=u.center||a.center;this.modelYaw=u.yaw||0;this.modelRot=u.rot||null;this.paint=a.paint||'neutral';
  this.engineTint=a.engine&&a.engine!=='blue'?C.engineGlowRGB(a.engine):null;this.engineK=1.25*fleetEngineOutput(u);
  // A piece of a broken ship: the part of the model inside its box, turned about its own centre, scorched, its torn edges glowing.
  this.clip=u.clip?u.clip.hi:null;this.clipLo=u.clip?u.clip.lo:null;this.seam=u.seam||null;this.char=u.char||0;this.burns=lod&&px<14?null:burnUniforms(u.burns);this.unitMove=this.motion?unitStreak(this.motion,u,L,dist,focal):null;this.piece=u.piece?{...u.piece,asset:a}:null;if(u.clip||u.piece)gl.disable(gl.CULL_FACE);this.setLights(a.lights);this.sourceRed=a.reference==='venator';this.hullLength=a.length;const R=u.rot||yawMatrix(this.modelYaw),rv=v=>[R[0]*v[0]+R[3]*v[1]+R[6]*v[2],R[1]*v[0]+R[4]*v[1]+R[7]*v[2],R[2]*v[0]+R[5]*v[1]+R[8]*v[2]];
  // A ship dropping out of (or into) hyperspace is drawn stretched along its
  // own length with the bow held in place, and washed toward blue-white.
  const sx=u.stretch||1;this.unitScl=sx!==1?[sx,1,1]:null;this.unitFlash=u.flash||0;if(sx!==1&&a.bounds)this.modelCenter=[a.center[0]+a.bounds[3]*(sx-1),a.center[1],a.center[2]];const center=this.modelCenter;this.linkSet=sx===1&&!u.piece/* its lists hold what is drawn */?linkSet(a,u.links,{rot:R,off:u.pos,center},u.only):null;
  // From its own cockpit a ship hides the compartments inside its hull (u.noInner).
  for(const n of lod?SHELL:u.noInner?OUTER:FULL)this.drawMesh(n,m,1);
  if(a.districts&&!lod&&sx===1&&!u.piece&&!u.wreck&&!u.clip&&this.drawDistricts(m,a.districts,a,u.districtsLeft||null))this.onTextureReady?.();
  if((!lod||a.bands&&px>=8/* 2026-12-27 a navy's bands are seen from afar, as far as they are a pixel wide */)&&a.decalTex&&a.meshes.decals){const keep=this.tex.decals;this.tex.decals=a.decalTex;gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(-2,-4);this.drawMesh('decals',m,1);gl.disable(gl.POLYGON_OFFSET_FILL);this.tex.decals=keep;}
  // Each moving group is uploaded once in the deployed frame. Its hinge transform
  // rotates its surface normals with its vertices and is independent for every ship.
  for(const foil of a.foils||[]){const pose=fleetFoilPose(a,u,foil,center),scale=this.unitScl,K=this.linkSet;if(K)this.linkSet=linkSet(a,u.links,pose,u.only);this.off=pose.off;this.modelCenter=pose.center;this.modelRot=pose.rot;this.unitScl=null;const tile=this.shTile;if(tile?.foilM)this.shTile={...tile,M:tile.foilM[foil.id]};
   for(const name of foil.meshes){const source=foil.kinds?.[name]||MESH_SOURCE[name]||name;if((lod?SHELL:u.noInner?OUTER:FULL).includes(source))this.drawMesh(name,m,1);}
   if(!lod){gl.disable(gl.CULL_FACE);for(const name of foil.meshes)if(['fits','refFits'].includes(foil.kinds?.[name]||MESH_SOURCE[name]))this.drawMesh(name,m,1);gl.enable(gl.CULL_FACE);}
   this.off=u.pos;this.modelCenter=center;this.modelRot=u.rot||null;this.unitScl=scale;this.linkSet=K;this.shTile=tile;
  }
  if(lod||u.wreck){if(u.wreck&&!lod){gl.disable(gl.CULL_FACE);this.drawMesh('fits',m,1);this.drawMesh('refFits',m,1);this.linkSet=null;this.piece=null;/* 2026-12-25 the turrets that stood on this piece go with it */for(const t of u.turrets||[]){const q=rv([t.pivot[0]-center[0],t.pivot[1]-center[1],t.pivot[2]-center[2]]);this.off=[u.pos[0]+q[0],u.pos[1]+q[1],u.pos[2]+q[2]];this.modelCenter=t.restPivot||(a.turrets||[]).find(rest=>rest.mesh===t.mesh)?.pivot||t.pivot;this.modelRot=mat3Mul(R,t.rot);this.drawMesh(turretFarMesh(a,t.mesh,Math.hypot(this.off[0]-eye[0],this.off[1]-eye[1],this.off[2]-eye[2]),focal),m,1);}this.off=u.pos;this.modelCenter=center;this.modelRot=u.rot||null;}this.linkSet=null;this.piece=null;this.unitScl=null;this.unitFlash=0;this.clip=this.clipLo=this.seam=null;this.char=0;this.burns=null;this.unitMove=null;gl.enable(gl.CULL_FACE);continue;}
  for(const door of a.doors||[]){const delta=[0,0,0],opening=fleetHatchOpening(u,door,opt.mode);if(door.flap&&opening>0){const F=flapPose({rot:R,off:u.pos,center},door.flap,opening),tile=this.shTile;this.off=F.off;this.modelCenter=F.center;this.modelRot=F.rot;if(tile?.M)this.shTile={...tile,M:M4.mul(tile.M,F.T)};this.drawMesh(door.name,m,1,0);this.shTile=tile;this.modelCenter=center;this.modelRot=u.rot||null;continue;}delta[door.axis]=door.side*door.travel*opening;const q=rv(delta);this.off=[u.pos[0]+q[0],u.pos[1]+q[1],u.pos[2]+q[2]];this.drawMesh(door.name,m,1,0);}this.off=u.pos;
  gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(-1,-2);this.drawMesh('hatchOpen',m,1);gl.disable(gl.POLYGON_OFFSET_FILL);shields.push({u,a,names:['hatchRay',...(a.rays||[]).filter(r=>fleetHatchOpening(u,r,opt.mode)>0).map(r=>r.name)]});gl.disable(gl.CULL_FACE);this.drawMesh('fits',m,1);this.drawMesh('refFits',m,1);
  this.linkSet=null;/* a turret comes with its whole pose */
  if(!lod&&sx<1.02){const tile=this.shTile,linkOf=n=>(a.turrets||[]).find(r=>r.mesh===n||r.bodyMesh===n||r.baseMesh===n)?.link,fe=this.eye(),ff=this.canvas.height/(2*Math.tan((this.cam.fov||.72)/2));for(const t of fleetTurretList(a,u)){const q=rv([t.pivot[0]-a.center[0],t.pivot[1]-a.center[1],t.pivot[2]-a.center[2]]);this.off=[u.pos[0]+q[0],u.pos[1]+q[1],u.pos[2]+q[2]];this.modelCenter=t.restPivot||(a.turrets||[]).find(rest=>rest.mesh===t.mesh)?.pivot||t.pivot;this.modelRot=mat3Mul(R,t.rot);if(tile?.linkM){const M=tile.linkM[linkOf(t.mesh)];this.shTile=M?{...tile,M}:tile;}else if(tile?.foilM){const M=tile.foilM[(a.turrets||[]).find(r=>r.mesh===t.mesh||r.bodyMesh===t.mesh||r.baseMesh===t.mesh)?.foilId];this.shTile=M?{...tile,M}:tile;}this.drawMesh(turretFarMesh(a,t.mesh,Math.hypot(this.off[0]-fe[0],this.off[1]-fe[1],this.off[2]-fe[2]),ff),m,1);}this.shTile=tile;this.off=u.pos;this.modelCenter=center;this.modelRot=u.rot||null;}
  this.unitScl=null;this.unitFlash=0;this.clip=this.clipLo=this.seam=null;this.char=0;this.burns=null;this.unitMove=null;
  this.shTile=null;for(const t of u.targets||[]){this.off=t.pos;this.modelCenter=[0,0,0];this.modelRot=t.rot||MAT3_I;this.drawMesh('trialTarget',m,1);}
  gl.enable(gl.CULL_FACE);
 }
 if(this._post)gl.colorMask(true,true,true,false);/* 2026-12-27 what is laid over the hulls from here on keeps the mark (and the streaks) of the hull under it */
 // Shields go on after every hull so a translucent field never hides a ship behind it.
 for(const {u,a,names} of shields){if((u.stretch||1)!==1)continue;this.meshes=a.meshes;this.off=u.pos;this.modelCenter=a.center;this.modelYaw=u.yaw||0;this.modelRot=u.rot||null;this.drawRays(m,names,1);}
 }finally{this.piece=null;this.blast=null;this.linkSet=null;this.shTile=null;this.meshes=old;this.off=off;this.modelCenter=null;this.modelYaw=0;this.modelRot=null;this.unitScl=null;this.unitFlash=0;this.clip=this.clipLo=this.seam=null;this.char=0;this.burns=null;this.unitMove=null;this.engineTint=null;this.engineK=1;}
 {const T=this.figShade;this.figShade=null;/* of this picture only */if(this.figs?.n)this.drawFigures(m,opt,T);/* 2026-12-26 */if(this.men?.n)this.drawSoldiers(m,opt,T);/* 2026-12-27 */}
 if(opt.doors?.length)this.drawDoors(m,opt.doors);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.disable(gl.CULL_FACE);if(!opt.planet){this.drawLines('fleetGrid',m,.65);gl.disable(gl.DEPTH_TEST);this.drawLines('fleetOrders',m,.8);gl.enable(gl.DEPTH_TEST);this.drawLines('fleetShots',m,1);}
 // Drive glow and the aft plume rise continuously from zero with actual
 // output. Removing idle floors also extinguishes a just-stopped drive.
 const gp=[],gc=[],gs=[];for(const u of opt.fleet){if(u.dead||u.hidden||u.wreck||(u.stretch||1)>1.05)continue;const a=this.fleetCache?.get(u.key);if(!a)continue;
  const t=fleetEngineOutput(u);if(!(t>0))continue;
  const R=u.rot||yawMatrix(u.yaw||0),rgb=C.engineGlowRGB(a.engine),al=Math.round(240*t),sk=5*t,pl=t;
  for(const group of [{glow:a.glow},...(a.foils||[]).map(f=>({glow:f.glow,T:foilTransform(f,u.foils?.[f.id])})),...(a.links||[]).filter(l=>l.glow?.length).map(l=>({glow:l.glow,T:linkTransform(u.links?.[a.links.indexOf(l)])}))]){const aft=mat3Point(R,group.T?group.T.direction([-1,0,0]):[-1,0,0]);for(let i=0;i<(group.glow||[]).length;i+=4){const p=group.glow.slice(i,i+3),q=group.T?group.T.point(p):p,x=q[0]-a.center[0],y=q[1]-a.center[1],z=q[2]-a.center[2],px=u.pos[0]+R[0]*x+R[3]*y+R[6]*z,py=u.pos[1]+R[1]*x+R[4]*y+R[7]*z,pz=u.pos[2]+R[2]*x+R[5]*y+R[8]*z,sz=group.glow[i+3];
   gp.push(px,py,pz);gc.push(rgb[0],rgb[1],rgb[2],al);gs.push(sz*sk);
   for(let j=1;j<=4;j++){const d=sz*j*3.2*pl;gp.push(px+aft[0]*d,py+aft[1]*d,pz+aft[2]*d);gc.push(rgb[0],rgb[1],rgb[2],Math.round(235*pl*(1-.18*j)));gs.push(sz*sk*(1-.17*j));}}}}
 // User request 2026-11-16「ある程度遠くからでも艦が見えるように」: a ship too small to model (under 2.2 px), or beyond the far
 // plane (where its model would be clipped away), is a sunlit speck
 // of at least FLEET_SPECK.px pixels, fading with distance down to FLEET_SPECK.minPx of projected length. Beyond the far
 // plane it is drawn on the same line of sight inside it, scaled so its size on screen is unchanged (at most FLEET_SPECK.maxPx).
 // A ship large enough on screen to model is never a speck: the far plane reaches it (fleetFarPlane).
 if(specks.length){const sp=[],sc=[],ss=[],far=speckFar;for(let i=0;i<specks.length;i+=5){const pos=specks[i],L=specks[i+1],px=specks[i+2],dist=specks[i+3],wreck=specks[i+4],k=dist>far?far/dist:1;
   sp.push(eye[0]+(pos[0]-eye[0])*k,eye[1]+(pos[1]-eye[1])*k,eye[2]+(pos[2]-eye[2])*k);const fade=Math.max(L>=FLEET_SPECK.alwaysL?FLEET_SPECK.floorAlpha:0,Math.min(1,.35+.65*Math.max(0,Math.min(px,2.2)-FLEET_SPECK.minPx)/(2.2-FLEET_SPECK.minPx))),c=wreck?FLEET_SPECK.wreck:FLEET_SPECK.color;sc.push(c[0],c[1],c[2],Math.round(255*fade*(wreck?.6:1)));ss.push(Math.min(L*k,FLEET_SPECK.maxPx*k*dist/focal)/* a speck stays a speck: never larger than maxPx on screen */);}
  this.setPoints('fleetSpeck',new Float32Array(sp),new Uint8Array(sc),new Float32Array(ss));gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);this.drawPoints('fleetSpeck',m,[0,0,0],1,FLEET_SPECK.px,false);}
 this.setPoints('fleetGlow',new Float32Array(gp),new Uint8Array(gc),new Float32Array(gs));if(opt.ground)this.drawCars(m,opt.ground);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);this.drawPoints('fleetGlow',m,[0,0,0],1,2,false);if(opt.planet||opt.hyper||opt.sky){if(!opt.hyper&&!opt.noDust)this.drawPoints('trialDust',m,[0,0,0],1,1,false);if(opt.ground){/* 2026-12-24 the dust a foot raises: a haze that brightens but does not glow */gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_COLOR);this.drawPoints('trialPuff',m,[0,0,0],1,1,false);}gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);this.drawShocks('trialShocks',m);if(this.puffs?.trialPuffs?.count)this.drawPuffs('trialPuffs',m);this.drawShocks('trialFlashes',m);/* 2026-12-25 fire and smoke */gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);this.drawLines('trialBeams',m,1);if(this.bars?.trialBars?.count){gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);this.drawBars('trialBars',m);}/* 2026-12-24 bolts with a color of their own */gl.blendFunc(gl.ONE,gl.ONE);this.drawPoints('trialFx',m,[0,0,0],1,2,false);this.drawPoints('trialBolts',m,[0,0,0],1,2,false);if(!opt.hyper)this.drawPoints('trialCraft',m,[0,0,0],1,2,false);}
 gl.depthMask(true);
};

// pieces: the world pieces the cut removes (Core.solidCutWorldPieces), when its mirror half is not at -z.
// 2026-12-06 the interior zones as the solids they are (C.zoneSolids): each zone in its kind's colour, the picked one
// lighter. Drawn translucent inside the see-through hull, so the parts standing in a zone show through it.
// 2026-12-06 how see-through the parts and the hangar/storage zones are in the see-through view (the crew zone is fainter, 0.16).
const XRAY_PART_ALPHA=.62,XRAY_ZONE_ALPHA=.32,XRAY_CREW_ALPHA=.08/* 2026-12-06 browser check: was .16 drawn on top; many crew zones overlap on screen */;
const XRAY_COMMAND_ALPHA=.58;/* #153 the command and control-system zones: a filled structure reads as its zone */
// 2026-12-22 #186 (user「装甲化の仕切りは実際にそのように描画されるべきでは」): the plating inside the ship (Core.zoneArmorSolids) as the solid plates it is, in steel; the
// partition picked in the zone editor in the editor's yellow. Seen through a little, so what stands behind a plate still shows.
const XRAY_ARMOR_ALPHA=.72,ZONE_ARMOR_COLOR=[176,198,222],ZONE_ARMOR_PICKED=[250,222,120];
// 2026-12-24 #205 (user「透視で見える装甲は区画の装甲だけじゃなく船体の装甲も」): the plating of the hull and the structures as the layer it is (Core.armorShellWork): the plates' inner sides, which
// face the interior, and their ends; the skin itself is drawn as the hull. The sides turned away from the eye are left out: through the ship the far side's plates are seen as the inner wall of a cut-open
// model, and the near side's do not cover the interior. One mesh; ranges [host,face,first index,count] find a face's plate in it.
const XRAY_SHELL_ALPHA=.5,XRAY_SHELL_LINES=.3;
const plateTone=(base,x,y,z)=>{const k=x*x*(x>0?.92:.8)+y*y*(y>0?1:.62)+z*z*(z>0?.86:.72);return base.map(v=>Math.round(v*k));};
function meshArmorPlates(bodies){
 const sum=f=>bodies.reduce((n,b)=>n+f(b),0),out=new Geo(4),ranges=[],n=sum(b=>b.lines.length),pos=new Float32Array(n),col=new Uint8Array(n/3*4);out.room(sum(b=>b.p.length/3),sum(b=>b.i.length));let at=0;
 for(const {host,p,n,i,faces,lines} of bodies){const v0=out.n,i0=out.ni;let u=null,tone=null;for(let k=0;k<p.length;k+=3){if(!u||u[0]!==n[k]||u[1]!==n[k+1]||u[2]!==n[k+2]){u=[n[k],n[k+1],n[k+2]];tone=plateTone(ZONE_ARMOR_COLOR,...u);}out.v(p[k],p[k+1],p[k+2],u[0],u[1],u[2],.25,.5,tone,255);}
  for(let k=0;k<i.length;k+=3)out.tri(v0+i[k],v0+i[k+1],v0+i[k+2]);for(const [face,from,count] of faces)ranges.push([host,face,i0+from,count]);pos.set(lines,at);at+=lines.length;}
 for(let k=0;k<col.length;k+=4)col.set([200,222,246,235],k);return {mesh:out,ranges,lines:{pos,col}};
}
// The plate of the face picked: its open skin (triangles, nine numbers each) and what the ranges name of the plates' mesh, in the editor's yellow.
function meshPlatePick(skin,plates,ranges){
 const out=new Geo(64),put=(P,a,b,c)=>{const e=[P[b]-P[a],P[b+1]-P[a+1],P[b+2]-P[a+2]],f=[P[c]-P[a],P[c+1]-P[a+1],P[c+2]-P[a+2]],n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]],l=Math.hypot(...n);if(!(l>0))return;
  const u=n.map(v=>v/l),tone=plateTone(ZONE_ARMOR_PICKED,...u);out.room(3,3);const k=out.n;for(const q of [a,b,c])out.v(P[q],P[q+1],P[q+2],...u,.25,.5,tone,255);out.tri(k,k+1,k+2);};
 for(const T of skin)for(let i=0;i+8<T.length;i+=9)put(T,i,i+3,i+6);
 if(plates)for(const [,,from,count] of ranges)for(let i=from;i<from+count;i+=3)put(plates.pos,plates.idx[i]*3,plates.idx[i+1]*3,plates.idx[i+2]*3);
 return out;
}
function meshZoneArmor(solids,picked=null){
 const out=new Geo(Math.max(64,solids.reduce((n,z)=>n+z.tris.length/3,0)));
 for(const z of solids){const base=picked!=null&&z.id===picked?ZONE_ARMOR_PICKED:ZONE_ARMOR_COLOR,T=z.tris;
  for(let i=0;i<T.length;i+=9){const e=[T[i+3]-T[i],T[i+4]-T[i+1],T[i+5]-T[i+2]],f=[T[i+6]-T[i],T[i+7]-T[i+1],T[i+8]-T[i+2]],c=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]],l=Math.hypot(c[0],c[1],c[2]);if(!(l>1e-9))continue;
   const u=[c[0]/l,c[1]/l,c[2]/l],k=u[0]*u[0]*(u[0]>0?.92:.8)+u[1]*u[1]*(u[1]>0?1:.62)+u[2]*u[2]*(u[2]>0?.86:.72),col=base.map(v=>Math.round(v*k));out.room(3);const b=out.n;
   for(let j=0;j<9;j+=3)out.v(T[i+j],T[i+j+1],T[i+j+2],u[0],u[1],u[2],j?1:0,j===6?1:0,col,255);out.tri(b,b+1,b+2);}}
 const ls=lineSet();for(const z of solids){const c=picked!=null&&z.id===picked?[255,235,120,255]:[200,222,246,235],E=z.lines||[];for(let i=0;i<E.length;i+=6)ls.seg([E[i],E[i+1],E[i+2]],[E[i+3],E[i+4],E[i+5]],c);}
 return {mesh:out,lines:ls.out()};
}
function meshZones(solids,kinds,picked=null){
 // The crew zone is everything not given another use: it goes in its own, fainter mesh, so the others and the parts stand out.
 // (2026-12-07 the crew zone takes priority as storage and hangar do and is drawn in `other` with them; `crew` is left for a kind without priority that holds parts.)
 // 2026-12-06 (user「乗員区画以外を透明ではない普通の区画として描く形」): `other` holds the zones that are not crew zones; it was drawn
 // opaque until the user asked for see-through parts and zones the same day (now XRAY_ZONE_ALPHA, stronger than the crew zone); `pick` is a crew zone being edited (see-through, but stronger than the rest).
 const N=[[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]],shade=[.78,.9,.62,1,.7,.84],uv=[[0,0],[1,0],[1,1],[0,1]],slot=z=>kinds?.[z.kind]?.structureOnly?'cmd'/* 2026-12-19 #153 (user「透視画面ではしっかり紫色の区画に映るようにして」): the command and control-system zones (a filled structure) are drawn in a stronger mesh of their own */:(kinds?.[z.kind]?kinds[z.kind].priority:z.kind!=='empty')?'other':picked===z.id?'pick':z.kind==='empty'?null:'crew'/* 2026-12-06 the zones that hold parts (crew, empty) are the faint mesh; storage and hangar (priority) the stronger one. 2026-12-07 (user「乗員区画は貯蔵区画らと同様、重ねは拒否する形にして」) the crew zone takes priority too and is drawn as they are. 2026-12-07 (user「空き区画に白色の区画が満たされるのはおかしい。」): an empty zone is no zone in use, so it is not filled; only the one being edited is drawn (its outline stands in the zone editor) */;
 const size=f=>Math.max(64,solids.filter(z=>slot(z)===f).reduce((n,z)=>n+(z.tris?z.tris.length/9*3:z.dirs.length*4),0)),out={crew:new Geo(size('crew')),other:new Geo(size('other')),pick:new Geo(size('pick')),cmd:new Geo(size('cmd'))};
 for(const z of solids){const base=kinds[z.kind]?.color||[150,150,150],on=picked===z.id,g=out[slot(z)];if(!g)continue;const tone=k=>base.map(v=>Math.round(Math.min(255,(on?v+(255-v)*.45:v)*k)));
  if(z.tris){/* 2026-12-06 the zone drawn with the ship's own skin as its outer wall (Core.zoneSolidsFitted): each triangle takes its own normal, and the shade the six sides would give it */
   const T=z.tris;for(let i=0;i<T.length;i+=9){const A=[T[i],T[i+1],T[i+2]],Bv=[T[i+3],T[i+4],T[i+5]],Cv=[T[i+6],T[i+7],T[i+8]],e=[Bv[0]-A[0],Bv[1]-A[1],Bv[2]-A[2]],f=[Cv[0]-A[0],Cv[1]-A[1],Cv[2]-A[2]],c=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]],l=Math.hypot(c[0],c[1],c[2]);if(!(l>1e-9))continue;const u=[c[0]/l,c[1]/l,c[2]/l];let k=0;for(let a=0;a<3;a++)k+=u[a]*u[a]*shade[a*2+(u[a]>0?1:0)];
    const col=tone(k);g.room(3);const b0=g.n;g.v(A[0],A[1],A[2],u[0],u[1],u[2],0,0,col,255);g.v(Bv[0],Bv[1],Bv[2],u[0],u[1],u[2],1,0,col,255);g.v(Cv[0],Cv[1],Cv[2],u[0],u[1],u[2],1,1,col,255);g.tri(b0,b0+1,b0+2);}
   continue;}
  const Q=z.quads;for(let i=0;i<z.dirs.length;i++){const d=z.dirs[i],o=i*12,P=[[Q[o],Q[o+1],Q[o+2]],[Q[o+3],Q[o+4],Q[o+5]],[Q[o+6],Q[o+7],Q[o+8]],[Q[o+9],Q[o+10],Q[o+11]]];quad(g,P,N[d],uv,tone(shade[d]),255);}}
 return out;
}
function meshSolidCutter(c,pieces=null){
  const mesh=new Geo(64),ls=lineSet();
  if(!c)return {mesh,lines:ls.out()};
  const tris=q=>C.solidCutDisplayTriangles?C.solidCutDisplayTriangles(q):C.solidCutTriangles(q),parts=(pieces?.length?pieces:[c]).map(tris),T=new Float32Array(parts.reduce((n,t)=>n+t.length,0)),edges=new Map(),color=[246,137,97];
  {let i=0;for(const t of parts){T.set(t,i);i+=t.length;}}
  triangleMesh(mesh,T,color,90);
  for(let i=0;i<T.length;i+=9){
    const p=[0,3,6].map(j=>Array.from(T.slice(i+j,i+j+3))),n=C.norm(C.cross(C.sub(p[1],p[0]),C.sub(p[2],p[0])));
    for(let j=0;j<3;j++){
      const a=p[j],b=p[(j+1)%3],ka=a.map(v=>v.toFixed(4)).join(','),kb=b.map(v=>v.toFixed(4)).join(','),key=ka<kb?ka+'|'+kb:kb+'|'+ka;
      if(!edges.has(key))edges.set(key,{a,b,n,edge:true});else {const e=edges.get(key);e.edge=Math.abs(C.dot(e.n,n))<.997;}
    }
  }
  for(const e of edges.values())if(e.edge)ls.seg(e.a,e.b,[255,169,116,255]);
  const d=Math.max(2,Math.min(...c.s)*.18);ls.cross(c.c,d,[255,221,185,255]);
  return {mesh,lines:ls.out()};
}

// Canvas2D fallback: renders the same editable meshes with a software depth
// buffer. It never substitutes a screenshot or a non-editable reference model.
class CompatRenderer {
 constructor(canvas) {
  this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});
  if(!this.ctx)throw new Error('互換描画も初期化できませんでした');
  this.kind='compat';this.disposed=false;this.meshes={};this.lines={};this.points={};this.fleetCache=new Map();
  this.off=[0,0,0];this.cam={th:.85,ph:1.05,r:1500,target:[0,0,0],fov:.72};this.frames=0;
 }
 upload(name,g){this.meshes[name]={geo:g,count:g.previewActiveIndices===0?0:g.ni};}
 setLines(name,data){this.lines[name]=data;}
 setPoints(name,pos,col,size){this.points[name]={pos,col,size};}
 setBars(){}
 setPuffs(){}
 setFigures(){}
 setSoldiers(){}
 setGlow(list,rgb){const c=rgb||[110,185,255],pos=[],col=[],size=[];for(let i=0;i<list.length;i+=4){pos.push(...list.slice(i,i+3));col.push(c[0],c[1],c[2],150);size.push(list[i+3]);}this.setPoints('glow',pos,col,size);}
 captureSize(scale=2){return captureDimensions(this.canvas.clientWidth,this.canvas.clientHeight,scale,typeof window!=='undefined'?window.devicePixelRatio:1,{maxPixels:4000000});}
 capture(scale=2){return rendererCapture(this,scale);}
 resize(){if(this._captureSize){const {width,height}=this._captureSize;if(this.canvas.width!==width)this.canvas.width=width;if(this.canvas.height!==height)this.canvas.height=height;return;}const w=Math.max(1,Math.round(this.canvas.clientWidth)),h=Math.max(1,Math.round(this.canvas.clientHeight)),scale=Math.min(1,Math.sqrt(420000/(w*h)));const rw=Math.max(1,Math.round(w*scale)),rh=Math.max(1,Math.round(h*scale));if(this.canvas.width!==rw||this.canvas.height!==rh){this.canvas.width=rw;this.canvas.height=rh;}}
 eye(){return Renderer.prototype.eye.call(this);}
 matrices(){return Renderer.prototype.matrices.call(this);}
 ray(x,y){return Renderer.prototype.ray.call(this,x,y);}
 project(p){return Renderer.prototype.project.call(this,p);}
 pickSurface(x,y,ship=this.surfaceShip){return Renderer.prototype.pickSurface.call(this,x,y,ship);}
 pickStructureSurface(x,y,ship,parentStructureId,options={}){return Renderer.prototype.pickStructureSurface.call(this,x,y,ship,parentStructureId,options);}
 pickPlacementSurface(x,y,ship,options={}){return Renderer.prototype.pickPlacementSurface.call(this,x,y,ship,options);}
 setPlacementDiagnostics(ship,diagnostics){return Renderer.prototype.setPlacementDiagnostics.call(this,ship,diagnostics);}
 setSurfaceSelection(ship,ids=[]){return Renderer.prototype.setSurfaceSelection.call(this,ship,ids);}
 dispose(){this.disposed=true;this.meshes={};this.lines={};this.points={};this.fleetCache.clear();}
 prepareFleet(key,ship){
  if(this.fleetCache.has(key))return this.fleetCache.get(key);
  const model=C.deserialize(C.serialize(ship));C.syncCompartments(model);
  return this.loadFleet(key,fleetGeometry(model));
 }
 loadFleet(key,data){
  if(this.fleetCache.has(key))return this.fleetCache.get(key);
  const meshes={},extra=[];
  for(const [name,m] of Object.entries(data.meshes)){if(!m.geo)continue;const item={geo:m.geo,count:m.geo.ni};if(name.startsWith('slideDoor')||name.startsWith('refSlideDoor'))extra.push({name,...item});else meshes[name]=item;}
  const asset={meshes,extra,doors:data.doors||[],rays:data.rays||[],foils:data.foils||[],links:data.links||[],rig:data.rig||null,turrets:data.turrets||[],surfaceTurrets:!!data.surfaceTurrets,center:data.center,bounds:data.bounds,length:data.length,glow:data.glow||[],lights:data.lights};this.fleetCache.set(key,asset);return asset;
 }
 pruneFleet(keys){for(const key of this.fleetCache.keys())if(!keys.has(key))this.fleetCache.delete(key);}
 draw(opt={}){
  if(this.disposed)return false;this.resize();const w=this.canvas.width,h=this.canvas.height,ctx=this.ctx,m=this.matrices();
  const sunColor=stellarLightColor(opt.planet);this.solarLight=sunColor.some(v=>v!==1)&&!opt.hyper?sunColor:null;this.solarDirection=this.solarLight?C.norm(opt.planet.sun):null;
  if(this._surfaceSelection!==this.surfaceSelection)this.setSurfaceSelection(this.surfaceShip,this.surfaceSelection||[]);
  const image=ctx.createImageData(w,h),pixels=image.data,depth=new Float32Array(w*h);depth.fill(Infinity);
  for(let y=0;y<h;y++){const t=y/h;for(let x=0;x<w;x++){const k=(y*w+x)*4;pixels[k]=Math.round(10-4*t);pixels[k+1]=Math.round(17-5*t);pixels[k+2]=Math.round(25-7*t);pixels[k+3]=255;}}
  if(opt.ground)groundBackdrop(pixels,w,h,m,opt.ground);
  this._frame={w,h,m,pixels,depth,hidden:opt.fleet?null:opt.hidden};this.portColor=opt.lights==='off'?null:SHIP_LIGHTS[opt.lights]||SHIP_LIGHTS.white;
  const external=['hull','struct','plate','surfaceArmor','surfaceDevices','surfaceDetail','refHull','refStruct','refHatches','gen','shield','hyper','engine','refEngine','nozzle','hangar','fits','refFits','hatchOpen','hatchRay','preview','previewRef','previewFits','previewRefFits'];
  const inside=['plant','refPlant','interior'];
  if(opt.fleet){const eye=this.eye(),focal=h/(2*Math.tan((this.cam.fov||.72)/2)),shell=new Set(['hull','struct','plate','surfaceArmor','refHull','refStruct']);this.lodSkipped=0;for(const unit of opt.fleet){
   if(unit.dead||unit.hidden)continue;const a=this.fleetCache.get(unit.key);if(!a)continue;this.portColor=a.lights==='off'?null:SHIP_LIGHTS[a.lights]||SHIP_LIGHTS.white;
   const px=(a.length||a.bounds?.[3]-a.bounds?.[0]||300)*focal/Math.max(1,C.len(C.sub(unit.pos,eye)));if(opt.lod&&px<2.2){this.lodSkipped++;continue;}const lod=opt.lod&&px<44&&(!unit.turrets||a.surfaceTurrets),names=lod?external.filter(n=>shell.has(n)):external;
   const R=unit.rot||yawMatrix(unit.yaw||0),sx=unit.stretch||1,center=sx!==1&&a.bounds?[a.center[0]+a.bounds[3]*(sx-1),a.center[1],a.center[2]]:unit.center||a.center;
   const base={off:unit.pos,center:[center[0]/sx,center[1],center[2]],rot:mat3Mul(R,[sx,0,0,0,1,0,0,0,1])};
   const K=sx===1?linkSet(a,unit.links,{rot:R,off:unit.pos,center},unit.only):null;
   if(unit.piece){const {B,i}=unit.piece;for(const name of names){const l=B.lists[name],q=l?.runs[i],g=a.meshes[name]?.geo;if(q&&g)for(const [s,n,cell]of [[q[0],q[1],null],[q[2],q[3],{B,i}]])if(n)this.rasterMesh({...g,idx:l.idx.subarray(s,s+n),ni:n},name,1,null,{...base,both:true,cell});}continue;}/* 2026-12-25 a piece of a wreck: straight tears, no glow */
   for(const name of names)this.rasterLinks(K,a.meshes[name]?.geo,name,name==='hatchRay'?.5:1,null,base);
   if(!lod)for(const e of a.extra||[]){const door=a.doors.find(d=>d.name===e.name),delta=[0,0,0];if(door){const opening=fleetHatchOpening(unit,door,opt.mode);if(door.flap&&opening>0){this.rasterMesh(e.geo,'hull',1,null,flapPose(base,door.flap,opening));continue;}delta[door.axis]=door.side*door.travel*opening;}this.rasterMesh(e.geo,e.name.startsWith('ref')?'refFits':'hull',1,null,{...base,off:C.add(unit.pos,mat3Point(R,delta))});}
   if(!lod)for(const ray of a.rays||[])if(fleetHatchOpening(unit,ray,opt.mode)>0)this.rasterMesh(a.meshes[ray.name]?.geo,'hatchRay',.5,null,base);
   for(const foil of a.foils||[]){const pose=fleetFoilPose(a,unit,foil,center);for(const name of foil.meshes){const source=foil.kinds?.[name]||name;if(names.includes(source))this.rasterLinks(K&&linkSet(a,unit.links,pose,unit.only),a.meshes[name]?.geo,source,1,null,pose,name);}}
   if(!lod)for(const t of fleetTurretList(a,unit)){const v=C.sub(t.pivot,a.center),rest=t.restPivot||(a.turrets||[]).find(q=>q.mesh===t.mesh)?.pivot||t.pivot;
    this.rasterMesh(a.meshes[t.mesh]?.geo,t.mesh.startsWith('ref')?'refFits':'fits',1,null,{off:C.add(unit.pos,mat3Point(R,v)),center:rest,rot:mat3Mul(R,t.rot)});
   }
   for(const t of unit.targets||[])this.rasterMesh(a.meshes.trialTarget?.geo,'fits',1,null,{off:t.pos,center:[0,0,0],rot:t.rot||MAT3_I});
  }}
  else {
   const clip=opt.mode==='cut'?opt.clip:null,translucent=new Set(['hull','struct','plate','surfaceArmor','surfaceDevices','surfaceDetail','refHull','refStruct','refHatches','hatchOpen','hatchRay']);
   if(opt.mode==='xray'){
    /* 2026-12-06 the parts and zones are see-through here too (alpha below .99 writes no depth); as in the WebGL path the hull goes first and
       the parts last, so the parts keep their kind's colour on top */
    for(const name of external.filter(n=>translucent.has(n)))this.rasterMesh(this.meshes[name]?.geo,name,.20,clip);
    this.rasterMesh(this.meshes.armorPlates?.geo,'armorPlates',XRAY_SHELL_ALPHA,null);/* 2026-12-24 #205, without its lines */
    this.rasterMesh(this.meshes.zoneFill?.geo,'zoneFill',XRAY_ZONE_ALPHA,null);
    this.rasterMesh(this.meshes.zoneCmd?.geo,'zoneCmd',XRAY_COMMAND_ALPHA,null);
    this.rasterMesh(this.meshes.zoneArmor?.geo,'zoneArmor',XRAY_ARMOR_ALPHA,null);
    for(const name of [...external.filter(n=>!translucent.has(n)),...inside])this.rasterMesh(this.meshes[name]?.geo,name,XRAY_PART_ALPHA,clip);
   }else{const K=opt.links?linkSet(opt.links,opt.links.at,{rot:MAT3_I,off:this.off,center:[0,0,0]}):null;for(const name of [...external,...(opt.mode==='cut'?inside:[])])this.rasterLinks(K,this.meshes[name]?.geo,name,name==='hatchRay'?.5:1,clip);}
   if(opt.mode==='xray'){this.rasterMesh(this.meshes.zoneCrew?.geo,'zoneCrew',.16,null);this.rasterMesh(this.meshes.zonePick?.geo,'zonePick',.42,null);this.rasterMesh(this.meshes.platePick?.geo,'platePick',.42,null);}
   this.rasterMesh(this.meshes.thruster?.geo,'thruster',THRUSTER_ALPHA,null);
   this.rasterMesh(this.meshes.cutter?.geo,'cutter',.28,null);
   this.rasterMesh(this.meshes['placement-ghost']?.geo,'placement-ghost',.24,null);
  }
  ctx.putImageData(image,0,0);
  for(const name of opt.fleet?['fleetGrid','fleetOrders','fleetShots',...(opt.planet||opt.hyper||opt.sky?['trialBeams']:[])]:['grid',...(opt.mode==='cut'?['section']:[]),'symmetry','ghost','placement-repeat','placement-diagnostics','cutter','zones','zoneArmor','zoneDecks','verts','surfaces'])this.paintLines(name,name==='grid'||name==='fleetGrid'||name==='surfaces'||name==='trialBeams');
  delete this._frame;this.frames++;this._lastDrawOptions=opt;return true;
 }
 // One mesh of a unit whose links stand turned: without them, then each in its own place (as drawMesh).
 rasterLinks(K,g,name,alpha,clip,base,key=name){
  const body=!K?.only||K.only.includes(-1);if(!K?.moving[key]){if(body)this.rasterMesh(g,name,alpha,clip,base);return;}const F=this._frame,own=F.hidden;
  F.hidden={[name]:spanJoin(own?.[name],K.moving[key])};if(body)this.rasterMesh(g,name,alpha,clip,base);for(const l of K.list)if(l.rest[key]&&(!K.only||K.only.includes(l.i))){F.hidden={[name]:spanJoin(own?.[name],l.rest[key])};this.rasterMesh(g,name,alpha,clip,l);}F.hidden=own;
 }
 rasterMesh(g,name,alpha,clip,transform){
  if(!g?.ni)return;const colScale=REFERENCE_SHADED.has(name)||name==='refEngine'?2:1;const {w,h,m,pixels,depth}=this._frame,off=transform?.off||this.off,center=transform?.center||[0,0,0],R=transform?.rot||yawMatrix(transform?.yaw||0),M=m.VP;
  const projected=new Float32Array(g.n*4);
  for(let i=0;i<g.n;i++){const ax=g.pos[i*3]-center[0],ay=g.pos[i*3+1]-center[1],az=g.pos[i*3+2]-center[2],x=R[0]*ax+R[3]*ay+R[6]*az+off[0],y=R[1]*ax+R[4]*ay+R[7]*az+off[1],z=R[2]*ax+R[5]*ay+R[8]*az+off[2];const cw=M[3]*x+M[7]*y+M[11]*z+M[15],k=i*4;projected[k]=((M[0]*x+M[4]*y+M[8]*z+M[12])/cw+1)*w*.5;projected[k+1]=(1-(M[1]*x+M[5]*y+M[9]*z+M[13])/cw)*h*.5;projected[k+2]=(M[2]*x+M[6]*y+M[10]*z+M[14])/cw;projected[k+3]=cw;}
  const hidden = this._frame.hidden?.[name],cell=transform?.cell;
  let interval = 0;
  for(let t=0;t<g.ni;t+=3){
   if (hidden) {
    while (interval < hidden.length && t >= hidden[interval][0] + hidden[interval][1]) interval++;
    if (interval < hidden.length && t >= hidden[interval][0]) continue;
   }
   const a=g.idx[t],b=g.idx[t+1],c=g.idx[t+2],ai=a*4,bi=b*4,ci=c*4;
   if(projected[ai+3]<=0||projected[bi+3]<=0||projected[ci+3]<=0)continue;
   if(clip&&[0,1,2].some(ax=>g.pos[a*3+ax]>clip[ax]&&g.pos[b*3+ax]>clip[ax]&&g.pos[c*3+ax]>clip[ax]))continue;
   const ax=projected[ai],ay=projected[ai+1],bx=projected[bi],by=projected[bi+1],cx=projected[ci],cy=projected[ci+1];
   const det=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);if(!Number.isFinite(det)||Math.abs(det)<.001)continue;
   const back=transform?.both&&det>0;if(!clip&&!back&&(alpha===1||name==='armorPlates'||name==='platePick')&&det>0&&!['fits','refFits','previewFits','previewRefFits','hatchRay'].includes(name))continue;
   const x0=Math.max(0,Math.floor(Math.min(ax,bx,cx))),x1=Math.min(w-1,Math.ceil(Math.max(ax,bx,cx))),y0=Math.max(0,Math.floor(Math.min(ay,by,cy))),y1=Math.min(h-1,Math.ceil(Math.max(ay,by,cy)));if(x1<x0||y1<y0)continue;
   const nx=(g.nor[a*3]+g.nor[b*3]+g.nor[c*3])/381,ny=(g.nor[a*3+1]+g.nor[b*3+1]+g.nor[c*3+1])/381,nz=(g.nor[a*3+2]+g.nor[b*3+2]+g.nor[c*3+2])/381;
   // Normals follow the same full ship/turret rotation as the vertices.
   const wx=R[0]*nx+R[3]*ny+R[6]*nz,wy=R[1]*nx+R[4]*ny+R[7]*nz,wz=R[2]*nx+R[5]*ny+R[8]*nz;
   const portFace=name==='surfaceDevices'&&g.col[ai+3]===253&&g.col[bi+3]===253&&g.col[ci+3]===253;if(portFace&&!this.portColor)continue;
   const port=portFace&&this.portColor,light=Math.max(.24,Math.min(1.15,.48+wx*.20+wy*.48+wz*.12)),solar=this.solarLight&&!['nozzle','refEngine','hatchRay'].includes(name),direct=solar?Math.max(0,C.dot(C.norm([wx,wy,wz]),this.solarDirection))*.9:0,color=[0,1,2].map(j=>Math.min(255,Math.max(0,(g.col[ai+j]+g.col[bi+j]+g.col[ci+j])/3*(port?Math.max(light,this.portColor[j]):solar?.24+direct*this.solarLight[j]:light)*colScale)));if(back)for(let j=0;j<3;j++)color[j]*=.22;
   const inv=1/det,az=projected[ai+2],bz=projected[bi+2],cz=projected[ci+2];
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const u=((bx-x-.5)*(cy-y-.5)-(by-y-.5)*(cx-x-.5))*inv,v=((cx-x-.5)*(ay-y-.5)-(cy-y-.5)*(ax-x-.5))*inv,q=1-u-v;if(u<-.00001||v<-.00001||q<-.00001)continue;
    const z=u*az+v*bz+q*cz,ix=y*w+x;if(z< -1||z>1||z>depth[ix]+1e-6)continue;
    if(clip&&[0,1,2].some(j=>u*g.pos[a*3+j]+v*g.pos[b*3+j]+q*g.pos[c*3+j]>clip[j]))continue;
    if(cell&&!cell.B.has(cell.i,...[0,1,2].map(j=>u*g.pos[a*3+j]+v*g.pos[b*3+j]+q*g.pos[c*3+j])))continue;
    if(alpha>=.99)depth[ix]=z;const k=ix*4;pixels[k]=pixels[k]*(1-alpha)+color[0]*alpha;pixels[k+1]=pixels[k+1]*(1-alpha)+color[1]*alpha;pixels[k+2]=pixels[k+2]*(1-alpha)+color[2]*alpha;
   }
  }
 }
 paintLines(name,depthTest=false){
  const line=this.lines[name];if(!line?.pos?.length)return;const {m,w,h,depth}=this._frame,ctx=this.ctx;
  for(let i=0;i<line.pos.length;i+=6){const a=M4.xf(m.VP,[line.pos[i]+this.off[0],line.pos[i+1]+this.off[1],line.pos[i+2]+this.off[2]]),b=M4.xf(m.VP,[line.pos[i+3]+this.off[0],line.pos[i+4]+this.off[1],line.pos[i+5]+this.off[2]]);if(!a.every(Number.isFinite)||!b.every(Number.isFinite)||a[2]<-1||a[2]>1||b[2]<-1||b[2]>1)continue;const ax=(a[0]+1)*w/2,ay=(1-a[1])*h/2,bx=(b[0]+1)*w/2,by=(1-b[1])*h/2,k=i/3*4,col=line.col;
   ctx.strokeStyle=`rgba(${col[k]},${col[k+1]},${col[k+2]},${(col[k+3]??255)/255})`;ctx.lineWidth=1;
   if(!depthTest){ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);ctx.stroke();continue;}
   const steps=Math.min(1800,Math.ceil(Math.max(Math.abs(bx-ax),Math.abs(by-ay))));ctx.beginPath();let pen=false;
   for(let s=0;s<=steps;s++){const t=s/Math.max(1,steps),x=ax+(bx-ax)*t,y=ay+(by-ay)*t,z=a[2]+(b[2]-a[2])*t,ix=Math.floor(x),iy=Math.floor(y);if(ix<0||ix>=w||iy<0||iy>=h||z>depth[iy*w+ix]+1e-6){pen=false;continue;}if(pen)ctx.lineTo(x,y);else ctx.moveTo(x,y);pen=true;}ctx.stroke();
  }
 }
}

// ---------- light figures of the ground battle ----------
// 2026-12-26 (user「抽象的な地上作戦を実際の地上での動きに繋げて、AT-ATとAT-STを使い、兵員は軽く描写」): soldiers, vehicles and works as low solids of our own, all of a kind in one instanced draw, with the light of the fleet's
// models (pickLook), the ships' shadows and the haze of the land. view.setFigures([{m: name, n: count, d: Float32Array}]); [] clears.
// d holds FIGURE_STRIDE numbers for each: 0–2 the place under it (from the view's origin, as a fleet unit's pos), 3–5 forward, 6–8 up (the ground's normal; need not be square to forward), 9–11 length, height, width (m;
// FIGURES[m].size is the natural one), 12–14 colour (0…1), 15 phase (rad: figureStep says how far a round of it takes the figure), 16 swing (0 stands … 1 runs), 17 pose (1 kneels; a walker is let down on its legs),
// 18 fall (1 lies on the ground; the way it falls follows from its phase: leave that as it is), 19 fade (1 there … 0 gone, grain by grain).
// FIGURES[m]: {size, hip (its height, in shares of the figure's), legs: [{x, z, hip, off, amp}], n (points), tris, data: FIGURE_VERTEX numbers a point: x, y, z, shade, normal, how much of the colour it takes, then for a
// leg: its place in the step (rad), how far it swings (rad; 0: no leg), its hip's height, how far its knee bends}, made when first asked for. The model stands in x −.5…+.5 (forward), y 0…1, z −.5…+.5 (right).
const FIGURE_STRIDE = 20, FIGURE_VERTEX = 12, FIGURE_PIXELS = 2.6/* ★ no figure is drawn lower than this many pixels (up to 2.5 times its size), or soldiers far off would flicker away */;
// The solids are given in metres. o: [shade, share of the colour]; swung: the leg what follows belongs to; shadow: a box that stands for a part in the figure's shadow (up to eight: x0, y0, z0, x1, y1, z1, the leg, how far it leans back for each metre up).
function figureKit() {
  const V = [], legs = [], under = []; let leg = null, hip = 0;
  const tri = (a, b, c, o, from) => { const u = C.sub(b, a), v = C.sub(c, a), n = C.cross(u, v), l = C.len(n); if (!(l > 1e-9)) return; const m = C.mul(C.add(C.add(a, b), c), 1 / 3), out = C.dot(n, C.sub(m, from)) >= 0; for (const p of out ? [a, b, c] : [a, c, b]) V.push(p[0], p[1], p[2], o[0], ...C.mul(n, (out ? 1 : -1) / l), o[1], leg ? leg.off : 0, leg ? leg.amp : 0, leg ? leg.hip : hip, leg ? leg.bend : 0); };
  // Eight corners, numbered x + 2y + 4z; skip: the sides left out (0 −x, 1 +x, 2 −y, 3 +y, 4 −z, 5 +z).
  const hex = (P, o, skip = '') => { const m = C.mul(P.reduce(C.add), 1 / 8); [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]].forEach((f, i) => { if (skip.includes(i)) return; const [a, b, c, d] = f.map(k => P[k]); tri(a, b, c, o, m); tri(a, c, d, o, m); }); };
  // Between two rectangles [x0, x1, z0, z1] at two heights; between two [y0, y1, z0, z1] at two places along.
  const stack = (y0, a, y1, b, o, skip) => hex([0, 1, 2, 3, 4, 5, 6, 7].map(k => { const q = k & 2 ? b : a; return [q[k & 1], k & 2 ? y1 : y0, q[k & 4 ? 3 : 2]]; }), o, skip);
  const run = (x0, a, x1, b, o, skip) => hex([0, 1, 2, 3, 4, 5, 6, 7].map(k => { const q = k & 1 ? b : a; return [k & 1 ? x1 : x0, q[k & 2 ? 1 : 0], q[k & 4 ? 3 : 2]]; }), o, skip);
  // A round between two points, n sides; ends: which are closed (1 the first, 2 the second).
  const round = (a, b, ra, rb, n, o, ends = 3, bowl = false/* its inside is seen, not its outside */) => { const w = C.norm(C.sub(b, a)), u = C.norm(C.cross(w, Math.abs(w[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), v = C.cross(w, u), at = (c, r, i) => C.add(c, C.add(C.mul(u, r * Math.cos((i + .5) * 2 * Math.PI / n)), C.mul(v, r * Math.sin((i + .5) * 2 * Math.PI / n)))), m = C.mul(C.add(a, b), .5);
    for (let i = 0; i < n; i++) { const p = at(a, ra, i), q = at(a, ra, i + 1), r = at(b, rb, i + 1), s = at(b, rb, i), c = bowl ? C.add(m, C.mul(C.sub(C.mul(C.add(p, r), .5), m), 4)) : m; tri(p, q, r, o, c); tri(p, r, s, o, c); if (i > 1) { if (ends & 1) tri(at(a, ra, 0), at(a, ra, i - 1), at(a, ra, i), o, m); if (ends & 2) tri(at(b, rb, 0), at(b, rb, i - 1), at(b, rb, i), o, m); } } };
  // A limb between two joints, three-sided, without ends.
  const arm = (a, b, ra, rb, o) => { const w = C.norm(C.sub(b, a)), u = C.norm(C.cross(w, [0, 0, 1])), v = C.cross(u, w), m = C.mul(C.add(a, b), .5), at = (c, r, i) => C.add(c, C.add(C.mul(u, 1.3 * r * Math.sin(i * Math.PI / 1.5)), C.mul(v, 1.3 * r * Math.cos(i * Math.PI / 1.5)))); for (let i = 0; i < 3; i++) { tri(at(a, ra, i), at(a, ra, i + 1), at(b, rb, i + 1), o, m); tri(at(a, ra, i), at(b, rb, i + 1), at(b, rb, i), o, m); } };
  const swung = (l, f) => { leg = l; legs.push(l); f(); leg = null; };
  return {hex, stack, run, round, arm, swung, both: f => { f(1); f(-1); }, hips: h => { hip = h; }, shadow: (...q) => under.push(q), out: o => {
    const lo = [Infinity, 0, Infinity], hi = [-Infinity, 0, -Infinity]; for (let i = 0; i < V.length; i += FIGURE_VERTEX) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], V[i + k]); hi[k] = Math.max(hi[k], V[i + k]); }
    if (o.mid) for (const k of [0, 2]) { hi[k] = Math.max(hi[k], -lo[k]); lo[k] = -hi[k]; } const S = [0, 1, 2].map(k => hi[k] - (k === 1 ? 0 : lo[k])), mid = [(lo[0] + hi[0]) / 2, 0, (lo[2] + hi[2]) / 2], data = new Float32Array(V);
    for (let i = 0; i < V.length; i += FIGURE_VERTEX) { const n = [0, 1, 2].map(k => V[i + 4 + k] * S[k]), l = C.len(n); for (let k = 0; k < 3; k++) { data[i + k] = Math.max(k === 1 ? 0 : -.5, Math.min(k === 1 ? 1 : .5, (V[i + k] - mid[k]) / S[k])); data[i + 4 + k] = n[k] / l; } data[i + 10] = V[i + 10] / S[1]; }
    const near = new Float32Array(24), far = new Float32Array(24), away = new Float32Array(32); under.slice(0, 8).forEach((q, i) => { near.set([0, 1, 2].map(k => (q[k] - mid[k]) / S[k]), i * 3); far.set([0, 1, 2].map(k => (q[k + 3] - mid[k]) / S[k]), i * 3); const l = legs[q[6]], h = l ? l.hip : 0, k = q[7] || 0; near[i * 3] -= k * (h - (q[1] + q[4]) / 2) / S[0]; far[i * 3] -= k * (h - (q[1] + q[4]) / 2) / S[0]; away.set([l ? l.off : Math.PI / 2, l ? l.amp : 0, h / S[1], k], i * 4); });
    return {size: S, hip: hip / S[1], legs: legs.map(l => ({x: (l.x - mid[0]) / S[0], z: (l.z - mid[2]) / S[2], hip: l.hip / S[1], off: l.off, amp: l.amp})), n: V.length / FIGURE_VERTEX, tris: V.length / FIGURE_VERTEX / 3, data, lo: near, hi: far, away, lift: o.lift || 0, drop: (o.drop || 0) / S[1], bob: (o.bob || 0) / S[1], lean: o.lean || 0, lie: [(o.lie?.[0] ?? S[0] * .35) / S[0], (o.lie?.[1] ?? S[2] * .4) / S[2]], back: !!o.back}; }};
}
// A kit that draws in other units (f: how large one of them is).
const smaller = (K, f) => { const m = a => a.map(v => v * f); return {...K, round: (a, b, ra, rb, ...o) => K.round(m(a), m(b), ra * f, rb * f, ...o), stack: (y, a, z, b, ...o) => K.stack(y * f, m(a), z * f, m(b), ...o), run: (y, a, z, b, ...o) => K.run(y * f, m(a), z * f, m(b), ...o), shadow: (...q) => K.shadow(...m(q))}; };
const FIGURE_MAKERS = {
  // A soldier in a helmet, the rifle held before him.
  trooper(K) {
    const W = [1, 1], S = [.86, 1], D = [.14, .05], P = Math.PI; K.hips(.93);
    K.both(s => K.swung({x: 0, z: .11 * s, hip: .93, off: s > 0 ? 0 : P, amp: .56, bend: .20}, () => { K.stack(.50, [-.065, .075, s * .045, s * .165], .95, [-.095, .095, s * .012, s * .19], W, '23'); K.stack(.05, [-.075, .045, s * .05, s * .155], .52, [-.075, .085, s * .04, s * .17], S, '23'); K.run(-.10, [0, .12, s * .045, s * .165], .19, [0, .02, s * .045, s * .165], [.55, .8], '012'); K.shadow(-.09, 0, s * .1 - .07, .11, .93, s * .1 + .07, s > 0 ? 0 : 1); }));
    K.stack(.89, [-.115, .12, -.185, .185], 1.10, [-.10, .10, -.15, .15], D, '23'); K.stack(1.08, [-.115, .125, -.165, .165], 1.50, [-.10, .10, -.225, .225], W, '2'); K.stack(1.16, [-.24, -.10, -.13, .13], 1.46, [-.21, -.09, -.12, .12], [.5, .75], '12');
    K.stack(1.49, [-.085, .095, -.085, .085], 1.60, [-.135, .15, -.12, .12], D, '23'); K.stack(1.59, [-.14, .155, -.125, .125], 1.73, [-.145, .14, -.135, .135], W, '23'); K.stack(1.73, [-.145, .14, -.135, .135], 1.85, [-.08, .06, -.075, .075], W, '2'); K.run(.10, [1.655, 1.715, -.105, .105], .160, [1.66, 1.71, -.095, .095], D, '023');
    // The right hand at the grip, the left under the barrel.
    K.both(s => { const E = [s > 0 ? .01 : .10, 1.17, s * .27], H = s > 0 ? [.20, 1.23, .10] : [.40, 1.27, .05]; K.arm([-.02, 1.46, s * .25], E, .062, .052, W); K.arm(E, H, .052, .042, S); });
    K.run(-.12, [1.20, 1.33, .045, .10], .36, [1.26, 1.35, .045, .105], D, '012'); K.arm([.34, 1.31, .075], [.70, 1.31, .075], .026, .022, D); K.shadow(-.2, .88, -.24, .12, 1.52, .24); K.shadow(-.14, 1.5, -.13, .15, 1.85, .13); K.shadow(.1, 1.2, .0, .7, 1.34, .12);
    return K.out({mid: true, lift: .34, drop: .34, bob: .035, lean: .16, lie: [.13, .2], back: true});
  },
  // A thin machine of a soldier: a long bent head, a narrow chest, a pack.
  droid(K) {
    const W = [.95, 1], S = [.78, 1], D = [.16, .1], P = Math.PI; K.hips(.98);
    K.both(s => K.swung({x: 0, z: .10 * s, hip: .98, off: s > 0 ? 0 : P, amp: .5, bend: .16}, () => { K.stack(.50, [-.045, .05, s * .065, s * .135], .98, [-.055, .055, s * .06, s * .145], S, '23'); K.stack(.04, [-.05, .02, s * .07, s * .13], .52, [-.05, .055, s * .06, s * .14], W, '23'); K.run(-.09, [0, .08, s * .055, s * .145], .19, [0, .015, s * .05, s * .15], S, '012'); K.shadow(-.05, 0, s * .1 - .05, .06, .98, s * .1 + .05, s > 0 ? 0 : 1); }));
    K.stack(.93, [-.07, .07, -.155, .155], 1.06, [-.06, .06, -.09, .09], S, '2'); K.stack(1.05, [-.04, .04, -.05, .05], 1.20, [-.04, .04, -.05, .05], D, '23'); K.stack(1.18, [-.08, .09, -.10, .10], 1.50, [-.09, .11, -.19, .19], W); K.stack(1.20, [-.24, -.085, -.12, .12], 1.60, [-.22, -.085, -.10, .10], S, '1');
    K.stack(1.49, [-.02, .05, -.03, .03], 1.70, [0, .07, -.03, .03], D, '23'); K.hex([[-.05, 1.70, -.055], [.30, 1.52, -.05], [-.03, 1.90, -.045], [.28, 1.60, -.035], [-.05, 1.70, .055], [.30, 1.52, .05], [-.03, 1.90, .045], [.28, 1.60, .035]], W);
    K.both(s => { const E = [s > 0 ? -.02 : .08, 1.17, s * .24], H = s > 0 ? [.18, 1.23, .08] : [.40, 1.26, .04]; K.arm([-.01, 1.46, s * .21], E, .035, .032, W); K.arm(E, H, .032, .028, S); });
    K.run(-.06, [1.21, 1.31, .035, .085], .33, [1.24, 1.33, .035, .085], D, '012'); K.arm([.32, 1.29, .06], [.68, 1.29, .06], .022, .018, D); K.shadow(-.2, .92, -.18, .1, 1.5, .18); K.shadow(-.04, 1.5, -.05, .3, 1.9, .05); K.shadow(.1, 1.22, .02, .68, 1.32, .1);
    return K.out({mid: true, lift: .28, drop: .36, bob: .03, lean: .10, lie: [.12, .18], back: true});
  },
  // The heavy walker on four legs: a high long body, a short neck, a head that hangs before it.
  walker4(K) {
    const W = [1, 1], S = [.82, 1], T = [.62, 1], D = [.10, .1], J = [.5, .9], P = Math.PI; K.hips(13.4);
    [[14.5, 1, P * .5], [14.5, -1, P * 1.5], [3.2, 1, 0], [3.2, -1, P]].forEach(([x, s, off], i) => K.swung({x, z: 2.7 * s, hip: 13.4, off, amp: .23, bend: .05}, () => { const z = 2.75 * s, w = (a, b) => [x - a, x + a, z - b, z + b];
      K.stack(8.2, w(.9, .6), 14.4, w(1.2, .75), S, '23'); K.stack(6.4, w(1.3, .95), 8.5, w(1.3, .95), J, '23'); K.stack(2.0, w(1.05, .7), 6.6, w(.85, .55), W, '23'); K.stack(0, w(2.6, 2.61), 2.3, w(1.35, 1.2), T, '2'); K.shadow(x - 1.3, 0, z - .9, x + 1.3, 13.4, z + .9, i); }));
    K.run(0, [14.4, 20.2, -2.5, 2.5], 4.8, [13.5, 22.3, -3.5, 3.5], S, '1'); K.run(4.8, [13.5, 22.3, -3.5, 3.5], 12.6, [13.5, 22.7, -3.5, 3.5], W, '01'); K.run(12.6, [13.5, 22.7, -3.5, 3.5], 17.4, [14.6, 20.2, -2.5, 2.5], S, '0'); K.run(1.4, [12.0, 14.6, -2.5, 2.5], 15.9, [12.0, 14.6, -2.5, 2.5], [.34, 1], '3');
    K.run(17.4, [15.7, 18.9, -1.5, 1.5], 19.6, [15.7, 18.6, -1.5, 1.5], D, '01'); K.run(19.4, [15.0, 19.3, -2.1, 2.1], 23.2, [14.9, 19.2, -2.1, 2.1], W, '1'); K.run(23.2, [14.9, 19.2, -2.1, 2.1], 26, [14.7, 17.2, -1.55, 1.55], W, '0'); K.hex([[23.6, 18.15, -1.5], [25.6, 17.0, -1.3], [23.9, 18.85, -1.5], [25.9, 17.5, -1.3], [23.6, 18.15, 1.5], [25.6, 17.0, 1.3], [23.9, 18.85, 1.5], [25.9, 17.5, 1.3]], D, '02');
    K.both(s => { K.run(21.2, [15.9, 17.3, s * 2.05, s * 2.85], 23.4, [16.1, 17.1, s * 2.05, s * 2.75], T, s > 0 ? '04' : '05'); K.run(23.4, [16.45, 16.8, s * 2.2, s * 2.6], 26.4, [16.5, 16.75, s * 2.25, s * 2.55], D, '01'); K.run(23.2, [14.0, 14.8, s * .5, s * 1.2], 27.4, [14.25, 14.6, s * .7, s * 1.0], D, '03'); }); K.shadow(0, 13, -3.3, 17.4, 22.3, 3.3); K.shadow(17.4, 14.8, -2.1, 26, 19.2, 2.1);
    return K.out({lift: .10, drop: 5.5, lie: [4, 3.6]});
  },
  // A low walker on six legs with a cannon on its back.
  walker6(K) {
    const W = [1, 1], S = [.80, 1], T = [.6, 1], D = [.12, .1], P = Math.PI; K.hips(2.5);
    [-4.3, 0, 4.3].forEach((x, i) => K.both(s => K.swung({x, z: 2 * s, hip: 2.5, off: (i + (s > 0 ? 0 : 1)) % 2 ? P : 0, amp: .30, bend: 0}, () => { K.hex([0, 1, 2, 3, 4, 5, 6, 7].map(k => { const h = k & 2, a = k & 1 ? 1 : -1, o = k & 4 ? 1 : 0; return h ? [x + .55 * a, 3.0, s * (1.4 + .7 * o)] : [x + .38 * a, .5, s * (2.25 + .5 * o)]; }), S, '23'); K.stack(0, [x - .85, x + .85, s * 1.95, s * 3.05], .55, [x - .5, x + .5, s * 2.15, s * 2.85], T, '2'); K.shadow(x - .45, 0, s * 2.3 - .4, x + .45, 2.8, s * 2.3 + .4, i * 2 + (s > 0 ? 0 : 1)); })));
    K.run(-6.2, [2.2, 3.7, -1.5, 1.5], -4.2, [1.7, 4.2, -1.9, 1.9], S, '1'); K.run(-4.2, [1.7, 4.2, -1.9, 1.9], 3.4, [1.7, 4.2, -1.9, 1.9], W, '01'); K.run(3.4, [1.7, 4.2, -1.9, 1.9], 6.2, [2.0, 3.1, -1.3, 1.3], W, '0'); K.hex([[3.9, 3.62, -1.35], [5.5, 3.0, -1.1], [3.9, 4.02, -1.35], [5.6, 3.35, -1.1], [3.9, 3.62, 1.35], [5.5, 3.0, 1.1], [3.9, 4.02, 1.35], [5.6, 3.35, 1.1]], D);
    K.both(s => K.run(-3.6, [2.6, 3.3, s * 1.85, s * 2.0], 2.8, [2.6, 3.3, s * 1.85, s * 2.0], T)); K.stack(4.2, [-2.1, .5, -1.0, 1.0], 4.9, [-1.7, 0, -.7, .7], T, '2'); K.round([-1.6, 5.15, 0], [3.9, 5.35, 0], .32, .20, 6, S); K.both(s => K.round([5.4, 2.7, s * .9], [6.8, 2.7, s * .9], .12, .10, 4, D, 2)); K.shadow(-6.2, 1.8, -1.8, 6.0, 4.4, 1.8); K.shadow(-1.6, 4.8, -.4, 3.9, 5.4, .4);
    return K.out({lift: .14, drop: 1.2, bob: .04});
  },
  // The scout on two legs that bend backward: a head on hips.
  walker2(K) {
    const W = [1, 1], S = [.80, 1], T = [.6, 1], D = [.10, .1], P = Math.PI; K.hips(5.3);
    K.both(s => K.swung({x: 2.2, z: 1.2 * s, hip: 5.3, off: s > 0 ? 0 : P, amp: .33, bend: 0}, () => { const z = 1.2 * s;
      K.run(1.55, [4.6, 5.9, z - .32, z + .32], 2.95, [4.5, 6.0, z - .32, z + .32], T); K.hex([0, 1, 2, 3, 4, 5, 6, 7].map(k => { const h = k & 2, a = k & 1, o = k & 4 ? .26 : -.26; return h ? [a ? 2.75 : 1.85, 5.2, z + o] : [a ? 1.65 : .75, 2.55, z + o * .85]; }), S, '23'); K.hex([0, 1, 2, 3, 4, 5, 6, 7].map(k => { const h = k & 2, a = k & 1, o = k & 4 ? .22 : -.22; return h ? [a ? 1.75 : .70, 2.75, z + o] : [a ? 3.0 : 2.3, .75, z + o]; }), W, '23');
      K.stack(.42, [1.9, 3.3, z - .5, z + .5], .95, [2.25, 3.0, z - .32, z + .32], T, '2'); K.stack(0, [1.35, 4.35, z - .95, z + .95], .45, [1.65, 3.95, z - .75, z + .75], S, '2'); const l = s > 0 ? 0 : 1; K.shadow(1.3, 2.5, z - .26, 2.2, 5.6, z + .26, l, -.415); K.shadow(1.55, .5, z - .24, 2.4, 2.8, z + .24, l, .71); K.shadow(1.6, 0, z - .8, 4.1, .6, z + .8, l); }));
    K.stack(5.0, [1.5, 3.1, -.95, .95], 6.3, [1.6, 3.3, -.75, .75], D); K.run(1.6, [6.5, 8.5, -1.15, 1.15], 2.5, [6.1, 9.0, -1.35, 1.35], S, '1'); K.run(2.5, [6.1, 9.0, -1.35, 1.35], 3.9, [6.1, 9.1, -1.35, 1.35], W, '01'); K.run(3.9, [6.1, 9.1, -1.35, 1.35], 4.9, [6.35, 7.7, -1.0, 1.0], W, '0'); K.both(s => K.hex([[4.12, 8.12, s * .28], [4.62, 7.55, s * .26], [4.22, 8.58, s * .28], [4.72, 7.95, s * .26], [4.12, 8.12, s * .92], [4.62, 7.55, s * .82], [4.22, 8.58, s * .92], [4.72, 7.95, s * .82]], D));
    K.both(s => { K.run(2.6, [7.1, 7.9, s * 1.3, s * 1.75], 4.0, [7.2, 7.8, s * 1.3, s * 1.68], T); K.run(4.0, [7.4, 7.6, s * 1.4, s * 1.58], 4.9, [7.42, 7.58, s * 1.42, s * 1.56], D, '0'); }); K.run(4.3, [6.15, 6.75, -.35, .35], 5.0, [6.25, 6.7, -.28, .28], T, '0'); K.both(s => K.run(5.0, [6.42, 6.6, s * .08, s * .24], 5.9, [6.44, 6.58, s * .09, s * .23], D, '0')); K.shadow(1.6, 6.2, -1.3, 4.7, 8.9, 1.3); K.shadow(1.5, 5, -1.4, 3, 6.2, 1.4);
    return K.out({lift: .20, drop: 1.7, bob: .12, lie: [1.5, 1.6]});
  },
  // A flat hull that floats over the ground, a turret on it.
  tank(K) {
    const W = [1, 1], S = [.78, 1], T = [.58, 1], D = [.12, .1];
    K.run(-3.5, [.75, 1.55, -1.25, 1.25], -2.6, [.45, 1.75, -1.35, 1.35], S, '1'); K.run(-2.6, [.45, 1.75, -1.35, 1.35], 1.3, [.45, 1.65, -1.35, 1.35], W, '01'); K.run(1.3, [.45, 1.65, -1.35, 1.35], 3.6, [.55, .85, -1.0, 1.0], W, '0');
    K.both(s => { K.run(-3.3, [.35, 1.15, s * 1.3, s * 1.95], 1.9, [.35, 1.15, s * 1.3, s * 1.95], S, '1'); K.run(1.9, [.35, 1.15, s * 1.3, s * 1.95], 3.4, [.45, .75, s * 1.35, s * 1.75], S, '0'); K.run(-3.0, [.22, .37, s * 1.4, s * 1.85], 1.7, [.22, .37, s * 1.4, s * 1.85], D, '3'); });
    K.round([-.7, 1.7, 0], [-.7, 2.35, 0], 1.15, .8, 8, W, 2); K.stack(2.33, [-1.2, -.6, -.35, .35], 2.6, [-1.1, -.7, -.25, .25], T, '2'); K.run(.0, [1.85, 2.2, -.3, .3], .6, [1.9, 2.15, -.22, .22], T, '0'); K.round([.55, 2.03, 0], [3.2, 2.03, 0], .13, .10, 6, D, 2); K.round([3.1, 2.03, 0], [3.5, 2.03, 0], .16, .16, 6, S);
    K.shadow(-3.5, .4, -1.95, 1.9, 1.3, 1.95); K.shadow(1.9, .5, -1.7, 3.5, .9, 1.7); K.shadow(-1.6, 1.3, -.95, .4, 2.4, .95); K.shadow(.4, 1.9, -.13, 3.5, 2.16, .13);
    return K.out({lie: [2, 1.3]});
  },
  // 2026-12-28 The light carrier (Chariot LAVr) without a turret: a wedge of a nose, a raised body with a flat roof, two engine pods on each side of the hatch at its back.
  carrier(K) {
    const W = [1, 1], S = [.8, 1], T = [.62, 1], D = [.12, .1], G = [1, .12];
    K.run(-4.6, [.55, 1.45, -1.5, 1.5], .6, [.4, 1.5, -2.0, 2.0], S, '1'); K.run(.6, [.4, 1.5, -2.0, 2.0], 5.2, [.75, 1.0, -.85, .85], W, '0'); K.run(-4.2, [.25, .55, -1.0, 1.0], 1.6, [.25, .42, -1.2, 1.2], D, '3');
    K.run(-4.6, [1.45, 2.95, -.95, .95], -2.4, [1.45, 3.15, -1.05, 1.05], S, '12'); K.stack(1.45, [-2.4, 1.6, -1.6, 1.6], 3.15, [-2.4, .6, -1.05, 1.05], W, '02'); K.hex([[1.58, 1.48, -1.45], [2.9, 1.27, -1.1], [.6, 3.13, -1.0], [.75, 3.05, -.95], [1.58, 1.48, 1.45], [2.9, 1.27, 1.1], [.6, 3.13, 1.0], [.75, 3.05, .95]], D, '0');
    K.stack(3.13, [-1.3, -.1, -.6, .6], 3.35, [-1.0, -.4, -.35, .35], T, '2'); K.run(-4.72, [1.0, 2.7, -.7, .7], -4.6, [.95, 2.75, -.75, .75], D, '1');
    K.both(s => { for (const y of [1.55, 2.4]) { K.round([-4.9, y, s * 1.45], [-2.6, y, s * 1.45], .42, .42, 6, T, 0); K.round([-2.6, y, s * 1.45], [-1.5, y, s * 1.4], .42, .08, 6, T, 0); K.round([-4.9, y, s * 1.45], [-4.86, y, s * 1.45], .42, .42, 6, G, 1); } });
    K.shadow(-4.6, .5, -1.7, .6, 1.5, 1.7); K.shadow(.6, .5, -1.6, 3.2, 1.3, 1.6); K.shadow(3.2, .7, -1.0, 5.2, 1.1, 1.0); K.shadow(-4.6, 1.45, -1.0, .9, 3.15, 1.0); K.shadow(-4.8, 1.2, 1.0, -2.2, 2.8, 1.85); K.shadow(-4.8, 1.2, -1.85, -2.2, 2.8, -1.0);
    return K.out({lie: [2.6, 1.5]});
  },
  // Six wheels, a wedge of a hull, a small turret.
  wheeled(K) {
    const W = [1, 1], S = [.8, 1], T = [.58, 1], D = [.10, .05];
    for (const x of [-2.5, -.2, 2.2]) K.both(s => { K.round([x, .68, s * 1.05], [x, .68, s * 1.60], .68, .68, 8, D, 3); K.round([x, .68, s * 1.60], [x, .68, s * 1.66], .34, .28, 6, T, 2); });
    K.run(-3.6, [1.0, 2.1, -1.15, 1.15], -2.9, [.85, 2.35, -1.3, 1.3], S, '1'); K.run(-2.9, [.85, 2.35, -1.3, 1.3], 1.4, [.8, 2.25, -1.3, 1.3], W, '01'); K.run(1.4, [.8, 2.25, -1.3, 1.3], 3.6, [.95, 1.4, -1.0, 1.0], W, '0'); K.hex([[2.0, 1.98, -.8], [2.75, 1.68, -.75], [2.0, 2.14, -.8], [2.8, 1.82, -.75], [2.0, 1.98, .8], [2.75, 1.68, .75], [2.0, 2.14, .8], [2.8, 1.82, .75]], D);
    K.round([-.9, 2.25, 0], [-.9, 2.8, 0], .85, .6, 8, W, 2); K.round([-.3, 2.52, 0], [2.0, 2.56, 0], .10, .08, 6, D, 2); K.shadow(-3.4, .8, -1.3, 1.6, 2.3, 1.3); K.shadow(1.6, .8, -1.15, 3.5, 1.7, 1.15); K.shadow(-3.1, 0, 1.0, 2.8, 1.0, 1.6); K.shadow(-3.1, 0, -1.6, 2.8, 1.0, -1.0); K.shadow(-1.6, 2.2, -.7, -.2, 2.8, .7); K.shadow(-.3, 2.44, -.1, 2, 2.64, .1);
    return K.out({lie: [2, 1.2]});
  },
  // One that rides a long thin craft close over the ground.
  speeder(K) {
    const W = [1, 1], S = [.8, 1], T = [.5, .8], D = [.12, .05];
    K.run(-1.35, [.55, .85, -.22, .22], -.5, [.45, .92, -.26, .26], T, '1'); K.run(-.5, [.45, .92, -.26, .26], .45, [.45, .8, -.17, .17], T, '0'); K.run(.45, [.52, .7, -.12, .12], .95, [.55, .68, -.1, .1], T, '0'); K.both(s => { K.run(.75, [.57, .65, s * .1, s * .17], 1.65, [.57, .64, s * .19, s * .25], S); K.run(1.2, [.35, .85, s * .17, s * .21], 1.62, [.42, .8, s * .21, s * .25], T); K.stack(.45, [-.2, .05, s * .2, s * .36], .62, [-.2, .05, s * .16, s * .3], D); });
    K.both(s => { K.hex([0, 1, 2, 3, 4, 5, 6, 7].map(k => { const f = k & 1, u = k & 2 ? 1 : 0, o = k & 4 ? 1 : 0; return f ? [.18, .72 + .17 * u, s * (.16 + .14 * o)] : [-.42, .88 + .2 * u, s * (.05 + .16 * o)]; }), W); K.stack(.45, [-.02, .12, s * .17, s * .29], .82, [.02, .2, s * .16, s * .29], W, '3'); K.hex([0, 1, 2, 3, 4, 5, 6, 7].map(k => { const f = k & 1, u = k & 2 ? 1 : 0, o = k & 4 ? 1 : 0; return f ? [.46, .86 + .08 * u, s * (.17 + .08 * o)] : [-.02, 1.28 + .13 * u, s * (.17 + .1 * o)]; }), S, '01'); K.run(.36, [.8, .95, s * .12, s * .3], .42, [.8, .95, s * .12, s * .3], D); });
    K.hex([[-.45, .92, -.17], [-.2, .9, -.17], [-.17, 1.42, -.22], [.07, 1.36, -.22], [-.45, .92, .17], [-.2, .9, .17], [-.17, 1.42, .22], [.07, 1.36, .22]], W); K.stack(1.42, [-.1, .16, -.125, .125], 1.57, [-.12, .15, -.135, .135], W, '3'); K.stack(1.57, [-.12, .15, -.135, .135], 1.69, [-.06, .07, -.075, .075], W, '2'); K.run(.12, [1.49, 1.55, -.1, .1], .168, [1.495, 1.545, -.09, .09], D, '0');
    K.shadow(-1.35, .45, -.24, .45, .9, .24); K.shadow(.45, .5, -.22, 1.65, .75, .22); K.shadow(-.45, .9, -.2, .1, 1.4, .2); K.shadow(-.12, 1.4, -.13, .16, 1.69, .13);
    return K.out({lie: [.5, .3]});
  },
  // A low work of eight sides with a slit about it and a turret with two barrels.
  // 2026-12-26 The fortress a siege is fought for (user「惑星の要塞を守っていて」): a square bastion with sloping walls and four corner towers, the keep in the middle and its gun. Drawn at half its size (60 m square).
  keep(K) {
    const W = [1, 1], S = [.82, 1], T = [.6, 1], D = [.09, 0];
    K.stack(0, [-14.5, 14.5, -14.5, 14.5], 3.3, [-12.4, 12.4, -12.4, 12.4], S); K.stack(3.3, [-12.6, 12.6, -12.6, 12.6], 4, [-12.6, 12.6, -12.6, 12.6], W); K.stack(4, [-7, 5, -6, 6], 5, [-6.6, 4.6, -5.6, 5.6], D); K.stack(5, [-7.6, 5.6, -6.6, 6.6], 6.9, [-5.8, 3.8, -4.8, 4.8], W);
    for (const x of [-10.4, 10.4]) K.both(s => { K.stack(3.6, [x - 2.7, x + 2.7, s * 10.4 - 2.7, s * 10.4 + 2.7], 5.6, [x - 2.1, x + 2.1, s * 10.4 - 2.1, s * 10.4 + 2.1], T); });
    K.round([-1, 6.9, 0], [-1, 9, 0], 2.7, 1.9, 8, T); K.both(s => K.round([.6, 8, s * .75], [8, 8.3, s * .75], .32, .24, 6, D)); K.run(13.3, [0, 2.6, -2, 2], 14.6, [0, 2.2, -1.7, 1.7], D);
    K.shadow(-14, 0, -14, 14, 3.9, 14); K.shadow(-7, 4, -6, 5, 6.9, 6); K.shadow(-13, 3.9, -13, -8, 5.6, -8); K.shadow(8, 3.9, -13, 13, 5.6, -8); K.shadow(-13, 3.9, 8, -8, 5.6, 13); K.shadow(8, 3.9, 8, 13, 5.6, 13); K.shadow(-3, 6.9, -2, 1, 9, 2);
    return K.out({mid: true});
  },
  // 2026-12-27 (docs/army-doctrine-2026-12-27.md) What a fortress is stormed for, in metres. The orbital gun: the ball ion gun of the armament list at 3.5 times its size (a ball of 130 m, one barrel), sunk to its belt in a round pit.
  orbitgun(K) { K = smaller(K, .1);
    const W = [1, 1], S = [.82, 1], T = [.6, 1], D = [.09, 0], ring = [[-52, 39], [-26, 59.6], [0, 65], [26, 59.6], [45, 47], [58, 29.3], [65, 4]], c = 40, u = [.5, .8660254, 0], at = (l, q = 0, z = 0) => [u[0] * l - u[1] * q, c + u[1] * l + u[0] * q, z];
    K.round([0, 0, 0], [0, 16, 0], 92, 84, 16, S); K.round([0, 16, 0], [0, 18, 0], 80, 80, 16, D, 2); for (let i = 0; i < 6; i++) { const [y0, r0] = ring[i], [y1, r1] = ring[i + 1]; if (c + y1 > 14) K.round([0, Math.max(10, c + y0), 0], [0, c + y1, 0], r0, r1, 16, i % 2 ? W : [.94, 1], i === 5 ? 2 : c + y0 < 15 ? 1 : 0); }
    K.both(s => { K.stack(12, [-20, 20, s * 62, s * 84], 58, [-13, 13, s * 64, s * 78], T, '2'); K.round([0, 42, s * 60], [0, 42, s * 82], 13, 11, 10, D, s > 0 ? 2 : 2); }); K.round(at(50), at(82), 30, 23, 12, S); K.round(at(80), at(178), 15, 13, 10, T, 0); K.round(at(172), at(188), 19, 19, 10, D); for (const l of [104, 128, 152]) K.round(at(l), at(l + 6), 18, 18, 10, S);
    K.shadow(-84, 0, -84, 84, 16, 84); K.shadow(-46, 16, -60, 46, 98, 60); K.shadow(40, 100, -14, 72, 150, 14); K.shadow(66, 150, -14, 96, 200, 14); return K.out({mid: true});
  },
  // The planetary shield generator from far off: a dish 240 m across on two arms, tilted by 28°, on a round fort with four masts and a tower (data/ground-sites/shield_generator.json.gz).
  shielddish(K) { K = smaller(K, .1);
    const W = [1, 1], S = [.82, 1], T = [.6, 1], D = [.2, .2], at = t => [.46947 * t, 156 + .88295 * t, 0];
    K.round([0, 0, 0], [0, 34, 0], 112, 98, 16, S); K.round([0, 34, 0], [0, 58, 0], 92, 80, 16, W, 2); K.round([0, 58, 0], [0, 88, 0], 58, 50, 12, S, 2);
    K.both(s => K.stack(70, [-22, 22, s * 40, s * 58], 168, [-11, 11, s * 44, s * 56], T)); K.round(at(-20), at(16), 20, 26, 10, T);
    K.round(at(14), at(27.5), 26, 60, 16, S, 1); K.round(at(27.5), at(68), 60, 120, 16, W, 0); K.round(at(67.9), at(30), 120, 60, 16, [.8, 1], 0, true); K.round(at(30), at(17), 60, 22, 16, [.68, 1], 0, true); K.round(at(15.5), at(17), 22, 22, 16, [.4, 1], 2); K.round(at(17), at(122), 3, 3, 6, D, 2); K.round(at(82), at(108), 10, 10, 8, T);
    for (let i = 0; i < 4; i++) { const a = (i + .5) * Math.PI / 2, x = 118 * Math.cos(a), z = 118 * Math.sin(a); K.round([x, 0, z], [x, 118, z], 13, 7, 6, T); } K.round([-47, 0, 113], [-47, 116, 113], 9, 9, 8, S, 1); K.round([-47, 104, 113], [-47, 130, 113], 20, 12, 10, W);
    K.shadow(-104, 0, -104, 104, 34, 104); K.shadow(-60, 34, -60, 60, 88, 60); K.shadow(-22, 80, -58, 22, 170, 58); K.shadow(-60, 170, -110, 100, 215, 110); K.shadow(-66, 0, 95, -28, 130, 132); return K.out({mid: true});
  },
  // An anti-vehicle battery: a turret with two long barrels on a sloping ring of armour.
  battery(K) {
    const W = [1, 1], S = [.82, 1], T = [.6, 1], D = [.09, 0];
    K.round([0, 0, 0], [0, 2.2, 0], 8, 6.6, 10, S, 1); K.round([0, 2.2, 0], [0, 2.5, 0], 6.4, 6.4, 10, D, 2); K.run(-4, [2.5, 5.6, -3.4, 3.4], 2, [2.5, 6.6, -3.6, 3.6], W); K.run(2, [2.5, 6.6, -3.6, 3.6], 4.6, [2.8, 4.6, -2.8, 2.8], S, '0'); K.run(-5.6, [3, 5, -2.4, 2.4], -4, [2.7, 5.4, -3, 3], T, '1');
    K.both(s => { K.round([3, 4.3, s * 1.4], [6.4, 4.4, s * 1.4], .62, .55, 8, T, 2); K.round([6.2, 4.4, s * 1.4], [11.6, 4.6, s * 1.4], .36, .3, 6, D, 2); }); K.shadow(-6.6, 0, -6.6, 6.6, 2.3, 6.6); K.shadow(-4, 2.3, -3.5, 3.6, 6.2, 3.5); K.shadow(3.6, 4, -1.8, 11.6, 4.9, 1.8); return K.out({mid: true});
  },
  // An anti-air position: four short barrels raised to the sky on a turntable in a ring of armour, with a dish beside them.
  flak(K) {
    const W = [1, 1], S = [.82, 1], T = [.6, 1], D = [.09, 0], up = (x, y, z, l) => [x + l * .64, y + l * .77, z];
    K.round([0, 0, 0], [0, 1.1, 0], 6, 5, 10, S, 1); K.round([0, 1.1, 0], [0, 1.3, 0], 4.8, 4.8, 10, D, 2); K.round([0, 1.3, 0], [0, 2, 0], 3, 2.6, 8, T, 2); K.run(-1.8, [2, 4.2, -1.3, 1.3], 1.2, [2, 3.6, -1.3, 1.3], W, '01');
    K.both(s => { K.run(-1.2, [2, 4.4, s * 1.3, s * 2], 1.4, [2, 3.8, s * 1.3, s * 2], S, '01'); for (const z of [1.45, 2.4]) K.round(up(-.4, 3.4, s * z, 0), up(-.4, 3.4, s * z, 5), .24, .17, 6, D, 2); }); K.round([-2.6, 2, 0], [-2.6, 4.6, 0], .2, .2, 6, T); K.round([-2.6, 4.6, 0], [-2.1, 5, 0], .3, 1.1, 8, S, 2);
    K.shadow(-5, 0, -5, 5, 1.2, 5); K.shadow(-1.8, 1.3, -2, 1.4, 4.2, 2); K.shadow(-.4, 3.4, -2.6, 2.8, 7, 2.6); return K.out({mid: true});
  },
  fort(K) {
    const W = [1, 1], S = [.82, 1], T = [.6, 1], D = [.07, 0];
    K.round([0, 0, 0], [0, 1.35, 0], 4.75, 4.1, 8, S, 0); K.round([0, 1.35, 0], [0, 1.68, 0], 3.75, 3.75, 8, D, 0); K.round([0, 1.68, 0], [0, 2.3, 0], 4.25, 3.3, 8, W); K.round([0, 2.3, 0], [0, 2.55, 0], 1.9, 1.8, 8, T, 0); K.round([0, 2.55, 0], [0, 3.6, 0], 1.65, 1.15, 8, W);
    K.both(s => { K.run(.9, [2.85, 3.3, s * .3, s * .85], 1.8, [2.9, 3.22, s * .35, s * .78], T, '0'); K.round([1.7, 3.06, s * .56], [4.2, 3.12, s * .56], .16, .13, 6, D, 2); }); K.run(3.2, [0, 1.3, -.75, .75], 4.5, [0, 1.2, -.75, .75], T, '02');
    K.shadow(-4.1, 0, -2, 4.1, 2.2, 2); K.shadow(-2, 0, -4.1, 2, 2.2, 4.1); K.shadow(-3.1, 0, -3.1, 3.1, 2.2, 3.1); K.shadow(-1.3, 2.2, -1.3, 1.3, 3.55, 1.3); K.shadow(1.3, 2.9, .4, 4.2, 3.25, .72); K.shadow(1.3, 2.9, -.72, 4.2, 3.25, -.4);
    return K.out({mid: true});
  },
  // A landing craft: a box of a hold, a sloped bow with its windows, an engine on either side, four short legs.
  shuttle(K) {
    const W = [1, 1], S = [.8, 1], T = [.58, 1], D = [.09, .05], B = [.35, .2];
    K.run(-6.2, [1.5, 4.4, -2.0, 2.0], -5.2, [1.1, 4.9, -2.3, 2.3], S, '1'); K.run(-5.2, [1.1, 4.9, -2.3, 2.3], 3.0, [1.1, 4.9, -2.3, 2.3], W, '01'); K.run(3.0, [1.1, 4.9, -2.3, 2.3], 7.4, [1.5, 2.5, -1.5, 1.5], W, '0'); K.hex([[3.6, 4.1, -1.7], [5.4, 3.15, -1.55], [3.6, 4.68, -1.7], [5.6, 3.65, -1.55], [3.6, 4.1, 1.7], [5.4, 3.15, 1.55], [3.6, 4.68, 1.7], [5.6, 3.65, 1.55]], D);
    K.both(s => { K.run(-5.6, [2.6, 4.3, s * 2.9, s * 4.5], -1.8, [2.5, 4.5, s * 2.8, s * 4.6], S, '1'); K.run(-1.8, [2.5, 4.5, s * 2.8, s * 4.6], .8, [2.8, 4.1, s * 3.0, s * 4.3], S, '0'); K.run(.78, [2.9, 4.0, s * 3.1, s * 4.2], .86, [2.9, 4.0, s * 3.1, s * 4.2], D, '0'); K.run(-6.1, [2.8, 4.1, s * 3.1, s * 4.3], -5.6, [2.7, 4.2, s * 3.0, s * 4.4], B, '1'); K.run(-4.2, [3.1, 3.7, s * 2.2, s * 3.0], -1.2, [3.1, 3.7, s * 2.2, s * 3.0], T, '45');
      for (const x of [-4.2, 3.0]) { K.stack(.18, [x - .16, x + .16, s * 1.75, s * 2.05], 1.3, [x - .25, x + .25, s * 1.5, s * 2.0], T, '23'); K.stack(0, [x - .6, x + .6, s * 1.45, s * 2.35], .2, [x - .45, x + .45, s * 1.55, s * 2.25], T, '2'); } K.shadow(-6.1, 2.6, s > 0 ? 2.8 : -4.6, .8, 4.4, s > 0 ? 4.6 : -2.8); });
    K.stack(4.9, [-4.6, 1.8, -1.2, 1.2], 5.4, [-4.2, 1.0, -.8, .8], T, '2'); K.shadow(-6.1, 1.2, -2.3, 3.2, 4.9, 2.3); K.shadow(3.2, 1.4, -1.9, 5.4, 3.9, 1.9); K.shadow(5.4, 1.5, -1.6, 7.4, 2.8, 1.6); for (const x of [-4.2, 3.0]) K.shadow(x - .5, 0, -2.2, x + .5, .9, 2.2);
    return K.out({lie: [3, 3]});
  },
  // 2026-12-27 The machines of the Clone Wars armies, each at the size of its design (the two longest at half of it): from afar a platoon is told by its outline, the designs themselves are drawn close by.
  // The droids' tank: a broad shovel of a foot, a body that leans back from it, a round turret behind with a long gun, a gun on either arm.
  aat(K) {
    const W = [1, 1], S = [.82, 1], T = [.6, 1], D = [.12, .1];
    K.both(s => { const cut = [[0, .5, 4.88, .5, 1.85, 1.0], [2.3, .45, 4.15, .5, 1.6, .95], [3.9, .45, 1.9, .6, 1.25, .9]], at = i => { const [z, x0, x1, lo, back, nose] = cut[i]; return [[x0, lo, s * z], [x1, lo, s * z], [x0, back, s * z], [x1 - .25, nose, s * z]]; }; K.hex([...at(0), ...at(1)], S, '45'); K.hex([...at(1), ...at(2)], S, '4'); });
    K.run(-2.5, [2.85, 3.9, -1.0, 1.0], 1.2, [1.2, 3.9, -1.2, 1.2], W, '01'); K.run(1.2, [1.2, 3.9, -1.2, 1.2], 3.4, [1.2, 1.7, -.6, .6], W, '0'); K.hex([[1.9, 3.1, -.5], [2.7, 2.25, -.45], [1.9, 3.5, -.5], [2.85, 2.5, -.45], [1.9, 3.1, .5], [2.7, 2.25, .45], [1.9, 3.5, .5], [2.85, 2.5, .45]], T, '02'); K.stack(3.88, [-1.6, 1.1, -1.0, 1.0], 4.25, [-1.2, .5, -.6, .6], S, '2');
    K.run(-4.5, [3.0, 3.8, -.95, .95], -2.4, [2.75, 3.95, -1.2, 1.2], T, '1'); K.round([-3.35, 3.92, 0], [-3.35, 4.68, 0], 1.62, 1.4, 8, W, 1); K.round([-3.35, 4.68, 0], [-3.35, 5.13, 0], 1.4, .6, 8, S, 2);
    K.run(-2.1, [4.1, 4.8, -.55, .55], -.1, [4.3, 4.7, -.28, .28], W, '0'); K.round([-.15, 4.5, 0], [3.95, 4.5, 0], .15, .13, 5, D, 2);
    K.both(s => { K.arm([-2.2, 3.4, s * 1.35], [.7, 1.65, s * 1.75], .42, .36, T); K.round([-.6, 3.45, s * 1.0], [-.6, 3.47, s * 2.5], .42, .28, 5, S, 0); K.run(-1.1, [3.2, 3.75, s * 2.4, s * 2.95], .2, [3.3, 3.7, s * 2.45, s * 2.9], W); K.arm([.2, 3.5, s * 2.68], [1.6, 3.5, s * 2.68], .11, .08, D); });
    K.shadow(.4, .5, -3.8, 2.4, 1.4, 3.8); K.shadow(2.4, .5, -2.3, 4.5, 1.2, 2.3); K.shadow(-1.2, 1.8, -1.1, 2, 3.9, 1.1); K.shadow(-4.6, 2.9, -1.4, -2, 4.9, 1.4); K.shadow(-2, 4.3, -.2, 3.9, 4.7, .2); K.shadow(-1.1, 3.2, -2.95, .4, 3.75, 2.95);
    return K.out({lie: [3, 2.6]});
  },
  // The droids' carrier, at half its size: broad flanks behind, a high rounded back over the front, a round hatch in its face and a gun on either side of it.
  mtt(K) {
    const W = [1, 1], S = [.84, 1], T = [.62, 1], D = [.12, .1];
    K.stack(.36, [-7.75, 1.7, -2.66, 2.66], 1.2, [-7.5, .9, -2.6, 2.6], T, '3'); K.stack(1.2, [-7.5, .9, -2.6, 2.6], 3.6, [-6.2, -2.1, -1.6, 1.6], S, '2'); K.stack(3.55, [-6.1, -.8, -1.45, 1.45], 4.45, [-5.6, -.8, -1.1, 1.1], T, '2');
    K.stack(.5, [-1.5, 4.3, -1.2, 1.2], 4.5, [-1.2, 4.7, -1.4, 1.4], W, '3'); K.stack(4.5, [-1.2, 4.7, -1.4, 1.4], 5.55, [-.7, 4.3, -1.15, 1.15], W, '23'); K.stack(5.55, [-.7, 4.3, -1.15, 1.15], 6.17, [-.1, 3.4, -.55, .55], W, '2'); K.stack(4.25, [4.4, 4.95, -1.2, 1.2], 4.55, [4.4, 4.85, -1.2, 1.2], D, '0');
    K.round([4.2, 2.85, 0], [5.2, 2.7, 0], 1.6, 1.55, 8, D, 2); K.round([5.2, 2.7, 0], [6.0, 2.6, 0], 1.38, .75, 8, W, 2); K.stack(.4, [3.6, 5.6, -1.0, 1.0], 1.4, [3.6, 5.2, -1.2, 1.2], S, '3');
    K.both(s => { K.round([4.0, 2.2, s * 1.5], [6.4, .88, s * 2.12], .4, .5, 6, S); K.arm([6.3, .95, s * 2.12], [7.75, .95, s * 2.12], .16, .1, D); K.stack(.55, [1.2, 3.9, s * 1.1, s * 1.95], 1.55, [1.2, 3.9, s * 1.1, s * 1.8], D, '2'); });
    K.shadow(-7.6, .4, -2.6, 1.2, 1.7, 2.6); K.shadow(-6.8, 1.7, -2, -1, 3.3, 2); K.shadow(-6, 3.3, -1.3, -.8, 4.4, 1.3); K.shadow(-1.2, .5, -1.35, 4.9, 5, 1.35); K.shadow(-.6, 5, -.9, 4, 6.1, .9); K.shadow(4.9, 1, -1.2, 5.7, 3.6, 1.2); K.shadow(4.3, .5, 1.5, 6.6, 1.7, 2.4); K.shadow(4.3, .5, -2.4, 6.6, 1.7, -1.5);
    return K.out({lie: [3, 1.9]});
  },
  // Two hoops of wheels that lean apart, their cases, and a small body slung between them under two racks of missiles.
  hoop(K) {
    const W = [1, 1], S = [.8, 1], T = [.55, .9], D = [.14, .1], B = [.42, .6], n = 12, R = 4.322, Y = R * Math.cos(Math.PI / n);
    K.both(s => { const z = y => 3.45 + .19 * y; for (let i = 0; i < n; i++) K.hex([0, 1, 2, 3, 4, 5, 6, 7].map(k => { const a = (i + (k & 1) + .5) * 2 * Math.PI / n, r = k & 2 ? R : R - .72, y = Y - r * Math.cos(a); return [r * Math.sin(a), y, s * (z(y) + (k & 2 ? k & 4 ? .3 : -.3 : 0))]; }), B, '01');
      for (const f of [1, -1]) K.run(f * 4.47, [1.35, 2.75, s * 3.4, s * 4.4], f * 2.7, [.75, 2.9, s * 3.2, s * 4.6], S, '1'); K.run(-2.7, [.75, 2.9, s * 3.2, s * 4.6], 2.7, [.75, 2.9, s * 3.2, s * 4.6], W, '01'); K.arm([-.3, 2.2, s * .7], [-.3, 1.9, s * 3.4], .22, .22, D);
      K.hex([0, 1, 2, 3, 4, 5, 6, 7].map(k => { const u = k & 2 ? .55 : -.55, v = k & 4 ? .55 : -.55; return [k & 1 ? -.7 : -2.2, 4.2 + (u + v) * .72, s * (1.35 + (u - v) * .72)]; }), T); });
    K.run(-2.6, [2.6, 3.0, -.35, .35], -.6, [1.8, 3.7, -.95, .95], W, '1'); K.run(-.6, [1.8, 3.7, -.95, .95], 1.1, [1.7, 2.7, -.5, .5], W, '0');
    K.shadow(-4.2, .8, 3.3, 4.2, 2.8, 4.5); K.shadow(-4.2, .8, -4.5, 4.2, 2.8, -3.3); K.shadow(-2.2, 1.8, -.9, 1, 3.5, .9); K.shadow(-2.2, 3.7, -2.1, -.7, 5, 2.1); K.shadow(-2.6, 7.4, 4.6, 2.6, 8.3, 5.2); K.shadow(-2.6, 7.4, -5.2, 2.6, 8.3, -4.6); K.shadow(-.6, 1.8, -3.4, 0, 2.2, 3.4);
    return K.out({lie: [2.6, 3.6]});
  },
  // A ball on four legs, two large eyes, a gun beneath them.
  orb4(K) {
    const W = [1, 1], S = [.8, 1], T = [.55, .9], D = [.12, .1], P = Math.PI, Q = [1, 1.62]; K.hips(1.62);
    [[1, 1, 0], [1, -1, P], [-1, 1, P], [-1, -1, 0]].forEach(([f, s, off], i) => { const at = (r, y) => [f * r * .74, y, s * r * .72]; K.arm(at(.45, 1.25), at(1.05, .98), .12, .13, T); K.arm(at(1.05, .98), at(1.72, 1.55), .12, .1, T);
      K.swung({x: f * 1.27, z: s * 1.24, hip: 1.62, off, amp: .3, bend: 0}, () => { const x = f * 1.3, z = s * 1.27; K.stack(.72, [x - .1, x + .1, z - .1, z + .1], 1.7, [x - .15, x + .15, z - .15, z + .15], S, '2'); K.stack(.2, [x - .15, x + .15, z - .13, z + .13], .74, [x - .1, x + .1, z - .1, z + .1], T, '23'); K.stack(0, [x - .2, x + .36, z - .24, z + .24], .22, [x - .12, x + .15, z - .12, z + .12], T, '2'); K.shadow(x - .13, 0, z - .13, x + .13, 1.65, z + .13, i); }); });
    K.round([0, 1.0, 0], [0, 1.35, 0], .42, .7, 7, D, 1); K.round([0, 1.35, 0], [0, 1.8, 0], .74, .72, 7, W, 0); K.round([0, 1.8, 0], [0, 2.25, 0], .72, .3, 7, W, 2);
    K.both(s => K.run(.45, [1.62, 1.98, s * .12, s * .5], .82, [1.64, 1.92, s * .16, s * .46], D, '0')); K.run(.5, [1.22, 1.5, -.14, .14], 1.35, [1.28, 1.44, -.09, .09], T, '01'); K.arm([1.3, 1.36, 0], [2.35, 1.36, 0], .06, .045, D); K.arm([-.1, 2.2, 0], [-.45, 3.4, 0], .035, .02, D);
    K.shadow(-.65, 1.2, -.65, .65, 2.1, .65); K.shadow(.6, 1.28, -.08, 2.3, 1.44, .08);
    return K.out({lift: .14, drop: .5, bob: .02, lie: [1, 1.1]});
  },
  // A low shell between four high bent legs.
  crab(K) {
    const W = [1, 1], S = [.82, 1], T = [.55, .4], D = [.12, .1], P = Math.PI; K.hips(1.95);
    [[1, 1, 0], [1, -1, P], [-1, 1, P], [-1, -1, 0]].forEach(([f, s, off], i) => { K.arm([f * .45, 1.15, s * .4], [f * .72, .82, s * .85], .11, .13, T); K.arm([f * .72, .82, s * .85], [f * .95, 1.72, s * 1.3], .13, .11, T);
      K.swung({x: f * 1, z: s * 1.4, hip: 1.95, off, amp: .2, bend: 0}, () => { const seg = (a, b, c, o, skip) => K.hex([0, 1, 2, 3, 4, 5, 6, 7].map(k => { const [x, y, z, w, d] = k & 2 ? a : b; return [f * x + (k & 1 ? w : -w), y - (k & 4 ? c : 0), s * (z + (k & 4 ? d : -d))]; }), o, skip); seg([.96, 1.99, 1.28, .12, .12], [1.2, 1.2, 1.85, .27, .3], .1, W, ''); seg([1.24, 1.32, 1.92, .2, .17], [1.44, .12, 2.1, .09, .1], 0, S, '3'); K.stack(0, [f * 1.46 - .17, f * 1.46 + .17, s * 1.9, s * 2.23], .3, [f * 1.42 - .08, f * 1.42 + .08, s * 1.96, s * 2.16], T, '2'); K.shadow(f * 1.2 - .2, 0, s * 1.85 - .25, f * 1.2 + .2, 1.85, s * 1.85 + .25, i); }); });
    K.round([-.05, 1.0, 0], [-.05, 1.24, 0], .45, .84, 8, T, 1); K.round([-.05, 1.24, 0], [-.05, 1.5, 0], .84, .6, 8, W, 0); K.round([-.05, 1.5, 0], [-.05, 1.64, 0], .6, .25, 8, W, 2); K.run(.55, [1.0, 1.42, -.28, .28], .86, [1.1, 1.38, -.2, .2], D, '0'); K.both(s => { K.arm([.3, .96, s * .2], [1.05, .92, s * .2], .06, .045, D); });
    K.shadow(-.75, 1, -.75, .7, 1.55, .75); K.shadow(-1, .85, -1.3, 1, 1.1, 1.3);
    return K.out({lift: .12, drop: .55, bob: .01, lie: [1, 1.5]});
  },
  // A gun machine on three legs: a slim body under a square hood, a gun on each side.
  tridroid(K) {
    const W = [1, 1], S = [.8, 1], T = [.58, 1], D = [.12, .1], P = Math.PI; K.hips(.92);
    [[.78, 0, 0], [-.5, .62, P * 2 / 3], [-.5, -.62, P * 4 / 3]].forEach(([x, z, off], i) => { const hx = x * .32, hz = z * .32, kx = x * .82, kz = z * .82; K.arm([hx, .82, hz], [kx, .92, kz], .085, .075, T); K.swung({x: kx, z: kz, hip: .92, off, amp: .34, bend: 0}, () => { const w = (a, c, b) => [a - b, a + b, c - b, c + b]; K.stack(.08, w(x, z, .05), 1.0, w(kx, kz, .085), S, '2'); K.stack(0, [x - .13, x + .17, z - .11, z + .11], .12, [x - .06, x + .06, z - .06, z + .06], T, '2'); K.shadow((x + kx) / 2 - .08, 0, (z + kz) / 2 - .08, (x + kx) / 2 + .08, .95, (z + kz) / 2 + .08, i); }); });
    K.stack(.68, [-.24, .22, -.2, .2], .98, [-.28, .28, -.28, .28], D); K.stack(.98, [-.2, .22, -.2, .2], 1.6, [-.36, .1, -.26, .26], W, '2'); K.run(.1, [1.32, 1.52, -.13, .13], .3, [1.34, 1.46, -.1, .1], D, '0');
    K.run(-.62, [1.15, 1.62, -.3, .3], -.3, [1.45, 1.92, -.42, .42], S, '1'); K.run(-.3, [1.6, 1.92, -.42, .42], .3, [1.66, 1.78, -.3, .3], W, '0');
    K.both(s => { K.arm([-.1, 1.36, s * .22], [.02, 1.2, s * .56], .075, .075, T); K.run(-.12, [1.08, 1.32, s * .5, s * .74], .5, [1.12, 1.28, s * .53, s * .71], S); K.arm([.5, 1.2, s * .62], [1.0, 1.2, s * .62], .05, .04, D); });
    K.shadow(-.28, .7, -.26, .25, 1.5, .26); K.shadow(-.6, 1.45, -.4, .3, 1.88, .4); K.shadow(-.1, 1.1, .52, .95, 1.3, .72); K.shadow(-.1, 1.1, -.72, .95, 1.3, -.52);
    return K.out({lift: .16, drop: .3, bob: .02, lie: [.4, .5]});
  },
  // A tank with two long prongs, a cabin between them, a long gun on either side of it and an open hatch.
  tx130(K) {
    const W = [1, 1], S = [.82, 1], T = [.5, 1], D = [.12, .1];
    K.both(s => { K.run(-4.18, [.4, .75, s * 1.75, s * 2.8], -3.0, [.2, 1.15, s * 1.6, s * 2.95], T, '1'); K.run(-3.0, [.2, 1.15, s * 1.6, s * 2.95], -1.0, [.2, 1.15, s * 1.6, s * 3.02], W, '0'); K.run(-1.0, [.25, .85, s * 1.6, s * 2.85], 1.6, [.25, .85, s * 1.6, s * 2.8], S, '01'); K.run(1.6, [.25, .85, s * 1.6, s * 2.8], 4.18, [.35, .6, s * 2.05, s * 2.55], W, '0');
      K.run(-3.0, [1.4, 2.0, s * 1.3, s * 1.8], -1.85, [1.45, 1.95, s * 1.3, s * 1.8], T); K.arm([-1.9, 1.7, s * 1.55], [-.6, 1.7, s * 1.55], .19, .12, D); K.arm([-.6, 1.7, s * 1.55], [1.6, 1.7, s * 1.55], .1, .09, D); });
    K.run(-3.1, [.45, 1.1, -1.65, 1.65], 2.3, [.6, .95, -1.0, 1.0], T); K.run(-3.2, [.7, 2.2, -.9, .9], -.9, [.9, 2.35, -1.05, 1.05], W, '1'); K.hex([[-.9, .9, -1.05], [2.1, .9, -.5], [-.9, 2.35, -1.05], [-.3, 1.95, -.95], [-.9, .9, 1.05], [2.1, .9, .5], [-.9, 2.35, 1.05], [-.3, 1.95, .95]], S, '0'); K.hex([[-.62, 1.95, -.8], [-.2, 1.7, -.75], [-.55, 2.22, -.8], [-.1, 1.92, -.75], [-.62, 1.95, .8], [-.2, 1.7, .75], [-.55, 2.22, .8], [-.1, 1.92, .75]], D, '02');
    K.round([-2, 2.25, 0], [-2, 2.5, 0], .65, .6, 6, S, 2); K.hex([[-2.75, 2.45, -.35], [-2.62, 2.45, -.35], [-3.05, 3.28, -.35], [-2.92, 3.28, -.35], [-2.75, 2.45, .35], [-2.62, 2.45, .35], [-3.05, 3.28, .35], [-2.92, 3.28, .35]], T); K.run(-1.7, [2.5, 2.8, -.2, .2], -.7, [2.58, 2.72, -.07, .07], D);
    K.shadow(-4.1, .25, 1.6, 2.2, 1, 2.95); K.shadow(-4.1, .25, -2.95, 2.2, 1, -1.6); K.shadow(2.2, .3, 1.8, 4.1, .75, 2.7); K.shadow(2.2, .3, -2.7, 4.1, .75, -1.8); K.shadow(-3.1, .5, -1.6, 1.4, 1.1, 1.6); K.shadow(-3.2, 1.1, -1, -.3, 2.3, 1); K.shadow(-3, 1.45, -1.8, -1.8, 1.95, 1.8); K.shadow(-3.05, 2.4, -.35, -2.6, 3.28, .35);
    return K.out({lie: [2.6, 2.1]});
  },
  // The open scout on two legs, one astride it behind a tall shield.
  scout2(K) {
    const W = [1, 1], S = [.8, 1], T = [.55, 1], D = [.12, .1], P = Math.PI, H = [1, .35]; K.hips(1.86);
    K.both(s => K.swung({x: -.26, z: .5 * s, hip: 1.86, off: s > 0 ? 0 : P, amp: .35, bend: 0}, () => { const z = .55 * s, seg = (a, b, r, o) => K.hex([0, 1, 2, 3, 4, 5, 6, 7].map(k => { const p = k & 2 ? a : b; return [p[0] + (k & 1 ? p[2] : -p[2]), p[1], z + (k & 4 ? r : -r)]; }), o, '23'); seg([-.22, 1.98, .15], [-.86, 1.5, .12], .11, T); seg([-.86, 1.6, .13], [-1.12, .74, .1], .085, S); seg([-1.12, .82, .11], [-.74, .12, .09], .08, S); K.stack(0, [-.95, .2, z - .19, z + .19], .22, [-.85, -.5, z - .1, z + .1], T, '2'); K.shadow(-1.05, 0, z - .1, -.75, 1.9, z + .1, s > 0 ? 0 : 1); }));
    K.run(-.45, [1.7, 2.0, -.5, .5], -.05, [1.7, 2.0, -.5, .5], T); K.run(-1.14, [1.95, 2.6, -.22, .22], -.5, [1.95, 2.5, -.28, .28], S); K.run(-.5, [2.0, 2.4, -.2, .2], .1, [1.95, 2.3, -.2, .2], T, '01'); K.hex([[.0, 1.95, -.25], [.6, 1.8, -.16], [-.12, 3.02, -.2], [.05, 3.08, -.1], [.0, 1.95, .25], [.6, 1.8, .16], [-.12, 3.02, .2], [.05, 3.08, .1]], S); K.run(.1, [2.1, 2.7, -.34, .34], .62, [2.0, 2.45, -.18, .18], S, '0'); K.arm([.1, 1.78, 0], [1.38, 1.78, 0], .08, .04, D);
    K.both(s => { K.arm([-.6, 2.6, s * .12], [-.1, 2.5, s * .28], .11, .09, H); K.arm([-.1, 2.5, s * .28], [.05, 1.98, s * .28], .085, .06, H); K.arm([-.52, 3.2, s * .24], [-.02, 2.98, s * .2], .07, .05, H); }); K.stack(2.5, [-.78, -.46, -.17, .17], 3.32, [-.72, -.44, -.25, .25], H, '2'); K.stack(3.32, [-.72, -.42, -.14, .14], 3.62, [-.73, -.42, -.15, .15], H, '23'); K.stack(3.62, [-.73, -.42, -.15, .15], 3.79, [-.65, -.5, -.08, .08], H, '2'); K.run(-.43, [3.45, 3.54, -.12, .12], -.4, [3.45, 3.54, -.11, .11], D, '0');
    K.shadow(-1.1, 1.75, -.3, .55, 2.6, .3); K.shadow(-.1, 2.6, -.2, .15, 3.05, .2); K.shadow(-.75, 2.6, -.22, -.45, 3.35, .22); K.shadow(-.72, 3.3, -.15, -.42, 3.79, .15);
    return K.out({lift: .16, drop: .55, bob: .05, lie: [.7, .6]});
  },
  // A long heavy bike close over the ground, an engine on either side behind the rider.
  bike(K) {
    const W = [1, 1], S = [.82, 1], T = [.55, .9], D = [.12, .05], H = [1, .3];
    K.run(-2.04, [.52, .66, -.12, .12], -1.45, [.36, .98, -.24, .24], S); K.run(-1.45, [.36, .98, -.24, .24], -.85, [.3, .9, -.24, .24], W, '0'); K.run(-.85, [.3, .62, -.2, .2], .0, [.34, .7, -.18, .18], T, '01'); K.run(.0, [.34, .76, -.2, .2], .9, [.32, .68, -.19, .19], W, '1'); K.run(.9, [.32, .68, -.19, .19], 1.95, [.24, .46, -.15, .15], S, '0'); K.run(1.94, [.27, .43, -.12, .12], 2.04, [.24, .4, -.12, .12], D, '0');
    K.both(s => { K.round([-1.75, .6, s * .42], [-.9, .58, s * .46], .07, .16, 5, S); K.run(-1.4, [.52, .66, s * .2, s * .4], -1.05, [.5, .64, s * .2, s * .4], T, '45'); K.arm([-1.3, .8, s * .48], [-.55, .74, s * .52], .035, .03, D); K.arm([.95, .4, s * .24], [1.7, .28, s * .24], .09, .05, T); });
    K.both(s => { K.arm([-.68, .84, s * .1], [-.2, .72, s * .25], .1, .08, H); K.arm([-.2, .72, s * .25], [-.12, .16, s * .27], .08, .055, H); K.arm([-.6, 1.16, s * .22], [-.05, 1.05, s * .22], .06, .045, H); }); K.stack(.62, [-.84, -.52, -.16, .16], 1.24, [-.72, -.46, -.22, .22], H, '2'); K.stack(1.23, [-.72, -.44, -.12, .12], 1.4, [-.73, -.43, -.13, .13], H, '23'); K.stack(1.4, [-.73, -.43, -.13, .13], 1.5, [-.66, -.5, -.07, .07], H, '2'); K.run(-.44, [1.29, 1.36, -.1, .1], -.41, [1.295, 1.355, -.09, .09], D, '0');
    K.shadow(-2, .35, -.22, -.8, .9, .22); K.shadow(-.8, .32, -.2, .95, .7, .2); K.shadow(.95, .25, -.18, 2, .55, .18); K.shadow(-.8, .65, -.2, -.45, 1.22, .2); K.shadow(-.72, 1.22, -.13, -.43, 1.5, .13); K.shadow(-1.7, .45, -.6, -.9, .72, .6);
    return K.out({lie: [.6, .3]});
  },
  // The low walker on six legs: two blocks of a hull with a joint between them, ball guns fore and aft, a long gun on top.
  atte(K) {
    const W = [1, 1], S = [.82, 1], T = [.55, 1], D = [.12, .1], P = Math.PI; K.hips(5.4);
    [[-7.9, 4.75, 4.3], [-2.2, 5.35, 5.4], [4.3, 4.75, 4.3]].forEach(([x, z, h], i) => K.both(s => K.swung({x, z: z * s, hip: 5.4, off: (i + (s > 0 ? 0 : 1)) % 2 ? P : 0, amp: .28, bend: 0}, () => { const u = s * (z - 1.05), v = s * z; K.hex([0, 1, 2, 3, 4, 5, 6, 7].map(k => { const a = k & 1 ? 1 : -1, o = k & 4 ? s : -s; return k & 2 ? [x + .85 * a, h + .75, u + .42 * o] : [x + .5 * a, 1.3, v + .42 * o]; }), S, '2'); K.stack(0, [x - 1.3, x + 1.3, v - 1.1, v + 1.1], 1.5, [x - .85, x + .85, v - .75, v + .75], T, '2'); K.shadow(x - .85, 0, v - s * .3 - .7, x + .85, 5.4, v - s * .3 + .7, i * 2 + (s > 0 ? 0 : 1)); })));
    K.run(-11.05, [5.3, 6.8, -2.7, 2.7], -8.8, [4.8, 8.1, -3.4, 3.4], S, '1'); K.run(-8.8, [4.8, 8.1, -3.4, 3.4], -3.9, [4.6, 8.7, -3.7, 3.7], W, '0'); K.run(-3.9, [4.4, 8.3, -3.1, 3.1], -1.5, [4.4, 8.3, -3.1, 3.1], D, '01'); K.run(-1.5, [3.7, 8.7, -3.8, 3.8], 2.6, [3.9, 8.5, -3.7, 3.7], W, '1'); K.run(2.6, [3.9, 8.5, -3.7, 3.7], 6.9, [4.6, 5.7, -2.7, 2.7], W, '0'); K.run(3.4, [5.2, 8.4, -1.0, 1.0], 7.3, [5.0, 7.9, -.85, .85], [.45, 1], '0');
    K.run(-1.4, [8.6, 9.9, -.7, .7], 2.0, [8.5, 10.2, -.95, .95], S); K.run(2.0, [8.5, 10.2, -.95, .95], 3.7, [9.1, 9.7, -.45, .45], S, '0'); K.round([3.5, 9.42, 0], [11.05, 9.42, 0], .34, .26, 5, D, 2);
    K.both(s => { K.run(4.6, [6.0, 7.6, s * 1.1, s * 2.7], 6.2, [6.3, 7.3, s * 1.4, s * 2.4], T, '0'); K.arm([6.2, 6.8, s * 1.9], [8.4, 6.8, s * 1.9], .17, .12, D); K.arm([6.4, 4.7, s * 1.9], [8.4, 4.6, s * 1.9], .24, .12, D); });
    K.shadow(-10.6, 4.4, -3.4, 6, 8.4, 3.4); K.shadow(-1.3, 9, -.6, 11, 9.9, .6);
    return K.out({lift: .14, drop: 2.4, bob: .1, lie: [6, 3.8]});
  },
  // Three legs, two behind and one before, under a leaning hull with a long gun in its bow and another in the turret.
  atap(K) {
    const W = [1, 1], S = [.82, 1], T = [.55, 1], D = [.12, .1], P = Math.PI; K.hips(7.4);
    [[-6.4, -4.3, 3.55, 3.15, 2.0, 0], [-6.4, -4.3, -3.55, -3.15, 2.0, P * 2 / 3], [-2.0, -.5, 0, 0, 1.35, P * 4 / 3]].forEach(([x, fx, hz, z, r, off], i) => K.swung({x, z: hz, hip: 7.4, off, amp: .27, bend: 0}, () => { const front = i > 1, top = front ? 6.4 : 7.5, kx = front ? -.7 : -5.6, sz = z + (hz - z) * .6; const seg = (a, ya, za, b, yb, zb, w, v, d, o, skip) => K.hex([0, 1, 2, 3, 4, 5, 6, 7].map(k => k & 2 ? [a + (k & 1 ? w : -w), ya, za + (k & 4 ? d : -d)] : [b + (k & 1 ? v : -v), yb, zb + (k & 4 ? d : -d)]), o, skip);
      seg(x, top, hz, kx, 3.3, sz, .75, .6, .45, S, '23'); seg(kx, 3.35, sz, fx, 1.3, z, .5, .45, .36, T, '23'); K.stack(0, [fx - r, fx + r, z - r, z + r], 1.4, [fx - r * .5, fx + r * .5, z - r * .5, z + r * .5], T, '2'); K.shadow(kx - .7, 0, sz - .5, kx + .7, 7, sz + .5, i); }));
    K.both(s => K.round([-6.5, 7.5, s * 2.7], [-6.5, 7.5, s * 4.1], 1.05, 1.05, 6, T, 2)); K.run(-6.9, [6.3, 8.9, -1.9, 1.9], -5.2, [6.0, 9.2, -2.2, 2.2], T, '1'); K.run(-5.3, [6.0, 9.6, -2.5, 2.5], -1.6, [6.3, 9.4, -2.9, 2.9], W); K.run(-1.6, [6.3, 9.4, -2.9, 2.9], 1.9, [6.5, 7.2, -2.0, 2.0], W, '0'); K.both(s => K.stack(5.0, [-4.0, -2.9, s * 2.4, s * 2.8], 6.8, [-4.6, -1.9, s * 2.5, s * 2.95], S, '3'));
    K.run(-5.2, [9.75, 10.4, -.8, .8], -2.7, [9.75, 11.3, -.95, .95], S); K.run(-2.7, [9.75, 11.3, -.95, .95], -.6, [9.8, 10.4, -.45, .45], S, '0'); K.round([-.7, 10.1, 0], [3.6, 10.1, 0], .3, .2, 5, D, 2); K.round([-1.0, 8.5, 0], [7.64, 8.5, 0], .55, .28, 6, D, 2); K.arm([.2, 5.9, 0], [2.4, 5.9, 0], .16, .1, D);
    K.shadow(-6.8, 6.2, -2.6, 0, 9.4, 2.6); K.shadow(0, 6.5, -2.2, 1.8, 7.8, 2.2); K.shadow(-5, 9.6, -.8, -.8, 11, .8); K.shadow(-.8, 9.9, -.2, 3.5, 10.3, .2); K.shadow(0, 8.15, -.4, 7.6, 8.85, .4);
    return K.out({lift: .12, drop: 2.6, bob: .15, lie: [3.2, 3.4]});
  },
  // A great gun on a drum between four legs.
  gun4(K) {
    const W = [1, 1], S = [.8, 1], T = [.55, 1], D = [.12, .1], P = Math.PI; K.hips(3.5);
    [[-1.95, -.55, 1, 0], [-1.95, -.55, -1, P], [-5.15, -6.55, 1, P], [-5.15, -6.55, -1, 0]].forEach(([x, fx, s, off], i) => K.swung({x, z: 2.0 * s, hip: 3.5, off, amp: .24, bend: 0}, () => { const f = fx > x ? 1 : -1; K.hex([0, 1, 2, 3, 4, 5, 6, 7].map(k => { const a = k & 1 ? .5 : -.5, o = s * (k & 4 ? .42 : -.42); return k & 2 ? [x + a, 3.75, 1.7 * s + o] : [fx - f * .15 + a * .9, 1.0, 3.35 * s + o * .9]; }), S, '2'); K.stack(0, [fx - .72, fx + .72, s * 2.95, s * 4.05], 1.25, [fx - .3, fx + .3, s * 3.05, s * 3.55], T, '2'); K.shadow((x + fx) / 2 - .45, 0, s * 2.8 - .7, (x + fx) / 2 + .45, 3.6, s * 2.8 + .7, i); }));
    K.run(-5.6, [2.5, 3.6, -1.7, 1.7], -1.5, [2.5, 3.6, -1.7, 1.7], T); K.round([-3.55, 3.75, -1.3], [-3.55, 3.75, 1.3], 1.75, 1.75, 10, W); K.stack(5.3, [-4.2, -2.6, -.6, .6], 5.7, [-4.2, -2.6, -.6, .6], D, '23');
    K.run(-7.5, [5.5, 6.9, -.7, .7], -6.7, [5.35, 7.4, -.8, .8], S, '1'); K.run(-6.7, [5.35, 7.4, -.8, .8], -2.5, [5.5, 7.48, -.8, .8], S, '0'); K.round([-2.5, 6.8, 0], [3.9, 6.8, 0], .62, .5, 7, W, 0); K.round([3.9, 6.8, 0], [6.4, 6.8, 0], .46, .36, 7, D, 1); K.round([6.4, 6.8, 0], [8.14, 6.8, 0], .3, .28, 6, T, 2); K.arm([-1.9, 4.3, .2], [-.6, 3.9, .2], .16, .16, D);
    K.shadow(-5.5, 2.5, -1.5, -1.6, 4.6, 1.5); K.shadow(-4.9, 4.5, -1.3, -2.2, 5.5, 1.3); K.shadow(-7.4, 5.4, -.8, -2.5, 7.45, .8); K.shadow(-2.5, 6.35, -.45, 8.1, 7.25, .45);
    return K.out({lift: .16, drop: 1.3, bob: .03, lie: [2.6, 2.4]});
  },
  // The great gun that goes on twelve legs, at half its size: a hull, a deck with the bridge, and the raised gun with its shield.
  spha(K) {
    const W = [1, 1], S = [.82, 1], T = [.58, 1], D = [.14, .1], P = Math.PI, up = (x, d = 0) => 8.62 + .165 * x + d; K.hips(2.1);
    [-9.4, -6.6, -3.8, -1.0, 1.8, 4.6].forEach((x, i) => K.both(s => K.swung({x, z: 4.9 * s, hip: 2.1, off: (i + (s > 0 ? 0 : 3)) % 6 * P / 3, amp: .24, bend: 0}, () => K.stack(0, [x - .95, x + .95, s * 4.35, s * 6.29], 2.2, [x - .45, x + .45, s * 4.3, s * 5.0], T, '23'))));
    K.stack(1.7, [-12, 7.6, -5.0, 5.0], 2.7, [-12, 8.1, -5.0, 5.0], T, '3'); K.stack(2.7, [-12, 8.1, -5.0, 5.0], 3.9, [-11, 6.6, -3.6, 3.6], W, '23'); K.stack(3.9, [-10, 6.9, -3.0, 3.0], 5.3, [-10.6, 7.4, -3.2, 3.2], S, '23'); K.hex([[-14.86, 5.35, -2.2], [2.5, 5.0, -4.3], [-14.86, 5.65, -2.2], [2.5, 5.35, -4.3], [-14.86, 5.35, 2.2], [2.5, 5.0, 4.3], [-14.86, 5.65, 2.2], [2.5, 5.35, 4.3]], T);
    K.run(-.8, [5.2, 7.9, -2.9, 2.9], 3.6, [5.2, 7.7, -2.9, 2.9], W, '1'); K.run(3.6, [5.2, 7.7, -2.9, 2.9], 7.9, [5.2, 6.7, -1.5, 1.5], W, '0'); K.run(4.2, [5.3, 6.1, -2.75, 2.75], 8.0, [5.3, 6.1, -1.55, 1.55], D, '0');
    K.stack(5.3, [-7.4, -3.4, -1.5, 1.5], 7.7, [-6.4, -4.4, -1.0, 1.0], D, '23'); K.round([-13, up(-13), 0], [-6.5, up(-6.5), 0], .3, 1.1, 6, S, 0); K.round([-6.5, up(-6.5), 0], [4.2, up(4.2), 0], 1.1, .85, 6, W, 0); K.run(4.1, [up(4.1, -1.4), up(4.1, 1.4), -1.4, 1.4], 9.1, [up(9.1, -1.4), up(9.1, 1.4), -1.4, 1.4], S); K.round([9.1, up(9.1), 0], [12.6, up(12.6), 0], .42, .42, 5, D, 0); K.round([12.3, up(12.3), 0], [12.95, up(12.95), 0], .7, 1.8, 8, S); K.round([12.9, up(12.9), 0], [14.8, up(14.8), 0], .4, .34, 5, D, 2);
    K.shadow(-11.8, 1.7, -4.9, 7.6, 3.4, 4.9); K.shadow(-9.4, 0, 4.4, 5, 1.7, 5.8); K.shadow(-9.4, 0, -5.8, 5, 1.7, -4.4); K.shadow(-14.5, 3.4, -3.3, 6.8, 5.6, 3.3); K.shadow(-.8, 5.6, -2.7, 6.5, 7.6, 2.7); K.shadow(-12, 6.4, -.9, 4, 8.8, .9); K.shadow(4.1, 8.2, -1.4, 9.1, 11.2, 1.4); K.shadow(12.4, 9, -1.7, 12.9, 12.2, 1.7);
    return K.out({lift: .3, drop: 1.0, bob: .02, lie: [8, 4.6]});
  },
  // A pole with a plate for a flag, where something is to be held.
  mast(K) {
    const D = [.55, 0], T = [.4, 0], F = [1, 1];
    K.round([0, 0, 0], [0, .35, 0], .55, .35, 6, T, 2); K.round([0, .3, 0], [0, 8, 0], .085, .05, 5, D, 2); K.run(.04, [5.7, 7.8, -.035, .035], 1.5, [5.85, 7.75, .02, .08], F, '1'); K.run(1.5, [5.85, 7.75, .02, .08], 3.1, [6.05, 7.55, -.06, -.02], [.9, 1], '0'); K.shadow(-.08, 0, -.08, .08, 8, .08); K.shadow(0, 5.8, -.05, 3.1, 7.7, .07); K.shadow(-.45, 0, -.45, .45, .3, .45);
    return K.out({mid: true, lie: [.1, .1]});
  },
  // What stands about on the field: a tree, a rock, a house (2026-12-26).
  tree(K) { K.hips(0); K.round([0, 0, 0], [0, 4.5, 0], .32, .22, 5, [.5, .15], 0); K.round([0, 2.6, 0], [.1, 6.2, .1], 1.5, 3.1, 7, [.62, .95], 1); K.round([.1, 6.2, .1], [-.1, 9.2, 0], 3.1, 2.3, 7, [.86, 1], 0); K.round([-.1, 9.2, 0], [0, 12, 0], 2.3, .35, 7, [1, 1], 2); K.shadow(-.3, 0, -.3, .3, 4, .3); K.shadow(-2.2, 3, -2.2, 2.2, 10.4, 2.2); K.shadow(-3, 4.6, -2, 3, 8.6, 2); K.shadow(-2, 4.6, -3, 2, 8.6, 3); K.shadow(-1, 10, -1, 1, 11.8, 1); return K.out({mid: true}); },
  rock(K) { K.hips(0); K.round([0, 0, 0], [0, 1.5, 0], 2.6, 2.2, 6, [.8, 1], 1); K.round([0, 1.5, 0], [.3, 2.7, -.2], 2.2, 1.0, 6, [1, 1], 2); K.round([-1.9, 0, 1.2], [-1.9, 1.1, 1.2], 1.2, .6, 5, [.86, 1]); K.shadow(-2.1, 0, -2.1, 2.3, 1.5, 2.1); K.shadow(-1.1, 1.4, -1.5, 1.7, 2.6, 1.2); return K.out({mid: true}); },
  block(K) { K.hips(0); const W = [1, 1], D = [.42, .5]; K.stack(0, [-7, 7, -6, 6], 7.4, [-7, 7, -6, 6], W); K.stack(7.4, [-7.25, 7.25, -6.25, 6.25], 7.9, [-7.25, 7.25, -6.25, 6.25], [.8, 1]); K.stack(7.9, [-4, 1.5, -3.5, 2.5], 9.6, [-3.8, 1.3, -3.3, 2.3], [.9, 1], '2'); for (const y of [1.4, 4.4]) { K.stack(y, [-6.2, 6.2, -6.06, 6.06], y + 1.3, [-6.2, 6.2, -6.06, 6.06], D, '23'); K.stack(y, [-7.06, 7.06, -5.2, 5.2], y + 1.3, [-7.06, 7.06, -5.2, 5.2], D, '23'); } K.shadow(-7, 0, -6, 7, 7.9, 6); K.shadow(-4, 7.9, -3.5, 1.5, 9.6, 2.5); return K.out({mid: true}); }
};
const FIGURES = {}; for (const k of Object.keys(FIGURE_MAKERS)) { let made = null; Object.defineProperty(FIGURES, k, {enumerable: true, get: () => made || (made = Object.freeze(FIGURE_MAKERS[k](figureKit())))}); } Object.freeze(FIGURES);
// How far (m) a figure of height H goes while its phase makes one round, when its feet are not to slide; 0: it has no legs.
function figureStep(m, H = FIGURES[m]?.size[1], swing = 1) { const l = FIGURES[m]?.legs[0]; return l ? 4 * l.hip * H * Math.tan(l.amp * swing) : 0; }
const GLSL_FIGURE = `attribute vec4 aI;attribute vec4 aJ;attribute vec4 aK;attribute vec4 aM;attribute vec4 aN;uniform mat4 uVP;uniform vec3 uEye;uniform vec3 uUp;uniform vec3 uSun;uniform float uPix;uniform float uH;uniform float uR;uniform float uMist;uniform vec4 uGait;uniform vec4 uLie;
// How it stands: its own ways (forward, up, right) and its size, a little larger where it would be lower than a few pixels.
mat3 ways(){vec3 u=normalize(vec3(aJ.zw,aK.x)),f=vec3(aI.w,aJ.xy);f=normalize(f-u*dot(f,u));return mat3(f,u,cross(f,u));}
vec3 size(){return aK.yzw*clamp(${FIGURE_PIXELS.toFixed(2)}*uPix*length(aI.xyz-uEye)/aK.z,1.0,2.5);}
// The way it falls: a soldier on his back or side, a machine on one of its sides; t: the angle it has come to.
vec3 fallen(){float t=fract(aM.w*0.7548777),a=uLie.z>0.5?3.14159+(t*2.0-1.0)*1.9:t<0.5?1.5708:-1.5708;return vec3(cos(a),sin(a),aN.z*1.5708);}
float edge(vec3 S,vec3 w){return length(w.xy*uLie.xy*S.xz)*sin(w.z);}
vec3 tip(vec3 p,vec3 w){float a=dot(p.xz,w.xy),c=cos(w.z),s=sin(w.z);return vec3(p.xz+w.xy*(a*c+p.y*s-a),p.y*c-a*s).xzy;}
float swings(vec4 l){return tan(l.y*aN.x*sin(aM.w+l.x))+cos(l.x)*uLie.w*(aN.y+0.5*aN.z);}
// The share of a place (from the eye) that the haze has taken, as the land has it.
float hazed(vec3 w){float d=length(w),y=max(0.0,uH+dot(w,uUp)+dot(w,w)/(2.0*uR)),x=(uH-y)/8000.0;return uMist>0.0?1.0-exp(-d*exp(-y/8000.0)*(abs(x)<0.01?1.0-x*0.5:(1.0-exp(-x))/x)/uMist):0.0;}`;
const VS_FIGURE = `attribute vec4 aPos;attribute vec4 aNor;attribute vec4 aLeg;${GLSL_FIGURE}
uniform vec3 uL1;uniform vec3 uL2;uniform vec3 uC1;uniform vec3 uC2;uniform vec3 uSky;uniform vec3 uGnd;uniform vec3 uSunCol;uniform vec3 uHaze;uniform vec2 uDay;varying vec3 vA;varying vec3 vS;varying vec4 vH;varying vec4 vW;
${GLSL_LOWSKY}
void main(){vec3 S=size(),p=aPos.xyz*S,n=aNor.xyz/S;float h=aLeg.z*S.y,drop=uGait.y*S.y*aN.y;
 // A leg swings about its hip, its foot level and at the ground while it goes back, lifted with a bent knee while it comes forward; the rest goes along, leaning into a run.
 if(aLeg.y>0.0){float w=clamp(1.0-p.y/h,0.0,1.0),up=max(0.0,cos(aM.w+aLeg.x))*aN.x,k=swings(aLeg);p.x+=k*(h-p.y)+aLeg.w*(up+1.5*aN.y)*h*4.0*w*(1.0-w);n.y+=k*n.x;p.y+=uGait.x*h*up*w-drop*p.y/h;}
 else{p.x+=uGait.w*aN.x*max(0.0,p.y-h);p.y-=drop+uGait.z*S.y*aN.x*(0.5-0.5*cos(2.0*aM.w));}
 if(aN.z>0.0){vec3 w=fallen();p=tip(p,w);p.y+=edge(S,w);n=tip(n,w);}
 mat3 B=ways();vec3 at=aI.xyz+B*p,N=normalize(B*n),b=mix(vec3(1.0),aM.rgb,aNor.w)*aPos.w;b*=b;vW=vec4(at-uEye,aN.w);
 vA=b*(mix(uGnd,uSky,dot(N,uUp)*0.5+0.5)*uDay.x+uC2*max(dot(N,uL2),0.0));vS=b*uC1*max(dot(N,uL1),0.0)*uDay.y;
 vH=uMist>0.0?vec4(hazeAt(normalize(vW.xyz),uUp,uSun,uSunCol,uHaze,dayOf(uUp,uSun)),hazed(vW.xyz)):vec4(0.0);gl_Position=uVP*vec4(at,1.0);}`;
const GLSL_FIGURE_F = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uShadow;uniform mat4 uSM[${GROUND_SHADOWS}];uniform vec4 uST[${GROUND_SHADOWS}];uniform vec2 uSK[${GROUND_SHADOWS}];varying vec4 vW;
float unpackD(vec4 v){return dot(v,(255.0/256.0)/vec4(16777216.0,65536.0,256.0,1.0));}
// The ships' shadows, as they lie on the land.
float shade(mat4 M,vec4 T,vec2 K,vec3 p){if(K.x<=0.0)return 1.0;vec3 s=(M*vec4(p,1.0)).xyz*0.5+0.5;if(s.x<0.0||s.x>1.0||s.y<0.0||s.y>1.0||s.z<0.0)return 1.0;return step(min(s.z,0.999)-K.y,unpackD(texture2D(uShadow,T.xy+s.xy*T.zw)));}
float ships(){float s=1.0;for(int i=0;i<${GROUND_SHADOWS};i++)s*=shade(uSM[i],uST[i],uSK[i],vW.xyz);return s;}
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}`;
const FS_FIGURE = GLSL_FIGURE_F + `varying vec3 vA;varying vec3 vS;varying vec4 vH;
void main(){if(vW.w<0.999&&h2(floor(gl_FragCoord.xy))>=vW.w)discard;vec3 c=vA+vS*ships();c=sqrt((c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14));gl_FragColor=vec4(mix(c,vH.rgb,vH.a),1.0);}`;
// The shadow of a figure on the plane through its feet: one square, large enough, on which each point looks towards the sun for the few boxes that stand for the figure (nothing is darkened twice, whatever lies over what).
const VS_FIGURE_SHADE = `attribute vec2 aC;${GLSL_FIGURE}
uniform vec4 uAway[8];varying vec4 vW;varying vec3 vO;varying vec3 vD;varying vec4 vK;varying vec4 vL;varying float vS;
void main(){vec3 S=size(),s=uSun*ways(),w=fallen();float q=1.0-uGait.y*aN.y,e=edge(S,w),on=smoothstep(0.0,0.10,s.y);s.y=max(s.y,0.27*length(s.xz));s=normalize(s);/* never longer than some four times its height */
 vec2 a=length(s.xz)>0.001?-normalize(s.xz):vec2(1.0,0.0),b=vec2(-a.y,a.x),lo=vec2(1e9),hi=vec2(-1e9);
 for(int i=0;i<8;i++){float j=float(i);vec3 c=tip(vec3(mod(j,2.0)-0.5,mod(floor(j*0.5),2.0)*q,floor(j*0.25)-0.5)*S*vec3(1.1,1.0,1.1),w);c.y+=e;vec2 g=c.xz-s.xz*(max(0.0,c.y)/s.y);g=vec2(dot(g,a),dot(g,b));lo=min(lo,g);hi=max(hi,g);}
 vec2 m=mix(lo-0.05*S.y,hi+0.05*S.y,aC*0.5+0.5);vec3 p=vec3(a*m.x+b*m.y,0.0).xzy,to=aI.xyz-uEye;
 vW=vec4(to+ways()*p,aN.w);vS=0.045*S.y;vW.w*=on*(1.0-hazed(vW.xyz));
 w.z=-w.z;vO=tip(p-vec3(0.0,e,0.0),w)/(S*vec3(1.0,q,1.0));vD=tip(s,w)/(S*vec3(1.0,q,1.0));float k=S.y/S.x;
 vK=vec4(swings(uAway[0])+uAway[0].w,swings(uAway[1])+uAway[1].w,swings(uAway[2])+uAway[2].w,swings(uAway[3])+uAway[3].w)*k;vL=vec4(swings(uAway[4])+uAway[4].w,swings(uAway[5])+uAway[5].w,swings(uAway[6])+uAway[6].w,swings(uAway[7])+uAway[7].w)*k;
 // Drawn a little nearer to the eye than it lies, on the same line of sight, so that the ground's own unevenness does not cover it.
 gl_Position=uVP*vec4(uEye+vW.xyz*(1.0-min(0.25,0.22*S.y/length(to)+0.002)),1.0);}`;
const FS_FIGURE_SHADE = GLSL_FIGURE_F + `uniform vec3 uDark;uniform vec3 uLo[8];uniform vec3 uHi[8];uniform vec4 uAway[8];varying vec3 vO;varying vec3 vD;varying vec4 vK;varying vec4 vL;varying float vS;
float through(vec3 lo,vec3 hi,float k,float hip){if(hi.y<=lo.y)return 0.0;vec3 o=vO,d=vD+vec3(1e-6);o.x-=k*(hip-o.y);d.x+=k*d.y;vec3 a=(lo-o)/d,b=(hi-o)/d,n=min(a,b),f=max(a,b);return min(f.x,min(f.y,f.z))-max(max(n.x,n.y),max(n.z,0.0));}
void main(){float t=max(max(max(through(uLo[0],uHi[0],vK.x,uAway[0].z),through(uLo[1],uHi[1],vK.y,uAway[1].z)),max(through(uLo[2],uHi[2],vK.z,uAway[2].z),through(uLo[3],uHi[3],vK.w,uAway[3].z))),max(max(through(uLo[4],uHi[4],vL.x,uAway[4].z),through(uLo[5],uHi[5],vL.y,uAway[5].z)),max(through(uLo[6],uHi[6],vL.z,uAway[6].z),through(uLo[7],uHi[7],vL.w,uAway[7].z))));
 if(t<=0.0)discard;gl_FragColor=vec4(mix(vec3(1.0),uDark,vW.w*smoothstep(0.0,vS,t)*ships()),1.0);}`;
const FIGURE_WAYS = ['aI', 'aJ', 'aK', 'aM', 'aN'];
Renderer.prototype.setFigures = function (list) {
  const gl = this.gl, Q = this.figs; if (!gl || this.disposed || gl.isContextLost()) return; if (!list?.length) { if (Q) Q.n = 0; return; }
  if (this.inst === undefined) this.inst = gl.getExtension?.('ANGLE_instanced_arrays') || null; if (!this.inst) return;
  const F = Q || (this.figs = {n: 0, sets: [], mesh: {}, quad: null}); F.n = 0;
  for (const {m, n, d} of list) { const k = Math.min(n | 0, Math.floor((d?.length || 0) / FIGURE_STRIDE)); if (!(k > 0) || !FIGURES[m]) continue; const S = F.sets[F.n] || (F.sets[F.n] = {b: gl.createBuffer()}); S.m = m; S.n = k; F.n++; gl.bindBuffer(gl.ARRAY_BUFFER, S.b); gl.bufferData(gl.ARRAY_BUFFER, d.length === k * FIGURE_STRIDE ? d : d.subarray(0, k * FIGURE_STRIDE), gl.DYNAMIC_DRAW); }
};
// Can this device draw figures? (instanced drawing and the two programs; asked once)
Renderer.prototype.canFigures = function () {
  const gl = this.gl; if (!gl || this.disposed || gl.isContextLost()) return false; if (this.inst === undefined) this.inst = gl.getExtension?.('ANGLE_instanced_arrays') || null; if (!this.inst) return false;
  if (this.pfig === undefined) { try { this.pfig = compile(gl, VS_FIGURE, FS_FIGURE); } catch (e) { console.error(e); this.pfig = null; } } return !!this.pfig;
};
Renderer.prototype.dropFigures = function () { const F = this.figs, gl = this.gl; if (!F) return; for (const S of F.sets) gl.deleteBuffer(S.b); for (const M of Object.values(F.mesh)) gl.deleteBuffer(M); if (F.quad) gl.deleteBuffer(F.quad); this.figs = null; };
// What drawing the figures and the soldiers has in common: the light and the haze of the place, and the state for their shadows (under), for themselves (over) and after (end). T: the ships' shadows of this picture (figShade).
function figureScene(r0, m, opt, T) {
  const dusk = opt.ground ? r0.groveShade() : 0/* under the roof of a wood */;
  const gl = r0.gl, X = r0.inst, program = (k, vs, fs) => { if (r0[k] === undefined) { try { r0[k] = compile(gl, vs, fs); } catch (e) { console.error(e); r0[k] = null; } } return r0[k]; };
  const g = opt.ground || null, lk = r0.look || LOOKS.studio, W = g && (g.land && r0.lookNow || WORLD_GROUND[g.kind || 0] || WORLD_GROUND[0]), E = g && [0, 1, 2].map(i => g.P[i] + m.eye[i]), r = g ? Math.hypot(...E) : 1, up = g ? E.map(x => x / r) : [0, 1, 0], sun = g?.sun || lk.L1, high = g ? C.dot(up, sun) : 1, ramp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, day = g ? ramp(-.10, .25, high) : 1, shine = ramp(-.02, .06, high);
  const at = (q, k, f, ...v) => { const u = q.u[k] || q.u[k + '[0]']; if (u) gl[f](u, ...v); };
  const begin = q => { gl.useProgram(q.p); at(q, 'uVP', 'uniformMatrix4fv', false, m.VP); at(q, 'uEye', 'uniform3fv', m.eye); at(q, 'uUp', 'uniform3fv', up); at(q, 'uSun', 'uniform3fv', sun); at(q, 'uPix', 'uniform1f', 2 * Math.tan((r0.cam.fov || .72) / 2) / Math.max(1, r0.canvas.height)); at(q, 'uH', 'uniform1f', g ? r - g.R : 0); at(q, 'uR', 'uniform1f', g ? g.R : 1e7); at(q, 'uMist', 'uniform1f', g ? g.air == null ? 9000 : W.mist || 9000 : 0);
    if (g && T && r0.sh) { gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, r0.sh.t); gl.activeTexture(gl.TEXTURE0); at(q, 'uSM', 'uniformMatrix4fv', false, T[0]); at(q, 'uST', 'uniform4fv', T[1]); at(q, 'uSK', 'uniform2fv', T[2]); } else at(q, 'uSK', 'uniform2fv', new Float32Array(2 * GROUND_SHADOWS)); at(q, 'uShadow', 'uniform1i', 2); for (const k of FIGURE_WAYS) if (q.a[k] >= 0) { gl.enableVertexAttribArray(q.a[k]); X.vertexAttribDivisorANGLE(q.a[k], 1); } };
  // What is left of a bright ground's light without the sun, as the land's picture has it (FS_LAND).
  const dark = [[.31, 1.72], [.36, 1.62], [.46, 1.46]].map(([a, b]) => { a *= .06 + .94 * day; return (1 - Math.exp(-.7 * a)) / (1 - Math.exp(-.7 * (a + b * shine * Math.max(0, high)))); }); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  return {at, program, shadows: !!g && dark[0] < .97 && !r0.noShadow, under: q => { gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.SRC_COLOR); gl.depthMask(false); gl.disable(gl.CULL_FACE); begin(q); at(q, 'uDark', 'uniform3fv', dark); },
    over: q => { gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); begin(q); for (const [k, v] of [['uL1', g ? sun : lk.L1], ['uL2', lk.L2], ['uC1', lk.C1], ['uC2', lk.C2], ['uSky', lk.sky], ['uGnd', lk.gnd], ['uSunCol', g ? stellarLightColor(g) : [1, 1, 1]], ['uHaze', W?.haze || [.60, .72, .86]], ['uGlow', [0, 0, 0]]]) at(q, k, 'uniform3fv', v); at(q, 'uDay', 'uniform2f', (.14 + .86 * day) * (1 - .30 * dusk), shine * (1 - .68 * dusk)); },
    end: (q, own) => { for (const k of FIGURE_WAYS) if (q.a[k] >= 0) { X.vertexAttribDivisorANGLE(q.a[k], 0); gl.disableVertexAttribArray(q.a[k]); } for (const k of own) gl.disableVertexAttribArray(q.a[k]); }};
}
// After the fleet's models and before what is seen through (drawFleet): first the shadows, then the figures, each kind in one draw.
Renderer.prototype.drawFigures = function (m, opt, shade) {
  const F = this.figs, X = this.inst; if (!F?.n || !X) return; const gl = this.gl, Q = figureScene(this, m, opt, shade), {at} = Q, p = Q.program('pfig', VS_FIGURE, FS_FIGURE); if (!p) return;
  const each = (q, f) => { for (let i = 0; i < F.n; i++) { const S = F.sets[i], M = FIGURES[S.m]; at(q, 'uGait', 'uniform4f', M.lift, M.drop, M.bob, M.lean); at(q, 'uLie', 'uniform4f', M.lie[0], M.lie[1], M.back ? 1 : 0, M.back ? .42 : 0); gl.bindBuffer(gl.ARRAY_BUFFER, S.b); FIGURE_WAYS.forEach((k, j) => gl.vertexAttribPointer(q.a[k], 4, gl.FLOAT, false, FIGURE_STRIDE * 4, j * 16)); f(S, M); } };
  const s = Q.shadows ? Q.program('pfigShade', VS_FIGURE_SHADE, FS_FIGURE_SHADE) : null;
  if (s) { if (!F.quad) { F.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, F.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW); } Q.under(s); gl.enableVertexAttribArray(s.a.aC); gl.bindBuffer(gl.ARRAY_BUFFER, F.quad); gl.vertexAttribPointer(s.a.aC, 2, gl.FLOAT, false, 0, 0);
    each(s, (S, M) => { at(s, 'uLo', 'uniform3fv', M.lo); at(s, 'uHi', 'uniform3fv', M.hi); at(s, 'uAway', 'uniform4fv', M.away); X.drawArraysInstancedANGLE(gl.TRIANGLES, 0, 6, S.n); }); Q.end(s, ['aC']); }
  const own = ['aPos', 'aNor', 'aLeg']; Q.over(p); for (const k of own) gl.enableVertexAttribArray(p.a[k]); this.figsDrawn = 0;
  each(p, (S, M) => { let b = F.mesh[S.m]; if (!b) { b = F.mesh[S.m] = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, M.data, gl.STATIC_DRAW); } gl.bindBuffer(gl.ARRAY_BUFFER, b); own.forEach((k, j) => gl.vertexAttribPointer(p.a[k], 4, gl.FLOAT, false, FIGURE_VERTEX * 4, j * 16)); X.drawArraysInstancedANGLE(gl.TRIANGLES, 0, M.n, S.n); this.figsDrawn += M.tris * S.n; }); Q.end(p, own);
};
// ---------- soldiers ----------
// 2026-12-27 (user「遠距離や普通の戦闘ではしっかり数百描写できるように簡略化も車両と同様の式で行う」「では歩兵の姿は遠くから見た航空機のような感じで省略してそれっぽくみえるモデリングで」; docs/ground-soldiers-2026-12-27.md):
// foot soldiers as simple solids of our own, one figure to a man, hundreds of them. Every kind hangs on the same 14 bones; how they stand, run, kneel, lie, fire and fall is worked out once and kept in a small texture
// (a row a pose, three texels a bone), so a crowd costs one instanced draw for each kind and level. The kinds are told apart by build, kit, weapon and carriage. The light figures above stay for what cannot draw these.
const MAN = {bones: ['pelvis', 'chest', 'head', 'armR', 'foreR', 'armL', 'foreL', 'legR', 'shinR', 'footR', 'legL', 'shinL', 'footL', 'gun'],
  // Where each joint is as the solids are modelled: standing, arms down; x forward, y up, z right (m). A man of 1.83 m with his helmet.
  at: [[0, .97, 0], [0, 1.14, 0], [0, 1.52, 0], [0, 1.45, .195], [0, 1.17, .205], [0, 1.45, -.195], [0, 1.17, -.205], [0, .94, .095], [0, .51, .100], [0, .09, .105], [0, .94, -.095], [0, .51, -.100], [0, .09, -.105], [0, 1.2, 0]], hand: .33/* elbow to the middle of the fist */, fore: .29/* the left hand before the right on a weapon */, H: 1.83};
const manV = {turn: (y, p, r) => { // columns forward, up, right of what is turned by y to the right, leans p forward (rad) and r to its right
    const cy = Math.cos(y), sy = Math.sin(y), cp = Math.cos(p), sp = Math.sin(p), cr = Math.cos(r), sr = Math.sin(r), f = [cy * cp, -sp, sy * cp], u0 = [cy * sp, cp, sy * sp], z0 = [-sy, 0, cy]; return [f, C.add(C.mul(u0, cr), C.mul(z0, sr)), C.add(C.mul(z0, cr), C.mul(u0, -sr))]; },
  go: (m, v) => [0, 1, 2].map(i => m[0][i] * v[0] + m[1][i] * v[1] + m[2][i] * v[2]), axes: (up, front) => { const u = C.norm(up); let f = C.sub(front, C.mul(u, C.dot(front, u))); if (C.len(f) < 1e-6) f = Math.abs(u[1]) < .9 ? [0, 1, 0] : [1, 0, 0]; f = C.norm(C.sub(f, C.mul(u, C.dot(f, u)))); return [f, u, C.cross(f, u)]; }};
// A posture in words of its own: p the hips' place; r, c, h: how hips, chest and head are turned [right, forward, to the right side] (in the figure's own frame, degrees); fR, fL: a foot's place on the ground [x, height of its lowest point, z, toe down, toe out];
// kR, kL: the way a knee points; g: the weapon's grip [x, y, z] and its way [right, up, roll]; R, L: true: the hand is on the weapon, else its place; eR, eL: the way an elbow points.
const MAN_STAND = {p: [0, .93, 0], r: [0, 0, 0], c: [0, 3, 0], h: [0, 2, 0], fR: [-.04, 0, .13, 0, 10], fL: [.10, 0, -.13, 0, -8], kR: [1, 0, .18], kL: [1, 0, -.14], g: [.20, 1.10, .13, -34, -22, 0], R: true, L: true, eR: [-.5, -.8, .5], eL: [-.2, -.9, -.5]};
// Where a hand of a posture is; one that lets go of the weapon, or takes it, starts from there.
const manHand = (P, k) => { if (P[k] !== true) return P[k]; const D = Math.PI / 180, g = manV.turn(P.g[3] * D, -P.g[4] * D, P.g[5] * D); return C.add(P.g.slice(0, 3), manV.go(g, k === 'R' ? [0, -.03, .012] : [MAN.fore, -.035, -.012])); };
const manWith = (a, b) => ({...a, ...b}), manMix = (a, b, t) => { const o = {}; for (const k in a) { let p = a[k], q = b[k]; if ((p === true) !== (q === true)) { p = manHand(a, k); q = manHand(b, k); } o[k] = Array.isArray(p) && Array.isArray(q) ? p.map((v, i) => v + (q[i] - v) * t) : t < .5 ? p : q; } return o; };
// The bones of a posture: a matrix each (forward, up, right, place), and how far a hand or foot is from where it was asked to be.
function manBones(P) {
  const D = Math.PI / 180, A = MAN.at, T = q => manV.turn(q[0] * D, q[1] * D, q[2] * D), rel = (i, j) => C.sub(A[i], A[j]), M = [], put = (i, m, at) => { M[i] = [...m, at]; return at; }, on = (i, v) => C.add(M[i][3], manV.go(M[i], v)); let miss = 0;
  put(0, T(P.r), P.p); put(1, T(P.c), on(0, rel(1, 0))); put(2, T(P.h), on(1, rel(2, 1))); const g = manV.turn(P.g[3] * D, -P.g[4] * D, P.g[5] * D); put(13, g, [P.g[0], P.g[1], P.g[2]]);
  // Two limbs from one joint to a place, bent the way they are told; a place out of reach is pointed at.
  const limb = (i, root, to, a, b, way, front) => { const w = C.sub(to, root), l = C.len(w), d = Math.max(Math.abs(a - b) + 1e-4, Math.min(l, (a + b) * .9995)), u = C.mul(w, 1 / Math.max(l, 1e-9)); miss = Math.max(miss, l - d); let q = C.sub(way, C.mul(u, C.dot(way, u))); q = C.len(q) < 1e-6 ? [0, 0, 1] : C.norm(q); const x = (a * a - b * b + d * d) / (2 * d), y = Math.sqrt(Math.max(0, a * a - x * x)), mid = C.add(root, C.add(C.mul(u, x), C.mul(q, y))), end = C.add(root, C.mul(u, d)), f = C.mul(q, front);
    put(i, manV.axes(C.sub(root, mid), f), root); put(i + 1, manV.axes(C.sub(mid, end), f), mid); return end; };
  for (const [i, s, hand, way, z] of [[3, 1, P.R, P.eR, .012], [5, -1, P.L, P.eL, -.012]]) { const to = hand === true ? on(13, s > 0 ? [0, -.03, z] : [MAN.fore, -.035, z]) : hand; limb(i, on(1, rel(i, 1)), to, .28, MAN.hand, way, -1); }
  for (const [i, f, way] of [[7, P.fR, P.kR], [10, P.fL, P.kL]]) { const t = f[3] * D, y = -f[4] * D, m = manV.turn(-y, t, 0), low = Math.max(.09 * Math.cos(t) + .15 * Math.sin(t), .09 * Math.cos(t) - .07 * Math.sin(t)), to = [f[0], f[1] + low, f[2]], end = limb(i, on(0, rel(i, 0)), to, .43, .42, way, 1); put(i + 2, m, end); }
  M.miss = miss; return M;
}
// Its places from the posture's joints to those it is modelled at: three rows a bone.
const manRows = M => { const o = new Float32Array(MAN.at.length * 12); MAN.at.forEach((a, i) => { const [f, u, r, p] = M[i]; for (let k = 0; k < 3; k++) { o[i * 12 + k * 4] = f[k]; o[i * 12 + k * 4 + 1] = u[k]; o[i * 12 + k * 4 + 2] = r[k]; o[i * 12 + k * 4 + 3] = p[k] - f[k] * a[0] - u[k] * a[1] - r[k] * a[2]; } }); return o; };
// A round of steps. L: how far it goes in one (m), on: the share of it a foot is down, up: how high it is lifted; the rest: how it carries itself.
function manGait(o) {
  const {L, on, up, low, bob, sway, lean, head, arms, heel, toe, wide, base} = o, roll = a => { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); return a > 0 ? .15 * (1 - c) + .09 * s : .09 * s - .07 * (1 - c); }/* it rolls over its ball or heel, and what is on the ground stays where it is */, foot = (t, s) => { t -= Math.floor(t); const w = L * on / 2; if (t < on) { const q = t / on, a = q < .18 ? -heel * (1 - q / .18) : q > .62 ? toe * Math.pow(((q - .62) / .38), 1.4) : 0, x = w - 2 * w * q; return [x + roll(a), 0, wide * s, a, 6 * s]; } const q = (t - on) / (1 - on), e = q * q * (3 - 2 * q); { const a = toe * Math.pow((1 - q), 1.6) - heel * Math.pow(q, 3); return [-w + 2 * w * e + roll(a), up * Math.pow(Math.sin(Math.PI * q), 1.2), wide * s * (1 - .15 * Math.sin(Math.PI * q)), a, 6 * s]; } };
  return t => { const a = t * 2 * Math.PI, m = a - on * Math.PI, s = Math.cos(m), y = Math.cos(2 * m); return {...base, p: [0, low + bob * y, sway * s], r: [-7 * Math.cos(a) * arms, lean * .5, -3 * s], c: [5 * Math.cos(a) * arms, lean, 2 * s], h: [0, head, 0], fR: foot(t, 1), fL: foot(t + .5, -1), kR: [1, 0, .10], kL: [1, 0, -.10], g: base.g.map((v, i) => i === 0 ? v + .02 * Math.cos(2 * a) * arms : i === 1 ? v + bob * y * 1.2 + .01 * Math.sin(2 * a) * arms : i === 2 ? v + sway * s : i === 3 ? v + 4 * Math.cos(a) * arms : v)}; };
}
// Through several postures: [when 0…1, posture]…; it starts and stops gently at each.
const manKeys = l => t => { let i = 0; while (i + 2 < l.length && t > l[i + 1][0]) i++; const [a, p] = l[i], [b, q] = l[i + 1], u = Math.max(0, Math.min(1, (t - a) / (b - a))); return manMix(p, q, l[i + 1][2] === 2 ? u : l[i + 1][2] ? u * u : u * u * (3 - 2 * u)); };
// How far a cut is after t of its time (both 0…1): drawn back, through in a fifth of it, and held out a little.
const bladeWay = t => t < .46 ? .30 * Math.pow((t / .46), .8) : t < .66 ? .30 + .50 * (t - .46) / .20 : .80 + .20 * (1 - (1 - Math.min(1, (t - .66) / .34)) ** 2);
const manClips = () => {
  const stand = MAN_STAND, aim = manWith(stand, {p: [-.02, .915, 0], r: [32, 2, 0], c: [36, 9, 0], h: [3, 9, 8], fR: [-.24, 0, .15, 0, 38], fL: [.20, 0, -.10, 0, -2], kR: [.8, 0, .5], kL: [1, 0, -.1], g: [.265, 1.415, .115, 0, 0, 0], eR: [-.35, -.6, .8], eL: [.1, -1, -.15]});
  const kneel = manWith(aim, {p: [-.10, .535, .02], r: [30, 4, 0], c: [32, 10, 0], h: [2, 10, 8], fR: [-.40, .0, .17, 58, 8], fL: [.27, 0, -.12, 0, -4], kR: [.55, -.85, .35], kL: [1, .3, -.12], g: [.195, 1.015, .125, 0, 0, 0], eL: [.35, -.9, -.2]});
  const prone = manWith(aim, {p: [-.60, .150, .10], r: [-6, 86, 0], c: [-5, 72, 0], h: [0, 2, 6], fR: [-1.44, .0, .36, 82, 40], fL: [-1.46, .0, -.10, 82, -34], kR: [0, -.2, 1], kL: [0, -.2, -1], g: [.105, .335, .085, 0, 0, 0], eR: [-.2, -.5, .85], eL: [.2, -.9, -.45]});
  const crouch = manWith(stand, {p: [-.03, .76, 0], r: [6, 24, 0], c: [6, 34, 0], h: [0, 12, 0], fR: [-.24, 0, .15, 12, 12], fL: [.20, 0, -.13, 0, -4], g: [.30, 1.02, .12, -18, -8, 0]});
  const kick = (p, k, up = 1.6) => manWith(p, {g: p.g.map((v, i) => i === 0 ? v - .035 * k : i === 4 ? v + up * k : v), c: [p.c[0], p.c[1] - 2.2 * k, p.c[2]], h: [p.h[0], p.h[1] - 1.2 * k, p.h[2]]}), fire = p => t => kick(p, t < .12 ? t / .12 : Math.max(0, 1 - (t - .12) / .6) ** 2), breathe = (p, k = 1) => t => { const s = Math.sin(t * 2 * Math.PI) * k; return manWith(p, {p: [p.p[0], p.p[1] - .004 * s, p.p[2]], c: [p.c[0], p.c[1] - .9 * s, p.c[2]], g: p.g.map((v, i) => i === 1 ? v + .005 * s : v)}); };
  const low = {g: [.17, 1.10, .13, -38, -24, 0], R: true, L: true, eR: [-.5, -.8, .5], eL: [-.1, -.9, -.5]}, ready = {g: [.21, 1.22, .13, -22, -10, 0], R: true, L: true, eR: [-.45, -.8, .5], eL: [0, -.95, -.35]};
  // Down: a hand's breadth off the ground as he lies, on his back, his face, his side, or folded over his knees.
  const fell = {R: [-.35, .06, .55], L: [-.30, .06, -.60], eR: [-.4, .2, .9], eL: [-.4, .2, -.9]}, slid = (p, d) => { const o = {...p}; for (const k of ['p', 'fR', 'fL', 'g', 'R', 'L']) if (Array.isArray(o[k])) o[k] = o[k].map((v, i) => i ? v : v + d); return o; }, back = slid(manWith(stand, {...fell, p: [-.28, .13, 0], r: [6, -88, 4], c: [10, -90, 0], h: [24, -80, 0], fR: [.52, .0, .24, -52, 40], fL: [.56, 0, -.16, -56, -30], kR: [.2, 1, .4], kL: [.3, 1, -.3], g: [.10, .05, .72, -70, 0, 84], R: [-.70, .07, .62], L: [-.25, .07, -.55]}), -.52);
  const face = slid(manWith(stand, {...fell, p: [.30, .13, .02], r: [-8, 88, 0], c: [-12, 90, 0], h: [30, 82, 0], fR: [-.52, 0, .22, 78, 30], fL: [-.50, 0, -.20, 78, -26], kR: [0, -1, .4], kL: [0, -1, -.4], g: [.86, .05, .36, 24, 0, 84], R: [.98, .07, .30], L: [.60, .07, -.52], eR: [0, .2, 1], eL: [0, .2, -1]}), .42);
  const side = manWith(stand, {...fell, p: [-.05, .19, .72], r: [20, 6, 86], c: [24, 14, 88], h: [30, 14, 70], fR: [.34, .02, .10, 6, 60], fL: [.06, .10, -.02, 10, 70], kR: [1, .1, 0], kL: [1, .3, 0], g: [.52, .05, 1.10, -40, 0, 84], R: [.44, .07, 1.04], L: [.34, .10, .86], eR: [1, .1, 0], eL: [1, .4, 0]});
  const reel = (x, lean, side1 = 0) => manWith(stand, {p: [x, .84, side1 * .10], r: [10, lean * .6, side1 * 12], c: [16, lean, side1 * 22], h: [10, lean * 1.3, side1 * 26], fR: [-.10, 0, .16, 6, 14], fL: [.12, 0, -.13, 0, -8], g: [.34, 1.16, .22, 20, 14, 30], R: true, L: [.36, 1.25, -.32], eL: [-.2, -.5, -.9]});
  const knees = slid(manWith(stand, {p: [.05, .47, 0], r: [4, 10, 0], c: [8, 24, 4], h: [6, 42, 0], fR: [-.40, .0, .15, 78, 8], fL: [-.38, 0, -.15, 78, -8], kR: [1, -.6, .12], kL: [1, -.6, -.12], g: [.42, .56, .24, 24, -46, 40], R: true, L: [.12, .62, -.32], eL: [-.4, .2, -.9]}), .26);
  const halfBack = slid(manWith(back, {p: [-.26, .40, 0], r: [8, -48, 4], c: [12, -56, 0], h: [18, -36, 0], fR: [.22, .0, .20, -14, 26], fL: [.34, 0, -.15, -26, -18], kR: [.8, .6, .3], kL: [.8, .6, -.2], g: [.10, .62, .56, -10, 20, 50], R: [-.30, .56, .60], L: [-.10, .62, -.66]}), -.26), halfSide = manWith(side, {p: [0, .52, .40], r: [14, 8, 42], c: [18, 14, 54], h: [22, 14, 66], fR: [.04, 0, .18, 4, 34], fL: [.10, 0, -.06, 10, 20], g: [.46, .62, .66, -14, -10, 50], R: [.38, .58, .78], L: [.36, .70, .34]});
  const point = manWith(stand, {g: [.12, 1.02, .22, -10, -52, 0], L: [.44, 1.56, -.30], eL: [.1, -.6, -.8], h: [-10, 0, 0], c: [-8, 0, 0]}), drop = manWith(crouch, {p: [0, .62, 0], c: [4, 44, 0], r: [4, 30, 0], fR: [-.12, 0, .17, 14, 14], fL: [.12, 0, -.16, 0, -8], g: [.34, .80, .12, -20, -12, 0]}), air = manWith(stand, {p: [0, 1.02, 0], c: [0, 10, 0], fR: [-.10, .14, .15, 30, 8], fL: [.16, .16, -.13, 14, -6], g: [.24, 1.22, .12, -26, -8, 0]});
  // 2026-12-28 (user「ジェダイは剣を振るモーションもつけて」; docs/infantry-remodel-2026-12-28.md) With a blade, both hands on the hilt and the feet where they are: a guard; a cut from the right shoulder down to the left; one back from the left, let go with the left hand; one from
  // over the head, into the guard again. Each begins where the one before it ends. The blade is drawn back till bladeWay's .30 and has passed at .80.
  const guard = manWith(stand, {p: [-.03, .885, 0], r: [16, 2, 0], c: [14, 6, 0], h: [0, 4, 0], fR: [-.27, 0, .16, 8, 32], fL: [.25, 0, -.13, 0, -4], kR: [.9, 0, .4], kL: [1, 0, -.12], g: [.29, 1.05, .07, -9, 56, 0], eR: [-.4, -.8, .5], eL: [-.1, -.9, -.5]}), step = {p: [.06, .85, 0], fR: [-.27, 0, .16, 26, 32]};
  const high = manWith(guard, {p: [-.08, .895, .02], r: [30, 0, 0], c: [40, -2, 0], h: [4, 4, 0], g: [.07, 1.38, .28, 14, 106, 0], eR: [-.5, -.5, .8], eL: [.5, -.6, -.4]}), across = manWith(guard, {...step, r: [4, 5, 0], c: [2, 13, 0], g: [.46, 1.24, .04, -28, 34, 0], eL: [.1, -.8, -.6]}), left = manWith(guard, {...step, r: [-14, 6, 0], c: [-38, 15, 0], h: [-8, 6, 0], g: [.27, .97, -.15, -76, -30, 0], eR: [.1, -.7, .7], eL: [-.4, -.4, -.8]});
  const coil = manWith(guard, {p: [-.03, .865, -.02], r: [-20, 3, 0], c: [-48, 8, 0], h: [-2, 5, 0], g: [.20, 1.14, -.26, -108, 10, 0], eR: [.3, -.5, .8], eL: [-.5, -.5, -.7]}), sweep = manWith(guard, {...step, r: [2, 4, 0], c: [2, 9, 0], g: [.50, 1.23, .06, -14, 8, 0], L: [.20, 1.14, -.30], eL: [-.4, -.5, -.8]}), right = manWith(guard, {...step, r: [18, 2, 0], c: [40, 5, 0], h: [6, 4, 0], g: [.34, 1.34, .43, 66, 14, 0], L: [-.16, 1.12, -.42], eR: [-.4, -.7, .6], eL: [-.5, -.3, -.8]});
  const over = manWith(guard, {p: [-.07, .91, 0], r: [10, -3, 0], c: [10, -8, 0], h: [0, 4, 0], g: [.06, 1.63, .07, 2, 118, 0], eR: [.3, -.2, .95], eL: [.4, -.2, -.9]}), fall = manWith(guard, {...step, c: [6, 14, 0], g: [.44, 1.46, .04, 0, 48, 0], eR: [-.2, -.7, .7], eL: [-.1, -.7, -.7]}), low1 = manWith(guard, {p: [.07, .80, 0], r: [6, 16, 0], c: [4, 27, 0], h: [0, 12, 0], fR: [-.27, 0, .16, 32, 32], g: [.43, .95, .03, -2, -24, 0]});
  // name: [poses, loops, posture at 0…1, seconds].
  return {idle: [8, 1, t => { const a = 2 * Math.PI * t; return manWith(breathe(stand)(t), {h: [16 * Math.sin(a), 2 + 2 * Math.cos(a), 0], p: [0, .93, .014 * Math.sin(a)]}); }, 5],
    walk: [16, 1, manGait({L: 1.34, on: .60, up: .055, low: .895, bob: .014, sway: .016, lean: 4, head: 2, arms: 1, heel: 14, toe: 34, wide: .085, base: manWith(stand, low)}), 0], march: [16, 1, manGait({L: 1.62, on: .56, up: .085, low: .872, bob: .012, sway: .006, lean: -1, head: 0, arms: .5, heel: 8, toe: 30, wide: .085, base: manWith(stand, {...ready, g: [.20, 1.20, .10, -46, 34, 0]})}), 0],
    run: [16, 1, manGait({L: 1.96, on: .42, up: .19, low: .855, bob: .030, sway: .012, lean: 15, head: 4, arms: 1.7, heel: 10, toe: 48, wide: .070, base: manWith(stand, ready)}), 0], creep: [16, 1, manGait({L: 1.50, on: .52, up: .12, low: .735, bob: .016, sway: .012, lean: 38, head: 10, arms: 1.2, heel: 8, toe: 40, wide: .095, base: manWith(stand, {g: [.36, .98, .12, -14, -6, 0], R: true, L: true, eR: [-.5, -.7, .6], eL: [0, -.95, -.4]})}), 0],
    aim: [4, 1, breathe(aim, .6), 4], shoot: [8, 0, fire(aim), .42], kneel: [9, 0, manKeys([[0, stand], [.45, manWith(crouch, {p: [-.06, .72, .01]})], [1, kneel]]), .75], low: [4, 1, breathe(kneel, .6), 4], lowShoot: [8, 0, fire(kneel), .42], prone: [12, 0, manKeys([[0, kneel], [.45, manWith(prone, {p: [-.34, .40, .06], r: [6, 54, 0], c: [6, 50, 0], h: [0, 8, 0], fR: [-1.02, 0, .24, 66, 16], fL: [-.92, 0, -.13, 66, -10], kR: [.6, -.8, .3], kL: [.6, -.8, -.2], g: [.24, .56, .11, -4, -4, 0], L: [.36, .06, -.24], eL: [-.3, .1, -.9]})], [1, prone]]), 1.0], lie: [4, 1, breathe(prone, .5), 4], lieShoot: [8, 0, fire(prone), .42],
    back: [14, 0, manKeys([[0, stand], [.22, reel(-.08, -16)], [.62, halfBack, 1], [.86, back, 1], [1, back]]), 1.0], face: [14, 0, manKeys([[0, stand], [.25, reel(.06, 24)], [.60, knees, 1], [.88, face, 1], [1, face]]), 1.3], side: [14, 0, manKeys([[0, stand], [.24, reel(.02, 10, 1)], [.62, halfSide, 1], [.88, side, 1], [1, side]]), 1.1], sink: [14, 0, manKeys([[0, stand], [.20, reel(.03, 16)], [.48, knees, 1], [.62, knees], [.90, slid(face, .06), 1], [1, slid(face, .06)]]), 1.7],
    point: [10, 0, manKeys([[0, stand], [.25, point], [.45, manWith(point, {L: [.46, 1.48, -.26]})], [.70, point], [1, stand]]), 2.2], hop: [10, 0, manKeys([[0, crouch], [.22, air], [.50, manWith(air, {p: [0, .94, 0], fR: [-.05, 0, .15, 20, 8], fL: [.12, 0, -.13, 8, -6]})], [.70, drop, 1], [1, stand]]), .9],
    guard: [4, 1, breathe(guard, .8), 4], cutA: [17, 0, manKeys([[0, guard], [.30, high], [.55, across, 1], [.80, left, 2], [1, manWith(left, {p: [.03, .86, 0]})]]), .72], cutB: [17, 0, manKeys([[0, manWith(left, {p: [.03, .86, 0]})], [.30, coil], [.55, sweep, 1], [.80, right, 2], [1, manWith(right, {p: [.03, .86, 0]})]]), .70], cutC: [22, 0, manKeys([[0, manWith(right, {p: [.03, .86, 0]})], [.30, over], [.55, fall, 1], [.80, low1, 2], [1, guard]]), .84]};
};
// The poses, all in one table: at: each clip's {row, n, loop, s, L: metres a round}; data: rows of 3 texels a bone. A looping clip has its first pose once more at its end.
let manTable = null;
function soldierPoses() {
  if (manTable) return manTable; const rows = [], at = {}, B = MAN.at.length, go = {walk: 1.34, march: 1.62, run: 1.96, creep: 1.50};
  for (const [k, [n, loop, f, s]] of Object.entries(manClips())) { at[k] = Object.freeze({row: rows.length, n: loop ? n : n - 1, loop: !!loop, s, L: go[k] || 0}); for (let i = 0; i < n + (loop ? 1 : 0); i++) { const M = manBones(f(loop ? (i % n) / n : i / (n - 1))), up = manLift(M); if (up) for (const q of M) q[3] = C.add(q[3], [0, up, 0]); rows.push(manRows(M)); } }
  const W = 64, H = 512; if (B * 3 > W || rows.length > H) throw Error('soldiers: too many poses'); const data = new Float32Array(W * H * 4); rows.forEach((r, i) => data.set(r, i * W * 4)); return manTable = Object.freeze({at: Object.freeze(at), data, W, H, rows: rows.length});
}
// How high the hips are in a row of the table (and the way to the next).
function poseHips(row) { const T = soldierPoses(), i = Math.floor(row), h = r => { const o = (r * T.W + 1) * 4; return T.data[o + 1] * MAN.at[0][1] + T.data[o + 3]; }, k = row - i; return h(i) * (1 - k) + (k > 0 ? h(i + 1) * k : 0); }
// How far a posture is to be raised so that nothing of the thickest of them is in the ground (a fall is given in words, not to the centimetre).
const MAN_THICK = [[[0, .10, 0], .15], [[0, .22, 0], .155], [[0, .15, 0], .13], [[0, -.05, 0], .075], [[0, -.10, 0], .055], [[0, -.05, 0], .075], [[0, -.10, 0], .055], [[0, 0, 0], .06], [[0, 0, 0], .06], null, [[0, 0, 0], .06], [[0, 0, 0], .06], null, null];
const manLift = M => { let low = 0; M.forEach((q, i) => { const t = MAN_THICK[i]; if (t) low = Math.min(low, q[3][1] + manV.go(q, t[0])[1] - t[1]); }); return -low; };

// The solids of a kind, for a level: 0 near … 3 far off. KS infantry R1.
// Dimensions below are in mm in MAN's bind frame (+X forward, +Y up, +Z right).
// No new vertex attributes, textures, instance groups or frame callbacks.
function soldierKit(d) {
  const V = [];
  let bone = 0;
  const on = name => { bone = MAN.bones.indexOf(name); };
  const tri = (a, b, c, paint, inside) => {
    const u = C.sub(b, a), v = C.sub(c, a), normal = C.cross(u, v), length = C.len(normal);
    if (length < 1e-6) return;
    const out = C.dot(normal, C.sub(a, inside)) >= 0, k = (out ? 1 : -1) / length;
    for (const p of out ? [a, b, c] : [a, c, b]) V.push(p[0] * .001, p[1] * .001, p[2] * .001,
      bone, normal[0] * k, normal[1] * k, normal[2] * k, 0, paint[0], paint[1], paint[2], paint[3] || 0);
  };
  const face = (p, paint, from = [0, p[0][1], 0]) => {
    for (let i = 2; i < p.length; ++i) tri(p[0], p[i - 1], p[i], paint, from);
  };
  // Side zero is always the front. A separate colour on a band or a facet is free.
  const section = {
    3: [[.82,-1],[.82,1],[-1,0]],
    4: [[1,-1],[1,1],[-1,1],[-1,-1]],
    5: [[1,-.61],[1,.61],[-.27,1],[-1,0],[-.27,-1]],
    6: [[1,-.57],[1,.57],[0,1],[-1,.57],[-1,-.57],[0,-1]],
    8: [[1,-.50],[1,.50],[.49,1],[-.55,1],[-1,.50],[-1,-.50],[-.55,-1],[.49,-1]]
  };
  // Each ring: height, fore-aft centre, half depth, half width, optional lateral centre.
  // The cap mask closes the first (1) and/or last (2) ring. Omit hidden joint faces.
  const shell = (n, rings, paint, caps = 3) => {
    const points = rings.map(([y,x,a,b,z=0]) => section[n].map(([f,s]) => [x + f*a, y, z + s*b]));
    const centre = ([y,x,a,b,z=0]) => [x,y,z];
    const color = (j,i) => typeof paint === 'function' ? paint(j,i) : Array.isArray(paint[0]) ? paint[j] : paint;
    for (let j=0; j+1<points.length; ++j) {
      const lo = points[j], hi = points[j+1], mid = C.mul(C.add(centre(rings[j]), centre(rings[j+1])), .5);
      for (let i=0; i<n; ++i) {
        const k = (i+1)%n;
        face([lo[i],lo[k],hi[k],hi[i]],color(j,i),mid);
      }
    }
    const last = points.length-1;
    if (caps & 1) face(points[0],color(0,-1),centre(rings[1]));
    if (caps & 2) face(points[last],color(last-1,-2),centre(rings[last-1]));
  };
  // Tapered rectangular sections along +X. End data: bottom, top, half width, centre Z. Upper mask bits skip buried sides.
  const rail = (x,a,X,b,c,caps=3) => {
    const ring = (u,[y,Y,w,z=0]) => [[u,y,z-w],[u,Y,z-w],[u,Y,z+w],[u,y,z+w]];
    const A=ring(x,a), B=ring(X,b), mid=[(x+X)/2,(a[0]+a[1]+b[0]+b[1])/4,((a[3]||0)+(b[3]||0))/2];
    if (caps&1) face(A,c,mid);
    if (caps&2) face(B,c,mid);
    for(let i=0;i<4;i++) if(!(caps & (4<<i))) face([A[i],B[i],B[(i+1)%4],A[(i+1)%4]],c,mid);
  };
  // A panel on the front of the solid beneath it.
  const panel = (x,y,w,X,Y,W,c,z=0,Z=z) => face([[x,y,z-w],[x,y,z+w],[X,Y,Z+W],[X,Y,Z-W]],c,[-600,(y+Y)/2,(z+Z)/2]);
  return {on,face,shell,rail,panel,out:()=>new Float32Array(V)};
}
const MAN_PAINT = {
  black:[.066,.081,.105], seam:[.13,.155,.19], steel:[.32,.36,.41], chrome:[.65,.70,.73],
  ice:[.84,.89,.945], porcelain:[.965,.96,.935], edge:[.68,.72,.78], sand:[.82,.675,.46],
  bronze:[.53,.39,.245], yellow:[.97,.695,.14], iron:[.35,.405,.475], alloy:[.50,.565,.62],
  boot:[.115,.12,.132], belt:[.21,.18,.16], skin:[.765,.545,.402], lip:[.395,.255,.20],
  shirt:[.535,.695,.795], vest:[.125,.165,.21], khaki:[.615,.595,.51],
  field:[.37,.395,.34], fieldPlate:[.235,.28,.275], cap:[.325,.355,.315],
  tunic:[.34,.275,.22], cloak:[.16,.205,.43], fold:[.105,.14,.305], linen:[.82,.715,.53],
  blade:[.58,1,.84], blue:[.20,.42,.73,.73], gold:[.875,.61,.22], orange:[.94,.395,.12,.14],
  id:[.72,.75,.77,.88], lens:[.07,.155,.22,.18], lamp:[.98,.16,.075]
};
// The grip and handguard still use the two contact points of MAN_STAND.
function manWeapon(K,d,o) {
  const {black:X,seam:D,steel:S,chrome,blade}=MAN_PAINT, {rail,on}=K;
  on('gun');
  const beam = (a,b,y,h,w,H,W,c,m=3) => rail(a,[y-h,y+h,w],b,[y-H,y+H,W],c,m);
  if(o.blade){
    if(d<3) beam(-70,332,1192,20,18,20,18,D);
    if(!d) beam(292,344,1192,25,22,23,21,chrome);
    const r=[17,19,23,24][d];
    beam(330,1275,1192,r,r,r*.78,r*.78,blade,d===3?0:2);
    return;
  }
  const [end,butt,h,w]={
    carbine:[447,218,34,24], rifle:[655,295,30,21], compact:[389,165,36,26],
    pistol:[312,45,29,20], heavy:[795,277,49,38], scout:[548,218,29,20]
  }[o.gun];
  const heavy=o.gun==='heavy', pistol=o.gun==='pistol', tube=heavy?24:13;
  if(d>=2) { beam(-butt,end,1206,h,w,h*.46,w*.68,X,d===3?0:2); return; }
  const stop=pistol?230:Math.min(371,Math.round(end*.69));
  if(d) {
    beam(-butt,stop,1206,h,w,h*.9,w,D,3);
    beam(stop-1,end,1215,tube,tube,tube*.85,tube*.85,X,2);
    return;
  }
  const rod=(start,finish,y,q,c) => {
    const r=x=>[[x,y+q,0],[x,y-q,-q],[x,y-q,q]],a=r(start),b=r(finish);
    const mid=[(start+finish)/2,y,0];
    if(start<100) K.face(a,c,mid);
    K.face(b,c,mid);
    for(let i=0;i<3;i++) K.face([a[i],b[i],b[(i+1)%3],a[(i+1)%3]],c,mid);
  };
  beam(-butt,stop,1206,h,w,h*.9,w,D,3);
  rod(stop-1,end,1215,tube*1.16,X);
  // The hand covers the rear face of the grip.
  rail(-34,[1096,1186,16],9,[1108,1185,14],X,10);
  if(!pistol) {
    rail(72,[heavy?1010:1106,heavy?1170:1183,heavy?44:17],heavy?180:124,[heavy?1022:1120,heavy?1170:1184,heavy?44:17],S,11);
    rod(18,heavy?208:155,1208+h+11,15,X);
    beam(end-(heavy?92:39),end+5,1215,tube*1.34,tube*1.3,tube*1.26,tube*1.24,D,2);
  }
}

// Faceted helmets and open faces. Recesses use the colour already carried by a vertex.
function manHead(K,d,o) {
  const {on,face,shell,rail,panel}=K, P=MAN_PAINT, X=P.black, W=o.helm, a=o.mark;
  on('head');
  const n=o.hard&&!d?8:6;
  shell(4,[[1452,0,58,59],[1595,1,58,59]],o.fleet?P.skin:X,0);
  if(o.blade){
    // Soft, sloping hood with a recessed hard faceguard.
    shell(n,[[1486,-29,105,140],[1660,-18,124,137],[1792,-10,112,113],[1852,-29,65,60]],
      (j,i)=>i===0&&j<2?P.fold:(i===1||i===n-1)&&j===0?P.fold:P.cloak);
    shell(6,[[1548,73,43,64],[1657,77,61,89],[1740,63,64,83],[1775,52,57,58]],
      (j,i)=>j===1&&i===0?X:W,1);
    panel(139,1650,27,131,1711,35,W);
    if(!d) {
      panel(135,1617,11,140,1660,16,P.edge);
      panel(131,1724,46,127,1745,49,o.lead?P.gold:P.chrome);
    }
    return;
  }
  if(o.hard) {
    const r=o.clone;
    if(!d) {
      // The two armours differ in crown, brow, jaw and how the cheek plates slope.
      shell(n,r?[[1543,17,88,81],[1599,21,107,98],[1671,8,115,106],[1713,3,119,111],[1787,-5,95,89],[1817,-17,51,50]]:
        [[1549,18,99,96],[1594,10,124,121],[1674,4,112,111],[1724,0,129,123],[1790,-7,100,100],[1823,-14,56,55]],
        (j,i)=>j===0&&i!==0?P.edge:j===2&&i===0?X:j===2&&(i===1||i===7)?P.seam:W,3);
      if(r) {
        // Dorsal rib, inset face shield and paired angled cheek inlays.
        rail(-111,[1740,1842,8],83,[1750,1814,14],o.lead?P.gold:a);
        panel(132,1581,12,127,1676,17,X);
        panel(125,1675,55,125,1710,58,P.lens);
        panel(125,1714,16,94,1787,16,a);
        for(const s of [-1,1]){
          face([[134,1602,20*s],[133,1648,42*s],[130,1624,62*s],[117,1576,39*s]],P.edge);
          face([[125,1646,58*s],[65,1640,98*s],[110,1610,74*s]],P.steel);
        }
      } else {
        // Split wraparound lenses and a compact dark respirator.
        panel(121,1671,19,135,1718,6,W);
        panel(132,1714,64,134,1729,66,P.seam);
        for(const s of [-1,1]){
          face([[120,1660,6*s],[121,1688,6*s],[122,1674,54*s],[65,1685,114*s],[61,1655,107*s]],W);
          face([[140,1592,15*s],[134,1618,0],[131,1644,42*s],[134,1616,62*s]],P.edge);
          face([[142,1594,14*s],[135,1625,49*s],[135,1638,41*s],[144,1615,0]],P.seam);
          face([[138,1595,32*s],[129,1564,37*s],[130,1564,56*s],[140,1594,57*s]],X);
          face([[51,1627,121*s],[-31,1637,121*s],[-34,1718,124*s],[51,1714,124*s]],P.edge);
        }
        panel(127,1551,23,145,1599,15,P.seam);
      }
    } else {
      shell(6,[[1548,15,99,93],[1663,9,114,110],[1718,0,120,117],[1824,-9,72,72]],
        (j,i)=>j===1&&(i===0||i===1||i===5)?X:W);
      if(r){
        panel(117,1588,12,126,1674,19,X);
        rail(-95,[1740,1840,9],69,[1750,1813,15],a,0);
      } else panel(117,1554,21,124,1639,16,P.seam);
    }
    return;
  }
  // Head under a field cap or an open crested helmet.
  const skin=o.lead?P.skin:o.fleet?[.72,.485,.34]:[.72,.525,.405];
  if(d) shell(4,[[1546,17,66,55],[1709,7,99,76]],skin,0);
  else shell(6,[[1546,17,66,57],[1607,13,88,76],[1716,4,92,83]],skin,1);
  if(!d){
    for(const s of [-1,1]){
      panel(102,1644,11,102,1651,13,P.belt,26*s);
      panel(102,1654,13,101,1658,14,P.lip,27*s,26*s);
    }
    face([[118,1612,0],[102,1611,-12],[102,1652,0],[102,1611,12]],skin);
    face([[102,1611,-12],[102,1611,12],[118,1612,0]],P.lip,[70,1640,0]);
    panel(97,1586,15,98,1591,14,P.lip);
  }
  if(o.fleet){
    if(d) shell(6,[[1669,-8,142,132],[1773,-20,121,112],[1822,-30,65,67]],(j,i)=>j===0&&i===0?P.vest:W);
    else shell(n,[[1677,-8,144,133],[1701,-7,143,130],[1772,-20,119,113],[1825,-30,65,67]],
      (j,i)=>j===1&&(i===0||i===1||i===n-1)?P.vest:W,3);
    // The rear skirt opens towards the jaw, leaving the face clear.
    if(d) rail(-141,[1549,1695,102],-58,[1549,1695,105],W,9);
    else for(const s of [-1,1]){
      rail(-144,[1537,1703,28,88*s],25,[1571,1706,17,98*s],W,11);
      face([[30,1615,91*s],[27,1593,96*s],[91,1552,29*s],[92,1562,30*s]],X);
    }
    if(!d) panel(88,1536,32,94,1558,39,W);
  } else {
    const officer=o.lead;
    if(d&&!officer) shell(n,[[1666,-10,124,110],[1735,-16,119,117],[1811,-24,82,82]],W,3);
    else shell(n,officer?[[1674,-9,108,94],[1712,-8,110,102],[1782,-5,122,110]]:
      [[1666,-10,124,110],[1714,-17,127,121],[1780,-15,113,103],[1811,-24,82,82]],
      (j,i)=>j===0?(officer?P.fieldPlate:P.seam):W,3);
    rail(56,[1674,1695,89],161,[1663,1673,71],officer?X:W,2);
    if(!d) {
      panel(officer?110:112,1736,13,114,1758,11,P.chrome);
      if(!officer) for(const s of [-1,1])
        rail(-105,[1562,1706,18,83*s],24,[1593,1694,14,85*s],W,11);
    }
  }
}

// Body plates and load-bearing equipment.
function manTrunk(K,d,o) {
  const {on,face,shell,rail,panel}=K, P=MAN_PAINT, X=P.black, A=o.plate, U=o.suit, hard=o.hard;
  const b=o.gunner?1.075:o.clone ? .98 : 1, n=6;
  on('pelvis');
  const belt=hard?(o.clone?P.steel:P.edge):o.blade?P.belt:P.boot;
  if(d) shell(5,[[o.field?827:876,-4,103,145*b],[1003,0,129,170*b],[1147,0,112,147*b]],[hard?A:o.fleet?P.khaki:U,belt],1);
  else shell(5,[[o.field?827:876,-4,103,145*b],[993,0,131,170*b],[1070,0,127,168*b],[1151,0,106,141*b]],
    (j,i)=>j===1?belt:hard?(j===0&&i!==0?X:A):o.fleet?(j===0?P.khaki:A):U,1);
  if(!d) {
    panel(133,1003,40,131,1062,40,hard?A:P.chrome);
    if(hard) panel(135,1018,16,133,1049,17,o.clone?o.mark:P.steel);
    for(const s of [-1,1]){
      const c=hard?A:o.fleet?P.belt:P.fieldPlate;
      rail(68,[988,1065,33,122*s],137,[976,1059,31,121*s],c,s===1?14:26);
      panel(138,1031,30,138,1054,31,hard?P.edge:X,121*s);
    }
  }
  if(o.blade || o.clone&&o.lead){
    const tab=o.blade?P.linen:P.fold;
    panel(146,894,105,139,1006,97,tab);
  }
  on('chest');
  const shoulder=o.fleet?186:205, under=o.fleet?P.shirt:hard?P.seam:U;
  if(d) shell(n,[[1094,0,113,141*b],[1387,4,150,shoulder*b],[1495,-16,99,139*b]],A,2);
  else shell(n,[[1094,0,113,141*b],[1227,3,132,171*b],[1387,4,148,shoulder*b],[1495,-16,99,139*b]],
    (j,i)=>j===0&&!o.fleet?(hard?P.edge:under):j===2&&i===0&&o.fleet?P.shirt:A,2);
  if(!d){
    if(hard || o.field || o.blade){
      // Lower edge of the cuirass, two angled shoulder straps and an ID panel.
      face([[138,1227,-92],[165,1250,0],[138,1227,92],[128,1198,0]],hard?P.edge:P.seam);
      for(const s of [-1,1]){
        face([[139,1229,92*s],[163,1250,0],[169,1378,0],[153,1392,110*s]],A);
        face([[169,1378,0],[153,1392,110*s],[85,1496,74*s],[85,1496,0]],A);
        panel(140,1414,14,63,1500,11,o.blade?P.linen:o.clone?o.mark:hard?P.edge:P.seam,103*s,96*s);
      }
      if(o.field || o.clone || o.blade) panel(165,1334,20,165,1353,20,o.blade?P.gold:P.id,-58);
      if(hard) for(const y of [1123,1164]) panel(131+(y-1123)*.15,y,36,132+(y-1123)*.15,y+12,36,P.steel);
    } else {
      panel(136,1230,22,154,1388,31,P.shirt);
      panel(154,1388,31,84,1497,49,P.shirt);
      for(const s of [-1,1]){
        panel(139,1247,27,151,1340,32,P.seam,72*s);
        panel(150,1321,27,152,1342,31,X,72*s);
      }
      panel(154,1358,21,155,1377,21,P.id,-62);
    }
  }
  if(o.blade) {
    if(!d) for(const s of [-1,1]){
      face([[152,1415,137*s],[116,1476,98*s],[166,1396,27*s],[160,1368,0],[170,1382,66*s]],P.linen);
      rail(-143,[1445,1530,65,121*s],103,[1450,1491,49,117*s],P.cloak);
    }
    return;
  }
  if(o.gunner || o.clone&&o.lead){
    rail(-263,[1085,1465,137],-81,[1100,1460,151],hard?P.edge:P.fieldPlate,1);
    if(!d){
      face([[-266,1131,-110],[-266,1415,-110],[-266,1415,110],[-266,1131,110]],hard?A:P.seam,[0,1300,0]);
      if(o.clone&&o.lead) shell(3,[[1455,-193,9,8,-89],[1900,-218,5,4,-89]],P.seam,2);
      else for(const s of [-1,1]) shell(3,[[1100,-181,48,39,s*151],[1340,-181,45,38,s*151]],P.steel);
    }
  } else if(hard){
    rail(-177,[1201,1439,103],-85,[1170,1465,127],A,1);
    if(!d){
      face([[-179,1268,-79],[-179,1396,-79],[-179,1396,79],[-179,1268,79]],P.edge,[0,1300,0]);
      face([[-182,1292,-43],[-182,1382,-43],[-182,1382,43],[-182,1292,43]],o.clone?o.mark:A,[0,1300,0]);
      face([[-139,1023,-99],[-139,1084,-99],[-139,1084,99],[-139,1023,99]],P.steel,[0,1000,0]);
    }
  } else if(!o.lead) {
    rail(-191,[1132,1395,104],-87,[1110,1422,126],o.field?P.fieldPlate:P.vest,1);
    if(!d) face([[-194,1327,-102],[-194,1386,-102],[-194,1386,102],[-194,1327,102]],o.field?P.field:P.steel,[0,1350,0]);
  }
}
function manLimbs(K,d,o){
  const {on,shell,rail}=K, P=MAN_PAINT, X=P.black, A=o.plate, suit=o.suit;
  const hard=o.hard, armored=hard||o.blade, m=4;
  const pants=o.fleet?P.khaki:suit, elbow=armored?X:suit, boot=armored?A:P.boot;
  for(const s of [1,-1]){
    const R=s>0?'R':'L', z=205*s;
    const cap=o.gunner&&s>0&&o.hard?P.steel:o.lead&&s>0&&!o.blade?(o.clone?P.gold:o.field?P.fieldPlate:P.orange):o.clone?o.mark:o.fleet?suit:A;
    on('arm'+R);
    if(!d){
      const half=[1349,-3,71,69,214*s], shoulder=[1443,-7,86,79,210*s], end=[1518,-8,51,49,196*s];
      shell(5,[[1143,0,45,44,z],half,shoulder,end],[hard?A:suit,cap,armored?A:o.field?P.fieldPlate:suit],2);
    } else shell(4,[[1144,0,43,42,z],[1358,0,63,59,z],[1506,-6,60,57,202*s]], [hard?A:suit,cap],2);
    on('fore'+R);
    const glove=o.fleet?P.skin:X;
    if(!d&&armored) shell(m,[[1197,0,51,50,z],[1106,0,54,51,z],[928,3,42,38,208*s],[791,8,40,37,z]], [elbow,A,glove],2);
    else shell(m,[[1194,0,50,48,z],[934,3,42,38,208*s],[791,8,40,37,z]],[armored?A:suit,glove],2);
    on('leg'+R);
    if(!d&&hard) {
      shell(4,[[925,0,89,76,93*s],[572,7,61,56,99*s],[487,6,54,53,100*s]], [A,X],2);
    } else shell(m,[[966,0,87,77,93*s],[518,10,59,55,100*s]],hard?A:pants,2);
    if(o.blade||o.lead&&o.clone){
      const base=o.blade?573:760, tab=o.blade?P.linen:P.fold;
      K.panel(93,base,59,102,936,56,tab,s*65,s*59);
      if(!d&&o.blade) K.panel(96,base,58,97,base+25,58,o.lead?P.gold:P.tunic,s*65);
    }
    on('shin'+R);
    if(!d) {
      shell(4,[[532,10,55,55,100*s],[o.fleet?349:433,0,62,55,101*s],[95,-3,43,41,105*s]],
        [armored?A:pants,boot],1);
      if(armored){
        const a=o.clone?o.mark:A;
        rail(51,[444,565,50,100*s],87,[463,548,40,100*s],a,2);
      }
    } else shell(4,[[542,9,61,56,100*s],[90,-3,43,42,105*s]],boot,1);
    on('foot'+R);
    const f=105*s;
    rail(-76,[0,132,47,f],181,[0,45,49,f],boot,d?34:3);
  }
}

// Two coarse shapes retain the shoulder width, head profile, weapon length and leg colours.
function manFar(K,d,o){
  const {on,shell,rail,face}=K, P=MAN_PAINT, X=P.black, A=o.plate, U=o.suit, far=d===3;
  const machine=o.droid, heavy=o.heavy, thin=machine&&!heavy, armored=o.hard||o.blade;
  const leg=machine||o.hard?A:o.fleet?P.khaki:U, boot=machine||armored?A:P.boot;
  const g=heavy?1.08:thin ? .52 : 1, b=heavy?285:thin?148:far?234:201;
  on('chest');
  if(far) {
    shell(4,[[thin?947:879,0,thin?69:119,thin?90:154],[heavy?1560:1485,-16,thin?128:heavy?180:142,b]],A,2);
  } else {
    on('pelvis');
    shell(4,[[872,0,thin?60:101,thin?125:141],[1163,0,thin?46:110,thin?58:145]],thin?P.bronze:leg,1);
    on('chest');
    shell(heavy?6:5,[[1110,0,thin?52:115,thin?76:142],[1386,-5,thin?111:heavy?203:147,b],[heavy?1643:1512,-16,thin?75:95,thin?104:154]],A,2);
    if(o.gunner||o.clone&&o.lead) rail(-256,[1120,1462,133],-65,[1117,1462,144],A,1);
  }
  on('head');
  if(heavy) shell(3,[[1450,121,100,84],[1731,32,89,63]],P.alloy,2);
  else if(thin) {
    shell(3,[[1424,-13,41,33],[1767,-20,48,46]],P.bronze,0);
    if(far){
      const back=[-69,1680,0],l=[-60,1831,-54],r=[-60,1831,54],tip=[221,1598,0],mid=[-22,1741,0];
      const col=o.lead?P.yellow:A;
      face([l,r,tip],col,mid); face([back,l,tip],col,mid); face([back,r,tip],col,mid); face([back,l,r],col,mid);
    } else rail(-62,[1696,1832,57],212,[1557,1632,38],o.lead?P.yellow:A);
  } else {
    const hat=o.blade?P.cloak:o.helm;
    if(far) shell(3,[[1471,1,122,113],[1832,-14,103,105]],hat,2);
    else shell(4,[[1484,5,79,82],[1660,0,117,108],[1825,-13,79,82]],
      [o.hard?hat:o.blade?P.fold:P.skin,hat],2);
    if(!far&&o.hard) K.panel(119,1662,96,108,1718,91,X);
  }
  for(const s of [1,-1]){
    const R=s>0?'R':'L', z=205*s;
    if(!far){
      on('arm'+R);
      shell(3,[[1480,0,85*g,77*g,thin?176*s:z],[1136,0,52*g,52*g,z]],o.fleet?U:o.clone?o.mark:A,1);
      on('fore'+R);
      shell(3,[[1200,0,56*g,52*g,z],[793,3,43*g,38*g,z]],armored||machine?A:U,0);
    }
    on('leg'+R);
    shell(3,[[978,0,91*g,82*g,93*s],[492,6,64*g,56*g,100*s]],leg,0);
    on('shin'+R);
    if(far){
      const a=[63*g,535,100*s-62*g],b=[63*g,535,100*s+62*g],c=[-56*g,535,100*s];
      const e=[108*g,0,105*s],f=[-42*g,0,105*s],mid=[4,288,103*s];
      face([a,b,e],boot,mid); face([b,c,f,e],boot,mid); face([c,a,e,f],boot,mid);
    } else shell(3,[[535,8,67*g,62*g,100*s],[71,0,48*g,50*g,105*s]],boot,0);
    if(!far){
      // A closed heel and one sloping upper face, shared by the two toe corners.
      const z0=105*s,t=47*g,h=[-72,0,z0-t],i=[-72,0,z0+t],j=[-72,122,z0+t],k=[-72,122,z0-t];
      const p=[174,0,z0-t],q=[174,0,z0+t],mid=[8,47,z0];
      face([h,i,j,k],boot,mid); face([h,k,p],boot,mid); face([i,j,q],boot,mid); face([k,j,q,p],boot,mid);
    }
  }
  if(!heavy) manWeapon(K,d,o);
  else { on('gun'); rail(-54,[1132,1216,49,12],475,[1152,1193,36,12],P.seam,far?0:2); }
}
function manSolid(K,d,o){
  if(o.blade){
    const {cloak,fold}=MAN_PAINT, n=d===0?6:4;
    const cloth=(j,i)=>i===0||i===3?fold:cloak;
    K.on('chest');
    K.shell(n,[[1517,-116,45,147],[1011,-190,39,246]],cloth,d<2?1:0);
    K.on('pelvis');
    K.shell(n,[[1050,-186,42,241],[294,-269,44,328]],cloth,d<2?2:0);
  }
  if(d>=2) return manFar(K,d,o);
  manTrunk(K,d,o);
  manHead(K,d,o);
  manLimbs(K,d,o);
  manWeapon(K,d,o);
}
// The light chassis has an exposed central spine, a raked optical head and a radio pack.
// The heavy chassis has a recessed sensor cowl, a ribbed waist and a forearm emitter.
function droidSolid(K,d,o) {
  if(d>=2) return manFar(K,d,o);
  const {on,rail,shell,panel,face}=K, P=MAN_PAINT, X=P.black, A=o.plate, H=o.heavy, M=H?P.steel:P.bronze;
  const n=d?4:6, m=d?3:4, stripe=o.lead?P.yellow:M;
  on('pelvis');
  shell(n,[[880,1,53,H?136:105],[969,-5,H?104:76,H?168:128],[1020,0,H?85:57,H?107:75]], [M,A],3);
  if(H){
    shell(n,[[977,0,89,106],[1248,-5,126,148]],P.seam,0);
    if(!d) for(const y of [1040,1105,1170]) panel(106+(y-1040)*.15,y,66,109+(y-1040)*.15,y+21,64,M);
    on('chest');
    shell(6,[[1129,3,127,139],[1289,-5,184,234],[1460,-15,202,267],[1610,-28,142,205],[1695,-40,91,106]],
      (j,i)=>j===0?M:i===0&&j>1?P.seam:j>1?P.alloy:A,3);
    rail(129,[1241,1491,113],204,[1322,1451,89],A,2);
    if(!d) {
      rail(-206,[1280,1520,137],-121,[1242,1587,153],M,1);
      for(const s of [-1,1]){
        face([[202,1450,83*s],[146,1569,99*s],[105,1517,220*s],[145,1449,185*s]],P.alloy);
        face([[-207,1300,46*s],[-207,1480,46*s],[-207,1480,120*s],[-207,1300,120*s]],P.seam,[0,1350,0]);
      }
      panel(206,1381,12,206,1406,12,P.lamp,-64);
    }
    on('head');
    shell(5,[[1445,153,53,57],[1581,128,82,78],[1694,44,94,76],[1735,22,43,44]],(j,i)=>i===0&&j===1?M:P.alloy);
    panel(212,1567,39,203,1596,37,X);
    if(!d) panel(214,1574,22,208,1586,20,P.lamp);
  } else {
    shell(m,[[984,-13,31,36],[1180,-8,34,41]],M,0);
    on('chest');
    shell(n,[[1130,0,50,69],[1248,2,93,105],[1413,-2,100,160],[1489,-15,63,119]],
      (j,i)=>j===0?M:j===2&&i===0&&o.lead?P.yellow:A,3);
    rail(-201,[1181,1498,76],-69,[1156,1480,87],A,1);
    shell(3,[[1466,-159,7,8,-48],[1820,-179,4,4,-48]],M,2);
    if(!d){
      rail(-215,[1225,1418,49],-195,[1219,1422,52],M,1);
      rail(-221,[1301,1399,40],-210,[1298,1401,42],A,1);
      panel(101,1335,44,102,1381,46,o.lead?P.yellow:M);
      panel(104,1345,19,104,1362,18,P.id);
    }
    shell(4,[[1425,0,30,173],[1474,0,29,173]],M,0);
    shell(m,[[1468,-15,25,26],[1574,-5,26,26]],M,0);
    on('head');
    shell(m,[[1531,-6,23,23],[1740,-18,26,24]],A,0);
    // Longitudinal stepped wedge. The neck joins under the rear section.
    rail(-86,[1685,1795,38],11,[1679,1827,67],A,1);
    rail(11,[1679,1827,67],91,[1639,1760,55],o.lead?P.yellow:A,0);
    rail(91,[1639,1760,55],217,[1563,1646,35],A,2);
    if(!d){
      for(const s of [-1,1]){
        face([[30,1730,66*s],[33,1767,66*s],[76,1747,60*s],[70,1708,60*s]],X,[0,1745,0]);
        face([[117,1644,53*s],[179,1605,44*s],[194,1620,42*s],[122,1663,53*s]],M,[60,1663,0]);
      }
      panel(218,1577,26,218,1589,26,M);
      rail(-79,[1594,1736,23],-39,[1624,1746,28],stripe,9);
    }
  }
  for(const s of [1,-1]){
    const R=s>0?'R':'L', z=205*s, u=H?65:32;
    on('arm'+R);
    if(d) shell(4,[[1143,0,u*.72,u*.71,z],[1446,0,u+10,u+12,z],[H?1557:1512,0,u,u,198*s]], [A,H?P.alloy:o.lead?stripe:A],2);
    else shell(4,[[1143,0,u*.72,u*.71,z],[1363,0,u*.84,u*.83,z],[1457,0,u+15,u+16,z],[H?1557:1512,0,u,u,198*s]], [H?M:A,A,H?P.alloy:o.lead?stripe:A],3);
    on('fore'+R);
    if(H) {
      shell(4,[[1212,0,58,56,z],[1090,-4,74,73,z],[802,3,52,51,z]], [M,A],3);
      if(s>0){
        on('gun');
        rail(-81,[1122,1223,52,12],148,[1126,1221,54,12],A);
        if(d) rail(141,[1150,1195,48,12],476,[1154,1191,42,12],X,2);
        else for(const t of [-1,1]) rail(141,[1150,1195,17,12+t*24],476,[1154,1191,17,12+t*24],X,2);
      } else rail(-41,[764,900,44,z],51,[784,912,40,z],M);
    } else {
      shell(m,[[1193,0,36,32,z],[938,1,25,24,z]],A,1);
      rail(-26,[805,962,22,z],37,[816,935,26,z],M);
    }
    on('leg'+R);
    if(d) shell(4,[[960,0,u*1.14,u*1.07,96*s],[495,5,u*.87,u*.80,100*s]],A,0);
    else shell(4,[[954,-1,u,u,96*s],[780,6,u*1.23,u*1.08,98*s],[495,5,u*.80,u*.72,100*s]],A,0);

    on('shin'+R);
    shell(4,[[467,4,u*1.14,u*1.12,100*s],[551,4,u*1.14,u*1.12,100*s]],M);
    if(d) shell(4,[[511,0,u,u*.92,100*s],[72,0,u*.74,u*.73,105*s]],A,0);
    else shell(4,[[511,0,u*.80,u*.75,100*s],[336,-11,u*1.07,u,102*s],[72,0,u*.68,u*.67,105*s]],A,0);
    on('foot'+R);
    rail(-80,[0,107,H?55:37,105*s],173,[0,40,H?63:42,105*s],A);
  }
  if(!H) manWeapon(K,d,o);
}
const MAN_KINDS = (() => {
  const p=MAN_PAINT, all={};
  function squad(key,kit,gun,heights){
    for (const [i,suffix] of ['','Lead','Gun'].entries()){
      const weapon=i===2?'heavy':i===1&&!kit.clone?'pistol':gun;
      all[key+suffix]=[manSolid,{...kit,lead:i===1,gunner:i===2,gun:weapon},heights[i]];
    }
  }
  squad('shock',{hard:true,plate:p.porcelain,helm:p.porcelain,suit:p.black},'carbine',[1.86,1.90,1.90]);
  squad('line',{field:true,plate:p.fieldPlate,helm:p.cap,suit:p.field},'rifle',[1.80,1.82,1.82]);
  squad('ranger',{hard:true,clone:true,mark:p.blue,plate:p.ice,helm:p.ice,suit:p.seam},'compact',[1.82,1.82,1.84]);
  squad('partisan',{fleet:true,plate:p.vest,helm:p.porcelain,suit:p.shirt},'scout',[1.78,1.80,1.80]);
  for(const lead of [false,true]) all[lead?'jediLead':'jedi']=[manSolid,{blade:true,lead,plate:p.porcelain,helm:p.porcelain,suit:p.tunic},1.86];
  all.droid=[droidSolid,{droid:true,plate:p.sand,gun:'carbine'},1.90];
  all.droidLead=[droidSolid,{droid:true,plate:p.sand,lead:true,gun:'pistol'},1.96];
  all.droidHeavy=[droidSolid,{droid:true,plate:p.iron,heavy:true},1.95];
  return all;
})();
// How far a level's surface is from the near one's, in metres (nine corners of ten lie nearer; measured in tests/ground-soldiers-2026-12-27.cjs).
const MAN_ERROR = [0, .022, .045, .09];
// SOLDIERS[kind]: {size: height, levels: [{data: FIGURE_VERTEX numbers a point (x, y, z, bone, normal, 0, colour, how much of it is the army's), n: points, tris, errorM}]}, made when first asked for.
const SOLDIERS = {}; for (const [k, [make, o, H]] of Object.entries(MAN_KINDS)) { let made = null; Object.defineProperty(SOLDIERS, k, {enumerable: true, get: () => made || (made = (() => { const levels = []; for (let d = 0; d < MAN_ERROR.length; d++) { const K = soldierKit(d); make(K, d, o); const data = K.out(); levels.push({data, n: data.length / FIGURE_VERTEX, tris: data.length / FIGURE_VERTEX / 3, errorM: MAN_ERROR[d]}); } return Object.freeze({size: H, levels}); })())}); } Object.freeze(SOLDIERS);
// The level a soldier is drawn at from so far (m), by the vehicles' rule (turretFarMesh): the coarsest that is less than LOD_SWITCH_PX off on the screen. was: the one it has, kept a little longer; k: how many times more may be off where a device is short of time.
function soldierLevel(kind, dist, focal, was = -1, k = 1) { const l = SOLDIERS[kind].levels; for (let i = l.length - 1; i > 0; i--) if (l[i].errorM * focal / Math.max(1, dist) < LOD_SWITCH_PX * k * (was >= i ? 1.12 : 1)) return i; return 0; }
// d of a list for setSoldiers holds FIGURE_STRIDE numbers for each man: 0–2 the place under him (from the view's origin), 3–5 forward (level), 6–8 the ground's normal there (his feet, or all of him when he lies, follow it), 9 his height (m), 10 how far his aim is
// raised (rad), 11 how much higher the pose at 18 is put, 12–14 his army's colour, 15 and 16 two poses (rows of soldierPoses, with the way to the next), 17 how much of the second (below 0: only above the hips; 1 and so much: only the hips and legs), 18 the pose of all above the hips (row + 1; 0: that at 15), 19 fade (1 there … 0 gone).
const GLSL_MAN = `attribute vec4 aI;attribute vec4 aJ;attribute vec4 aK;attribute vec4 aM;attribute vec4 aN;uniform highp sampler2D uPose;uniform mat4 uVP;uniform vec3 uEye;uniform vec3 uUp;uniform vec3 uSun;uniform float uPix;uniform float uH;uniform float uR;uniform float uMist;
vec4 bone1(float b,float k,float row){return texture2D(uPose,vec2((b*3.0+k+0.5)/64.0,(row+0.5)/512.0));}
vec4 bone2(float b,float k,float f){float r=floor(f),t=f-r;vec4 v=bone1(b,k,r);return t>0.002?mix(v,bone1(b,k,r+1.0),t):v;}
// 2026-12-28 aN.z: a pose of its own for all above the hips (its row and 1; 0 none), aK.w higher than it was made, while the legs go on in theirs; aN.y below 0: only what is above the hips comes from the other pose, above 1 (by as much): only the hips and legs.
vec4 bone(float b,float k){float up=b>0.5&&b<6.5||b>12.5?1.0:0.0,own=up*step(0.5,aN.z),w=aN.y<0.0?-aN.y*up:aN.y>1.0?(aN.y-1.0)*(1.0-up):aN.y;vec4 v=bone2(b,k,own>0.5?aN.z-1.0:aM.w);if(own>0.5&&k>0.5&&k<1.5)v.w+=aK.w;return w>0.002?mix(v,bone2(b,k,aN.x),w):v;}
vec3 posed(vec4 a,float b,float k){vec4 x=bone(b,0.0),y=bone(b,1.0),z=bone(b,2.0);return vec3(dot(x,a),dot(y,a),dot(z,a));}
// All above the waist, and what is held, is raised with the aim about the joint of the chest.
vec3 aimed(vec3 p,vec3 at){float c=cos(aK.z),s=sin(aK.z);vec3 q=p-at;return at+vec3(q.x*c-q.y*s,q.x*s+q.y*c,q.z);}
float high(){return aK.y*clamp(${FIGURE_PIXELS.toFixed(2)}*uPix*length(aI.xyz-uEye)/aK.y,1.0,2.5);}
mat3 ways(){vec3 f=normalize(vec3(aI.w,aJ.xy));return mat3(f,uUp,cross(f,uUp));}
// How much higher the ground is at a place beside him, by its slope.
float slope(vec3 way){vec3 n=vec3(aJ.zw,aK.x);return clamp(-dot(n,way)/max(0.3,dot(n,uUp)),-1.2*length(way),1.2*length(way));}
float hazed(vec3 w){float d=length(w),y=max(0.0,uH+dot(w,uUp)+dot(w,w)/(2.0*uR)),x=(uH-y)/8000.0;return uMist>0.0?1.0-exp(-d*exp(-y/8000.0)*(abs(x)<0.01?1.0-x*0.5:(1.0-exp(-x))/x)/uMist):0.0;}`;
const VS_MAN = `attribute vec4 aPos;attribute vec4 aNor;attribute vec4 aTint;${GLSL_MAN}
uniform vec3 uL1;uniform vec3 uL2;uniform vec3 uC1;uniform vec3 uC2;uniform vec3 uSky;uniform vec3 uGnd;uniform vec3 uSunCol;uniform vec3 uHaze;uniform vec2 uDay;varying vec3 vA;varying vec3 vS;varying vec4 vH;varying vec4 vW;
${GLSL_LOWSKY}
void main(){float b=aPos.w;vec3 p=posed(vec4(aPos.xyz,1.0),b,0.0),n=posed(vec4(aNor.xyz,0.0),b,0.0);if(aK.z!=0.0&&(b>0.5&&b<6.5||b>12.5)){p=aimed(p,posed(vec4(0.0,${(1.14).toFixed(2)},0.0,1.0),1.0,0.0));n=aimed(n,vec3(0.0));}
 float k=high()/${MAN.H.toFixed(2)},low=1.0-smoothstep(0.30,0.95,p.y);mat3 B=ways();p*=k;vec3 side=B*vec3(p.x,0.0,p.z),at=aI.xyz+side+uUp*(p.y+slope(side)*low),N=normalize(B*n),c=mix(aTint.rgb,aM.rgb,aTint.a);c*=c;vW=vec4(at-uEye,aN.w);
 vA=c*(mix(uGnd,uSky,dot(N,uUp)*0.5+0.5)*uDay.x*(0.72+0.28*smoothstep(0.0,1.1,p.y))+uC2*max(dot(N,uL2),0.0))+step(0.995,aTint.y)*c;vS=c*uC1*max(dot(N,uL1),0.0)*uDay.y;
 vH=uMist>0.0?vec4(hazeAt(normalize(vW.xyz),uUp,uSun,uSunCol,uHaze,dayOf(uUp,uSun)),hazed(vW.xyz)):vec4(0.0);gl_Position=uVP*vec4(at,1.0);}`;
// His shadow: six rounded bars (trunk and head, thighs, shins, weapon) seen along the sun's light on the ground at his feet, in one square; nothing is darkened twice.
const MAN_BARS = [[0, [0, .80, 0], 2, [0, 1.72, 0], .15], [7, [0, .90, .095], 7, [.01, .51, .1], .070], [8, [.01, .51, .1], 9, [.05, .05, .105], .052], [10, [0, .90, -.095], 10, [.01, .51, -.1], .070], [11, [.01, .51, -.1], 12, [.05, .05, -.105], .052], [13, [-.15, 1.2, 0], 13, [.45, 1.22, 0], .035]];
const VS_MAN_SHADE = `attribute vec2 aC;${GLSL_MAN}
varying vec4 vB0;varying vec4 vB1;varying vec4 vB2;varying vec4 vB3;varying vec4 vB4;varying vec4 vB5;varying vec4 vW;varying vec3 vG;
vec2 lies(float b,vec3 p,vec3 s,float k){vec3 q=posed(vec4(p,1.0),b,0.0)*k;vec2 g=q.xz-s.xz*(max(0.0,q.y)/s.y),a=length(s.xz)>0.001?normalize(s.xz):vec2(1.0,0.0);return vec2(dot(g,a)*s.y,dot(g,vec2(-a.y,a.x)));}
void main(){float k=high()/${MAN.H.toFixed(2)};vec3 s=uSun*ways();float on=smoothstep(0.0,0.10,s.y);s.y=max(s.y,0.27*length(s.xz));s=normalize(s);/* never longer than some four times his height */
 ${MAN_BARS.map(([a, p, b, q], i) => `vB${i}=vec4(lies(${a.toFixed(1)},vec3(${p.map(v => v.toFixed(3))}),s,k),lies(${b.toFixed(1)},vec3(${q.map(v => v.toFixed(3))}),s,k));`).join('')}
 vec2 lo=min(min(min(vB0.xy,vB0.zw),min(vB2.xy,vB2.zw)),min(min(vB4.xy,vB4.zw),min(vB5.xy,vB5.zw))),hi=max(max(max(vB0.xy,vB0.zw),max(vB2.xy,vB2.zw)),max(max(vB4.xy,vB4.zw),max(vB5.xy,vB5.zw)));vec2 m=mix(lo-0.2*k,hi+0.2*k,aC*0.5+0.5),a=length(s.xz)>0.001?normalize(s.xz):vec2(1.0,0.0);
 vG=vec3(m,k);m.x/=s.y;vec3 side=ways()*vec3(a*m.x+vec2(-a.y,a.x)*m.y,0.0).xzy,to=aI.xyz+side+uUp*slope(side)-uEye;vW=vec4(to,aN.w*on*(1.0-hazed(to)));
 // A little nearer to the eye than it lies, on the same line of sight, so that the ground's own unevenness does not cover it.
 gl_Position=uVP*vec4(uEye+to*(1.0-min(0.25,0.3/length(to)+0.002)),1.0);}`;
const FS_MAN_SHADE = GLSL_FIGURE_F + `uniform vec3 uDark;varying vec4 vB0;varying vec4 vB1;varying vec4 vB2;varying vec4 vB3;varying vec4 vB4;varying vec4 vB5;varying vec3 vG;
float bar(vec4 b,float r){vec2 p=vG.xy-b.xy,d=b.zw-b.xy;return length(p-d*clamp(dot(p,d)/max(1e-6,dot(d,d)),0.0,1.0))-r*vG.z;}
void main(){float d=${MAN_BARS.map((q, i) => `bar(vB${i},${q[4].toFixed(3)})`).reduce((p, q) => `min(${p},${q})`)};if(d>0.03)discard;gl_FragColor=vec4(mix(vec3(1.0),uDark,vW.w*(1.0-smoothstep(-0.03,0.03,d))*ships()),1.0);}`;
// [{m: kind, l: level, n: how many, d}]: what drawSoldiers puts into every picture from now on; [] clears.
Renderer.prototype.setSoldiers = function (list) {
  const gl = this.gl, F = this.men || (this.men = {n: 0, sets: [], mesh: {}, quad: null, pose: null}); F.n = 0; if (!list?.length || !gl || this.disposed || gl.isContextLost() || !this.canSoldiers()) return;
  for (const {m, l, n, d} of list) { const k = Math.min(n | 0, Math.floor((d?.length || 0) / FIGURE_STRIDE)); if (!(k > 0) || !SOLDIERS[m]?.levels[l]) continue; const S = F.sets[F.n] || (F.sets[F.n] = {b: gl.createBuffer()}); S.m = m; S.l = l; S.n = k; F.n++; gl.bindBuffer(gl.ARRAY_BUFFER, S.b); gl.bufferData(gl.ARRAY_BUFFER, d.length === k * FIGURE_STRIDE ? d : d.subarray(0, k * FIGURE_STRIDE), gl.DYNAMIC_DRAW); }
};
// Can this device draw them? (instanced drawing, a texture of plain numbers read where the corners are placed, the program; asked once)
Renderer.prototype.canSoldiers = function () {
  const gl = this.gl; if (!gl || this.disposed || gl.isContextLost() || !this.canFigures()) return false; if (this.pman === undefined) { this.pman = null; try { if (gl.getExtension('OES_texture_float') && gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) > 0) this.pman = compile(gl, VS_MAN, FS_FIGURE); } catch (e) { console.error(e); } } return !!this.pman;
};
Renderer.prototype.dropSoldiers = function () { const F = this.men, gl = this.gl; if (!F) return; for (const S of F.sets) gl.deleteBuffer(S.b); for (const M of Object.values(F.mesh)) gl.deleteBuffer(M); if (F.quad) gl.deleteBuffer(F.quad); if (F.pose) gl.deleteTexture(F.pose); this.men = null; };
Renderer.prototype.drawSoldiers = function (m, opt, shade) {
  const F = this.men, X = this.inst, gl = this.gl; if (!F?.n || !X || !this.canSoldiers()) return; const Q = figureScene(this, m, opt, shade), T = soldierPoses();
  gl.activeTexture(gl.TEXTURE3); if (!F.pose) { F.pose = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, F.pose); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, T.W, T.H, 0, gl.RGBA, gl.FLOAT, T.data); for (const k of ['TEXTURE_MIN_FILTER', 'TEXTURE_MAG_FILTER']) gl.texParameteri(gl.TEXTURE_2D, gl[k], gl.NEAREST); for (const k of ['TEXTURE_WRAP_S', 'TEXTURE_WRAP_T']) gl.texParameteri(gl.TEXTURE_2D, gl[k], gl.CLAMP_TO_EDGE); } else gl.bindTexture(gl.TEXTURE_2D, F.pose); gl.activeTexture(gl.TEXTURE0);
  const each = (q, f) => { Q.at(q, 'uPose', 'uniform1i', 3); for (let i = 0; i < F.n; i++) { const S = F.sets[i]; gl.bindBuffer(gl.ARRAY_BUFFER, S.b); FIGURE_WAYS.forEach((k, j) => { if (q.a[k] >= 0) gl.vertexAttribPointer(q.a[k], 4, gl.FLOAT, false, FIGURE_STRIDE * 4, j * 16); }); f(S); } };
  const s = Q.shadows && Q.program('pmanShade', VS_MAN_SHADE, FS_MAN_SHADE); if (s) { if (!F.quad) { F.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, F.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW); } Q.under(s); gl.enableVertexAttribArray(s.a.aC); gl.bindBuffer(gl.ARRAY_BUFFER, F.quad); gl.vertexAttribPointer(s.a.aC, 2, gl.FLOAT, false, 0, 0); each(s, S => X.drawArraysInstancedANGLE(gl.TRIANGLES, 0, 6, S.n)); Q.end(s, ['aC']); }
  const p = this.pman, own = ['aPos', 'aNor', 'aTint']; Q.over(p); for (const k of own) gl.enableVertexAttribArray(p.a[k]); this.menDrawn = 0;
  each(p, S => { const M = SOLDIERS[S.m].levels[S.l], key = S.m + S.l; let b = F.mesh[key]; if (!b) { b = F.mesh[key] = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, M.data, gl.STATIC_DRAW); } gl.bindBuffer(gl.ARRAY_BUFFER, b); own.forEach((k, j) => gl.vertexAttribPointer(p.a[k], 4, gl.FLOAT, false, FIGURE_VERTEX * 4, j * 16)); X.drawArraysInstancedANGLE(gl.TRIANGLES, 0, M.n, S.n); this.menDrawn += M.tris * S.n; }); Q.end(p, own);
};
// ---------- end of soldiers ----------

return {linkSpans, DISTRICT, districtsOf, districtBodies, districtLevels, districtPiece, districtClear, districtGuns, bodyUnder, ROCK_LOOK, rockMesh, CITY, RUIN, cityDown, cityBurns, TOWN, cityWorld, cityBase, cityLine, townIn, townAt, townOut, LAND, YARD, yardOf, yardOff, yardPush, yardStruck, yardParts, yardFace, yardFit, yardAbout, yardPlanes, yardSquares, yardShape, yardForm, YARD_SHAPES, YARD_PORT, YARD_HULLS, YARD_FORM_COUNT, yardHullForm, yardFrame, yardIndex, yardIn, yardOut, landAt, landOf, landUse, landWith, landDir, landPlace, landLook, landSite, landBurns, landWoods, woodsAt, groveAt, GROVES, groveMeshes, WOODS, treeMesh, TREES, landHeight, landGround, landFloor, landKey, landStruck, landTile, landTop, citySquare, citySolids, cityPush, cityStruck, cityMesh, cityRoof, cityThings, cityRuins, cityHit, cityFell, cityHurt, cityOwn, cityTouch, cityFallStep, cityHeight, linkSet, wreckParts, breakUp, breakSteps, linkTransform, bodyBox, bodyKeel, skinPoints, meshFoilFitPreview, meshPreview, meshZoneArmor, meshArmorPlates, meshPlatePick, meshDecals, DECAL_ATLAS, clearPreviewCache, symmetryPlaneLines, publishPlacementDraftPreview, isHiddenEngineFeed, rayFit, turretRenderAsset, fleetGeometry, foilTransform, captureDimensions, Renderer, CompatRenderer, meshSolidCutter, meshZones, meshReferenceHull, meshReferenceFits, meshReferenceHatches, meshReferenceParts, sectionLines, meshHull, meshParts, meshHatches, meshFits, gridLines, shipBounds, lineSet, M4, Geo, thinArmorLights, surfaceVisualPlan, meshSurfaceLayers, surfaceSelectionLines, structureSurfaceCandidates, placementSurfaceCandidates, placementDiagnosticLines, placementGhostMesh, placementFittingMesh, meshStructures, featureEdges, triangleFeatureEdges, FIGURES, FIGURE_STRIDE, FIGURE_VERTEX, figureStep, SOLDIERS, soldierPoses, soldierLevel, bladeWay, poseHips, flapPose};
})();

