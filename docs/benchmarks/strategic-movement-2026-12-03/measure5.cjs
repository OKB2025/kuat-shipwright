// A single ship at its cruising speed (a) turns 90 degrees onto a new course, (b) is ordered to jump: the speed it loses coming round.
// usage: node measure5.cjs <root>
const fs=require('fs'),path=require('path'),vm=require('vm');const [root]=process.argv.slice(2),cx=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
const ang=a=>Math.abs(Math.atan2(Math.sin(a),Math.cos(a)));
function world(key){const d=plain(D[key]),foe=plain(D.cr90);foe.key='foe';
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,foe],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'c',tgs:[{name:'g',ships:[{design:d.key}]}]}]},[{design:'foe'}]]});
 const g=[...w.groups.values()].find(g=>g.side===0),u=w.units.get(g.flag),awake=()=>{w.stir=w.stir||new Map();if(!w.stir.has(u.sys))w.stir.set(u.sys,{t0:w.time,still:0});};
 const f=[Math.cos(u.yaw),0,Math.sin(u.yaw)];R.orderGroup(w,g.id,{type:'move',point:C.add(u.pos,C.mul(f,5e6))});for(let t=0;t<600;t+=.25){awake();R.tick(w,.25);}
 return {w,g,u,awake};}
function turn(key){const {w,g,u,awake}=world(key),v0=C.len(u.velocity),y0=u.yaw,want=y0+Math.PI/2;
 R.orderGroup(w,g.id,{type:'move',point:C.add(u.pos,C.mul([Math.cos(want),0,Math.sin(want)],5e6))});let minV=Infinity,tOn=null,vOn=null,t=0;
 for(;t<600;t+=.25){awake();R.tick(w,.25);const v=C.len(u.velocity);minV=Math.min(minV,v);const course=Math.atan2(u.velocity[2],u.velocity[0]);if(tOn==null&&ang(course-want)<.05&&ang(u.yaw-want)<.05){tOn=t;vOn=v;}}
 return {case:'turn 90',key,speedBefore:+v0.toFixed(0),minSpeed:+minV.toFixed(0),lost:+((1-minV/v0)*100).toFixed(1)+'%',onCourseS:tOn,speedThen:vOn&&+vOn.toFixed(0),speedAfter600:+C.len(u.velocity).toFixed(0)};}
function jump(key){const {w,g,u,awake}=world(key),v0=C.len(u.velocity),y0=u.yaw,S=w.sector,here=u.sys;const outs=[];
 const lanes=(S.lanes||[]).filter(l=>l.a===here||l.b===here).map(l=>l.a===here?l.b:l.a);
 for(const dest of lanes.length?lanes:S.systems.map((s,i)=>i).filter(i=>i!==here).slice(0,4)){const W=world(key),r=R.orderJump(W.w,W.g.id,dest);if(r&&r.ok===false){outs.push({dest,why:r.why});continue;}
  const u=W.u,v0=C.len(u.velocity),y0=u.yaw;let minV=Infinity,tB=null,vB=null,yB=null;for(let t=0;t<900;t+=.25){W.awake();R.tick(W.w,.25);if(u.hyperBurst||u.sys!==here||W.g.transit){tB=t;break;}const v=C.len(u.velocity);if(v<minV){minV=v;}vB=v;yB=u.yaw;}
  outs.push({case:'jump',key,dest,turnDeg:yB==null?null:+(ang(yB-y0)*180/Math.PI).toFixed(0),speedBefore:+v0.toFixed(0),minSpeed:+minV.toFixed(0),lost:+((1-minV/v0)*100).toFixed(1)+'%',speedAtBurst:vB&&+vB.toFixed(0),burstS:tB});}
 return outs;}
for(const k of ['cr90','nebulonb','imperial']){console.log(JSON.stringify(turn(k)));for(const o of jump(k))console.log(JSON.stringify(o));}
