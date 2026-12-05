// Q-15 in the fleet battle (fleetTick, also the flown trial's AI ships): one ship ordered onto another that holds, 15 km apart; the nearest
// approach, the fastest bearing turn, the largest field lag within 3 km, and the sinkings. Run: node fleet-probe.cjs <root> <a> <b> [s]
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.argv[2]),A=process.argv[3]||'hammerhead',B=process.argv[4]||'cr90',T=+(process.argv[5]||120),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,F}=vm.runInContext('({C:Core,F:YardFleetData})',cx),plain=v=>JSON.parse(JSON.stringify(v));
const a=C.fleetUnit('a',A,plain(F.designs[A].p),0),b=C.fleetUnit('b',B,plain(F.designs[B].p),1);a.pos=[0,0,0];b.pos=[15000,0,0];a.yaw=0;b.yaw=Math.PI;a.velocity=[0,0,0];b.velocity=[0,0,0];
a.order={...a.order,type:'attack',target:'b',fire:true};b.order={...b.order,type:'hold',fire:true};const bt=C.fleetBattle([a,b],true);bt.seed=1234;
const cr=(r,v)=>[r[1]*v[2]-r[2]*v[1],r[2]*v[0]-r[0]*v[2],r[0]*v[1]-r[1]*v[0]],lag=(x,y)=>{const f=x.shieldFace;if(!f)return 0;const r=C.sub(y.pos,x.pos),d=C.len(r);return Math.acos(Math.max(-1,Math.min(1,C.dot(f,r)/d)))*180/Math.PI;};
const sum={minD:Infinity,maxRate:0,maxLagNear:0,maxRelV:0,sunk:[]};let seen=0;
for(let t=0;t<T;t+=.25){C.fleetTick(bt,.25);const E=bt.events.slice(seen);seen=bt.events.length;for(const e of E)if(e.sunk||/撃沈/.test(e.text||''))sum.sunk.push({t:+(t+.25).toFixed(2),id:e.id,text:e.text});
 if(a.dead||b.dead)break;const r=C.sub(b.pos,a.pos),d=C.len(r),v=C.sub(b.velocity,a.velocity),om=C.len(cr(r,v))/(d*d);sum.minD=Math.min(sum.minD,d);sum.maxRate=Math.max(sum.maxRate,om);sum.maxRelV=Math.max(sum.maxRelV,C.len(v));if(d<3000)sum.maxLagNear=Math.max(sum.maxLagNear,lag(a,b),lag(b,a));}
sum.final=[a,b].map(x=>({id:x.id,dead:!!x.dead,shield:x.shieldMax>0?+(x.shield/x.shieldMax).toFixed(3):null,armor:x.armor}));sum.time=bt.time;console.log(JSON.stringify({A,B,sum}));
