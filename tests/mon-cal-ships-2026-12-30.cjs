// 2026-12-30 the user's Mon Calamari ships and the DH-Omni (docs/mon-cal-ships-2026-12-30.md). Run: node --test tests/mon-cal-ships-2026-12-30.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v)),near=(a,b,e,what)=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`);
const design=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples',k+'.json.gz'))));
// guns of the list each carries
const SHIPS={mc75:{monCal200:16,monCalPDRing:46,shipMsl:4},mc75a:{},mc75b:{},mc75c:{},mc75d:{},mc80_liberty_winged:{},mc80_liberty_wingless:{},mc80home:{monCal200Shutter6:40,monCalPDRing:187},mc90:{ball720:2,monCal200Triple:8,monCal150Ion:16,shipMsl:2,monCalPDRing:98},dh_omni:{}},KEYS=Object.keys(SHIPS);

test('ten ships in the list with their sides, every gun a gun of the list and seated, every machine with its generation',()=>{
 for(const k of KEYS){const d=design(k),row=data.designs[k];assert.equal(row.faction,k==='dh_omni'?'cis':'rebel',k);const t=C.deserialize(J(d)),n={};for(const f of t.fits){assert.ok(!f.float,`${k} ${f.id}`);n[f.k]=(n[f.k]||0)+1;}for(const [g,m]of Object.entries(SHIPS[k]))assert.equal(n[g],m,`${k} ${g}`);assert.ok(row.p.gunBest>0,k+' has fire');
  for(const q of d.parts)if(!['struct','hangar'].includes(q.k)&&C.PARTS[q.k]?.power)assert.ok(q.techGen>=1,`${k} ${q.label}`);}
});
test('the game mounts the guns anew when it opens a ship: every one still has the face it stands on',()=>{
 for(const k of KEYS){const t=C.deserialize(design(k));C.remount(t,{keepFitPose:true});assert.deepEqual(t.fits.filter(f=>f.float).map(f=>`${f.k} ${f.id}`),[],k);}
});
test('for the player\'s own fleets only for now (user「艦と兵装だけ先にマージ」): no automatic fleet and no patrol\'s enemy has one of them',()=>{
 const {run}=require(path.join(root,'tests/helpers/trial-page.cjs'))(root),app=s=>JSON.parse(run(`JSON.stringify(${s})`));run(`voy.store[CADRE_KEY]={version:1,list:[]};voyStoreSave=(k,o)=>{voy.store[k]=o;return Promise.resolve(true);};voyEnsureExamples();`);
 for(const k of KEYS)assert.ok(app(`voy.designs.has('${k}')`),k+' can be picked');const foes=app('Object.values(PATROL_FOES).flat()');for(const k of KEYS)assert.ok(!foes.includes(k),k);
 for(const f of ['rebel','cis'])for(const scale of app('Object.keys(VOY_SCALES)')){const l=app(`voyObTgs(voyAutoOrbat('${f}','${scale}',R.rng(7),{stance:'attack'})).flatMap(t=>t.ships.map(s=>s.src))`);assert.ok(l.length,scale);assert.deepEqual(l.filter(k=>KEYS.includes(k)),[],`${f} ${scale}`);}
});
test('MC75C: one flight deck from the port opening to the starboard one (user「MC-75Cの運用甲板は貫通させて」)',()=>{
 const d=design('mc75c'),t=C.deserialize(J(d)),S=C.computeStats(t);assert.deepEqual(d.hatches.map(h=>h.face).sort(),['port','stbd']);const bay=t.parts.find(p=>p.k==='hangar'&&/貫通/.test(p.label));assert.ok(bay);assert.ok(d.hatches.every(h=>h.bay===bay.id),'both open on it');assert.equal(S.info[bay.id].doors.length,2);
 assert.equal((S.warnings||[]).length,0,(S.warnings||[]).map(w=>w.text).join(' / '));assert.equal(S.plannedAviation.deployableCount,d.plannedAir.reduce((n,a)=>n+a.count,0));
});
test('MC75C: its squadrons go out on both sides and come home, none lost, with the ship under way in a turn',()=>{
 const d=design('mc75c'),a=J(data.designs.mc75c),b=J(data.designs.imperial);a.key='A';b.key='B';const ref=q=>R.exampleCraftKeys?.[q.design.ref]||Object.keys(R.CRAFT).find(k=>R.CRAFT[k].design===q.design.ref||R.CRAFT[k].example===q.design.ref),air=d.plannedAir.flatMap((q,i)=>Array.from({length:Math.ceil(q.count/12)},(_,j)=>({craft:ref(q),n:Math.min(12,q.count-12*j),wingNo:1+i*4+j}))),all=air.reduce((n,q)=>n+q.n,0);for(const q of air)assert.ok(q.craft);
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[a,b],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air}],[{design:'B',air:[]}]]});
 const U=[...w.units.values()],u=U.find(x=>x.side===0),t=U.find(x=>x.side===1),S=[...w.squads.values()].filter(s=>s.home===u.id),until=(f,most)=>{const t0=w.time;while(!f()&&w.time-t0<most)R.tick(w,.25);return f();};
 w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,[400000,0,0]);R.orderGroup(w,t.group,{type:'hold'});R.orderGroup(w,u.group,{type:'course',hdg:u.yaw+.9});u.p={...u.p,airCtl:999};assert.equal(S.reduce((n,s)=>n+s.n,0),all);
 for(const q of w.wings.values())R.orderWing(w,q.id,{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id}/* 2026-12-30 (fixture changed, docs/field-distance-2026-12-30.md): was {type:'auto'}; left to itself a strike waits aboard now while its target is further off than its craft reach, and the enemy here stands 400 km away to be out of the way */);assert.ok(until(()=>S.every(s=>s.state==='out'&&!s.ops),400),'all out: '+S.map(s=>s.state));until(()=>false,15);for(const q of w.wings.values())q.recall=true;
 assert.ok(until(()=>S.every(s=>s.state==='docked'),400),'all home: '+S.map(s=>s.state));assert.equal(S.reduce((n,s)=>n+s.n,0),all,'none lost');
});
test('DH-Omni: few large zones, and every hangar leads to a deck (user「DHで警告が出てる」「区画整理が複雑になってたりしない？」)',()=>{
 const d=design('dh_omni'),L=[],walk=n=>n.a?(walk(n.a),walk(n.b)):L.push(n);walk(d.zones.root);assert.equal(L.length,23,'45 as sent');assert.equal(new Set(L.map(l=>l.id)).size,L.length);assert.equal(L.filter(l=>l.kind==='hangar').length,4);assert.equal(L.filter(l=>l.kind==='storage').length,4);
 const t=C.deserialize(J(d));C.remount(t,{keepFitPose:true});C.syncCompartments(t);const S=C.computeStats(t);assert.equal((S.warnings||[]).filter(w=>w.lv!=='info').map(w=>w.text).join(' / '),'');
 // as sent: 12,582 of the measure's craft, 2,898 ready on the decks, 68.8 a second from the hangars; the craft's stores in the two magazines as they were
 assert.ok(Math.abs(S.storageCapacity/12582-1)<.02,String(S.storageCapacity));assert.equal(S.deckReady,2898);assert.ok(S.deckFeed>=68.8);assert.deepEqual(d.zoneContents,{50000127:{gas:.05,rounds:.1,supply:.5},50000128:{gas:.05,rounds:.1,supply:.5}});
});
test('Home One: the step along the side is one curve, and the forty doors of its shutter guns lie in it (user「丸くなってない」「主船体の形を変えずに」)',()=>{
 const t=C.deserialize(J(design('mc80home'))),G=t.fits.filter(f=>f.k==='monCal200Shutter6');for(const f of G.filter((_,i)=>i%13===0)){const S=C.setInShape(t,f);assert.ok(S.pivot,'a round door');assert.ok(S.radiusM>45&&S.radiusM<65,'radius '+S.radiusM);near(S.lengthM,35.5,1,'length');}
});
