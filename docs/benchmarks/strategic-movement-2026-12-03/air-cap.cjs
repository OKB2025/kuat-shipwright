// usage: [MAX=480] [SQ=40] [DA=lucrehulk] [DB=lucrehulk] node cap.cjs <root> [seconds=240]
const fs=require('fs'),path=require('path'),vm=require('vm');const root=process.argv[2],T=+process.argv[3]||240,cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
if(process.env.LIST){console.log(Object.keys(D).join(' '));console.log(Object.keys(R.CRAFT).join(' '));process.exit();}
if(process.env.MAX!=null)R.RULES.airFightMax=+process.env.MAX;const SQ=+process.env.SQ||40,ca=process.env.CA||'vulture',cb=process.env.CB||'vulture';
const da=plain(D[process.env.DA||'lucrehulk']),db=plain(D[process.env.DB||'lucrehulk']);da.key='A';db.key='B';const rows=c=>Array.from({length:SQ},(_,i)=>({craft:c,n:12,wingNo:1+Math.floor(i/6)}));
const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air:rows(ca)}],[{design:'B',air:rows(cb)}]]});
const gs=[...w.groups.values()],g=gs.find(g=>g.side===0),fg=gs.find(g=>g.side===1),u=w.units.get(g.flag),t=w.units.get(fg.flag),f=[Math.cos(u.yaw),0,Math.sin(u.yaw)];
fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul(f,60000));t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];for(const q of w.squads.values())if(q.home===t.id){q.sys=u.sys;q.pos=[...t.pos];}
R.orderGroup(w,fg.id,{type:'hold'});R.orderGroup(w,g.id,{type:'hold'});const mid=C.add(u.pos,C.mul(f,30000));let ordered=0;for(const wing of w.wings.values())if(R.orderWing(w,wing.id,{type:'cap',point:mid,radius:8000}))ordered++;
const sq=[...w.squads.values()],ms=[];let maxAir=0,maxInd=0,maxIndSq=0,airAtMaxInd=0;
for(let tm=0;tm<T;tm+=.25){const t0=process.hrtime.bigint();R.tick(w,.25);ms.push(Number(process.hrtime.bigint()-t0)/1e6);let air=0,ind=0,isq=0;for(const q of sq){if(q.state==='out')air+=q.n;if(q.ind){ind+=q.ind.length;isq++;}}maxAir=Math.max(maxAir,air);if(ind>maxInd){maxInd=ind;maxIndSq=isq;airAtMaxInd=air;}}
ms.sort((a,b)=>a-b);const left=[0,1].map(s=>sq.filter(q=>q.side===s).reduce((n,q)=>n+q.n,0));
console.log(JSON.stringify({max:R.RULES.airFightMax,squadsPerSide:SQ,craftSetUp:sq.reduce((n,q)=>n+q.n0,0),wingsOrdered:ordered,maxCraftInAir:maxAir,maxCraftFlyingSingly:maxInd,inSquadrons:maxIndSq,craftInAirThen:airAtMaxInd,left,meanMs:+(ms.reduce((a,b)=>a+b,0)/ms.length).toFixed(1),p95:+ms[Math.floor(ms.length*.95)].toFixed(1),maxMs:+ms[ms.length-1].toFixed(1)}));
