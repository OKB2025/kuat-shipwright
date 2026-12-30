// 2026-12-28 (user「プロクラメイターもフラクタルの画像を確認して形状を作り直して」,「この形で進める」): the Proclamator class made again from
// Fractalsponge's pictures (docs/proclamator-rebuild-2026-12-28.md). Run: node --test tests/proclamator-rebuild-2026-12-28.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const row=data.designs.proclamator,p=row.p,d=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples/proclamator.json.gz')))),near=(a,b,e,what)=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`);

test('the size read off the pictures, and the side, guns and embarked force it had',()=>{
 near(p.len,889.6,.2,'length');near(p.width,541,4,'width');near(p.height,207,2,'height');assert.equal(row.faction,'republic');
 const n={};for(const f of d.fits)n[f.k]=(n[f.k]||0)+1;assert.deepEqual(n,{triple40:6,quad200:12,twin200MT:27});assert.ok(d.fits.every(f=>!f.float));
 assert.equal(d.plannedAir.reduce((a,r)=>a+r.count,0),56);assert.match(d.plannedGround[0].name,/^クローン・トルーパー/);assert.equal(d.plannedGround[0].count,1728);
});
// The faces of the hull as the pictures have them: x from the tip of the fantail, y from the bottom of the reactor ball, z abeam. RX is the forward edge, low the lower faces.
const RX=x=>268-.4931*(x-389),low=(x,z)=>Math.max(20.3,78-.28*(RX(x)-z),78-.4065*(268-z)),K=Math.hypot(1,.4931),SQ=Math.cos(Math.atan(.28*K));
test('the four hangars open in the ship\'s own side: no wall, floor or frame of them stands outside the hull (user: they stood out up to 15 m)',()=>{
 const s=C.deserialize(J(d)),B=d.parts.filter(q=>/発着口|運用甲板|開口部|縦の誘導灯|敷居/.test(q.label||''));assert.ok(B.length>=30,String(B.length));let worst=0;
 for(const q of B){const live=s.parts.find(o=>o.id===q.id);if(!C.isShapePart(live)){assert.equal(q.k,'hangar');continue;}const T=C.structTriangles(live);
  for(let i=0;i<T.length;i+=3){const x=T[i],y=T[i+1],z=Math.abs(T[i+2]);const under=(low(x,z)-y)*SQ,out=(z-RX(x))/K;worst=Math.max(worst,out,y<90?under:0);assert.ok(out<=.05&&(y>=90||under<=.35),`${q.label} ${q.id} at ${[x,y,z].map(v=>v.toFixed(1))}: ${out.toFixed(1)} m outboard, ${under.toFixed(1)} m under the hull`);}}
 // the rooms behind them too, and the mouths look out to the bow's quarter on each side
 for(const q of d.parts.filter(q=>q.k==='hangar')){const [L,W,H]=q.room,a=q.yaw*Math.PI/180,u=[Math.cos(a),Math.sin(a)],v=[-u[1],u[0]];for(const i of [-1,1])for(const j of [-1,1]){const x=q.c[0]+i*L/2*u[0]+j*W/2*v[0],z=Math.abs(q.c[2]+i*L/2*u[1]+j*W/2*v[1]),y=q.c[1]-H/2;assert.ok(y>=low(x,z)-.3&&z<RX(x),`room ${q.id}: ${[x,y,z]}`);}}
 assert.equal(d.hatches.length,4);for(const h of d.hatches){near(h.n[0],.4524,.001,'ahead');near(Math.abs(h.n[2]),.8918,.001,'abeam');assert.equal(Math.sign(h.n[2]),Math.sign(h.a[2]));assert.equal(h.w,27);near(Math.hypot(h.b[0]-h.a[0],h.b[2]-h.a[2]),68,.01,'long');}
 assert.equal(p.mouths.length,4);const u={p,pos:[0,0,0],yaw:0};for(const q of p.mouths){assert.equal(R.mouthWay(u,q)||null,null,'a clear way out');assert.equal(R.gateDist(u,q),700);}
});
test('six main nozzles three a side, stepped as the pictures have them, all driven',()=>{
 const E=d.parts.filter(q=>q.k==='engine').sort((a,b)=>a.c[2]-b.c[2]);assert.equal(E.length,6);E.forEach((q,i)=>near(q.c[2],[-161,-107,-52.5,52.5,107,161][i],.5,'nozzle '+i));for(let i=0;i<3;i++)near(E[i].c[0],E[5-i].c[0],.01,'even');
 assert.ok(row.info.mass>2.5e8&&row.info.mass<3e8,'mass '+row.info.mass);assert.ok(p.accel>0&&p.mglt>45&&p.mglt<60,'MGLT '+p.mglt);
});
test('nothing is for this ship only: guns of the weapon list, no model of another work; the Republic\'s generation, its red bands and the credit',()=>{
 const line=read('js/app.js').split('\n').find(l=>l.startsWith('const WEAPONS = ['));
 for(const f of d.fits){assert.equal(!!C.FITS[f.k].catalogHidden,false,f.k);assert.ok(line.includes("'"+f.k+"'")||line.includes('C.R24_NEW_GUN_KEYS')&&C.R24_NEW_GUN_KEYS.includes(f.k),f.k+' is in the weapon list');assert.equal(f.techGen,2);}
 assert.ok(d.parts.every(q=>(q.k==='sensor'||!q.skinAsset)/* the ISD-72x domes are the sensor of the part list */&&q.form!=='reference'));assert.ok(!(d.decals||[]).length);for(const q of d.parts)if(q.k!=='struct')assert.equal(q.techGen,2,q.label);
 const v=JSON.parse(read('data/examples/manifest.json')).variants.proclamator;assert.equal(v.paint,'republic');assert.equal(v.livery.marks.length,2);
 assert.match(read('index.html'),/data-credit="ships-fractalsponge"[^\n]*プロクラメイター級/);
});
test('56 craft go out of the four hangars and come home, none lost, with the ship under way in a turn; each mouth alone does it too',()=>{
 const key=re=>Object.keys(R.CRAFT).find(k=>re.test(R.CRAFT[k].name)),V=key(/V-wing/),T=key(/^LAAT\/i Low/)/* 2026-12-30 (user「英語で揃えて」) was /^LAAT\/i 低空/ */;assert.ok(V&&T);
 const fly=(air,mouths)=>{const a=J(row),b=J(data.designs.imperial);a.key='A';b.key='B';
  const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[a,b],sides:[{faction:'republic',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air:air.map(([craft,n],i)=>({craft,n,wingNo:1+i}))}],[{design:'B',air:[]}]]});
  const U=[...w.units.values()],u=U.find(x=>x.side===0),t=U.find(x=>x.side===1),S=[...w.squads.values()].filter(s=>s.home===u.id),flown=()=>S.reduce((n,s)=>n+s.n,0),until=(f,most)=>{const t0=w.time;while(!f()&&w.time-t0<most)R.tick(w,.25);return f();},all=air.reduce((n,q)=>n+q[1],0);
  w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,[400000,0,0]);R.orderGroup(w,t.group,{type:'hold'});R.orderGroup(w,u.group,mouths?{type:'hold'}:{type:'course',hdg:u.yaw+.9});u.p={...u.p,airCtl:999,...(mouths?{mouths}:{})};assert.equal(flown(),all);
  for(const q of w.wings.values())R.orderWing(w,q.id,{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id}/* 2026-12-30 (fixture changed, docs/field-distance-2026-12-30.md): was {type:'auto'}; left to itself a strike waits aboard now while its target is further off than its craft reach, and the enemy here stands 400 km away to be out of the way */);assert.ok(until(()=>S.every(s=>s.state==='out'&&!s.ops),200),'all out: '+S.map(s=>s.state));until(()=>false,15);for(const q of w.wings.values())q.recall=true;
  assert.ok(until(()=>S.every(s=>s.state==='docked'),300),'all home: '+S.map(s=>s.state));assert.equal(flown(),all,'none lost');};
 fly([[V,12],[V,12],[V,12],[V,12],[T,4],[T,4]]);for(const m of p.mouths)fly([[V,12]],[m]);
});
// 2026-12-30 (user「これは砲には見えない。フラップの支持部では？」): the twelve things on the trailing edge are the drives of its flaps, not guns; the twelve
// four-barrelled guns stand where the pictures have four barrels, and the 27 light twins where they have a pair of thin ones (docs/proclamator-flaps-2026-12-30.md).
test('no gun on the trailing edge: flaps and their drives there, the four-barrelled guns beside the tower, on the corners and under the trench',()=>{
 const line=(x,z)=>{const L=Math.hypot(84.4,144.7);return ((x-168.6)*144.7-(Math.abs(z)-122.8)*84.4)/L;};/* metres forward of the trailing edge */
 for(const f of d.fits){const z=Math.abs(f.p[2]);assert.ok(!(f.p[1]>90&&z>122&&z<262&&line(f.p[0],z)<60),`${f.k} ${f.id} at ${f.p} is on the trailing edge`);}
 for(const a of ['（右）','（左）']){const P=d.parts.filter(q=>q.label==='フラップの作動部'+a||q.label==='後縁・フラップの板'+a);assert.equal(P.length,2,a);assert.ok(!d.parts.some(q=>/^後縁・砲座/.test(q.label||'')));}
 const Q=d.fits.filter(f=>f.k==='quad200'),n=t=>Q.filter(t).length;assert.equal(n(f=>Math.abs(f.p[2])<40&&f.p[1]>145),6,'beside the tower');assert.equal(n(f=>Math.abs(f.p[2])>250&&f.n[1]>.9),2,'on the corners');assert.equal(n(f=>f.n[1]<-.9),4,'hung under the trench');
 for(const f of d.fits.filter(f=>Math.abs(f.p[2])>.01)){const t=d.fits.find(q=>q.id===f.tw);assert.ok(t&&t.k===f.k&&Math.abs(t.p[0]-f.p[0])<.01&&Math.abs(t.p[2]+f.p[2])<.01,'a pair: '+f.id);}
 {const q=C.deserialize(J(d));C.remount(q,{keepFitPose:true});assert.deepEqual(q.fits.filter(f=>f.float).map(f=>f.id),[],'every gun stands on something');assert.equal(Object.values(p.modules).filter(m=>m.k==='weapon').length,45,'all 45 count in battle');}
 assert.ok(d.fits.filter(f=>f.k==='triple40').every(f=>!f.assetYaw),'the main guns rest pointing at the bow');
});
