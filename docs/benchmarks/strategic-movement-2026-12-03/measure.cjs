// Stage 1 measurement: one ship of each design on the strategic map runs up ahead, then is sent to a point abeam (90 degrees), then one astern (180).
// usage: node measure.cjs <repo root> <out.json>
const fs=require('fs'),path=require('path'),vm=require('vm');const [root,out]=process.argv.slice(2),cx=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
const res={};let restir=0;
for(const key of ['imperial','venator','cr90','nebulonb','dreadnaught','munificent','executor'].filter(k=>D[k])){
 const d=plain(D[key]),foe=plain(D.cr90||D.imperial);foe.key='foe';
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,foe],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'c',tgs:[{name:'g',ships:[{design:d.key}]}]}]},[{design:'foe'}]]});
 const g=[...w.groups.values()].find(g=>g.side===0),u=w.units.get(g.flag),m=C.propulsionMotion(u);
 const fwd=()=>[Math.cos(u.yaw),0,Math.sin(u.yaw)],spd=()=>C.len(u.velocity||[0,0,0]);
 const run=(point,until,max)=>{R.orderGroup(w,g.id,{type:'move',point});let t=0,minS=Infinity,maxS=0,yaw0=u.yaw,t90=null,t170=null,turned=0,py=u.yaw;const p0=[...u.pos];
  while(t<max){w.stir=w.stir||new Map();if(!w.stir.has(u.sys)){w.stir.set(u.sys,{t0:w.time,still:0});restir++;}R.tick(w,.25);t+=.25;const s=spd();minS=Math.min(minS,s);maxS=Math.max(maxS,s);let dy=u.yaw-py;dy=Math.atan2(Math.sin(dy),Math.cos(dy));turned+=Math.abs(dy);py=u.yaw;if(t90==null&&turned>=Math.PI/2*.98)t90=t;if(t170==null&&turned>=Math.PI*.98)t170=t;if(until(t))break;}
  return {t:+t.toFixed(2),speed:+spd().toFixed(1),minSpeed:+minS.toFixed(1),maxSpeed:+maxS.toFixed(1),turnedDeg:+(turned*180/Math.PI).toFixed(1),t90,t170,left:+C.len(C.sub(point,u.pos)).toFixed(0),path:+C.len(C.sub(u.pos,p0)).toFixed(0)};};
 const far=C.add(u.pos,C.mul(fwd(),400000));
 const a=run(far,t=>spd()>=u.p.maxSpeed*.98,600);
 const f1=fwd(),side=C.add(u.pos,C.mul([-f1[2],0,f1[0]],60000));const b=run(side,()=>C.len(C.sub(side,u.pos))<1500&&spd()<20,1800);
 const f2=fwd(),back=C.add(u.pos,C.mul(f2,-60000));const c=run(back,()=>C.len(C.sub(back,u.pos))<1500&&spd()<20,1800);
 res[key]={restir,len:u.p.len,maxSpeed:u.p.maxSpeed,turnRate:u.p.turnRate,acc:+C.propulsionMotion(u).acc0.toFixed(2),accOverV:+(C.propulsionMotion(u).acc0/u.p.maxSpeed).toFixed(4),runUp:a,abeam60km:b,astern60km:c};
}
fs.writeFileSync(out,JSON.stringify(res,null,1));for(const [k,v] of Object.entries(res))console.log(k,JSON.stringify(v));
