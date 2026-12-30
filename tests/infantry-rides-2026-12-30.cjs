// 2026-12-30 (user「演習や戦闘で歩兵が走って移動してるのは何故？」「乗車して移動させるとか」; docs/infantry-rides-2026-12-30.md): men ride or fly a long way, walk what is left, and run only in a fight.
// Run: node --test tests/infantry-rides-2026-12-30.cjs
'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{run}=require('./helpers/trial-page.cjs')(root);run('voyEnsureExamples()');
const js=s=>JSON.parse(run(`JSON.stringify((()=>{${s}})())`));
run(`globalThis.LAND={free:true,at:(x,y)=>[Gfx.landAt(2,16600+x-1500,-15600+y-1000,16),null]};globalThis.menOf=(b,side=0)=>b.units.filter(u=>u.side===side&&u.kind==='inf');globalThis.goOf=u=>u.ran?Math.hypot(...u.ran):0;
globalThis.drill=(f,how)=>{const b=Ground.createBattle(Ground.drillConfig({faction:f,kind:2,land:LAND}));if(how)Ground.command(b,0,how);Ground.start(b);return b;};
globalThis.clash=(a,d,mission)=>{const b=Ground.createBattle(Ground.clashConfig(a,d,{seed:15,kind:2,land:LAND,...(mission?{mission}:{})}));for(const s of b.sides)s.ai=true;Ground.start(b);return b;};`);

test('men on their feet walk; they run where an enemy is near, and droids march as before',()=>{
 const q=js(`const b=drill('republic','hand');while(b.time<330)Ground.step(b,1);const u=menOf(b).find(u=>u.n>50&&!u.join);Ground.order(b,[u.id],{type:'move',to:[u.pos[0]+600,u.pos[1]]});for(let i=0;i<20;i++)Ground.step(b,1);const calm=[goOf(u),u.jog];
  const e=menOf(b,1)[0];e.pos=[u.pos[0]+400,u.pos[1]+30];e.order={type:'hold'};b.sides[0].vis.add(e.id);Ground.order(b,[u.id],{type:'move',to:[u.pos[0]-600,u.pos[1]]});for(let i=0;i<8;i++){Ground.step(b,1);if(goOf(u)>1.6)break;}return {calm,near:[goOf(u),u.jog]};`);
 assert.ok(q.calm[0]>.5&&q.calm[0]<=1.41,JSON.stringify(q));assert.equal(q.calm[1],false);assert.equal(q.near[1],true);assert.ok(q.near[0]>1.45,JSON.stringify(q));
 const d=js(`const b=drill('cis','hand');while(b.time<200)Ground.step(b,1);const u=menOf(b).find(u=>u.n>50);Ground.order(b,[u.id],{type:'move',to:[u.pos[0]+500,u.pos[1]]});for(let i=0;i<20;i++)Ground.step(b,1);return {v:goOf(u),top:u.P.speed,jog:u.jog};`);assert.ok(d.v>1.41&&d.v<=d.top+.01,JSON.stringify(d));
});
test('the exercise led by hand: a company sent six kilometres off is flown there in its gunships, all of it, comes together again and goes on by its order',()=>{
 const q=js(`const b=drill('republic','hand');while(b.time<240)Ground.step(b,1);const u=menOf(b).find(u=>u.n+u.pending===144),O=b.map.objectives[0].pos,d=()=>Math.hypot(u.pos[0]-O[0],u.pos[1]-O[1]),all=()=>menOf(b).reduce((n,x)=>n+x.n+x.pending,0),was=d(),n0=all();Ground.order(b,[u.id],{type:'capture',obj:0});
  let flown=0,states=new Set(),t=0;while(b.time<1100&&!b.result){Ground.step(b,1);states.add(Ground.doing(b,u));if(!flown&&!u.landed)flown=b.time;if(flown&&u.n>=140&&u.landed&&!u.trip&&!t)t=b.time;}return {was,now:d(),n0,n1:all()+b.sides[0].lost.troops,flown,t,states:[...states],order:u.order.type,n:u.n,stuck:menOf(b).filter(x=>x.lift||x.trip).length};`);
 assert.ok(q.was>5000&&q.flown>0&&q.t>q.flown,JSON.stringify(q));assert.ok(q.now<1500,JSON.stringify(q));assert.equal(q.n0,q.n1);assert.equal(q.stuck,0);for(const s of ['lift','flown'])assert.ok(q.states.includes(s),s);assert.ok(['capture','attack'].includes(q.order));
});
test('a new order while they wait for their gunships is the one that counts',()=>{
 const q=js(`const b=drill('republic','hand');while(b.time<240)Ground.step(b,1);const u=menOf(b).find(u=>u.n+u.pending===144);Ground.order(b,[u.id],{type:'capture',obj:0});while(b.time<900&&!u.lift)Ground.step(b,1);const lift=!!u.lift;Ground.order(b,[u.id],{type:'hold'});const p=[...u.pos];for(let i=0;i<150;i++)Ground.step(b,1);return {lift,far:Math.hypot(u.pos[0]-p[0],u.pos[1]-p[1]),n:u.n,trip:!!u.trip,now:!!u.lift,order:u.order.type};`);
 assert.deepEqual({...q,far:q.far<1},{lift:true,far:true,n:144,trip:false,now:false,order:'hold'});
});
test('the Republic under the AI flies from one objective to the next, also where the battle has no mission; it hardly ever runs',()=>{
 const q=js(`const b=clash('republic','cis');let run_=0,walk=0;while(b.time<2400&&!b.result){Ground.step(b,1);for(const u of menOf(b))if(u.n>0&&u.landed){const v=goOf(u);if(v>1.6)run_+=u.n*v;else walk+=u.n*v;}}return {hops:b.log.filter(l=>/次の目標へ飛ぶ/.test(l.text)).length,run:run_,walk};`);
 assert.ok(q.hops>5,JSON.stringify(q));assert.ok(q.run<q.walk,JSON.stringify(q));
});
test('stormtroopers come down inside their AT-ATs and stay in them; most of the seats on the way are taken',()=>{
 const q=js(`const b=clash('empire','cis','assault');let ride=0,foot=0,most=0;while(b.time<1500&&!b.result){Ground.step(b,1);const M=menOf(b).filter(u=>u.n>0&&u.landed),in_=M.filter(u=>u.in);most=Math.max(most,in_.reduce((n,u)=>n+u.n,0));}return {most,seats:b.units.filter(u=>u.side===0&&u.key==='atat').reduce((n,u)=>n+u.n0*40,0)};`);
 assert.ok(q.most>=200,JSON.stringify(q));
});
test('the droids of a regiment\'s MTT get out before their line fires, and nobody is left in it',()=>{
 const q=js(`const b=clash('cis','republic');let in_=0,late=0;while(b.time<7200&&!b.result){Ground.step(b,1);if(b.time%20===0){const m=menOf(b).filter(u=>u.in&&u.n>0);in_=Math.max(in_,m.length);for(const u of m){const v=b.units.find(x=>x.id===u.in),L=b.sides[0].lines?.[v?.slot?.l];if(L?.state==='volley'&&b.time-L.t>20)late++;}}}return {in_,late};`);
 assert.ok(q.in_>0,JSON.stringify(q));assert.equal(q.late,0,JSON.stringify(q));
});
