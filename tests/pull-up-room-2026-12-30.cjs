// 2026-12-30 A formation's bow line goes up or down slower than its ships can turn (CLIMB.pull), and each station's own way as it swings is told to its ship: they stay in their places. Before, the frame
// swung as fast as the slowest ship turns, the ships ahead fell under their places, and long columns ran into each other (9 of 114 turns). docs/sphere-heading-2026-12-28.md. Run on js/core.js.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,navigator:{language:'ja'}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=x=>JSON.parse(JSON.stringify(x)),deg=Math.PI/180;
function formed(own,form){
 const ship=(design,j)=>({design,name:'O'+(j+1),air:[],troops:0}),keys=[...new Set([...own,'munificent'])];
 const w=R.createWorld({mode:'test',region:'kuat',sensors:false,seed:11,designs:keys.map(k=>plain(D[k])),sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'A',tgs:[{name:'O',formation:form,ships:own.map(ship)}]}]},{ctgs:[{name:'B',tgs:[{name:'E',formation:'column',ships:[ship('munificent',0)]}]}]}]});
 const mine=[...w.units.values()].filter(u=>u.side===0),g=[...w.groups.values()].find(x=>x.side===0),run=(s,each)=>{for(let t=0;t<s;t+=.25){R.tick(w,.25);each?.(t);}};mine.forEach((u,i)=>{u.pos=[-i*3000,0,0];u.yaw=0;});
 R.orderGroup(w,g.id,{type:'hold',turn:'simul'});run(2);for(const u of mine){const d=g.tf?.dest?.[u.id];if(d){u.pos=d.slice();u.velocity=[0,0,0];u.yaw=0;}}run(30);for(const u of mine)delete u.lastBump;return {w,mine,g,run};
}
const gap=l=>{let q=Infinity;for(let i=0;i<l.length;i++)for(let j=i+1;j<l.length;j++)q=Math.min(q,C.hullTiltGap(l[i],l[j]));return q;};
for(const [name,own,form,up] of [['six Venators in column',Array(6).fill('venator'),'column',35],['six Venators in column',Array(6).fill('venator'),'column',-60],['three Venators in a ring',Array(3).fill('venator'),'ring',60],['six Imperial IIs in column',Array(6).fill('imperial2'),'column',20]])
test(`${name}, from a stand to ${up}°: nobody is run into and every ship keeps its place`,()=>{
 const b=formed(own,form);let low=Infinity,off=0,turned=null;R.orderGroup(b.w,b.g.id,{type:'course',hdg:0,climb:up*deg});
 b.run(110,t=>{low=Math.min(low,gap(b.mine));if(turned==null&&Math.abs((b.g.tf.climb||0)-up*deg)<1e-6)turned=t;if(up>0&&t>12&&t<14){const a=b.mine[0],at=u=>C.sub(u.pos,b.g.tf.dest[u.id]),p=at(a);for(const u of b.mine)off=Math.max(off,C.len(C.sub(at(u),p)));}/* to one another, on the way */});
 assert.ok(!b.mine.some(u=>u.lastBump));assert.ok(low>=100,'nearest '+low.toFixed(0)+' m');assert.ok(off<100,'off its place by '+off.toFixed(0)+' m');assert.ok(up<0/* so near the ground it levels off first */||turned!=null&&turned<90,'up in '+turned+' s');
});
// Off from a stand on the level the ships of a line held each other back in the first steps (each compared itself with a mate one step older), the line fell into disorder and went through itself (3 of 168 starts straight ahead, 25 of 336 with a turn on the way).
for(const [name,own,form,to] of [['six Munificents in column',Array(6).fill('munificent'),'column',0],['three Venators in a ring',Array(3).fill('venator'),'ring',0],['six Imperial IIs in column',Array(6).fill('imperial2'),'column',60],['three Munificents in a ring',Array(3).fill('munificent'),'ring',60]])
test(`${name}, off from a stand on the level, ${to?to+'° to the side':'straight ahead'}: nobody is run into`,()=>{
 const b=formed(own,form);let low=Infinity,off=0;R.orderGroup(b.w,b.g.id,{type:'course',hdg:to*deg,climb:0});
 b.run(40,t=>{low=Math.min(low,gap(b.mine));if(!to&&t>25){const at=u=>C.sub(u.pos,b.g.tf.dest[u.id]),p=at(b.mine[0]);for(const u of b.mine)off=Math.max(off,C.len(C.sub(at(u),p)));}/* to one another, on the way */});
 assert.ok(!b.mine.some(u=>u.lastBump));assert.ok(low>=(to?60:100),'nearest '+low.toFixed(0)+' m');assert.ok(off<100,'off its place by '+off.toFixed(0)+' m');assert.ok(C.len(b.g.tf.vel)>1000);
});
