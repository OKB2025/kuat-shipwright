// 2026-12-28 (user「リパブリック級の格納庫構造がおかしくない？外に出てる部分がある」): the Republic class's hangar made again from Fractalsponge's pictures
// (docs/republic-hangar-2026-12-28.md). Run: node --test tests/republic-hangar-2026-12-28.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const row=data.designs.republic_sd,p=row.p,file=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/republic_sd/design.json.gz'))));
const s=C.deserialize(J(file));C.remount(s,{keepFitPose:true});C.syncCompartments(s);const bay=s.parts.find(q=>q.k==='hangar'),near=(a,b,e,what)=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`);
// every solid of the ship as triangles, and whether a point is in one of them (how many faces are above it)
const SOLID=s.parts.filter(q=>q.k==='struct').map(q=>{const T=C.structTriangles(q),b=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];for(let i=0;i<T.length;i++){const a=i%3;b[a]=Math.min(b[a],T[i]);b[a+3]=Math.max(b[a+3],T[i]);}return {q,T,b};});
const inT=(T,q)=>{let n=0;for(let i=0;i<T.length;i+=9){const ax=T[i],az=T[i+2],bx=T[i+3],bz=T[i+5],cx=T[i+6],cz=T[i+8],x=q[0]+1e-4,z=q[2]+1.3e-4,d=(bx-ax)*(cz-az)-(cx-ax)*(bz-az);if(!d)continue;const u=((x-ax)*(cz-az)-(cx-ax)*(z-az))/d,v=((bx-ax)*(z-az)-(x-ax)*(bz-az))/d;if(u>=0&&v>=0&&u+v<=1&&T[i+1]+u*(T[i+4]-T[i+1])+v*(T[i+7]-T[i+1])>q[1])n++;}return n%2===1;};
const inside=q=>SOLID.some(o=>[0,1,2].every(a=>q[a]>=o.b[a]&&q[a]<=o.b[a+3])&&inT(o.T,q)),grid=(b,N,f)=>{for(let i=0;i<N[0];i++)for(let j=0;j<N[1];j++)for(let k=0;k<N[2];k++)f([i,j,k].map((v,a)=>b[a]+(v+.5)/N[a]*(b[a+3]-b[a])));};

test('the operations deck and the hangar zone lie wholly in the ship, none of either in the open',()=>{
 let n=0;grid(C.partAABB(bay),[14,6,12],q=>{if(!C.inPart(bay,q))return;n++;assert.ok(inside(q),'the deck at '+q.map(Math.round));});assert.ok(n>600,n+' points');
 const Z=[];(function walk(z,b){if(!z.a){if(z.kind==='hangar')Z.push(b);return;}const l=b.slice(),h=b.slice();l[z.axis+3]=z.at;h[z.axis]=z.at;walk(z.a,l);walk(z.b,h);})(s.zones.root,[0,0,-376,1436,260,376]);
 // 2026-12-30 (docs/coarse-zones-2026-12-30.md): the zone is the whole of the hull between its two bulkheads, so its cuts run past the plating; what counts as zone is the part of it within the ship
 assert.equal(Z.length,1);let z=0;grid(Z[0],[14,6,8],q=>{if(inside(q))z++;});const box=Z[0],full=(box[3]-box[0])*(box[4]-box[1])*(box[5]-box[2]),row=C.zoneMeasure(s).rows.find(r=>r.kind==='hangar');
 assert.ok(row.volume<full*(z/(14*6*8)+.1),`${row.volume} m³ of zone, ${z} of 672 points of its box within the ship`);
});
test('nothing of the hangar hangs below the belly: the frame round the well is gone, and the lamps and gear stand in the well',()=>{
 for(const re of [/舷側の張出部分/,/側壁と外縁/,/横桁/,/前部誘導灯/,/舷側の誘導灯/])assert.equal(s.parts.some(q=>re.test(q.label||'')),false,String(re));
 const of=re=>SOLID.filter(o=>re.test(o.q.label||'')),low=re=>Math.min(...of(re).map(o=>o.b[1])),lip=low(/発着口の上のひさし/);assert.ok(lip>=50.9,'the lip of the forward belly plate '+lip);
 const g=s.groups.find(g=>g.id===6000);assert.equal(g.parts.length,45);for(const o of SOLID)if(g.parts.includes(o.q.id))assert.ok(o.b[1]>=lip-1e-6,`${o.q.label} reaches down to ${o.b[1]}`);
 for(const o of of(/^(発着灯|小型昇降口|放熱格子|発着口まわりの機械|側面の点検路)/))assert.ok(o.b[1]>lip+30,`${o.q.label} is up in the well`);
});
test('one mouth, in the after end of the forward belly plate, looking aft and down, with nothing of the ship before it',()=>{
 assert.equal(s.hatches.length,1);const [h]=s.hatches;assert.equal(h.face,'aft');assert.equal(h.bay,bay.id);assert.ok(h.n[0]<-.8&&h.n[1]<-.5&&Math.abs(h.n[2])<1e-9,'aft and down '+h.n);near(Math.abs(h.b[2]-h.a[2]),144,.1,'width');
 assert.equal(p.mouths.length,1);const [m]=p.mouths,u={p,pos:[0,0,0],yaw:0};assert.equal(R.mouthWay(u,m)||null,null);assert.equal(R.gateDist(u,m),700);assert.ok(m.o[1]>=32,'height '+m.o);
});
test('the design has no complaint, all 44 planned craft can fly, and what the ship carries and weighs is what it was',()=>{
 const S=C.computeStats(s);assert.deepEqual(J(S.warnings.map(w=>w.text)),[]);const a=S.plannedAviation;assert.equal(a.embarkedCount,44);assert.equal(a.combatDeployable,44);
 near(a.capacity,208,6,'room for craft')/* 227 before 2026-12-30 (docs/coarse-zones-2026-12-30.md): the zone begins behind the charge room's one partition; what is planned stays 44 */;near(S.mass/936038169,1,.002,'mass');near(S.crew/11670,1,.03,'crew');assert.equal(s.fits.length,50);assert.equal(s.fits.some(f=>f.float),false);
 for(const q of s.parts)assert.notEqual(q.form,'reference');
});
test('the planned craft go out and come home, none lost, with the ship under way in a turn',()=>{
 const key=re=>Object.keys(R.CRAFT).find(k=>re.test(R.CRAFT[k].name)),a=J(row),b=J(data.designs.imperial);a.key='A';b.key='B';
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[a,b],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air:[[/^T-65B/,12],[/^T-65B/,12],[/A-wing/,12],[/^UT-60D/,4],[/^UT-60D/,4]].map(([re,n],i)=>({craft:key(re),n,wingNo:1+i}))}],[{design:'B',air:[]}]]});
 const U=[...w.units.values()],u=U.find(x=>x.side===0),t=U.find(x=>x.side===1),Q=[...w.squads.values()].filter(q=>q.home===u.id),flown=()=>Q.reduce((n,q)=>n+q.n,0),until=(f,most)=>{const t0=w.time;while(!f()&&w.time-t0<most)R.tick(w,.25);return f();};
 w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,[400000,0,0]);R.orderGroup(w,t.group,{type:'hold'});R.orderGroup(w,u.group,{type:'course',hdg:u.yaw+.9});u.p={...u.p,airCtl:999};assert.equal(flown(),44);
 for(const q of w.wings.values())R.orderWing(w,q.id,{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id}/* 2026-12-30 (fixture changed, docs/field-distance-2026-12-30.md): was {type:'auto'}; left to itself a strike waits aboard now while its target is further off than its craft reach, and the enemy here stands 400 km away to be out of the way */);assert.ok(until(()=>Q.every(q=>q.state==='out'&&!q.ops),200),'all out: '+Q.map(q=>q.state));until(()=>false,15);for(const q of w.wings.values())q.recall=true;
 assert.ok(until(()=>Q.every(q=>q.state==='docked'),300),'all home: '+Q.map(q=>q.state));assert.equal(flown(),44,'none lost');
});
test('the source is credited, in English too',()=>{
 const line='リパブリック級の格納庫も、作者の許可を得て',read=f=>fs.readFileSync(path.join(root,f),'utf8');assert.ok(read('index.html').split('\n').some(l=>l.includes('data-credit="ships-fractalsponge"')&&l.includes(line)));assert.ok(read('js/lang-en.js').includes(line));
});
