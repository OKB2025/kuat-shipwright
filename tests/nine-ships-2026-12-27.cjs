// 2026-12-27 (user「作例に加える」; docs/nine-ships-2026-12-27.md): the nine ships the user handed over (KUAT_Fleet_9_R78.zip) are bundled as they came, are offered in the fleet battles and fight there.
// Run: node --test tests/nine-ships-2026-12-27.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{run}=require('./helpers/trial-page.cjs')(root),C=run('C'),R=run('R'),data=run('YardFleetData'),D=data.designs,B=data.blueprints,J=v=>JSON.parse(JSON.stringify(v));
const gz=f=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,f)))),given=k=>gz(`assets/source/examples/${k}.json.gz`),stored=k=>gz(`data/examples/${k}/design.json.gz`);
// key: name, faction, whole length (m), parts, guns and launchers, hatches: as in the files received, but for the Nebula class, made again the same evening (docs/nebula-rebuild-2026-12-27.md; tests/nebula-rebuild-2026-12-27.cjs), and the Republic class's hangar, made again on 2026-12-28 (tests/republic-hangar-2026-12-28.cjs)
const NINE={arquitens_546:['Arquitens-class Command Cruiser (Type 546)','empire',399,121/* 2026-12-30 its hull made again from large surfaces, 560 before (docs/arquitens-smooth-2026-12-29.md) */,16,3],gladiator:['Gladiator-class Star Destroyer','empire',614.947,527/* 2026-12-28 less its window and lamp parts (docs/ship-windows-2026-12-28.md) */,25,3],kontos:['Kontos-class Star Frigate','empire',546.2,131,25,2],
 nebula:['Nebula-class Star Destroyer','rebel',1275,155/* 2026-12-28 its small blocks taken off (docs/nebula-hangar-link-2026-12-28.md) */,13,3],proclamator:['Proclamator-class Star Frigate','republic'/* 2026-12-28 user「プロクラメイターは共和国艦」; it came as the Empire's */,889.684/* made again 2026-12-28 (docs/proclamator-rebuild-2026-12-28.md) */,321/* 2026-12-28 its 18 window and lamp parts taken off (docs/ship-windows-2026-12-28.md) */,45,4],provocator:['Provocator-class Star Destroyer','republic',883.999,571/* 2026-12-28 less its window and lamp parts (docs/ship-windows-2026-12-28.md) */,63,2],
 republic_sd:['Republic-class Star Destroyer','rebel',1436,383/* 2026-12-28 389 before its hangar was made again (docs/republic-hangar-2026-12-28.md), 393 with it, less 10 lamps (docs/ship-windows-2026-12-28.md) */,50,1],secutor:['Secutor-class Star Destroyer','empire',2200,659/* 2026-12-28 less its window and lamp parts (docs/ship-windows-2026-12-28.md) */,356,6],ton_falk:['Ton-Falk-class Escort Carrier','empire',553,300/* 2026-12-28 less its window and lamp parts (docs/ship-windows-2026-12-28.md) */,14,4]},KEYS=Object.keys(NINE);

