// 2026-12-25 (user「チャンネル枠数の敵を検出してロックする。砲門数に制限は無くす」; 2026-12-06「ロック可能なのはチャンネル枠数」): a ship holds a gun lock on as many enemies as it has tracking slots (Core shipTrackSlots), any
// number of its guns on one lock: the enemy it fires at first, then those it holds already, then the others in the reach of its guns. A ship without a slot locks the one it fires at. The flown ship's automatic guns:
// tests/main-gun-choice-2026-12-25.cjs.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const plain=v=>JSON.parse(JSON.stringify(v)),HOLD=C.GUN_LOCK.acquireS;
const base=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/imperial/prepared.json.gz')))).profile;
// An Imperial with n tracking slots: its own domes are taken off, n fixtures of the volume of one slot put on.
const profile=n=>{const p={...base,modules:base.modules.map(m=>m.trackVol>0?{...m,trackVol:0}:m)};for(let i=0;i<n;i++)p.modules.push({k:'sensor',name:'dome (test fixture)',size:5200,w:1e-6,hits:1,trackVol:5000,share:1,at:.5,domain:'main'});return p;};
const ship=(id,team,n,pos,o={})=>{const u=C.fleetUnit(id,'imperial',profile(n),team);u.pos=pos;u.velocity=[0,0,0];u.order={...u.order,type:'hold',...o};return u;};
const all=u=>[u.gunLock?.target,...(u.gunLocks||[]).map(L=>L.target)].filter(Boolean);
test('the locks: as many as the slots, the one fired at first, those held kept, any gun on any of them',()=>{
 const u=ship('a',0,3,[0,0,0]),E=['b','c','d','e'].map((id,i)=>ship(id,1,0,[0,0,8000+i*500]));assert.equal(C.shipTrackSlots(u),3);assert.equal(C.shipTrackSlots(E[0]),0);
 assert.equal(C.gunLockStep(u,E[0],0,true,E),false);assert.deepEqual(all(u),['b','c','d'],'three slots, three locks');for(const x of E.slice(0,3))assert.deepEqual(plain(x.gunWarn),{from:'a',at:0},'each is warned');assert.equal(E[3].gunWarn,undefined);
 const back=[...E].reverse();assert.equal(C.gunLockStep(u,E[0],HOLD,true,back),true);assert.deepEqual(all(u).sort(),['b','c','d'],'the order of the others does not make them change places');for(const x of E)assert.equal(C.gunLockHeld(u,x),x!==E[3]);
 // Another target among the locked ones: no new wait, and the first keeps its lock.
 assert.equal(C.gunLockStep(u,E[1],HOLD+.5,true,E),true);assert.equal(u.gunLock.target,'c');assert.equal(u.gunLock.since,0);assert.equal(C.gunLockHeld(u,E[0]),true);
 // One that is not locked takes a place, and its lock begins.
 assert.equal(C.gunLockStep(u,E[3],HOLD+1,true,E),false);assert.equal(u.gunLock.target,'e');assert.equal(all(u).length,3);assert.equal(C.gunLockHeld(u,E[3]),false);
 // One that is out of reach, dead or not found any more is let go of; found again it is locked anew.
 C.gunLockStep(u,E[3],HOLD+1.5,true,[E[3]]);assert.deepEqual(all(u),['e']);C.gunLockStep(u,E[3],HOLD+2,true,E);assert.equal(C.gunLockHeld(u,E[0]),false);assert.equal(all(u).length,3);
 // A dome lost takes its slot along.
 const at=u.p.modules.findIndex(m=>m.trackVol>0);u.mods[at]=0;assert.equal(C.shipTrackSlots(u),2);C.gunLockStep(u,E[3],HOLD+2.5,true,E);assert.equal(all(u).length,2);assert.equal(u.gunLock.target,'e');
 // Nothing to fire at: it keeps what it has found; no enemy at all, or a player at the wheel: none.
 C.gunLockStep(u,null,HOLD+3,true,E);assert.equal(u.gunLock,undefined);assert.equal(all(u).length,2);C.gunLockStep(u,null,HOLD+3.5,true,[]);assert.deepEqual(all(u),[]);C.gunLockStep(u,E[0],HOLD+4,true,E);u.manual=true;C.gunLockStep(u,E[0],HOLD+4.5,true,E);assert.deepEqual(all(u),[]);
});
test('a ship with no slot locks the one it fires at; small craft take no place unless fired at; sensors that may not lock a target leave the others',()=>{
 const u=ship('a',0,0,[0,0,0]),E=['b','c'].map((id,i)=>ship(id,1,0,[0,0,8000+i*500]));C.gunLockStep(u,E[0],0,true,E);assert.deepEqual(all(u),['b']);assert.equal(C.gunLockStep(u,E[0],HOLD,true,E),true);C.gunLockStep(u,null,HOLD+1,true,E);assert.deepEqual(all(u),[]);
 const v=ship('v',0,2,[0,0,0]),craft={...ship('k',1,0,[0,0,3000])};craft.p={...craft.p,cls:{...craft.p.cls,craft:true}};assert.equal(C.craftUnit(craft),true);C.gunLockStep(v,E[0],0,true,[craft,...E]);assert.deepEqual(all(v),['b','c']);C.gunLockStep(v,craft,1,true,[craft,...E]);assert.deepEqual(all(v),['k','b']);
 assert.equal(C.gunLockStep(v,E[0],5,false,[E[1]]),false);assert.equal(v.gunLock,undefined);assert.deepEqual(all(v),['c']);
});
test('a lock without fire does not take the place of the warning of a ship that fires',()=>{
 const a=ship('a',0,2,[0,0,0]),z=ship('z',0,2,[0,0,0]),b=ship('b',1,0,[0,0,8000]),c=ship('c',1,0,[0,0,9000]);
 for(const order of [[a,z],[z,a]]){delete b.gunWarn;delete c.gunWarn;for(let t=0;t<3;t+=.5)for(const u of order)C.gunLockStep(u,u===a?b:c,t,true,[b,c]);assert.equal(b.gunWarn.from,'a');assert.equal(c.gunWarn.from,'z');}
 // The one that fired is gone: within a lock's time the other's is what it is told of.
 for(let t=3;t<3+HOLD+.5;t+=.5)C.gunLockStep(z,c,t,true,[b,c]);assert.equal(b.gunWarn.from,'z');
});
test('in a fleet battle: the enemies in the reach of its guns are locked, and a change of target among them needs no new wait',()=>{
 const E=[[8000,0,0],[8500,0,2500],[8500,0,-2500],[30000,0,0]].map((pos,i)=>ship('e'+i,1,0,pos,{fire:false})),u=ship('a',0,7,[0,0,0],{type:'attack',target:'e0'}),w=C.fleetBattle([u,...E],true);w.seed=3;C.fleetPrepareCollision?.(w.units);const A=w.units[0];
 for(let i=0;i<6;i++)C.fleetTick(w,.5);assert.equal(A.gunLock.target,'e0');assert.deepEqual(all(A).sort(),['e0','e1','e2'],'30 km is out of the reach of its guns');for(const e of w.units.slice(1,4))assert.equal(e.gunWarn.from,'a');
 A.order={...A.order,target:'e1'};C.fleetTick(w,.5);assert.equal(A.gunLock.target,'e1');assert.equal(C.gunLockHeld(A,w.units[2]),true,'at once');
 A.order={...A.order,fire:false};C.fleetTick(w,.5);assert.deepEqual(all(A),[],'a ship that holds its fire locks nothing');
});
// A ship with n slots and `foes` ships that hold their fire, on the map; place() keeps them where they stand (left alone the groups open to 30 km).
function mapBattle(n,foes){
 const w=R.createWorld({region:'kuat',seed:13,designs:[{key:'own',name:'Own',p:profile(n),info:{capital:false,sensor:1}},{key:'enemy',name:'Enemy',p:profile(0),info:{capital:false,sensor:1}}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'own',air:[],ground:[],troops:0}],Array.from({length:foes},()=>({design:'enemy',air:[],ground:[],troops:0}))]});
 const u=[...w.units.values()].find(x=>x.side===0),F=[...w.units.values()].filter(x=>x.side===1);for(const f of F){Object.assign(f,{sys:u.sys,warp:null,jump:null});const g=w.groups.get(f.group);if(g){g.sys=u.sys;g.inbound=null;}R.orderUnit(w,f.id,{fire:false});}
 const place=()=>F.forEach((f,i)=>{f.pos=[u.pos[0]+6500+i*300,u.pos[1],u.pos[2]+i*900];f.velocity=[0,0,0];});
 return {w,u,F,place};
}
test('on the strategic map: every locked enemy marks the ship that locks it, and stays identified first',()=>{
 const {w,u,F,place}=mapBattle(3,4);
 let most=0;for(let i=0;i<100;i++){place();R.tick(w,.25);most=Math.max(most,all(u).length);}assert.equal(most,3,'three slots');const on=all(u);assert.equal(on.length,3);assert.equal(on[0],u.firingAt);
 const c=R.contactOf(w,1,u.id);assert.ok(Number.isFinite(c?.lockMark)&&w.time-c.lockMark<=1);for(const id of on)assert.equal(w.units.get(id).gunWarn.from,u.id);
});
test('a lock that was not kept up for as long as a lock takes begins anew (a battle over, the same ships met again elsewhere)',()=>{
 const u=ship('a',0,2,[0,0,0]),E=['b','c'].map((id,i)=>ship(id,1,0,[0,0,8000+i*500]));for(let t=0;t<=3;t+=.5)C.gunLockStep(u,E[0],t,true,E);assert.equal(C.gunLockHeld(u,E[0]),true);assert.equal(C.gunLockHeld(u,E[1]),true);
 assert.equal(C.gunLockStep(u,E[0],300,true,E),false);assert.equal(u.gunLock.since,300);assert.equal(u.gunLocks[0].since,300);assert.equal(C.gunLockStep(u,E[1],300+HOLD,true,E),true);
 // A clock set back (the battle begun again): not held from the future.
 assert.equal(C.gunLockStep(u,E[1],0,true,E),false);assert.equal(u.gunLock.since,0);
});
test('fleet battle and strategic map lock the same: enemies in the reach of the guns, also where none can fire at them now',()=>{
 const off={laser:'off',ion:'off',bow:'off'},E=[[8000,0,0],[8500,0,2500],[8500,0,-2500]].map((pos,i)=>ship('e'+i,1,0,pos,{fire:false})),u=ship('a',0,3,[0,0,0],off),w=C.fleetBattle([u,...E],true);C.fleetPrepareCollision?.(w.units);
 const rows=C.fleetTargetCandidates(w.units[0],w.units.slice(1),C.fleetReach(u.p),null,false);assert.deepEqual([...rows].map(q=>q.armed),[false,false,false],'every switch is off');assert.equal(C.fleetTargetCandidates(w.units[0],w.units.slice(1),C.fleetReach(u.p),null).length,0);
 for(let i=0;i<4;i++)C.fleetTick(w,.5);assert.equal(all(w.units[0]).length,3);
 const m=mapBattle(3,3);R.orderUnit(m.w,m.u.id,off);for(let i=0;i<100;i++){m.place();R.tick(m.w,.25);}assert.equal(all(m.u).length,3);assert.equal(m.u.gunLock,undefined,'nothing to fire at');
});
