// User decision 2026-11-16「シールドは艦の周囲に展開される形で、小型機はその中に入り込んで攻撃できる」(asked: craft ion guns too —
// "Ion also skips"; a drawn envelope — "Add a drawn envelope"). The shield stands around the ship as a shell
// (half-dimensions × SHIELD_SHELL.k + m). A craft inside it strikes the ship itself with every weapon, ion guns included;
// from outside, its fire meets the shield. User decision 2026-11-16「被弾した時にシールド全体を光らせる必要はなく、シールドの位置で
// ターボレーザー、イオンが炸裂するだけでいい」: the shell is not drawn; a ship's bolt bursts where it meets the shell.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),core=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),cx=vm.createContext({console}),run=code=>vm.runInContext(code,cx);
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
run(`const C=Core,I=[1,0,0,0,1,0,0,0,1],trial={battle:{E:I,extra:new Map(),me:{id:'me',pos:[0,0,0]},result:null},P:[0,0,0],craft:false},SPACE_RULES={damage:1};
 const tv={add:(a,b,k=1)=>a.map((v,i)=>v+k*b[i]),sub:(a,b)=>a.map((v,i)=>v-b[i]),scale:(a,k)=>a.map(v=>v*k),dot:(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),len:a=>Math.hypot(...a),norm:C.norm};
 const trialApply=(M,v)=>[M[0]*v[0]+M[3]*v[1]+M[6]*v[2],M[1]*v[0]+M[4]*v[1]+M[7]*v[2],M[2]*v[0]+M[5]*v[1]+M[8]*v[2]],trialApplyT=(M,v)=>[M[0]*v[0]+M[1]*v[1]+M[2]*v[2],M[3]*v[0]+M[4]*v[1]+M[5]*v[2],M[6]*v[0]+M[7]*v[1]+M[8]*v[2]];
 const spaceWorld=u=>u.pos,spaceRotU=(E,u)=>u.rot||I,sndAt=()=>{};`);
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
run(cut('function spaceDamage(','function spaceImpact('));
const ship={id:'t',pos:[0,0,0],shield:1,p:{len:1000,height:200,width:400}};// shell half-axes 620, 140, 260 m
run('globalThis.ship='+JSON.stringify(ship));
const hit=(craft,P,kind)=>run(`trial.craft=${craft};trial.P=${JSON.stringify(P)};trial.battle.extra=new Map();spaceDamage(ship,1,'${kind}',null,null);trial.battle.extra.get('t')`);
test('the shell: the hull half-dimensions × k + m metres',()=>{
 // 2026-12-04 test code changed (user「古い判定、誤った判定を全て作り直して」): the shell's size is Core's (shieldShellSemi), so the trial and
 // the fleet battle judge the same field; the trial's own SHIELD_SHELL (and its default dimensions) is gone. The values are unchanged.
 const k=run('C.SHIELD_SHELL');assert.equal(k.k,1.2);assert.equal(k.m,20);assert.equal(k.mPerLen,1/30);/* 2026-12-22 #133 (user「小型機扱いは無くす」): was craftM 0; one margin for every design, a thirtieth of the length up to 20 m */
 assert.equal(run('spaceInShell(ship,[600,0,0])'),true);assert.equal(run('spaceInShell(ship,[640,0,0])'),false);assert.equal(run('spaceInShell(ship,[0,150,0])'),false);
});
test('a turned ship: inside and outside follow the ship, not the world axes (physics review 2026-11-16)',()=>{
 run(`globalThis.turned={...ship,rot:[0,0,1,0,1,0,-1,0,0]}`);// local length axis along world z
 assert.equal(run('spaceInShell(turned,[0,0,600])'),true);assert.equal(run('spaceInShell(turned,[600,0,0])'),false);assert.equal(run('spaceInShell(turned,[250,0,0])'),true);
});
test('a craft inside the shell strikes the ship: guns on the hull, ion guns on the ship itself',()=>{
 const g=hit(true,[300,0,0],'bolt');assert.equal(g.direct,1);assert.equal(g.sf,0);assert.equal(g.hull,0);
 const i=hit(true,[300,0,0],'ion');assert.equal(i.ionDirect,1);assert.equal(i.sf,0);assert.equal(i.ion,0);
});
test('from outside the shell a craft fire meets the shield; a ship fire too, and from inside it strikes the ship as a craft\'s',()=>{
 const g=hit(true,[3000,0,0],'bolt');assert.equal(g.direct,0);assert.equal(g.sf,1);
 const i=hit(true,[3000,0,0],'ion');assert.equal(i.ionDirect||0,0);assert.equal(i.ion,1);
 /* 2026-12-04 expectation changed (user「古い判定、誤った判定を全て作り直して」; physics review 2026-12-04, docs/judgment-audit-2026-12-04.md S-8):
    was that a flown ship's fire from inside the target's shell met the field (s.direct 0, s.sf 1). The fleet battle has struck the ship itself
    from inside since v30 (fleetTick, shieldShellInside at the firer) and judges every mount so (combatAddWeapons); the trial now does as it
    does. What stays: a ship's fire from outside meets the field. */
 const s=hit(false,[300,0,0],'bolt');assert.equal(s.direct,1);assert.equal(s.sf,0);
 const so=hit(false,[3000,0,0],'bolt');assert.equal(so.direct,0);assert.equal(so.sf,1);
 const si=hit(false,[300,0,0],'ion');assert.equal(si.ionDirect,1);assert.equal(si.ion,0);
 run('ship.shield=0');const s0=hit(false,[300,0,0],'bolt');run('ship.shield=1');assert.equal(s0.direct,0,'no field up: a ship\'s fire keeps the field\'s form (nothing to keep it), as Core');assert.equal(s0.sf,1);
});
test('a bolt meets the shell where it first enters it; a shot starting inside the shell meets nothing',()=>{
 run(cut('function ellipsoidEntry(','// A bolt bursting on a shield'));
 const q=run('ellipsoidEntry([0,0,0],I,[620,140,260],[2000,0,0],[0,0,0])');assert.ok(Math.abs(q[0]-620)<1e-9&&Math.abs(q[1])<1e-9);
 assert.equal(run('ellipsoidEntry([0,0,0],I,[620,140,260],[300,0,0],[0,0,0])'),null,'from inside');
 assert.equal(run('ellipsoidEntry([0,0,0],I,[620,140,260],[2000,500,0],[0,500,0])'),null,'passes above');
 assert.equal(run('ellipsoidEntry([0,0,0],I,[620,140,260],[2000,0,0],[1000,0,0])'),null,'stops short');
});
test('a ship with no field up: a craft strikes it from anywhere, as before (regression review 2026-11-16)',()=>{
 run('globalThis.bare={...ship,shield:0}');const g=run(`trial.craft=true;trial.P=[3000,0,0];trial.battle.extra=new Map();spaceDamage(bare,1,'bolt',null,null);trial.battle.extra.get('t')`);
 /* expectation changed 2026-12-22 #133 (user「小型機扱いは無くす」): was direct 1, sf 0 for a craft and the field's form for a ship (above, s0). With no field up nothing is kept in either form, so the whole of it
    reaches the hull either way; one form for every design. */
 assert.equal(g.direct,0);assert.equal(g.sf,1);assert.equal(g.hull,1);
});
test('the field stops only a bolt whose line meets the hull: the hit area stays the hull (physics review 2026-11-16)',()=>{
 run(cut('function shellHitPoint(','// A bolt bursting on a shield'));
 // 2026-12-04 test code changed: shellHitPoint takes the shell's half-axes (Core's shieldShellSemi) beside the hull's; the same shell (×1.2+20)
 const hit=run('shellHitPoint([0,0,0],I,[500,100,200],[620,140,260],[2000,0,0],[0,0,0])');assert.ok(Math.abs(hit.shell[0]-620)<1e-9&&Math.abs(hit.hull[0]-500)<1e-9);
 assert.equal(run('shellHitPoint([0,0,0],I,[500,100,200],[620,140,260],[2000,130,0],[0,130,0])'),null,'through the shell above the hull: no hit');
});
test('the shell itself is not drawn: no glow over the whole field',()=>{assert.ok(!/trialShellPoints|spaceShellFlash/.test(app));assert.match(app,/function spaceShieldBurst\(pos,vel,size,ion\)/);});
test('fleet and RTS: a craft attack from inside the field acts on the ship directly, ion guns included',()=>{
 /* 2026-12-04 expectation changed (user「古い判定、誤った判定を全て作り直して」, docs/judgment-audit-2026-12-04.md C-1): the strategic map's strafe
    struck the ship directly wherever the craft was, up to 3 km out. It now goes by where the craft is as it fires (strafeAmount: inside the
    field or no field up, the ship itself; outside, the field), as the 2026-11-16 decision says; tests/map-judgments.cjs checks the amounts. */
 assert.match(core,/C\.combatAdd\(x,t,s\.pos,strafeAmount\(t,s\.pos,gun,ion,energy\)/);
 assert.match(core,/if \(!\(t\.shield > 0\) \|\| C\.shieldShellInside\(t, at\)\) return \{direct: gun, ionDirect: ion, /);
});
// 2026-12-04 (user「シールドは指向性を持って張られるのでは？」「古い判定、誤った判定を全て作り直して」) the main field is a hemisphere
// (docs/shield-redesign-spec-2026-11-29.md): on the shell it stands only where its strength towards the fire's source is above 0.
test('the standoff grows with the length: 0.42 m on a 12.5 m craft, 20 m from 600 m up',()=>{
 const s=run(`C.shieldShellSemi({len:12.5,height:2.4,width:11})`),h=run(`C.hullHalf({len:12.5,height:2.4,width:11})`);
 s.forEach((v,i)=>assert.ok(Math.abs(v-h[i]*1.2-12.5/30)<1e-9,String(s)));/* 2026-12-22 #133 (user「小型機扱いは無くす」): was no standoff at all for the craft class */
 const sh=JSON.parse(JSON.stringify(run(`C.shieldShellSemi({len:1000,height:200,width:400})`)));assert.deepEqual(sh.map(v=>+v.toFixed(6)),[620,140,260]);
});
test('the hemisphere: the field meets fire from the side it faces, not from behind; with no bearing yet it meets it as before',()=>{
 run(`globalThis.faced={...ship,shieldFace:[1,0,0]}`);
 assert.equal(run('C.shieldFieldMeets(faced,[3000,0,0])'),true);assert.equal(run('C.shieldFieldMeets(faced,[-3000,0,0])'),false);
 assert.equal(run('C.shieldFieldMeets(faced,[0,0,3000])'),false,'at the rim the strength is 0');assert.equal(run('C.shieldFieldMeets(ship,[-3000,0,0])'),true,'no face yet');
 assert.equal(run('C.shieldFieldMeets({...faced,shield:0},[3000,0,0])'),false,'no field up');
});
test('the trial keeps its fire by the field strength towards the flown ship, as Core keeps fleet fire',()=>{
 run(`globalThis.faced={...ship,shieldMax:1,shieldFace:[1,0,0]}`);
 const key=(P)=>run(`trial.craft=false;trial.battle.me.pos=${JSON.stringify(P)};trial.battle.extra=new Map();spaceDamage(faced,1,'bolt',null,null);trial.battle.extra.get('t').shieldBins`);
 const front=key([3000,0,0]),back=key([-3000,0,0]);assert.deepEqual(Object.keys(front),['4']);assert.equal(front['4'].sf,1);
 assert.deepEqual(Object.keys(back),['0'],'from behind the field holds nothing (Core lets it through)');assert.equal(back['0'].k,0);
 assert.match(app,/C\.shieldFieldMeets\(u,trial\.battle\?\.me\?\.pos\)/,'the flown ship\'s bolts burst on the shell only where the field faces it');
 assert.match(app,/C\.shieldFieldMeets\(t,b\.dmg\?\.from\|\|b\.from\)/,'bolts at a ship burst on the shell only where its field faces their shooter');
});
// 2026-12-04 (user「古い判定、誤った判定を全て作り直して」, docs/judgment-audit-2026-12-04.md S-12): a bolt fired at the flown ship from inside its
// field strikes the ship itself, as Core books fire from inside; the trial put it through the field.
test('trial: a bolt fired at the flown ship from inside its field strikes the ship itself; from outside it meets the field',()=>{
 run(cut('function spaceBoltDamage(','\n// The range of the gun band'));
 const book=from=>JSON.parse(JSON.stringify(run(`trial.battle.extra=new Map();spaceBoltDamage({...ship,shieldMax:1,shieldFace:[1,0,0]},{gun:2,ion:1,shot:2,src:'x',from:${JSON.stringify(from)}},null);trial.battle.extra.get('t')`)));
 const inside=book([500,0,0]),outside=book([3000,0,0]);
 assert.equal(inside.sf,0);assert.equal(inside.direct,2);assert.equal(inside.ionDirect,1);assert.equal(inside.shieldBins,undefined,'nothing to the field');
 assert.equal(outside.sf,2+run('C.COMBAT.ionShield'));assert.equal(outside.direct,0);assert.deepEqual(Object.keys(outside.shieldBins),['4']);
 assert.match(app,/!\(Array\.isArray\(b\.dmg\?\.from\)&&C\.shieldShellInside\(t,b\.dmg\.from\)\)/,'such a bolt does not burst on the field');
});

// physics review 2026-12-04 (docs/judgment-audit-2026-12-04.md S-8): a laser fired from inside the main field passes it but still meets a local
// field (combatResolve takes hit.beamIn there); the trial's own fire from inside carried no beamIn, so the flown craft's lasers passed the
// ISD's dome fields that every other shooter's met.
test('trial: the flown craft\'s and ship\'s lasers from inside the field are energy fire for the local fields; missiles are not',()=>{
 const book=(craft,P,kind)=>JSON.parse(JSON.stringify(run(`trial.craft=${craft};trial.P=${JSON.stringify(P)};trial.battle.extra=new Map();spaceDamage({...ship,rot:I,semi:[500,100,200]},1,'${kind}',[0,0,0],{rot:I,semi:[500,100,200],pos:[0,0,0]});trial.battle.extra.get('t')`)));
 for(const craft of [true,false]){const b=book(craft,[300,0,0],'bolt');assert.equal(b.hits.length,1);assert.equal(b.hits[0].direct,1);assert.equal(b.hits[0].beamIn,1,(craft?'craft':'ship')+': a laser');}
 const m=book(true,[300,0,0],'missile');assert.equal(m.hits[0].beamIn,undefined,'a missile is a round');
 const o=book(true,[3000,0,0],'bolt');assert.equal(o.hits[0].beamIn,undefined,'from outside it meets the main field as field fire');
});

// 2026-12-04 S-9 (physics re-review: the trial handed its own fire over as a raw amount, split by weight, so a step of stopped lasers and a
// missile still set the missile's shot energy and aim by the mixed average): each field shot now marks its part of the weights itself.
run(cut('function spaceBoltDamage(','function spaceBoltBands('));
test('S-9 trial: what the field keeps of the lasers does not set the shot energy, aim or faces of a missile in the same step',()=>{
 const r=JSON.parse(JSON.stringify(run(`(()=>{trial.craft=false;trial.P=[3000,0,0];trial.battle.me.pos=[3000,0,0];trial.battle.extra=new Map();
  for(let i=0;i<10;i++)spaceDamage(ship,1,'bolt',null,null);spaceDamage(ship,10,'missile',null,null,'bridge');
  const x=trial.battle.extra.get('t'),o=C.combatMerge(C.combatIncoming(),ship,x),oh=C.combatFieldWeights(o,{u:0}),half=C.combatFieldWeights(o,{u:.5});return {x,o,oh,half,shot:C.combatShotTT(oh),all:C.combatShotTT(o),halfShot:C.combatShotTT(half),fw:C.combatFaces(ship,[3000,0,0])};})()`)));
 assert.ok(r.x.fieldW?.u,'the lasers marked their part');assert.ok(Math.abs(r.all-20/11)<1e-9,'all of it: the mixed average '+r.all);
 assert.ok(Math.abs(r.shot-10)<1e-9,'kept lasers: the missile\'s 10 TT ('+r.shot+'; was 1.82)');assert.deepEqual(Object.keys(r.oh.aim),['bridge'],'its aim stands alone');assert.ok(Math.abs(r.oh.aim.bridge-10)<1e-9);
 const sum=a=>a.reduce((s,v)=>s+v,0);assert.ok(Math.abs(sum(r.oh.face)-10*sum(r.fw))<1e-9,'the faces of the missile only: '+sum(r.oh.face));
 assert.ok(Math.abs(r.half.aim.auto-5.5)<1e-9&&Math.abs(r.halfShot-15/6)<1e-9,'half the lasers through: half their part ('+JSON.stringify(r.half.aim)+')');
 const b=JSON.parse(JSON.stringify(run(`(()=>{trial.battle.extra=new Map();spaceBoltDamage(ship,{gun:10,shot:1,from:[3000,0,0],src:'e'});spaceBoltDamage(ship,{direct:10,shot:10,from:[3000,0,0],src:'e'});
  const x=trial.battle.extra.get('t'),o=C.combatMerge(C.combatIncoming(),ship,x);return {shot:C.combatShotTT(C.combatFieldWeights(o,{u:0})),all:C.combatShotTT(o)};})()`)));
 assert.ok(Math.abs(b.all-20/11)<1e-9,'the enemy\'s bolts and a round, all: '+b.all);assert.ok(Math.abs(b.shot-10)<1e-9,'the bolts kept: the round\'s 10 TT ('+b.shot+')');
});
