// 2026-12-29 (user「陸戦で呼び出されてる降下艇は一隻おかしいのでは？存在しないものなので消した方がいい」「アクラメイターがあるじゃん」「新共和国はそもそもまだ地上車両が居ないのでは？」; docs/real-landing-craft-2026-12-29.md):
// the Walker Landing Craft, no craft of Star Wars, is gone from the game. Every navy lands with craft of its own, and the vehicles of the Republic that none of them holds come in an Acclamator.
// 2026-12-30 (docs/new-republic-vehicles-2026-12-30.md): so do the New Republic's, which has the user's five vehicles now; on foot it fights as the battle group that is chosen for it.
// Run: node --test tests/real-landing-craft-2026-12-29.cjs
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),plain=v=>JSON.parse(JSON.stringify(v));
const cx=vm.createContext({console,structuredClone,performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,R,G,D}=vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData})',cx),FLAT={at:()=>[0,null]},NAVIES=['empire','rebel','republic','cis'];
const OLD={...plain(JSON.parse(require('./helpers/test-lander.cjs').json)),ref:'walker_landing_craft',name:'Walker Landing Craft'},LAST='dsn14218ob_2as8cq';
const ref=k=>R.CRAFT[k]?.example||k,names=l=>[...new Set(l.map(q=>ref(q.key||q.craft||q[0])))];
const regiment=(f,v)=>[{battalions:[{companies:[{troops:0,vehicles:v}]}]}];

