// 2026-12-05 G-6 (user「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」; audit G-6): in the fleet battle (and on the strategic map, which
// uses the same targeting) a gun's reach, what is left of its bolt and its spread go by how far the bolt flies to the target's hull
// (Core.fleetFireDistance: to where the line to the target's centre meets its hull), not by the distance to the centre. Before, a craft
// 300 m off an Imperial I's bow was 1,100 m from its centre: beyond a TIE/ln's 860 m, it could not fire.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,F}=vm.runInContext('({C:Core,F:YardFleetData})',cx),copy=v=>JSON.parse(JSON.stringify(v));
const ship=(k,pos=[0,0,0])=>{const t=C.fleetUnit('t',k,copy(F.designs[k].p),1);t.pos=pos;t.yaw=0;t.velocity=[0,0,0];return t;};

test('the distance to the hull: off the bow, over the deck, from inside',()=>{
 const t=ship('imperial'),at=pos=>C.fleetFireDistance({pos},t);
 const bow=3000-at([-3000,0,0]);assert.ok(bow>700&&bow<900,`the bow ${bow} m from the centre`);
 // 2026-12-27 expectation changed (#231, first review): along the line the guns are laid on (「狙い定めるシルエットから1番大きい位置を狙う」), which stands a little off the ship's axis: 302.7 m, not 300, to the end of the
 // ellipsoid (this profile, of the fleet's table, has no faces; with faces: tests/hits-on-the-faces-2026-12-26.cjs).
 {const f=at([-(t.p.len/2+300),0,0]);assert.ok(f>=300&&f<305,`300 m off the end: ${f} m`);}
 const up=at([0,700,0]);assert.ok(up>300&&up<600,`over the deck ${up}`);assert.equal(at([0,0,0]),0,'at the centre');
 const small=ship('cr90');assert.ok(Math.abs(C.fleetFireDistance({pos:[-3000,0,0]},small)-(3000-small.p.len/2))<small.p.len*.2,'a small ship: about the centre less its half length');});

test('a TIE/ln 300 m off an Imperial I\'s bow fires on it, by what is left of its bolts over 300 m',()=>{
 const s=C.buildDesign('craft_tie_ln'),p=C.fleetProfile(C.computeStats(s),s.name,s),u=C.fleetUnit('c','craft_tie_ln',p,0),t=ship('imperial',[0,0,0]);
 const bow=t.p.len/2/* 2026-12-27 (#231): the end of the hull itself; it was taken from the distance at 3,000 m, which goes by a slightly different line */;u.pos=[-(bow+300),0,0];u.yaw=0;u.velocity=[0,0,0];
 const reach=C.fleetReach(p);assert.ok(reach<900&&bow+300>reach,`its reach ${reach} m; the centre ${bow+300} m away`);
 const rows=C.fleetTargetCandidates(u,[t],reach,null);assert.equal(rows.length,1,'a candidate');const q=rows[0];
 // 2026-12-27 expectation changed as above (#231, second review): along the guns' own line a few metres more than 300; the share is that of the distance fired over.
 assert.ok(q.fire>=300&&q.fire<305,`fires over ${q.fire} m`);assert.ok(Math.abs(q.distance-(bow+300))<1e-6,'the centre\'s distance is kept for the rest (missiles, order)');
 assert.ok(q.F.gun>0);const share=C.gunRulesShare(p.gunBandRules.close,q.fire),raw=C.fleetFire(u,t,1).gun/C.gunRulesShare(p.gunBandRules.close,1);assert.ok(Math.abs(q.F.gun-raw*share)<=raw*share*1e-9,'the share left there');});

test('the trial draws its bolts\' bands at the same distance',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');assert.ok(/function spaceBoltBands\(a,t\)\{const B=a\.p\.gunBands,d=C\.fleetFireDistance\?C\.fleetFireDistance\(a,t\)/.test(app));
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');assert.ok(/d=C\.fleetFireDistance\(\{pos\},t\)/.test(core),'the map\'s strafe');});
