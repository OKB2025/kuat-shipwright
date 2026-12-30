// 2026-12-30 (user「モンマスマのカラーリングも縁に青などで変えて」「新共和国にも同様のカラーの普通のISD iiを入れて」; docs/new-republic-blue-2026-12-30.md): the livery band along the edges of the decks, the
// Mon Mothma in it, and the New Republic's Imperial II. Run: node --test tests/new-republic-blue-2026-12-30.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{run}=require('./helpers/trial-page.cjs')(root),data=run('YardFleetData'),R=run('R'),D=data.designs,B=data.blueprints,J=v=>JSON.parse(JSON.stringify(v)),NR='imperial2_new_republic';
const G=(()=>{const cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});return vm.runInContext('({C:Core,G:Gfx})',cx);})();
const file=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,B[k].url)))),ship=k=>G.C.applyVariant(G.C.deserialize(file(k)),B[k].variant);
const tri=g=>{const out=[];for(let i=0;i<g.ni;i+=3)out.push([0,1,2].map(e=>{const j=g.idx[i+e]*3;return [g.pos[j],g.pos[j+1],g.pos[j+2]];}));return out;},area=([a,b,c])=>G.C.len(G.C.cross(G.C.sub(b,a),G.C.sub(c,a)))/2;

test('a band along the edges where decks fall away: a step has it all round, tiles side by side have none, the hull\'s own deck keeps its middle',()=>{
 const box=(id,c,s/* along, across, high */)=>({id,k:'struct',c,s,taper:0,form:'box',yaw:0,offsetX:0,offsetZ:0}),s=G.C.deserialize({...file('imperial2'),solidCuts:[],hatches:[],fits:[],groups:[],zones:undefined,zoneContents:undefined,parts:[box(1,[500,0,0],[1000,400,40]),box(2,[500,50,0],[400,200,60]),box(3,[150,50,0],[100,100,60]),box(4,[250,50,0],[100,100,60])]});
 const src=s.parts.filter(p=>p.id<5).map(p=>({id:p.id,tris:G.C.structTriangles(p),box:G.C.partAABB(p)}));s.livery={color:'#2f5a94',marks:[{k:'step',from:0,to:1,at:0,w:.05}]};const g=G.G.meshDecals(s,src),T=tri(g);assert.ok(T.length>0);
 const w=.05*200,top=T.filter(t=>t[0][1]>79),deck=T.filter(t=>t[0][1]<30);assert.equal(top.length+deck.length,T.length);
 // the big step: its four edges but the one that part 4 stands against; nothing further in than the band
 for(const t of top)for(const p of t){const d=Math.min(...[[300,700,-100,100],[100,300,-50,50]].filter(([a,b,c,e])=>p[0]>=a-1&&p[0]<=b+1&&p[2]>=c-1&&p[2]<=e+1).map(([a,b,c,e])=>Math.min(p[0]-a,b-p[0],p[2]-c,e-p[2])));assert.ok(d<=w+.01,String(p));}
 assert.ok(!top.some(t=>t.every(p=>Math.abs(p[0]-200)<w-.5&&Math.abs(p[2])<30)),'no line where parts 3 and 4 meet');assert.ok(deck.every(t=>t.every(p=>Math.min(p[0],1000-p[0],200-Math.abs(p[2]))<=w+.01)));
});
test('the Mon Mothma and the New Republic\'s Imperial II wear the same blue; the Empire\'s has none, and no figure moved',()=>{
 for(const k of ['mon_mothma',NR]){const b=B[k];assert.equal(b.listing.faction,'rebel',k);const s=ship(k);assert.equal(s.paint,'neutral',k);assert.equal(s.livery.color,'#2f5a94');assert.deepEqual(J(s.livery.marks).map(m=>m.k),['edge','step']);
  const g=G.G.meshDecals(s),box=G.C.shipBounds(s,{simple:true}),a=[0,0];assert.ok(g.ni>300,k);for(let i=0;i<g.n;i++)assert.deepEqual([g.col[i*4],g.col[i*4+1],g.col[i*4+2]],[0x2f,0x5a,0x94]);
  for(const t of tri(g)){for(const p of t)for(let i=0;i<3;i++)assert.ok(p[i]>box[i]-2&&p[i]<box[i+3]+2);a[t[0][2]+t[1][2]+t[2][2]>0?0:1]+=area(t);}assert.ok(Math.abs(a[0]-a[1])<.1*(a[0]+a[1]),`${k} ${a}`);
  const plain=G.C.deserialize(file(k)),x=J(G.C.serialize(s)),y=J(G.C.serialize(plain));for(const o of [x,y])for(const f of ['name','livery'])delete o[f];assert.deepEqual(x,y,k);}
 assert.ok(!B.imperial2.variant?.livery);
});
test('the New Republic\'s is the Imperial II itself: hull, guns and machines; its own craft and troops, no TIE and no gravity well',()=>{
 const given=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples',k+'.json.gz')))),a=given(NR),b=given('imperial2'),made=l=>Array.isArray(l)?l.map(({techGen,crewProfile,...q})=>q):l/* its generation is its own (docs/new-republic-isd-generation-2026-12-31.md) */;for(const f of ['hull','parts','fits','hatches','armor','zones','zoneContents'])assert.deepEqual(made(a[f]),made(b[f]),f);assert.equal(D[NR].p.gunBest,D.imperial2.p.gunBest);
 assert.ok(!a.parts.some(p=>/^gravityWell/.test(p.k)));assert.ok(!a.plannedAir.some(r=>/TIE/.test(r.name+(r.design?.name||''))));assert.equal(a.plannedAir.filter(r=>/wing/.test(r.name)).reduce((n,r)=>n+r.count,0),108);assert.ok(a.plannedGround.every(r=>!/ストームトルーパー/.test(r.name)));
 run('voyEnsureExamples()');assert.equal(run(`voyServes(voyDesign('${NR}'),'rebel')`),true);assert.equal(run(`voyServes(voyDesign('${NR}'),'empire')`),false);
 const l=run(`voyAutoLoad(voyDesign('${NR}'),'rebel')`);assert.ok(l.air.length>0&&l.air.every(q=>['rebel','any'].includes(R.CRAFT[q.craft].faction)));assert.ok(l.ground.length>0,'it lands a force');
 assert.ok(!run('Object.values(PATROL_FOES).flat()').includes(NR));
});
// 2026-12-31 (user「新共和国のインペリアル級2種は中身全部新共和国にして」; docs/new-republic-isd-generation-2026-12-31.md)
test('both are the New Republic\'s inside too: every part and gun of the sixth generation, manned as its other ships are, its own craft; the Empire\'s ship is as it was',()=>{
 for(const k of ['mon_mothma',NR]){const d=file(k);assert.equal(d.techGen,6);assert.equal(d.crewProfile,'automated');for(const l of ['parts','fits'])for(const p of d[l])if(G.C.techGenCarrier(l,p)){assert.equal(p.techGen,6,`${k} ${p.k}`);assert.equal(p.crewProfile,'automated',`${k} ${p.k}`);}
  for(const r of d.plannedAir)assert.equal(B[r.design.ref].listing.faction,'rebel',`${k} ${r.name}`);const S=G.C.computeStats(G.C.deserialize(d));assert.deepEqual(J(S.warnings.filter(w=>w.lv==='bad'||w.lv==='warn')),[],k);assert.equal(S.plannedAviation.embarkedCount,S.plannedAviation.requestedCount);}
 const e=file('imperial2');assert.equal(e.techGen,5);assert.equal(e.crewProfile,undefined);
});
