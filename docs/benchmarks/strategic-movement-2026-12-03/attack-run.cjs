// usage: [CRAFT=xwing] [AP=bow] [DB=imperial] [SEED=13] node run.cjs <root> [n=12] [seconds=240]
const fs=require('fs'),path=require('path'),vm=require('vm');const root=process.argv[2],n=+process.argv[3]||12,T=+process.argv[4]||240,cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
const da=plain(D.venator),db=plain(D[process.env.DB||'imperial']);da.key='A';db.key='B';
const w=R.createWorld({mode:'test',region:'kuat',seed:+process.env.SEED||13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air:[{craft:process.env.CRAFT||'xwing',n,wingNo:1}]}],[{design:'B'}]]});
const gs=[...w.groups.values()],g=gs.find(g=>g.side===0),fg=gs.find(g=>g.side===1),u=w.units.get(g.flag),t=w.units.get(fg.flag),f=[Math.cos(u.yaw),0,Math.sin(u.yaw)];
fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul(f,40000));t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];R.orderGroup(w,fg.id,{type:'hold'});R.orderGroup(w,g.id,{type:'hold'});
const wing=[...w.wings.values()].find(x=>x.side===0),ok=R.orderWing(w,wing.id,{type:'strike',target:t.id,approach:process.env.AP||'bow'}),s=[...w.squads.values()].find(q=>q.side===0);
const hull=()=>+(t.hull??t.hp??t.hullHp??0),hp0=hull(),ph=[];let last='',broke=[],rej=[],maxInd=0,spread=0,turnMax=0,ms=0,k=0;const prev=new Map();
for(let tm=0;tm<T;tm+=.25){const had=!!s.ind,t0=process.hrtime.bigint();R.tick(w,.25);ms+=Number(process.hrtime.bigint()-t0)/1e6;k++;if(wing.phase!==last){ph.push(tm+':'+wing.phase);last=wing.phase;}
 if(!had&&s.ind)broke.push(tm);if(had&&!s.ind){rej.push(tm);prev.clear();}
 if(s.ind){maxInd=Math.max(maxInd,s.ind.length);for(const c of s.ind){spread=Math.max(spread,C.len(C.sub(c.pos,s.pos)));const h=prev.get(c.id);if(h)turnMax=Math.max(turnMax,Math.acos(Math.max(-1,Math.min(1,C.dot(h,c.f))))/.25);prev.set(c.id,c.f.slice());}}}
console.log(JSON.stringify({ok,phases:ph.slice(0,14).join(' '),broke:broke.slice(0,5),rejoined:rej.slice(0,5),maxInd,spreadM:+spread.toFixed(0),turnMax:+turnMax.toFixed(3),left:s.n,state:s.state,downs:(s.downs||[]).map(d=>d.why).join(','),runs:s.runs||0,dmg:+(s.dmg||0).toExponential(3),targetHull:[+hp0.toExponential(3),+hull().toExponential(3)],meanMs:+(ms/k).toFixed(2)}));
