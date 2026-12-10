const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),context,{filename:f});
const C=vm.runInContext('Core',context),plain=x=>JSON.parse(JSON.stringify(x));
function fixture(thermal='high'){
 const s=C.newShip({L:8,W:4,H:2,assembly:true});
 const w=C.placePart(s,'struct',[4,1,3],[2,3,.06],{form:'box',wing:{thermal,foil:true,axis:'x',open:15,stow:0,T:1}},false);
 C.placePart(s,'gen',[4,1,0],.5,{allowOverlap:true},false);C.placePart(s,'struct',[5.2,1,0],[.4,.4,.4],{form:'box'},false);C.placePart(s,'fuel',[5.2,1,0],.15,{allowOverlap:true},false)/* 2026-12-05 was the retired feed equipment 'pump': a reactor now runs only on a hypermatter tank (decision 1, P-1) */;
 return {s,w};
}

test('small metric machinery, thin rooms and cutters survive the complete loader',()=>{
 const s=C.newShip({L:100,W:50,H:20});
 assert.ok(C.partLimits(s,'sensor').min<1);
 const p=C.placePart(s,'sensor',[20,10,0],.375,{allowOverlap:true},false);
 const r=C.placePart(s,'battery',[30,10,0],.1,{room:[.2,.3,.025],allowOverlap:true},false);
 const d=C.placePart(s,'hdis',[40,10,0],.05,{allowOverlap:true},false);
 s.solidCuts=[C.normalizeSolidCut({id:s.nextId++,c:[50,10,0],s:[.125,.375,.025]})];
 const restored=C.deserialize(C.serialize(s));
 assert.equal(restored.parts.find(q=>q.id===p.id).d,.375);
 assert.deepEqual(plain(restored.parts.find(q=>q.id===r.id).room),[.2,.3,.025]);
 assert.equal(restored.parts.find(q=>q.id===d.id).d,.05);
 assert.deepEqual(plain(restored.solidCuts[0].s),[.125,.375,.025]);
});

test('the shaped wing itself supplies one surface-sized heat sink without an internal external device',()=>{
 const {s,w}=fixture(),S=C.computeStats(s),d=S.heat.net.dis.filter(d=>d.part===w.id);
 assert.equal(Object.hasOwn(C.PARTS,'hdisx'),false);
 assert.equal(Object.hasOwn(C.DISSIPATORS,'hdisx'),false);
 assert.equal(d.length,1);assert.equal(d[0].k,'wing');assert.equal(d[0].grade,'all','2026-11-12: every converter takes every heat grade');
 assert.equal(d[0].cap,C.wingCap(w,S));assert.ok(d[0].cap>0);
 assert.equal(d[0].cs,C.WING.stowK.wing);
 assert.ok(S.wings[0].capOpen>S.wings[0].capStow);
 assert.equal(S.warnings.some(w=>w.code==='wing-empty'),false);
 const changed=JSON.parse(C.publicJSON(w));changed.s[1]*=2;
 assert.ok(C.wingCap(changed)>C.wingCap(w));
});

// 2026-11-12 user decision: the 'low' wing is a weaker discharge surface, not a low-grade-only path.
test('a low-output wing accepts reactor waste heat at disK.radiator/disK.hdis of a standard wing',()=>{
 const {s,w}=fixture('low'),S=C.computeStats(s),N=C.heatNetwork(s,S),di=N.dis.findIndex(d=>d.part===w.id);
 assert.equal(N.dis[di].grade,'all');assert.ok(N.dis[di].cap>0);
 assert.ok(N.links.some(l=>l.kind==='heat'&&l.d===di&&N.src[l.s].k==='reactor'),'reactor heat reaches the low-output wing');
 const high={...JSON.parse(C.publicJSON(w)),wing:{...w.wing,thermal:'high'}};
 assert.ok(Math.abs(C.wingCap(w,S)/C.wingCap(high,S)-C.WING.dischargeK.radiator)<1e-12);
});