test('the nine are listed with their names, sides and lengths, and nothing of the design moved between the file received and the one the game opens',()=>{
 for(const [k,[name,side,len,parts,fits,hatches]] of Object.entries(NINE)){const l=B[k].listing,a=given(k),b=stored(k);assert.equal(l.name,name);assert.equal(l.faction,side,k);assert.equal(a.faction,side,k);assert.ok(Math.abs(l.len-len)<.01,`${k}: ${l.len} m`);assert.equal(l.craft,false);
  assert.deepEqual([b.parts.length,b.fits.length,b.hatches.length],[parts,fits,hatches],k);
  for(const f of ['parts','fits','hatches','hull','armor','zones','zoneContents','groups','paint'])assert.deepEqual(b[f],a[f],`${k}: ${f}`);
  assert.deepEqual(b.plannedGround,a.plannedGround,k);assert.equal(b.plannedAir.reduce((n,r)=>n+r.count,0),a.plannedAir.reduce((n,r)=>n+r.count,0),k);
  const p=D[k].p;assert.ok(D[k].info.mass>0&&D[k].info.cost>0&&p.shieldBuffer>0&&p.accel>0,k);}
 for(const k of ['nebula','republic_sd'])assert.equal(stored(k).plannedGround[0].name,'新共和国陸戦隊・第1連隊');
});
// 2026-12-28 (user「セキューターの汚れとそうみたいなのは外して」): 58 pictures lay on the hull (dark spots and streaks, painted windows and landing lights), in the Empire's grey and the Republic's bands alike
test('the Secutor carries no pictures on its hull, under either flag, and keeps the Republic\'s bands',()=>{
 for(const d of [given('secutor'),stored('secutor')]){assert.equal(d.decals?.length||0,0);assert.equal(Object.keys(d.decalImages||{}).length,0);}
 assert.equal(B.secutor_republic.url,B.secutor.url);assert.ok(!B.secutor.variant);assert.equal(B.secutor_republic.variant.livery.marks.length,2);
});
test('the fleet battles offer them to their own side, and the automatic fleets and the patrol know them',()=>{
 run('voyEnsureExamples()');const pool=run('voyPool().map(d=>[d.key,d.faction])');for(const k of KEYS)assert.ok(pool.some(([q,f])=>q===k&&f===NINE[k][1]),k);
 const doc=run('VOY_FLEET_DOCTRINE'),foes=f=>run(`PATROL_FOES['${f}']`)/* what a patrol's enemies are drawn from for the four navies */;for(const k of KEYS){const f=NINE[k][1];assert.ok([...doc[f].caps,...doc[f].escorts].includes(k),k);assert.ok(foes(f).includes(k),k);}
 // The patrol's own draw, against ships of different strength: each of the nine comes up, and only its own navy's ships.
 run('{let q=7;Math.random=()=>(q=(q*48271)%2147483647)/2147483647;}');
 for(const f of ['empire','republic','rebel']){const met=new Set();for(const own of ['arquitens_546','ton_falk','gladiator','venator','imperial','tector','allegiance','secutor','lucrehulk']){run(`trial.pat={foe:'${f}',names:new Set(),me:C.fleetUnit('me','${own}',YardFleetData.designs['${own}'].p,0)};trial.escorts=${own==='secutor'?`['secutor','allegiance'].map(key=>({key,p:YardFleetData.designs[key].p}))`:'[]'}/* only a fleet meets a Secutor */`);for(let i=0;i<60;i++)for(const g of run('patrolPickGroup()'))met.add(g.key);}
  for(const k of met)assert.ok(run(`voyServes(voyDesign('${k}'),'${f}')`),f+' '+k);for(const k of KEYS)if(NINE[k][1]===f)assert.ok(met.has(k),`${k} is met on patrol`);}
 run('trial.pat=null');
 // (the Republic keeps its own light cruiser's place: this Arquitens is the Empire's)
 assert.equal(run(`voyServes(voyDesign('arquitens_546'),'republic')`),false);
 for(const scale of ['small','standard','large','decisive']){const keys=run(`voyObShips(voyAutoOrbat('rebel','${scale}',R.rng(7))).map(s=>s.key)`);assert.ok(keys.length>0&&keys.every(k=>run(`voyServes(voyDesign('${k}'),'rebel')`)),scale+': '+keys);if(scale!=='small')assert.ok(keys.some(k=>k==='nebula'||k==='republic_sd'),scale+': '+keys);}/* 2026-12-27 the small warships sail with them */
});
test('each fights a Venator in the computed battle: it hits, is hit, and no figure is lost',()=>{
 for(const k of KEYS){const d=J(D[k]),e=J(D.venator);d.key='A';e.key='B';
  const w=R.createWorld({mode:'test',region:'kuat',seed:11,sensors:false,designs:[d,e],sides:[{faction:NINE[k][1],ai:false},{faction:'republic',ai:false}],fleets:[[{design:'A',air:[]}],[{design:'B',air:[]}]]}),us=[...w.units.values()],a=us.find(u=>u.side===0),b=us.find(u=>u.side===1);
  w.groups.get(b.group).sys=a.sys;b.sys=a.sys;b.pos=C.add(a.pos,[15000,0,1000]);R.orderGroup(w,a.group,{type:'attack',target:b.id});R.orderGroup(w,b.group,{type:'attack',target:a.id});assert.ok(a.shieldMax>0,k);
  for(let s=0;s<300&&!(a.dmgDone>0&&b.dmgDone>0&&s>=120);s+=.5)R.tick(w,.5);
  assert.ok(a.dmgDone>0,k+' hits');assert.ok(b.dmgDone>0,k+' is hit');for(const u of [a,b])for(const v of [u.shield,u.shieldMax,u.dmgDone,...u.pos])assert.ok(Number.isFinite(v),`${k}: ${v}`);}
});
test('craft come home to the Nebula and the Republic-class: both hangars look aft with nothing of the ship in the way',()=>{
 const craft=re=>Object.keys(R.CRAFT).find(k=>re.test(R.CRAFT[k].name));
 for(const k of ['nebula','republic_sd']){const p=D[k].p,g=R.gateDist({p,pos:[0,0,0],yaw:0},p.mouths[0]);assert.equal(g,700,k+': nothing of its own in the way'/* 2026-12-28 the Republic class's hangar looked at its own bow, and its place was 940 m out, until it was made again */);
  for(const [type,turn] of [[/^T-65B/,0],[/^UT-60D/,0],[/^T-65B/,.9]]){const d=J(D[k]),e=J(D.imperial);d.key='A';e.key='B';
   const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,e],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air:[0,1,2].map(i=>({craft:craft(type),n:type.source.includes('UT')?4:12,wingNo:1+i}))}],[{design:'B',air:[]}]]}),us=[...w.units.values()],u=us.find(u=>u.side===0),t=us.find(u=>u.side===1),S=[...w.squads.values()].filter(s=>s.home===u.id),n=S.reduce((a,s)=>a+s.n,0);
   w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,[400000,0,0]);for(const x of [t,u])R.orderGroup(w,x.group,{type:'hold'});if(turn)R.orderGroup(w,u.group,{type:'course',hdg:u.yaw+turn});u.p={...u.p,airCtl:999};
   const until=(f,most)=>{const t0=w.time;while(!f()&&w.time-t0<most)R.tick(w,.25);return f();};
   for(const q of w.wings.values())R.orderWing(w,q.id,{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id}/* 2026-12-30 (fixture changed, docs/field-distance-2026-12-30.md): was {type:'auto'}; left to itself a strike waits aboard now while its target is further off than its craft reach, and the enemy here stands 400 km away to be out of the way */);assert.ok(until(()=>S.every(s=>s.state==='out'&&!s.ops),200),k+': all out');until(()=>false,15);for(const q of w.wings.values())q.recall=true;
   assert.ok(until(()=>S.every(s=>s.state==='docked'),300),`${k} ${type} ${turn}: all home: ${S.map(s=>s.state)}`);assert.equal(S.reduce((a,s)=>a+s.n,0),n,k+': none lost');}}
});
test('the two that the user made the Republic\'s carry its craft and troops, all of them aboard, and no list of the Empire\'s names them',()=>{
 for(const k of ['proclamator','provocator']){const d=stored(k),refs=[...new Set(d.plannedAir.map(r=>r.design?.ref||r.group))].sort();/* 2026-12-28 expectation changed (user「設計のないLAAT/iはあるものに統合して」「4つもまとめて」, docs/table-craft-to-designs-2026-12-28.md): the LAAT/i row carries its design (was a scale row of the group 'laat') */assert.deepEqual(refs,['laat_i_gunship','v_wing_remodel'],k);assert.equal(d.plannedAir.reduce((n,r)=>n+r.count,0),56,k);
  assert.ok(d.plannedGround.every(g=>/^クローン・トルーパー/.test(g.name)),k);assert.equal(d.plannedGround[0].count,k==='proclamator'?1728:576);
  const empire=J(run("[...VOY_FLEET_DOCTRINE.empire.caps,...VOY_FLEET_DOCTRINE.empire.escorts,...Object.values(VOY_ROLE_TF.empire).flat(),...PATROL_FOES.empire]"));assert.ok(!empire.includes(k),k);assert.equal(run(`voyServes(voyDesign('${k}'),'empire')`),false,k);
  const p=C.deserialize(d);C.remount(p,{keepFitPose:true});C.syncCompartments(p);const a=C.computeStats(p).plannedAviation;assert.equal(a.embarkedCount,56,k);assert.equal(a.combatDeployable,56,k);}
});
test('no plate stands on the Republic-class\'s deck edge at the stern: outboard of the superstructure the hull there is no higher than the deck just forward of it',()=>{
 const d=stored('republic_sd'),h=d.hull,S=h.stations,edge=(s)=>h.H/2+(s[3]*h.H);
 assert.deepEqual(d.parts.find(p=>p.primaryHull).hullProfile.stations,S,'the drawn hull and the hull are one');
 for(let i=1;i<S.length;i++)if((S[i][0]-S[i-1][0])*h.L<20&&Math.min(S[i][1],S[i-1][1])>.5)assert.ok(Math.abs(edge(S[i])-edge(S[i-1]))<10,`stations ${i-1}, ${i}: the side edge jumps from ${edge(S[i-1])} to ${edge(S[i])} m`);
});
