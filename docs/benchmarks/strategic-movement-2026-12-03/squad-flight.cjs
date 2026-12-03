// How a wing's squadrons fly a strike on the strategic map: speed, turn rate and the phases' times. usage: node squad-flight.cjs <root> [seconds=420]
const fs=require('fs'),path=require('path'),vm=require('vm');const [root,secs='420']=process.argv.slice(2),cx=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
const da=plain(D.venator),db=plain(D.imperial);da.key='A';db.key='B';
const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air:[{craft:'xwing',n:12,wingNo:1},{craft:'ywing',n:12,wingNo:1}]}],[{design:'B',air:[]}]]});
const gs=[...w.groups.values()],g=gs.find(g=>g.side===0),fg=gs.find(g=>g.side===1),u=w.units.get(g.flag),t=w.units.get(fg.flag),f=[Math.cos(u.yaw),0,Math.sin(u.yaw)];
fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul(f,60000));t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];R.orderGroup(w,fg.id,{type:'hold'});R.orderGroup(w,g.id,{type:'hold'});
const wing=[...w.wings.values()][0];console.log('ordered',R.orderWing(w,wing.id,{type:'strike',target:t.id}));
const sq=[...w.squads.values()],prev=new Map(),maxRate=new Map(),maxV=new Map(),phases=[];let last='';
for(let s=0;s<=+secs;s+=.25){R.tick(w,.25);
 for(const q of sq){if(q.state!=='out'&&q.state!=='return'||q.ops)continue;const v=Math.hypot(...(q.vel||[0,0,0])),p=prev.get(q.id);if(p){const a=Math.acos(Math.max(-1,Math.min(1,p[0]*q.h[0]+p[1]*q.h[1]+p[2]*q.h[2])))/.25;if(a>(maxRate.get(q.id)||0))maxRate.set(q.id,a);}prev.set(q.id,q.h.slice());if(v>(maxV.get(q.id)||0))maxV.set(q.id,v);}
 const ph=wing.phase+'/'+sq.map(q=>q.state).join(',');if(ph!==last){phases.push(s.toFixed(1)+'s '+ph);last=ph;}
 if(s%30===0)console.log(s+'s',wing.phase,sq.map(q=>q.craft+' '+q.state+' n'+q.n+' v'+Math.round(Math.hypot(...(q.vel||[0,0,0])))+' d'+Math.round(C.len(C.sub(q.pos,t.pos)))).join(' | '));}
console.log('phases:',phases.join(' → '));
for(const q of sq)console.log(q.craft,'max speed',Math.round(maxV.get(q.id)||0),'m/s, max turn rate',(maxRate.get(q.id)||0).toFixed(3),'rad/s, left',q.n,'of',q.n0,'runs',q.runs,'dmg',Math.round(q.dmg||0));
console.log('target shield',Math.round(t.shield||0),'/',Math.round(t.shieldMax||0),'alive',R.alive(t));
