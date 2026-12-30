// 2026-12-30 the user's TIE Striker, TIE Reaper, TIE/rc and Zeta cargo shuttle (docs/four-imperial-craft-2026-12-30.md). Run: node --test tests/four-imperial-craft-2026-12-30.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const design=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples',k+'.json.gz')))),craft=k=>R.CRAFT[R.exampleCraftKeys[k]];
// role, guns, moving wings {land}, a way out for troops
const KEYS={tie_striker:['bomber',6,2,false,false],tie_reaper:['transport',2,0,false,true],tie_rc:['fighter',1,0,false,false],zeta_cargo_shuttle:['transport',10,4,true,true]};
test('the four are in the Empire\'s list as sent: every gun seated as the game opens them, nothing in the way of the wings that move',()=>{
 for(const [k,[role,guns,foils,land,ramp]] of Object.entries(KEYS)){const d=design(k),b=data.blueprints[k];assert.equal(b.listing.faction,'empire');assert.equal(craft(k).role,role,k);
  const s=C.deserialize(J(d));C.remount(s,{keepFitPose:true});assert.deepEqual(s.fits.filter(f=>f.float).map(f=>f.id),[],k);assert.equal(s.fits.filter(f=>f.k==='claser').length,guns,k);
  C.refreshPlacementGeometry(s);const F=s.parts.filter(C.isFoil);assert.equal(F.length,foils,k);for(const w of F){assert.equal(!!w.wing.land,land,k);assert.deepEqual(J(C.foilSweep(s,w).hits),[],k+' '+w.label);}
  assert.equal(!!C.troopRamp(s),ramp,k);assert.equal((C.craftLift(R.exampleCraftKeys[k])?.troops||0)>0,ramp,k+' carries troops');}
 assert.equal(C.craftLift(R.exampleCraftKeys.tie_reaper).troops,10);assert.equal(design('tie_rc').parts.filter(p=>p.k==='sensor').length,5);
});
test('they are picked by hand: no side\'s standard air wing and no navy\'s landing changes',()=>{
 for(const f of ['empire','republic','cis','rebel'])for(const k of R.factionCraftMix(f))assert.ok(!Object.hasOwn(KEYS,R.CRAFT[k].example),f);
 const all=Object.values(R.exampleCraftKeys),l=R.troopLanders('empire',all);for(const k of Object.keys(KEYS))assert.ok(!l.includes(R.exampleCraftKeys[k]),k);
});
test('a squadron of each goes out of an Imperial II and comes home, none lost; the Strikers\' bombs count',()=>{
 for(const k of Object.keys(KEYS)){const d=J(data.designs.imperial2),e=J(data.designs.gr75);d.key='A';e.key='B';const n=k==='zeta_cargo_shuttle'?4:12,w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,e],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[{design:'A',air:[{craft:R.exampleCraftKeys[k],n,wingNo:1}]}],[{design:'B',air:[]}]]});
  const u=[...w.units.values()].find(u=>u.side===0),t=[...w.units.values()].find(u=>u.side===1);t.sys=u.sys;w.groups.get(t.group).sys=u.sys;t.pos=C.add(u.pos,[400000,0,0]);for(const x of [u,t])R.orderGroup(w,x.group,{type:'hold'});u.p={...u.p,airCtl:999};
  const S=[...w.squads.values()].filter(s=>s.home===u.id),until=(f,m)=>{const t0=w.time;while(!f()&&w.time-t0<m)R.tick(w,.25);return f();},c=()=>S.reduce((a,s)=>a+s.n,0);assert.equal(c(),n,k);for(const g of w.wings.values())R.orderWing(w,g.id,{type:'strike',target:t.id}/* 2026-12-30 (fixture changed, docs/field-distance-2026-12-30.md): was {type:'auto'}; left to itself a strike waits aboard now while its target is further off than its craft reach, and the enemy here stands 400 km away to be out of the way */);
  assert.ok(until(()=>S.every(s=>s.state==='out'&&!s.ops),90),k+' out');for(let i=0;i<40;i++)R.tick(w,.25);for(const g of w.wings.values())g.recall=true;assert.ok(until(()=>S.every(s=>s.state==='docked'),500),k+' home');assert.equal(c(),n,k);}
 assert.ok(R.craftStrikes?R.craftStrikes(R.exampleCraftKeys.tie_striker):craft('tie_striker').strike>100);assert.ok(craft('tie_striker').strike>craft('tie_ln_remodel').strike*10);
});
