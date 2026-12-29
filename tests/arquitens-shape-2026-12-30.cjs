// 2026-12-29/30 (user「アーキテンス級はボコボコすぎない？」, two pictures of the Fractalsponge ship, 「機関部の構造がおかしくない？」,
// 「下部のハッチ位置も斜めではなく斜めに切り取られた奥に垂直にでは？」, 「この形で進める」; docs/arquitens-smooth-2026-12-29.md): the Type 546 made again from large surfaces.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console,performance,setTimeout,clearTimeout,structuredClone,URL});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js','js/rts.js'])if(fs.existsSync(path.join(root,f)))vm.runInContext(read(f),cx,{filename:f});
const {C,G,D}=vm.runInContext('({C:Core,G:Gfx,D:YardFleetData})',cx),blueprint=()=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/arquitens_546/design.json.gz')))),s=C.deserialize(blueprint());C.remount(s,{keepFitPose:true});C.syncCompartments(s);
const by=re=>s.parts.filter(p=>re.test(p.label||'')),near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,`${m||''} ${a} vs ${b}`);

test('it is built from large surfaces: few structures, none a small box on the skin, the two sides alike',()=>{
 const q=s.parts.filter(p=>p.k==='struct'&&p.id!==2);assert.ok(q.length<118,`${q.length} structures`);
 const pairs=q.filter(p=>/（右）$/.test(p.label));assert.ok(pairs.length>35);for(const p of pairs)assert.ok(q.some(o=>o.label===p.label.replace('（右）','（左）')&&[0,1,2].every(i=>Math.abs(o.c[i]-(i===2?-1:1)*p.c[i])<1e-6&&Math.abs(o.s[i]-p.s[i])<1e-6)),p.label);
});
test('no warning, no loose fitting, and the main guns stand where the pictures have them: one pair on the deck abaft, one under the bow',()=>{
 const S=C.computeStats(s);assert.deepEqual([...S.warnings].map(w=>w.text),[]);assert.deepEqual([...s.fits].filter(f=>f.float).map(f=>f.id),[]);
 const m=s.fits.filter(f=>f.k==='quad500').sort((a,b)=>a.p[0]-b.p[0]||a.p[2]-b.p[2]);assert.equal(m.length,4);for(const f of m.slice(0,2)){assert.equal(f.a,2);near(f.p[0],207,1);near(Math.abs(f.p[2]),33.3,1);}for(const f of m.slice(2)){assert.equal(f.a,3);near(f.p[0],313,1);near(Math.abs(f.p[2]),25,1);}
});
test('the two lower mouths stand upright at the back of their recesses, at the ends of the T, with nothing of the ship in the way straight out',()=>{
 const bar=s.parts.find(p=>p.k==='hangar'&&/横棒/.test(p.label)),b=C.partAABB(bar),h=s.hatches.filter(h=>h.bay===bar.id);assert.equal(h.length,2);for(const q of h){assert.deepEqual([...q.chamfer],[1.6,1.6]);near(q.b[0]-q.a[0],26.4,1e-6);near(q.w,10.55,1e-6);near(Math.abs(q.a[2]),b[5]+.04,.01);assert.ok(q.a[0]>=b[0]&&q.b[0]<=b[3]&&q.a[1]-q.w/2>=b[1]&&q.a[1]+q.w/2<=b[4],'the mouth lies within the deck\'s end');}
 const g=G.fleetGeometry(C.deserialize({...blueprint(),fits:[],groups:[]})),T=[];for(const [n,m] of Object.entries(g.meshes)){const e=m.geo;if(!e?.ni||/hatch|trial|slide|preview/i.test(n))continue;for(let t=0;t<e.ni;t+=3)T.push([0,1,2].map(k=>[0,1,2].map(q=>e.pos[e.idx[t+k]*3+q])));}
 assert.ok(T.length>2000);let n=0;for(const side of [1,-1])for(let y=2.7;y<=13.1;y+=1.3)for(let x=155.3;x<=181.1;x+=2.15){n++;for(const [A,B,Q] of T){if(Math.max(A[2]*side,B[2]*side,Q[2]*side)<b[5]+.6)continue;const d=(B[1]-Q[1])*(A[0]-Q[0])+(Q[0]-B[0])*(A[1]-Q[1]);if(Math.abs(d)<1e-9)continue;
  const u=((B[1]-Q[1])*(x-Q[0])+(Q[0]-B[0])*(y-Q[1]))/d,v=((Q[1]-A[1])*(x-Q[0])+(A[0]-Q[0])*(y-Q[1]))/d,w=1-u-v;if(u<0||v<0||w<0)continue;assert.ok(side*(u*A[2]+v*B[2]+w*Q[2])<=b[5]+.6,`something before the mouth at x ${x} y ${y} side ${side}`);}}assert.ok(n>150);
 // the hull's own side reaches much farther out than the mouths, which is what makes them recesses
 assert.ok(b[5]<36&&s.parts.some(p=>/発着口の上の板/.test(p.label)&&C.partAABB(p)[5]>55));
});
test('the one in the Republic\'s colours is the same design, its bands begin ahead of the cross shaft, and the source is named in the credits',()=>{
 const v=JSON.parse(read('data/examples/manifest.json')).variants?.arquitens_republic??D.blueprints.arquitens_republic.variant;assert.equal(v.of??'arquitens_546','arquitens_546');near(v.livery.marks[0].from,.446,1e-9);
 const line='アーキテンス級の作例も、作者の許可を得て';assert.ok(read('index.html').split('\n').some(l=>l.includes('data-credit="ships-fractalsponge"')&&l.includes(line)));assert.ok(read('js/lang-en.js').includes(line));
});