test('a sub-cubic-metre wing is a damageable dissipator in a fleet heat profile',()=>{
 const {s,w}=fixture(),S=C.computeStats(s),p=C.fleetProfile(S,s.name,s),mi=p.modules.findIndex(m=>m.part===w.id);
 assert.ok(C.partVolume(w)<1);assert.ok(mi>=0);assert.equal(p.modules[mi].k,'dissipator');
 const d=p.heat.dis.find(d=>d.m===mi);assert.ok(d);assert.equal(d.cap,C.wingCap(w,S));
 /* 2026-12-10 #103 (fixture changed): the unit flies straight (turnUse 0). Every design now draws the built-in attitude control of its mass while turning (5e14 W a tonne:
    2.7e16 W for this 57 t craft, beside its 2.3e14 W hotel load and its wing's 1.5e16 W), and a unit no movement step has touched counts as turning, so the wing
    was overrun in both runs and showed no capacity to lose. What is tested (destroying the wing removes its capacity) is unchanged */
 const u=C.fleetUnit('wing-test','test',p,0),mods=u.mods.slice();u.turnUse=0;C.heatInit(u);C.allocateShipPower(u,C.fleetSystems(u),{throttle:0,weapons:0,shields:0},10,'balanced');C.heatTick({time:10},u,10);const intact=u.ht.cap;
 u.mods=mods;u.mods[mi]=0;C.heatInit(u);C.allocateShipPower(u,C.fleetSystems(u),{throttle:0,weapons:0,shields:0},10,'balanced');C.heatTick({time:20},u,10);
 assert.ok(u.ht.cap<intact,'destroying the wing removes its heat-rejection capacity');
});

test('a standalone retired external device retains its measured room geometry and linked identity',()=>{
 const s=C.newShip({L:8,W:4,H:2}),o=C.serialize(s);
 o.parts=[{id:1,k:'hdisx',c:[4,1,-3],d:1,room:[2,3,.064],corner:.15,aftWidth:.8,foreWidth:.6,yaw:12,roll:3,label:'saved panel'}];o.nextId=2;
 o.links=[{kind:'heat',from:'p9',to:'p1'}];const before=JSON.stringify(o),loaded=C.deserialize(o),p=loaded.parts[0];
 assert.equal(JSON.stringify(o),before,'loading does not mutate the saved source');
 /* 2026-12-06 (user「『廃止部品』という名前の置き換え用部品を作って」「外付け放射箱は変わっていいからそのままで」): the box was turned into a thermal wing (k 'wing', form 'chamfer', wing.thermal 'high', s [2,3,.064], corner, yaw, roll kept). It now loads as the stand-in 「廃止部品」 with its id, place, room and name; it radiates nothing. */
 assert.equal(p.id,1);assert.equal(p.k,'obsolete');assert.deepEqual(plain(p.room),[2,3,.064]);assert.deepEqual(plain(p.c),[4,1,-3]);assert.equal(p.label,'saved panel');
 assert.deepEqual(plain(loaded.links),o.links);
 const again=C.deserialize(C.serialize(loaded));assert.equal(again.parts[0].k,'obsolete');assert.deepEqual(plain(again.parts[0].room),plain(p.room));
});

test('legacy nested external devices merge into their host wing and retarget manual heat links',()=>{
 const {s,w}=fixture(),o=C.serialize(s),source=o.parts.find(p=>p.k==='gen');
 o.parts.push({id:10,k:'hdisx',c:plain(w.c),d:.04,label:'old embedded box'});o.nextId=11;
 o.links=[{kind:'heat',from:'p'+source.id,to:'p10'}];
 /* 2026-12-06 (user「『廃止部品』という名前の置き換え用部品を作って」「外付け放射箱は変わっていいからそのままで」): the nested box was merged into its host wing (the part gone, its heat link retargeted to the wing). It now stays as a stand-in with its id; the link still names it; the host wing is untouched. */
 const loaded=C.deserialize(o);assert.equal(loaded.parts.some(p=>p.k==='hdisx'),false);assert.equal(loaded.parts.find(p=>p.id===10).k,'obsolete');
 const host=loaded.parts.find(p=>p.id===w.id);assert.deepEqual(plain(host.s),plain(w.s));assert.equal(host.wing.foil,true);
 assert.equal(loaded.links[0].to,'p10');
 assert.equal(C.computeStats(loaded).heat.net.dis.filter(d=>d.part===w.id).length,1);
});
