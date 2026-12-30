// 2026-12-28 (user「モンカラマリのポッドパーツなどを使いフラクタルのモンカラマリ艦を建造して」): the MC70 Star Cruiser after Fractalsponge's Mon Calamari
// ship of 2017 (docs/mc70-2026-12-28.md). Run: node --test tests/mc70-2026-12-28.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const row=data.designs.mc70,p=row.p,d=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples/mc70.json.gz')))),near=(a,b,e,what)=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`);
const part=re=>d.parts.filter(q=>re.test(q.label||''));

test('the name, side and length the user settled, and no window parts',()=>{
 assert.equal(d.name,'MC70スター・クルーザー');assert.equal(row.faction,'rebel');assert.equal(C.DESIGN_FACTIONS[row.faction],'新共和国');near(p.len,1400,1,'length');near(p.width,518,3,'width');
 assert.equal(part(/灯|窓/).length,0,'no window or lamp part (user「窓のパーツ」は置かなくていい)');assert.equal(d.fits.filter(f=>C.FITS[f.k].window).length,0);assert.equal(d.lights,'white','the hull lights are the game\'s own');
});
test('its guns are the Mon Calamari ball turrets of the weapon list, the main ones in the catalogue\'s own pods, and every one is seated',()=>{
 const n={};for(const f of d.fits)n[f.k]=(n[f.k]||0)+1;assert.deepEqual(n,{monCal70:30,monCal34:30},'thirty of 70 TT, the author\'s number (user「近づけてから」)');
 const pods=d.parts.filter(q=>/^moncal_pod_/.test(q.skinAsset||''));assert.equal(pods.length,30);assert.ok(pods.every(q=>q.skinAsset==='moncal_pod_55B'));
 const line=read('js/app.js').split('\n').find(l=>l.startsWith('const WEAPONS = ['));for(const k of Object.keys(n)){assert.equal(!!C.FITS[k].catalogHidden,false,k);assert.ok(line.includes("'"+k+"'")||line.includes('C.R24_NEW_GUN_KEYS')&&C.R24_NEW_GUN_KEYS.includes(k),k+' is in the weapon list');}
 const t=C.deserialize(J(d));C.remount(t,{keepFitPose:true});assert.equal(t.fits.filter(f=>f.float).length,0,'none hangs free');
});
test('the 70 TT ball is a gun of the list for every design: the 80 TT ball\'s model and reach, a smaller shot charged sooner by the same input',()=>{
 const a=C.FITS.monCal70,b=C.FITS.monCal80;assert.equal(a.tt,70);assert.equal(a.asset,b.asset);assert.deepEqual([a.fm,a.hm,a.wm],[b.fm,b.hm,b.wm]);assert.equal(a.gunRule.rangeM,b.gunRule.rangeM);near(a.cycle/b.cycle,70/80,1e-9,'time to charge');near(a.power/b.power,1,1e-9,'input');
 const line=read('js/app.js').split('\n').find(l=>l.startsWith('const WEAPONS = ['));assert.ok(line.includes("'monCal70'"));assert.match(read('js/lang-en.js'),/"70TT 単装球状ターボレーザー": "70 TT Single Ball Turbolaser"/);
});
test('every machine and gun has its generation; the credit stands in the game\'s credits',()=>{
 for(const q of d.parts)if(q.k!=='struct')assert.equal(q.techGen,6,q.label);for(const f of d.fits)assert.equal(f.techGen,6);
 assert.match(read('index.html'),/data-credit="ships-fractalsponge"[^\n]*MC70スター・クルーザー/);assert.ok(!/fractal/i.test(JSON.stringify(d)),'and not on the design');
});
test('no warning; the Imperial II\'s output and with it its shield, nine driven nozzles, and the hangar under the belly reaches its mouth',()=>{
 const t=C.deserialize(J(d)),S=C.computeStats(t);assert.equal((S.warnings||[]).length,0,(S.warnings||[]).map(w=>w.text).join(' / '));
 const isd=data.designs.imperial2.p;near(S.power/9.981e24,1,.02,'output against the Imperial II');near(p.shieldBuffer/isd.shieldBuffer,1,.02,'shield against the Imperial II');near(S.hyperClass,1.05,.03,'hyperdrive');assert.ok(S.accelG>3700&&S.accelG<4000,'G '+S.accelG);assert.ok(S.mass>8e8&&S.mass<9.4e8,'mass '+S.mass);
 const E=d.parts.filter(q=>q.k==='engine');assert.equal(E.length,9);for(const q of E)assert.equal(d.parts.find(o=>o.id===q.machineryId)?.k,'engineCore',q.label);
 assert.deepEqual(d.hatches.map(h=>[h.k,h.face]),[['ray','aft']]);const bays=t.parts.filter(q=>q.k==='hangar'),zones=C.zoneRooms(t).filter(z=>z.k==='hangar');assert.equal(bays.length,1);assert.equal(zones.length,1);assert.ok(C.aviationConnected(bays[0],zones[0]));for(const q of [...bays,...zones])assert.equal(S.info[q.id].doors.length,1,q.label);
 assert.deepEqual(d.plannedAir.map(r=>r.count),[12,12,12,4]);assert.equal(S.plannedAviation.deployableCount,40);
});
test('40 craft go out of the mouth and come home, none lost, with the ship under way in a turn',()=>{
 const key=re=>Object.keys(R.CRAFT).find(k=>re.test(R.CRAFT[k].name)),a=J(row),b=J(data.designs.imperial);a.key='A';b.key='B';
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[a,b],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air:[[/^T-65B/,12],[/^T-65B/,12],[/A-wing/,12],[/^UT-60D/,4]].map(([re,n],i)=>({craft:key(re),n,wingNo:1+i}))}],[{design:'B',air:[]}]]});
 const U=[...w.units.values()],u=U.find(x=>x.side===0),t=U.find(x=>x.side===1),S=[...w.squads.values()].filter(s=>s.home===u.id),flown=()=>S.reduce((n,s)=>n+s.n,0),until=(f,most)=>{const t0=w.time;while(!f()&&w.time-t0<most)R.tick(w,.25);return f();};
 w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,[400000,0,0]);R.orderGroup(w,t.group,{type:'hold'});R.orderGroup(w,u.group,{type:'course',hdg:u.yaw+.9});u.p={...u.p,airCtl:999};assert.equal(flown(),40);
 for(const q of w.wings.values())R.orderWing(w,q.id,{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id}/* 2026-12-30 (fixture changed, docs/field-distance-2026-12-30.md): was {type:'auto'}; left to itself a strike waits aboard now while its target is further off than its craft reach, and the enemy here stands 400 km away to be out of the way */);assert.ok(until(()=>S.every(s=>s.state==='out'&&!s.ops),300),'all out: '+S.map(s=>s.state));until(()=>false,15);for(const q of w.wings.values())q.recall=true;
 assert.ok(until(()=>S.every(s=>s.state==='docked'),300),'all home: '+S.map(s=>s.state));assert.equal(flown(),40,'none lost');
});
// 2026-12-29 (user「下の青いところはエンジンでは？」「それかシールドハッチ？」): the author's words are "inside is the hangar aperture".
test('the mouth under the belly is a shielded hatch with the deck behind it: the field spans the opening, and no wall stands in the deck',()=>{
 const G=(()=>{const vm=require('node:vm'),x=vm.createContext({console,performance,setTimeout,clearTimeout,structuredClone,URL});for(const q of ['data/reference.js','data/imperial2.js','data/user-examples.js','js/core.js','js/gfx.js'])vm.runInContext(read(q),x,{filename:q});return vm.runInContext('({C:Core,G:Gfx})',x);})();
 assert.equal(part(/光|灯/).length,0,'no painted panel stands for the light');
 const t=G.C.deserialize(J(d));G.C.computeStats(t);const h=t.hatches[0],b=G.C.openingBounds(t,h),ray=G.G.meshHatches(t).ray,P=[];for(let i=0;i<ray.n;i++)if(ray.col[i*4+3]>200)P.push([ray.pos[i*3],ray.pos[i*3+1],ray.pos[i*3+2]]);
 assert.ok(P.length,'a field is drawn');for(const a of [1,2]){near(Math.min(...P.map(q=>q[a])),b[a],.5,'field from');near(Math.max(...P.map(q=>q[a])),b[a+3],.5,'field to');}
 // 2026-12-30 (user「隅も斜めにしてから」) its corners are cut off as the original's: no field and no way out there
 assert.deepEqual(J(h.chamfer),[10,9]);assert.ok(G.C.openingChamfered(b));const E=G.C.openingPlanes(b).slice(6);assert.equal(E.length,4);for(const q of P)assert.ok(E.every(({n,d})=>G.C.dot(n,q)<=d+1e-3),'the field keeps to the octagon');
 // a sight line through the middle of the mouth meets the field, then nothing until the deck's far wall
 const M=G.G.fleetGeometry(t).meshes,Y=(b[1]+b[4])/2+.37,Z=3.3,hit=[],bay=t.parts.find(q=>q.k==='hangar');for(const [n,m] of Object.entries(M)){const g=m.geo;if(!g?.ni||/^tur|trialTarget|Ray/.test(n))continue;for(let i=0;i<g.ni;i+=3){const [p,q,r]=[0,1,2].map(k=>[0,1,2].map(a=>g.pos[g.idx[i+k]*3+a])),D=(q[2]-p[2])*(r[1]-p[1])-(r[2]-p[2])*(q[1]-p[1]);if(Math.abs(D)<1e-9)continue;const u=((Z-p[2])*(r[1]-p[1])-(r[2]-p[2])*(Y-p[1]))/D,v=((q[2]-p[2])*(Y-p[1])-(Z-p[2])*(q[1]-p[1]))/D;if(u<0||v<0||u+v>1)continue;hit.push(p[0]+u*(q[0]-p[0])+v*(r[0]-p[0]));}}
 const face=bay.c[0]-bay.room[0]/2,far=bay.c[0]+bay.room[0]/2,seen=Math.min(...hit.filter(x=>x>face-6));near(seen,far,.6,'the first thing behind the shield is the far wall');
});
