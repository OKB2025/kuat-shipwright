// A task group at speed turns 90 degrees: how far its ships fall off their stations. usage: node measure4.cjs <root>
const fs=require('fs'),path=require('path'),vm=require('vm');const [root]=process.argv.slice(2),cx=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
function run(key,n,formation){const d=plain(D[key]),foe=plain(D.cr90);foe.key='foe';
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,foe],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'c',tgs:[{name:'g',formation,ships:Array.from({length:n},()=>({design:d.key}))}]}]},[{design:'foe'}]]});
 const g=[...w.groups.values()].find(g=>g.side===0),u=w.units.get(g.flag),us=g.units.map(id=>w.units.get(id));const awake=()=>{w.stir=w.stir||new Map();if(!w.stir.has(u.sys))w.stir.set(u.sys,{t0:w.time,still:0});};
 const f=[Math.cos(u.yaw),0,Math.sin(u.yaw)];R.orderGroup(w,g.id,{type:'move',point:C.add(u.pos,C.mul(f,2e6))});let t=0;for(;t<900;t+=.25){awake();R.tick(w,.25);}
 const v0=C.len(u.velocity),e0=g.tf?.err??null,h0=g.tf?.hdg;const c=us.reduce((a,x)=>C.add(a,x.pos),[0,0,0]).map(x=>x/n),f1=[Math.cos(g.tf.hdg),0,Math.sin(g.tf.hdg)];
 R.orderGroup(w,g.id,{type:'move',point:C.add(c,C.mul([-f1[2],0,f1[0]],300000))});let maxErr=0,maxMed=0,tTurn=null,minV=Infinity,tSettle=null;
 for(t=0;t<600;t+=.25){awake();R.tick(w,.25);const tf=g.tf;maxErr=Math.max(maxErr,tf.err);maxMed=Math.max(maxMed,tf.errMed);minV=Math.min(minV,...us.map(x=>C.len(x.velocity)));let dh=tf.hdg-h0;dh=Math.abs(Math.atan2(Math.sin(dh),Math.cos(dh)));if(tTurn==null&&dh>Math.PI/2*.97)tTurn=t;if(tTurn!=null&&tSettle==null&&tf.err<Math.max(e0*1.5,tf.gap*.3))tSettle=t;}
 return {key,n,formation,speedAtTurn:+v0.toFixed(0),errBefore:+e0.toFixed(0),gap:+g.tf.gap.toFixed(0),frameTurn90s:tTurn,maxErr:+maxErr.toFixed(0),maxErrMed:+maxMed.toFixed(0),minShipSpeed:+minV.toFixed(0),settledS:tSettle,endErr:+g.tf.err.toFixed(0)};}
for(const [k,n,fm] of [['cr90',4,'column'],['cr90',4,'abreast'],['nebulonb',3,'wedge'],['imperial',3,'column']])console.log(JSON.stringify(run(k,n,fm)));
