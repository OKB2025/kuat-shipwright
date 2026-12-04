// How fast one craft turns in a fleet battle (Core.fleetTick): (a) a move order behind it, (b) an attack on a capital ship. usage: node craft-turn-fleet.cjs <root>
const fs=require('fs'),path=require('path'),vm=require('vm');const [root]=process.argv.slice(2),cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),F=vm.runInContext('YardFleetData',cx),plain=x=>JSON.parse(JSON.stringify(x));
for(const key of ['craft_xwing',C.FLEET_AIR.roles.ywing.key]){const xs=C.buildDesign(key),S=C.computeStats(xs),p=C.fleetProfile(S,xs.name,xs);
 for(const mode of ['move','attack']){
  const u=C.fleetUnit('a',key,plain(p),0),t=C.fleetUnit('b','imperial',plain(F.designs.imperial.p),1);u.pos=[0,0,0];u.yaw=0;u.velocity=[C.craftCruiseSpeed(u),0,0];t.pos=mode==='move'?[0,0,400000]:[-20000,0,0];t.yaw=0;t.order={...t.order,type:'hold',fire:false};
  u.order=mode==='move'?{...u.order,type:'move',point:[-60000,0,0],fire:false}:{...u.order,type:'attack',target:'b',fire:false};
  const B=C.fleetBattle([u,t],true);B.seed=3;const a=B.units.find(x=>x.id==='a');let maxR=0,atV=0,atLim=0,over=0,n=0,minV=1e9,done=null,yaw=a.yaw;
  for(let s=0;s<120;s+=.25){const v0=C.len(a.velocity),acc=C.propulsionMotion(a).acc;C.fleetTick(B,.25,{});const r=Math.abs(Math.atan2(Math.sin(a.yaw-yaw),Math.cos(a.yaw-yaw)))/.25;yaw=a.yaw;const lim=C.turnRateAt(acc,v0);n++;if(r>lim*1.02+1e-6)over++;if(r>maxR){maxR=r;atV=v0;atLim=lim;}minV=Math.min(minV,C.len(a.velocity));if(done==null&&mode==='move'&&Math.abs(Math.atan2(Math.sin(a.yaw-Math.PI),Math.cos(a.yaw-Math.PI)))<.1)done=s;}
  console.error(key,mode,'| hull turnRate',p.turnRate.toFixed(3),'| max yaw rate',maxR.toFixed(3),'rad/s at',Math.round(atV),'m/s where acc/speed =',atLim.toFixed(3),'| ticks over acc/speed',over,'of',n,'| min speed',Math.round(minV),mode==='move'?'| faced about at '+done+' s':'| pass '+JSON.stringify(a.pass?.phase||null));}}
