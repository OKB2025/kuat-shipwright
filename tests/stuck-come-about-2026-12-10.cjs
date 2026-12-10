// 2026-12-10 #97 g (user「自沈か分離どちらかを選ぶ」): a ship inside the jump-exclusion zone whose engines can no longer turn it never comes
// about to its jump vector, and its group stood 'aligning' for ever. Core reports it 'cannot-come-about'; the player detaches it (a group of
// its own, the rest jump) or scuttles it; the AI detaches it (★ own choice). docs/traffic-control-2026-12-09.md.
// Run: node --test tests/stuck-come-about-2026-12-10.cjs
'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const D=require('./helpers/user-dreadnought.cjs');let made=null;const design=()=>made||(made=D.design(C));
function world(ai=false){
 const p=design().profile,own=()=>({design:'own',air:[],ground:[],troops:0}),info={capital:false,sensor:1,hyper:1};
 const w=R.createWorld({region:'kuat',seed:13,sensors:false,designs:[{key:'own',name:'Own',p,info},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info}],sides:[{faction:'rebel',ai},{faction:'empire',ai:false}],fleets:[[own(),own()],[{...own(),design:'enemy'}]]});
 const g=[...w.groups.values()].find(x=>x.side===0),us=g.units.map(id=>w.units.get(id)),S=w.sector.systems,dest=S[g.sys].links.map(ei=>w.sector.edges[ei]).map(e=>e.a===g.sys?e.b:e.a)[0];
 for(const u of us)u.hyperE=C.hyperUnitNeedJ(u);
 const lame=us[0];lame.mods=p.modules.map(m=>m.k==='engine'?0:1);lame.yaw+=1.5;
 return {w,g,us,lame,dest,p};
}
const order=(x)=>{const r=R.orderJump(x.w,x.g.id,x.dest);assert.ok(r.ok,r.why);x.g.spool.t=x.g.spool.need;};
const tick=(x,n,stop=()=>false)=>{for(let i=0;i<n&&!stop();i++)R.tick(x.w,.25);};

test('a ship with no engine thrust is "cannot come about", the others are not; its group does not go',()=>{
 const x=world();order(x);tick(x,400);assert.equal(C.cannotComeAbout(x.lame),true);assert.equal(C.cannotComeAbout(x.us[1]),false,'(its figures are those of the last tick)');
 const rd=x.g.spool?.readiness;assert.ok(rd,'still preparing');assert.equal(rd.reason,'cannot-come-about');
 assert.deepEqual([...rd.units.filter(u=>u.reason==='cannot-come-about').map(u=>u.id)],[x.lame.id]);assert.notEqual(x.g.sys,null,'it has not gone');
 assert.equal(R.comeAboutStuck(x.w,x.lame),true);assert.equal(R.comeAboutStuck(x.w,x.us[1]),false);
});

test('detached, the ship is a group of its own and the rest jump',()=>{
 const x=world();order(x);tick(x,40);
 assert.equal(R.orderDetach(x.w,x.us[1].id).ok,false,'a ship that can come about is not detached');
 const r=R.orderDetach(x.w,x.lame.id);assert.ok(r.ok,r.why);const h=x.w.groups.get(r.group);
 assert.deepEqual([...h.units],[x.lame.id]);assert.match(h.name,/（分離）$/);assert.equal(x.lame.group,h.id);assert.ok(!x.g.units.includes(x.lame.id));assert.equal(h.flag,x.lame.id);
 tick(x,2000,()=>x.g.sys==null);assert.equal(x.g.sys,null,'the rest went');assert.notEqual(x.lame.sys,null,'the detached ship stays');assert.ok(R.alive(x.lame));
});

test('or scuttled: the ship is lost and the rest jump; a ship that can come about is not scuttled',()=>{
 const x=world();order(x);tick(x,40);
 assert.equal(R.orderScuttle(x.w,x.us[1].id).ok,false);
 const r=R.orderScuttle(x.w,x.lame.id);assert.ok(r.ok,r.why);assert.equal(x.lame.dead,true);
 tick(x,2000,()=>x.g.sys==null);assert.equal(x.g.sys,null,'the rest went');
});

test('a lone ship is not detached (scuttle it or cancel the jump)',()=>{
 const x=world();x.g.units=[x.lame.id];x.w.units.delete(x.us[1].id);x.g.flag=x.lame.id;order(x);tick(x,40);
 const r=R.orderDetach(x.w,x.lame.id);assert.equal(r.ok,false);assert.match(r.why,/この艦しかいません/);
});

test('the AI detaches it (★) and the rest go',()=>{
 const x=world(true);order(x);tick(x,4000,()=>x.g.sys==null);
 assert.notEqual(x.lame.group,x.g.id,'detached');assert.notEqual(x.lame.sys,null);assert.ok(!x.g.units.includes(x.lame.id));
});

test('judged on what is lost, not on the last solve: a healthy ship at zero throttle, held by its heat, or short of engine power is not one; a ship with its engines gone is, from the start',()=>{
 /* physics and regression reviews 2026-12-10: the first form read propulsionMotion (the last solve's acceleration, the heat governor, the
    engine power), and a healthy ship standing at rest, or held by its heat, read as unable to come about; the AI would have detached it */
 const x=world(),h=x.us[1];delete h.propulsion;delete x.lame.propulsion;assert.equal(C.cannotComeAbout(h),false,'not yet solved');assert.equal(C.cannotComeAbout(x.lame),true,'its engines gone: from the start');
 tick(x,8);h.propulsion={...h.propulsion,actualAccelMps2:0,throttleAsked:0};assert.equal(C.cannotComeAbout(h),false,'at zero throttle');
 const hs=C.heatOf(h);if(hs)hs.qJ=hs.capacityJ*.99;assert.equal(C.cannotComeAbout(h),false,'its store near full');
 const eng=x.p.modules.map((m,i)=>m.k==='engine'?i:-1).filter(i=>i>=0);h.mods=x.p.modules.map(()=>1);h.mods[eng[0]]=0;assert.equal(C.cannotComeAbout(h),false,'one engine of several gone');
});

test('detached after a cut burst: the ship is out of the jump (no jump of its own, out of the sequence) and the rest go',()=>{
 const x=world();order(x);tick(x,40);const g=x.g;g.spool.seq=[x.lame.id,x.us[1].id];g.spool.left=0;g.spool.gap=0;/* the sequence a cut burst leaves (made at the burst, as spoolSequence does) */
 const r=R.orderDetach(x.w,x.lame.id);assert.ok(r.ok,r.why);assert.equal(x.lame.jump,null);assert.deepEqual([...g.spool.seq],[x.us[1].id]);
 tick(x,2000,()=>g.sys==null);assert.equal(g.sys,null,'the rest went');
 const again=R.orderDetach(x.w,x.lame.id);assert.equal(again.ok,false,'a detached ship is in no jump');assert.equal(x.w.groups.get(x.lame.group).name.endsWith('（分離）（分離）'),false);
});
