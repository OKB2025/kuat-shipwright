// 2026-12-20 #167 (user「母艦の脇に集合する動作の方を直した方がいいのでは」): a wing on a cross-system strike (orderRaid) forms up out
// along its jump line, beyond its carrier's hull, and the minute it waits for stragglers runs from when the last squadron came off its
// rails. A wing that took longer than that on the rails was "formed" where it left them, beside its carrier, and turned for its jump
// there; its line ran back across the hull, hull avoidance held its nose off the line, and it never jumped.
// Run: node --test tests/raid-form-up-2026-12-20.cjs
'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const B=require('./helpers/bundled-craft.cjs'),D=require('./helpers/user-dreadnought.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);

function raid(kind){
 const p=D.design(C).profile,info={capital:false,sensor:1,hyper:1},own=(k,a=[])=>({design:k,air:a,ground:[],troops:0});
 const w=R.createWorld({region:'kuat',seed:13,sensors:true,designs:[{key:'own',name:'Own',p,info},{key:'enemy',name:'Enemy',p:JSON.parse(JSON.stringify(p)),info}],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[own('own',[{craft:B[kind],n:12}])],[own('enemy')]]});
 const g=[...w.groups.values()].find(x=>x.side===0),h=[...w.groups.values()].find(x=>x.side===1),u=w.units.get(g.units[0]),e=w.units.get(h.units[0]),home=g.sys,S=w.sector.systems;
 const dest=S[home].links.map(i=>w.sector.edges[i]).map(q=>q.a===home?q.b:q.a)[0],far=S.findIndex((q,i)=>i!==home&&i!==dest);h.sys=far;e.sys=far;e.pos=[0,0,0];
 const s=w.squads.get(u.squads[0]),wing=w.wings.get(s.wing),sh=C.hullShape(u.p),order=R.orderRaid(w,wing.id,dest);
 // clearance to the carrier's surface: the gap to its height field over its plan, else to the plan's edge
 const clear=q=>{const dx=q[0]-u.pos[0],dy=q[1]-u.pos[1],dz=q[2]-u.pos[2],c=Math.cos(u.yaw||0),sn=Math.sin(u.yaw||0),l=[dx*c+dz*sn,dy,-dx*sn+dz*c],tb=C.hullTB(sh,l,0);
  if(tb)return l[1]>tb[0]?l[1]-tb[0]:l[1]<tb[1]?tb[1]-l[1]:-1;return Math.hypot(Math.max(0,Math.abs(l[0])-sh.hx),Math.max(0,Math.abs(l[2])-sh.hz));};
 let offRails=null,burst=null;
 for(let i=0;i<4*600&&!burst;i++){
  R.tick(w,.25);if(offRails==null&&s.state==='out'&&!s.ops)offRails=w.time;
  if(s.hyperBurst){const a=S[s.hyperRoute.path[0]].pos,b=S[s.hyperRoute.path[1]].pos,dir=C.norm([b[0]-a[0],0,b[1]-a[1]]);let line=Infinity;
   for(let d=0;d<=20000;d+=20)line=Math.min(line,clear([s.pos[0]+dir[0]*d,s.pos[1]+dir[1]*d,s.pos[2]+dir[2]*d]));
   const off=C.sub(s.pos,u.pos);burst={t:w.time,clear:clear(s.pos),line,fromCentre:C.len(off),along:off[0]*dir[0]+off[2]*dir[2]};}
 }
 return {order,offRails,burst,R:sh.R,n:s.n};
}

test('a wing that is long on its rails still flies out along its jump line and jumps clear of its carrier',()=>{
 // 2026-12-29 (docs/launch-rate-2026-12-28.md): twelve X-wings are off the rails in some 12 s (it was about 148 s), so the wait for stragglers is cut from a minute to three seconds here: still a wing that is longer on its rails than that.
 const wait=R.RULES.raidForm;R.RULES.raidForm=3;let r;try{r=raid('xwing');assert.ok(r.order.ok,'the raid is ordered');
 assert.ok(r.offRails>R.RULES.raidForm*3,`long on the rails (off at ${r.offRails} s)`);}finally{R.RULES.raidForm=wait;}
 assert.ok(r.burst,'the burst began');assert.equal(r.n,12,'no craft lost');
 // it forms up RULES.hullM + 3,500 m beyond the hull's radius on its jump line and counts as there within 3,000 m of it
 assert.ok(r.burst.fromCentre>r.R+R.RULES.hullM+500,`it jumps from where it formed up, out beyond the carrier (${r.burst.fromCentre.toFixed(0)} m from its centre, hull radius ${r.R.toFixed(0)} m)`);
 assert.ok(r.burst.line>R.RULES.hullM,`its jump line is clear of the carrier (${r.burst.line.toFixed(0)} m at the nearest)`);
});

test('a wing quick off its rails forms up the same way',()=>{
 const r=raid('awing');assert.ok(r.order.ok);assert.ok(r.burst,'the burst began');assert.equal(r.n,12);
 assert.ok(r.burst.fromCentre>r.R+R.RULES.hullM+500,`it jumps from where it formed up (${r.burst.fromCentre.toFixed(0)} m from the carrier's centre)`);
 assert.ok(r.burst.line>R.RULES.hullM,`its jump line is clear of the carrier (${r.burst.line.toFixed(0)} m)`);
});
