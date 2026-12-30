// 2026-12-27 (user「ネピュラも格納庫位置など明らかにおかしいのでフラクタルのサイトから参考に作り直して」): the Nebula class made again from
// Fractalsponge's pictures (docs/nebula-rebuild-2026-12-27.md). Run: node --test tests/nebula-rebuild-2026-12-27.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const row=data.designs.nebula,p=row.p,d=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples/nebula.json.gz')))),near=(a,b,e,what)=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`);
const part=re=>d.parts.filter(q=>re.test(q.label||''));

test('the size read off the pictures, and the side, guns and embarked force it had',()=>{
 near(p.len,1275,.01,'length');near(p.width,703,2,'width');near(p.height,229,2.5,'height');assert.equal(row.faction,'rebel');
 const n={};for(const f of d.fits)n[f.k]=(n[f.k]||0)+1;assert.deepEqual(n,{twin320:1,triple70:4,twin40Dome:8});
 assert.deepEqual(d.plannedAir.map(r=>r.count),[12,12,12,8]);assert.equal(d.plannedAir.reduce((a,r)=>a+r.count,0),44);
 assert.equal(d.plannedGround[0].name,'新共和国陸戦隊・第1連隊');assert.equal(d.plannedGround[0].count,2304);
});
test('the main hangar opens aft and down in the end of the keel, and one hangar opens abeam on each side',()=>{
 assert.deepEqual(d.hatches.map(h=>h.face),['aft','stbd','port']);const [m,s,b]=d.hatches,mid=h=>[0,1,2].map(i=>(h.a[i]+h.b[i])/2);
 assert.ok(m.n[0]<-.7&&m.n[1]<-.6&&Math.abs(m.n[2])<1e-9,'aft and down '+m.n);near(mid(m)[0],560,3,'main hangar, from the stern');near(Math.abs(m.b[2]-m.a[2]),163,3,'its width');near(mid(m)[2],0,1e-6,'on the centre line');
 for(const [h,k] of [[s,1],[b,-1]]){assert.deepEqual(h.n.map(Math.round).map(x=>x||0),[0,0,k]);near(mid(h)[0],813,3,'side hangar, from the stern');near(mid(h)[2]*k,129,3,'at the side');near(mid(h)[1],107,3,'height');}
 // each has its bay behind it, and the figures of the battle know all three mouths
 for(const h of d.hatches){const bay=d.parts.find(q=>q.id===h.bay);assert.equal(bay.k,'hangar');assert.equal(bay.airRole,'flight');}
 assert.equal(p.mouths.length,3);const u={p,pos:[0,0,0],yaw:0};for(const q of p.mouths){assert.equal(R.mouthWay(u,q)||null,null,'a clear way out');assert.equal(R.gateDist(u,q),700);}
});
// 2026-12-28 (user「ネピュラ級は前部反応炉の位置を変えて格納庫が繋がるようにして」): docs/nebula-hangar-link-2026-12-28.md.
test('the main hangar and the two side hangars are one: craft of any of them, and of every hangar zone, reach all three mouths',()=>{
 const t=C.deserialize(J(d)),S=C.computeStats(t);assert.equal((S.warnings||[]).length,0,(S.warnings||[]).map(w=>w.text).join(' / '));
 const zones=C.zoneRooms(t).filter(z=>z.k==='hangar'),bays=t.parts.filter(q=>q.k==='hangar');assert.equal(bays.length,3);assert.equal(zones.length,2)/* six before 2026-12-30: below, and forward above (docs/coarse-zones-2026-12-30.md) */;
 for(const q of [...bays,...zones]){assert.equal(S.info[q.id].acc,true,q.label);assert.equal(S.info[q.id].doors.length,3,q.label+' reaches all three');}
 assert.equal(S.storageCapacity,256)/* 262 before 2026-12-30 (docs/coarse-zones-2026-12-30.md) */;assert.equal(S.plannedAviation.deployableCount,44);
 // the way under the forward reactor: 105 m broad between the wings of the deck, and from the keel's floor to the reactor's underside high enough for every craft it carries
 const g=t.parts.filter(q=>q.k==='gen');assert.equal(g.length,2);const fwd=g.find(q=>/前部/.test(q.label)),b=C.partAABB(fwd);assert.deepEqual(fwd.dir.map(v=>Math.round(Math.abs(v))),[1,0,0],'lengthwise');near(b[2]+b[5],0,1e-6,'on the centre line');
 for(const x of [600,650,700,b[3]-1]){let floor=0;while(!C.insideOriginalEnvelope(t,[x,floor,50])&&floor<200)floor+=.5;const high=b[1]-floor;assert.ok(high>15,`${high} m at ${x}`);for(const w of d.plannedAir)assert.ok(high>w.design.dims[2]*2&&105>w.design.dims[1]*2,w.design.name);}
 // nothing but hangar stands between the hall athwart the ship and the side bays
 const hall=zones.find(z=>z.label==='格納区画 4')/* the one above, all across the ship; 9 before 2026-12-30 */;assert.ok(hall);for(const q of bays.filter(q=>/舷側/.test(q.label)))assert.ok(C.aviationConnected(q,hall),q.label);
 near(S.power/3.5315e24,1,.002,'the two reactors give what they gave');
});
test('the small blocks that did nothing are gone; the steps of the decks, the guns\' seats, the bridge and the engines stay',()=>{
 assert.equal(d.parts.length,155);assert.equal(part(/機器|灯火|板（[明暗]）|空中線|配管/).filter(q=>q.k==='struct').length,0);
 for(const re of [/^甲板・二段目（右）$/,/^甲板・三段目（右）$/,/^艦橋・覆い$/,/^主砲・砲座$/,/^主格納庫・縁の枠$/,/^舷側格納庫・枠（左）$/,/^上部・センサドームの覆い$/])assert.equal(part(re).length,1,String(re));
});
test('the after guns look outboard, each to its own side, and the forward ones ahead',()=>{
 for(const f of d.fits.filter(f=>f.k==='triple70'||f.k==='twin40Dome')){const side=Math.sign(f.p[2]),aft=f.k==='triple70'?f.p[0]<300:f.n[1]>0,yaw=f.assetYaw||0;if(aft)assert.ok(yaw*side>=75,`${f.k} at ${f.p.map(Math.round)}: ${yaw}`);else assert.equal(yaw,0);assert.equal(f.float,false);}
});
test('five main nozzles in a row and one pod under each wing, all driven, and the masses balance the pictures\' hull',()=>{
 const E=d.parts.filter(q=>q.k==='engine');assert.equal(E.length,7);const main=E.filter(q=>/主機/.test(q.label)).sort((a,b)=>a.c[2]-b.c[2]);main.forEach((q,i)=>near(q.c[2],[-140.3,-70.8,0,70.8,140.3][i],.5,'main nozzle '+i));
 for(const q of E)assert.equal(d.parts.find(o=>o.id===q.machineryId)?.k,'engineCore',q.label);
 assert.ok(row.info.mass>5e8&&row.info.mass<6e8,'mass '+row.info.mass);assert.ok(p.accel>0&&p.mglt>64&&p.mglt<75,'MGLT '+p.mglt);
 assert.equal(part(/^艦底の翼・\d+（右）$/).length,part(/^艦底の翼・\d+（左）$/).length);
});
test('nothing is for this ship only: guns of the weapon list, no model of another work, every machine of the New Republic\'s generation',()=>{
 const line=read('js/app.js').split('\n').find(l=>l.startsWith('const WEAPONS = ['));
 for(const f of d.fits){assert.equal(!!C.FITS[f.k].catalogHidden,false,f.k);assert.ok(line.includes("'"+f.k+"'")||line.includes('C.R24_NEW_GUN_KEYS')&&C.R24_NEW_GUN_KEYS.includes(f.k),f.k+' is in the weapon list');assert.equal(f.techGen,6);}
 assert.ok(d.parts.every(q=>!q.skinAsset&&q.form!=='reference'));for(const q of d.parts)if(q.k!=='struct')assert.equal(q.techGen,6,q.label);
 assert.match(read('index.html'),/data-credit="ships-fractalsponge"[^\n]*ネビュラ級/);
});
test('44 craft go out of the three hangars and come home, none lost, with the ship under way in a turn',()=>{
 const key=re=>Object.keys(R.CRAFT).find(k=>re.test(R.CRAFT[k].name)),a=J(row),b=J(data.designs.imperial);a.key='A';b.key='B';
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[a,b],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air:[[/^T-65B/,12],[/^T-65B/,12],[/A-wing/,12],[/^UT-60D/,4],[/^UT-60D/,4]].map(([re,n],i)=>({craft:key(re),n,wingNo:1+i}))}],[{design:'B',air:[]}]]});
 const U=[...w.units.values()],u=U.find(x=>x.side===0),t=U.find(x=>x.side===1),S=[...w.squads.values()].filter(s=>s.home===u.id),flown=()=>S.reduce((n,s)=>n+s.n,0),until=(f,most)=>{const t0=w.time;while(!f()&&w.time-t0<most)R.tick(w,.25);return f();};
 w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,[400000,0,0]);R.orderGroup(w,t.group,{type:'hold'});R.orderGroup(w,u.group,{type:'course',hdg:u.yaw+.9});u.p={...u.p,airCtl:999};assert.equal(flown(),44);
 for(const q of w.wings.values())R.orderWing(w,q.id,{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id}/* 2026-12-30 (fixture changed, docs/field-distance-2026-12-30.md): was {type:'auto'}; left to itself a strike waits aboard now while its target is further off than its craft reach, and the enemy here stands 400 km away to be out of the way */);assert.ok(until(()=>S.every(s=>s.state==='out'&&!s.ops),200),'all out: '+S.map(s=>s.state));until(()=>false,15);for(const q of w.wings.values())q.recall=true;
 assert.ok(until(()=>S.every(s=>s.state==='docked'),300),'all home: '+S.map(s=>s.state));assert.equal(flown(),44,'none lost');
});
