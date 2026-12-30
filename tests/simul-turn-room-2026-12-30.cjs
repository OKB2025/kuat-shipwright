// 2026-12-30 Ships that come about together (一斉回頭) keep a berth between their hulls all the way round: how far they part, and by when, is worked out from their size, the rate they turn at and the places
// they have in the formation (C.turnRoom), not from a fixed number of seconds. docs/sphere-heading-2026-12-28.md. Run on js/core.js.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,navigator:{language:'ja'}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=x=>JSON.parse(JSON.stringify(x)),deg=Math.PI/180;
function formed(own,form,turn='simul'){
 const ship=(design,j)=>({design,name:'O'+(j+1),air:[],troops:0}),keys=[...new Set([...own,'munificent'])];
 const w=R.createWorld({mode:'test',region:'kuat',sensors:false,seed:11,designs:keys.map(k=>plain(D[k])),sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'A',tgs:[{name:'O',formation:form,ships:own.map(ship)}]}]},{ctgs:[{name:'B',tgs:[{name:'E',formation:'column',ships:[ship('munificent',0)]}]}]}]});
 const mine=[...w.units.values()].filter(u=>u.side===0),g=[...w.groups.values()].find(x=>x.side===0),run=(s,each)=>{for(let t=0;t<s;t+=.25){R.tick(w,.25);each?.(t);}};mine.forEach((u,i)=>{u.pos=[-i*3000,0,0];u.yaw=0;});
 R.orderGroup(w,g.id,{type:'hold',turn});run(2);for(const u of mine){const d=g.tf?.dest?.[u.id];if(d){u.pos=d.slice();u.velocity=[0,0,0];u.yaw=0;}}run(30);return {w,mine,g,run};
}
const gap=l=>{let q=Infinity;for(let i=0;i<l.length;i++)for(let j=i+1;j<l.length;j++)q=Math.min(q,C.hullTiltGap(l[i],l[j]));return q;};
const mix=['imperial2','venator','munificent','arquitens_republic','victory','raider_ii'];
for(const [name,own,form,up,to,least] of [
 ['Venators in a wedge, 50° up',Array(6).fill('venator'),'wedge',50,-60,45],
 ['Venators in echelon, 35° up',Array(6).fill('venator'),'echelon',35,-90,45],
 ['Venators in a wedge, 30° down',Array(5).fill('venator'),'wedge',-30,176,45],
 ['Imperial IIs in a ring, level',Array(6).fill('imperial2'),'ring',0,-60,45],
 ['Venators in a ring, level',Array(6).fill('venator'),'ring',0,-60,45],
 ['six classes in echelon, level',mix,'echelon',0,-60,30],
])test(`${name}, all about at once by ${to}°: at least ${least} m between any two hulls, and every ship back at its station`,()=>{
 const b=formed(own,form);R.orderGroup(b.w,b.g.id,{type:'course',hdg:0,climb:up*deg});b.run(110);assert.ok(!b.mine.some(u=>u.lastBump),'none before the turn');R.orderGroup(b.w,b.g.id,{type:'course',hdg:to*deg,climb:up*deg});
 let low=Infinity;b.run(130,()=>{low=Math.min(low,gap(b.mine));});assert.ok(low>=least,'nearest '+low.toFixed(1)+' m');assert.ok(!b.mine.some(u=>u.lastBump));
 b.run(120);const m=C.mul(b.g.tf.vel,.25);for(const u of b.mine)assert.ok(C.len(C.sub(C.sub(u.pos,m),b.g.tf.dest[u.id]))<500,u.name+' off its station');
});
test('the room follows from the hulls: none where they lie far enough apart, more for longer hulls and closer places, and less time the faster they turn',()=>{
 const p=plain(D.venator),w=formed(['venator','venator'],'abreast'),u=w.mine[0],two=(d,o={})=>[{...u,yaw:0,climb:0,pos:[0,0,0],...o},{...u,yaw:0,climb:0,pos:[0,0,d],...o}],L=u.p.len;assert.ok(p&&L>1000);
 const far=C.turnRoom(two(L*2),Math.PI/2),near=C.turnRoom(two(L),Math.PI/2),nearer=C.turnRoom(two(L*.8),Math.PI/2);assert.equal(far.scale,1);assert.equal(far.at,Infinity);assert.ok(near.scale>1&&nearer.scale>near.scale);assert.ok(nearer.at<=near.at);
 const quick=C.turnRoom(two(L,{p:{...u.p,turnRate:u.p.turnRate*2}}),Math.PI/2);assert.ok(Math.abs(quick.left-near.left/2)<1e-6&&Math.abs(quick.at-near.at/2)<1e-6);assert.ok(Math.abs(quick.scale-near.scale)<1e-9);
 // set that much wider, they have their berth all the way round
 const s=two(L*near.scale);assert.ok(C.turnRoom(s,Math.PI/2).scale<1.02);
});
test('laid out anew, the ships are told apart as before',()=>{
 const b=formed(Array(3).fill('venator'),'abreast');R.orderGroup(b.w,b.g.id,{type:'course',hdg:0,climb:0});b.run(60);R.orderGroup(b.w,b.g.id,{type:'course',hdg:90*deg,climb:0});b.run(20);assert.ok(b.g.tf.about&&b.mine.every(u=>u._about===b.g.id));
 b.g.formation='column';b.run(1);assert.ok(!b.g.tf.about&&b.mine.every(u=>u._about==null));
});
