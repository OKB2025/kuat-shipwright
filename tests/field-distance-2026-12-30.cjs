'use strict';
// 2026-12-30 (user「艦隊戦の開始間合いが近いのでは？」): docs/field-distance-2026-12-30.md. A battle drawn up face to face begins 1,000 km apart, and the strikes wait aboard until their craft can go and come back.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,structuredClone,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),J=v=>JSON.parse(JSON.stringify(v)),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const craft=n=>Object.keys(R.CRAFT).find(k=>(R.CRAFT[k].short||R.CRAFT[k].name)===n),len=v=>Math.hypot(...v),sub=(a,b)=>a.map((v,i)=>v-b[i]);
// A Venator with a wing of twelve X-wings and one of twelve Y-wings, a scout ship of its own, and two Munificents dist m off.
const world=(dist,order)=>{const w=R.createWorld({mode:'test',region:'kuat',sensors:false,seed:7,designs:['venator','munificent'].map(k=>({...J(D[k]),key:k})),sides:[{faction:'republic',ai:false,air:'standard'},{faction:'cis',ai:false,air:'standard'}],fleets:[[{design:'venator',air:[{craft:craft('V-19 Torrent'),n:12,wingNo:1},{craft:craft('BTL-B Y-wing'),n:12,wingNo:2}]}],[{design:'munificent',air:[]},{design:'munificent',air:[]}]]});
 const l=[...w.units.values()],a=l.find(u=>u.side===0),z=l.filter(u=>u.side===1);for(const u of l){u.sys=a.sys;w.groups.get(u.group).sys=a.sys;u.warp=u.jump=null;u.velocity=[0,0,0];u.order={...u.order,type:'hold'};}a.pos=[0,0,0];z.forEach((u,i)=>{u.pos=[dist,0,i*4000];});
 for(const g of w.wings.values())if(order)R.orderWing(w,g.id,{type:'strike',target:z[0].id,approach:'bow'});return {w,a,z,wings:[...w.wings.values()].filter(g=>g.side===0),squads:[...w.squads.values()].filter(s=>s.side===0)};};
const run=(f,s)=>{for(let i=0;i<s*4;i++){for(const u of [f.a,...f.z]){u.velocity=[0,0,0];u.order={...u.order,type:'hold',fire:false};}R.tick(f.w,.25);}};
test('a battle begins 1,000 km apart unless another distance is chosen; the page offers 500, 1,000 and 2,000 km and the game takes them',()=>{
 assert.equal(R.FIELD.dist,1e6);assert.match(app,/const OPR_DIST = \[\[500000, [^\]]*\], \[R\.FIELD\.dist, [^\]]*\], \[2000000, /);assert.ok(R.FIELD.max>=2e6&&R.FIELD.min<=5e5);
});
test('how far a type can go and come back: a few hundred km for craft with tanks, no end for those their panels fly home',()=>{
 const at=n=>R.squadReachM({craft:craft(n),side:0,n:12,h:[1,0,0],ldg:[],ammo:[]});
 for(const n of ['X-wing','A-wing','V-19 Torrent','BTL-B Y-wing','Vulture','Hyena','TIE/sa']){const m=at(n);assert.ok(m>=1e5&&m<=4e5,n+' '+m);}
 assert.equal(at('TIE/ln'),Infinity);assert.ok(at('A-wing')>at('BTL-B Y-wing'));
});
test('a strike by itself waits aboard while the enemy is out of reach, and goes out when he is within it',()=>{
 const f=world(6e5);run(f,20);assert.ok(f.wings.some(g=>g.auto?.type==='strike'),'it has its order');assert.ok(f.squads.every(s=>s.state==='docked'),'nobody went out');assert.ok(f.squads.some(s=>s.wait==='reach'));assert.ok(f.wings.every(g=>g.phase==='docked'));
 for(const u of f.z)u.pos=[1.2e5,0,u.pos[2]];run(f,20);assert.ok(f.squads.some(s=>s.state==='out'),'in reach they go');assert.ok(!f.squads.some(s=>s.wait==='reach'));
});
test('a strike the player orders goes at once, however far',()=>{const f=world(6e5,true);run(f,20);assert.ok(f.squads.some(s=>s.state==='out'));});
test('the main bodies are measured without the scouts and screens that run ahead',()=>{
 const row=(role,x,light=false)=>({g:{role},c:[x,0,0],light}),cl=(s,x)=>({s,l:[{p:[x,0,0]}]});
 assert.equal(R.bodiesApart([row('line',0),row('recon',8e5)],[cl(10,1e6),cl(1,2e5)]),1e6);assert.equal(R.bodiesApart([row('recon',8e5)],[cl(10,1e6)]),2e5,'a fleet of scouts alone has no other body');assert.equal(R.bodiesApart([row('line',0)],[]),Infinity);
});
// 2026-12-30 On the way in from 1,000 km two Munificents passed over their own Lucrehulk, whose bow stood up, and came down on it (Empire v Separatists, seed 1, 236 s: both lost). Their places as they were 1.5 s before.
test('a ship that passes over the raised bow of another of its side does not come down on it, and the one below keeps its way',()=>{
 const ship=(id,k,pos,velocity,yaw,climb)=>({id,p:J(D[k]).p,side:0,team:0,pos,velocity,yaw,climb}),low=ship('B','lucrehulk',[409698,-779,135837],[-100,-62,-33],-2.8,.183),high=ship('A','munificent',[409217,256,136572],[-399,-129,-135],-2.82,0),l=[high,low];
 assert.ok(C.hullAvoid(high,l,[-623,-284,-207])[1]>high.velocity[1]+20,'it stops coming down');assert.deepEqual(J(C.hullAvoid(low,l,low.velocity.slice())),low.velocity,'the one below does not sink before it');
 high.velocity=[-399,-62,-135];assert.deepEqual(J(C.hullAvoid(high,l,high.velocity.slice())),high.velocity,'one that keeps its height above it is left alone, as before');
});
