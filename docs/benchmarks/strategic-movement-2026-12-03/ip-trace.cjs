// After a pass: how often a wing turns out beyond the start of its run, and how long from the end of one run to the start of the next. usage: node ip-trace.cjs <root>
const fs=require('fs'),path=require('path'),vm=require('vm');const [root]=process.argv.slice(2),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
for(const craft of ['tie_ln','xwing','ywing','bwing','awing'])for(const move of [0,75])for(const approach of ['bow','port']){
 const da=plain(D.venator),db=plain(D.imperial);da.key='A';db.key='B';
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air:[{craft,n:12,wingNo:1}]}],[{design:'B',air:[]}]]});
 const gs=[...w.groups.values()],g=gs.find(g=>g.side===0),fg=gs.find(g=>g.side===1),u=w.units.get(g.flag),t=w.units.get(fg.flag),f=[Math.cos(u.yaw),0,Math.sin(u.yaw)];
 fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul(f,40000));t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];R.orderGroup(w,fg.id,{type:'hold'});R.orderGroup(w,g.id,{type:'hold'});t.p.aa=0;t.p.aaArcs=[0,0,0,0,0,0];
 const wing=[...w.wings.values()][0],q=[...w.squads.values()][0];if(!R.orderWing(w,wing.id,{type:'strike',target:t.id,approach})){process.stdout.write(craft+' not ordered\n');continue;}
 let outs=0,was=false,last=wing.phase,ev=[],maxR=0,h=null;
 for(let s=0;s<600;s+=.25){if(move){t.pos=C.add(t.pos,C.mul([Math.cos(t.yaw),0,Math.sin(t.yaw)],move*.25));}R.tick(w,.25);if(!!wing.ipOut&&!was)outs++;was=!!wing.ipOut;if(wing.phase!==last){ev.push(s.toFixed(0)+wing.phase[0]+(wing.phase==='return'?'t':''));last=wing.phase;}
  if(q.state==='out'&&!q.ops){if(h){const a=Math.acos(Math.max(-1,Math.min(1,C.dot(h,q.h))))/.25;if(a>maxR)maxR=a;}h=q.h.slice();}else h=null;if(wing.phase==='return')break;}
 process.stdout.write([craft.padEnd(7),'target',move?'75 m/s':'still ',approach.padEnd(4),'| turns out',outs,'| phases',ev.join(' '),'| runs',q.runs,'| max turn rate in flight',maxR.toFixed(3),'of',q.drive.p.turnRate.toFixed(3)].join(' ')+'\n');}
