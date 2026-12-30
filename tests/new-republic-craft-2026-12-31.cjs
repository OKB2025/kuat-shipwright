// 2026-12-31 the user's T-70, T-85, E-wing and MG-100 (docs/new-republic-craft-2026-12-31.md). Run: node --test tests/new-republic-craft-2026-12-31.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const design=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples',k+'.json.gz')))),craft=k=>R.CRAFT[R.exampleCraftKeys[k]];
// lasers, torpedo tubes, S-foils, turning mounts, seats
const KEYS={t70_x_wing:[5,2,4,1,1],t85_x_wing:[4,2,4,0,1],e_wing:[3,2,0,0,1],mg100_starfortress:[12,0,0,6,5]};
test('the four are in the New Republic\'s list as sent, of the sixth generation: every gun seated, nothing in the way of the S-foils',()=>{
 for(const [k,[lasers,tubes,foils,turns,seats]] of Object.entries(KEYS)){const d=design(k);assert.equal(data.blueprints[k].listing.faction,'rebel');for(const p of [...d.parts,...d.fits])if(p.techGen!=null)assert.equal(p.techGen,6,k);assert.equal(d.techGen,6);
  const s=C.deserialize(J(d));C.remount(s,{keepFitPose:true});assert.deepEqual(s.fits.filter(f=>f.float).map(f=>f.id),[],k);assert.equal(s.fits.filter(f=>f.k==='claser').length,lasers,k);assert.equal(s.fits.filter(f=>f.k==='ctorp').length,tubes,k);
  assert.equal(s.parts.filter(p=>p.k==='traverse').length,turns,k);assert.equal(s.parts.filter(p=>p.k==='cockpit').length,seats,k);assert.equal(craft(k).crew??seats,seats,k);
  C.refreshPlacementGeometry(s);const F=s.parts.filter(C.isFoil);assert.equal(F.length,foils,k);for(const w of F)assert.deepEqual(J(C.foilSweep(s,w).hits),[],k+' '+w.label);}
});
test('they are picked by hand, and each says from which year on it is flown',()=>{
 for(const f of ['empire','republic','cis','rebel'])for(const k of R.factionCraftMix(f))assert.ok(!Object.hasOwn(KEYS,R.CRAFT[k].example),f);
 assert.deepEqual(J(R.EXAMPLE_FROM_ABY),{e_wing:4,t70_x_wing:25,t85_x_wing:25,mg100_starfortress:25});
});
test('a squadron of each goes out of a Mon Calamari cruiser and comes home, none lost; the StarFortress is the bomber of the four',()=>{
 for(const k of Object.keys(KEYS)){const d=J(data.designs.mc80home),e=J(data.designs.gr75);d.key='A';e.key='B';const n=12,w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,e],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air:[{craft:R.exampleCraftKeys[k],n,wingNo:1}]}],[{design:'B',air:[]}]]});
  const u=[...w.units.values()].find(u=>u.side===0),t=[...w.units.values()].find(u=>u.side===1);t.sys=u.sys;w.groups.get(t.group).sys=u.sys;t.pos=C.add(u.pos,[80000,0,30000]);for(const x of [u,t])R.orderGroup(w,x.group,{type:'hold'});u.p={...u.p,airCtl:999};
  const S=[...w.squads.values()].filter(s=>s.home===u.id),until=(f,m)=>{const t0=w.time;while(!f()&&w.time-t0<m)R.tick(w,.25);return f();},c=()=>S.reduce((a,s)=>a+s.n,0);assert.equal(c(),n,k);for(const g of w.wings.values())R.orderWing(w,g.id,{type:'auto'});
  assert.ok(until(()=>S.every(s=>s.state==='out'&&!s.ops),120),k+' out '+S.map(s=>s.state+' '+s.wait));for(let i=0;i<40;i++)R.tick(w,.25);for(const g of w.wings.values())g.recall=true;assert.ok(until(()=>S.every(s=>s.state==='docked'),500),k+' home');assert.equal(c(),n,k);}
 assert.equal(craft('mg100_starfortress').role,'bomber');assert.ok(craft('mg100_starfortress').strike>craft('t70_x_wing').strike);
});