test('no list of the game knows the Walker Landing Craft',()=>{
 assert.equal(R.exampleCraftKeys.walker_landing_craft,undefined);assert.ok(!Object.values(R.CRAFT).some(c=>c.example==='walker_landing_craft'));
 for(const f of ['data/fleet.js','data/examples/manifest.json','assets/source/examples/manifest.json','js/app.js'])assert.doesNotMatch(read(f),/walker_landing_craft/,f);assert.ok(!fs.existsSync(path.join(root,'data/examples/walker_landing_craft')));
});
test('whatever a navy lands, in every kind of ground battle and in the drill, comes in craft of its own or of all navies',()=>{
 for(const f of NAVIES/* 2026-12-30 the New Republic too, whose regiment has T2s now and no T-47 */)for(const q of G.drillConfig({faction:f,land:FLAT}).sides[0].lift.craft)assert.ok([f,'any',undefined].includes(R.CRAFT[q.key]?.faction),`${f}: ${q.ref}`);
 for(const f of NAVIES){
  for(const m of [undefined,...Object.keys(G.MISSIONS)]){let c;try{c=G.clashConfig(f,f==='cis'?'empire':'cis',{seed:3,kind:6,land:FLAT,...(m?{mission:m}:{})});}catch(e){throw Error(f+' '+m+': '+e.message);}
   for(const q of c.sides[0].lift?.craft||[]){const own=R.CRAFT[q.key||q.craft];if(own)assert.ok(own.faction===f||own.faction==='all'||!own.faction,`${f} ${m}: ${ref(q.key)} of ${own.faction}`);}}
 }
});
test('a vehicle that no craft of the Republic holds comes in an Acclamator, one that no ship holds either is left behind',()=>{
 for(const k of ['atap','spha']){const s=G.landingShip('republic',[k]);assert.equal(s?.ref,'acclamator',k);assert.ok(!R.landingCraftFor({},'republic',regiment('republic',{[k]:1}),1e4).some(q=>R.landerTakes(q.craft,k)),k+': no craft holds it');}
 assert.equal(G.landingShip('republic',['juggernaut'])??null,null,'30.6 m high, the hold 29.9');for(const k of ['t2b','dv_t2_apc','dv_t2c_laser','dv_t2c_railgun','dv_b2_heavy_gun'])assert.equal(G.landingShip('rebel',[k])?.ref,'acclamator',k+': 2026-12-30 the New Republic\'s vehicles come in one too');for(const f of ['empire','cis'])assert.notEqual(G.landingShip(f,['t2b'])?.ref,'acclamator',f);
 // In the drill the Acclamator really sets them down.
 const c=G.drillConfig({faction:'republic',land:FLAT}),lift=G.liftCraft([['ship',1,G.landingShip('republic',['spha'])]]),b=G.createBattle({...c,sides:[{...c.sides[0],forces:[{kind:'veh',key:'spha',n:1}],lift:{craft:lift}},c.sides[1]]});
 assert.equal(b.sides[0].stranded.length,0);assert.ok(b.units.some(u=>u.side===0&&u.key==='spha'));
});
test('the New Republic\'s battalion on foot, where it is chosen: no Imperial battalion, no vehicle, no rocket post, no guns of another navy',()=>{
 for(const m of [undefined,...Object.keys(G.MISSIONS)])for(const role of [0,1]){
  const c=G.clashConfig(role?'cis':'rebel',role?'rebel':'cis',{seed:3,kind:6,land:FLAT,armies:role?[null,'rebelFoot']:['rebelFoot',null],...(m?{mission:m}:{})}),b=G.createBattle(c),s=b.sides[role];
  assert.ok(b.units.filter(u=>u.side===role).length>0,`${m} ${role}`);assert.deepEqual(plain(b.units.filter(u=>u.side===role&&u.kind==='veh').map(u=>u.key)),[],`${m} ${role}`);assert.equal((s.stranded||[]).length,0);
 }
 const a=Object.entries(G.ARMIES).filter(([,v])=>v.base==='rebel');assert.deepEqual(a.map(([,v])=>v.name),['新共和国リパルサー大隊','新共和国歩兵大隊'],'2026-12-30 the one with vehicles goes first');
});
test('what was saved with the Walker Landing Craft opens with the landers of its navy, however the row names the craft; nothing else in it changes',()=>{
 const fighter={craft:R.exampleCraftKeys.tie_ln_remodel,n:12,name:'護衛'},rows={record:{craft:LAST,n:3,design:OLD},name:{craft:'dsnzz_1',craftRef:'walker_landing_craft',n:3},key:{craft:LAST,n:3},older:{craft:'dsn1y0h03r_1cbmw7y',n:3}};
 const want={empire:'theta_barge',republic:'laat_c_carrier',cis:'sheathipede_shuttle',rebel:'u_wing'},ships={empire:'imperial2',republic:'venator',cis:'providence',rebel:'mon_mothma'};
 for(const f of NAVIES)for(const [how,row] of Object.entries(rows)){
  const d=R.storedDesignsIn(plain({version:1,factions:{[f]:{ctgs:[{tgs:[{ships:[{key:ships[f],air:[plain(row),fighter],ground:[]}]}]}]}}})),air=d.factions[f].ctgs[0].tgs[0].ships[0].air;
  assert.deepEqual(names(air),[want[f],'tie_ln_remodel'],f+' '+how);assert.deepEqual(plain(air.at(-1)),fighter);assert.ok(air.every(q=>q.n>=1&&R.CRAFT[q.craft]));
 }
 assert.ok(R.landersGone()>0);assert.equal(R.landersGone(),0,'told once');
 // With a regiment aboard they are the craft that carry it.
 const withAts=R.storedDesignsIn(plain({factions:{empire:{ctgs:[{tgs:[{ships:[{key:'imperial2',air:[rows.key],ground:regiment('empire',{atat:2})}]}]}]}}})).factions.empire.ctgs[0].tgs[0].ships[0].air;
 assert.ok(withAts.some(q=>R.landerTakes(q.craft,'atat')),'an AT-AT is carried: '+names(withAts));
});
test('a copy of the craft that the player keeps as a design of their own stays theirs',()=>{
 R.landersGone();const own={...plain(OLD),ref:'save:1',name:'わたしの艇'},d=R.storedDesignsIn(plain({factions:{empire:{ctgs:[{tgs:[{ships:[{key:'imperial2',air:[{craft:'dsnmine',n:2,design:own}],ground:[]}]}]}]}}}));
 const [q]=d.factions.empire.ctgs[0].tgs[0].ships[0].air;assert.equal(q.n,2);assert.equal(q.design.name,'わたしの艇');assert.equal(R.landersGone(),0);assert.ok(R.registerDesignCraft(q.design));
});
test('a ship design whose planned load names it is read with the lander of the ship’s navy',()=>{
 const file=(faction,rows)=>{const o=plain(C.serialize(C.newShip({L:160,W:100,H:80,assembly:true},'Load test')));o.faction=faction;o.plannedAir=rows;return C.deserialize(vm.runInContext('('+JSON.stringify(o)+')',cx)).plannedAir;};
 const row={id:'a',name:'第1輸送中隊',dims:[46.85,28.05,32.6],count:2,design:OLD},[r]=file('republic',[row]);assert.deepEqual([r.design.ref,r.count,r.name],['laat_c_carrier',2,'第1輸送中隊']);assert.deepEqual(plain(r.dims),plain(r.design.dims));
 const [mine]=file('republic',[{...row,design:{...OLD,ref:'save:1',name:'わたしの艇'}}]);assert.deepEqual([mine.design.ref,mine.design.name,mine.count],['save:1','わたしの艇',2]);
});
test('a saved ship that had seats for its men has some after the change, in no more room than before',()=>{
 // Exactly what お任せ gave a Venator with its own ground force: the AT-TEs under LAAT/cs, the men on the deck of the old craft.
 const d=D.designs.venator,air=[{craft:R.exampleCraftKeys.laat_c_carrier,n:12},{craft:LAST,n:1}],ground=[{battalions:[{companies:[{troops:2304,vehicles:{atte:20}}]}]}];
 const sh=R.storedDesignsIn(plain({factions:{republic:{ctgs:[{tgs:[{ships:[{key:'venator',air,ground}]}]}]}}})).factions.republic.ctgs[0].tgs[0].ships[0],made=sh.air.filter(q=>ref(q.craft)!=='laat_c_carrier');
 assert.ok(made.reduce((n,q)=>n+q.n*C.craftLift(q.craft).troops,0)>=96,JSON.stringify(names(sh.air)));assert.ok(sh.air.slice(1).reduce((n,q)=>n+q.n*R.CRAFT[q.craft].size,0)<=31.2+1e-6);
});
test('squadrons keep their names, wings and the unit they came with; a unit of 編成 and the ship that follows it stay linked',()=>{
 const rows=[{craft:LAST,n:4,name:'Alpha',wingNo:1,wingName:'Red',u:1},{craft:LAST,n:4,name:'Beta',wingNo:3,wingName:'Blue',u:2}],air=l=>R.storedDesignsIn(plain({factions:{republic:{ctgs:[{tgs:[{ships:[{key:'venator',air:l,ground:[]}]}]}]}}})).factions.republic.ctgs[0].tgs[0].ships[0];
 assert.deepEqual(plain(air(rows).air.map(q=>[q.n,q.name,q.wingNo,q.wingName,q.u])),[[4,'Alpha',1,'Red',1],[4,'Beta',3,'Blue',2]]);
 const unit={id:'c1',kind:'air',name:'輸送隊',faction:'republic',body:[{craft:LAST,n:4,name:'Alpha'}]},sh={key:'venator',ground:[],air:[{...unit.body[0],wingNo:1,groupNo:1,u:1}]};sh.cadres=[{slot:1,kind:'air',id:'c1',name:unit.name,from:R.cadreSig('air',unit.body),sig:R.cadreSig('air',sh.air)}];
 const d=R.storedDesignsIn(plain({units:[unit],factions:{republic:{ctgs:[{tgs:[{ships:[sh]}]}]}}})),now=d.factions.republic.ctgs[0].tgs[0].ships[0];assert.equal(now.cadres[0].sig,R.cadreSig('air',now.air),'still as the unit made it');
 const n=R.syncCadres(d.factions.republic,id=>id==='c1'?d.units[0]:null,{uid:()=>'x',name:()=>'x'});assert.equal(n.freed,0);assert.equal(now.cadres.length,1);
});
test('a file that says nonsense is read all the same, and quickly',()=>{
 const one=sh=>R.storedDesignsIn(plain({factions:{empire:{ctgs:[{tgs:[{ships:[{key:'imperial2',ground:[],...sh}]}]}]}}})).factions.empire.ctgs[0].tgs[0].ships[0].air,t0=performance.now();
 const big=one({air:[{craft:LAST,n:1e9}],ground:[{battalions:[{companies:[{troops:1e11,vehicles:{atat:1e9}}]}]}]});assert.ok(big.length<60&&big.every(q=>q.n<=36),big.length+' rows');
 for(const ground of [[null],[{battalions:null}],[{battalions:[{companies:[null]}]}]])assert.ok(one({air:[{craft:LAST,n:2}],ground}).every(q=>R.CRAFT[q.craft]));assert.ok(performance.now()-t0<2000);
 // A faction of somebody's own that this device does not know lands as its base does.
 const d=R.storedDesignsIn(plain({factions:[{id:'u_theirs',base:'cis'}],sides:[{faction:'u_theirs',ob:{ctgs:[{tgs:[{ships:[{key:'save:9',air:[{craft:LAST,n:2}],ground:[]}]}]}]}}]}));assert.deepEqual(names(d.sides[0].ob.ctgs[0].tgs[0].ships[0].air),['sheathipede_shuttle']);
});
