// Load of the strategic map's air model as it stands (squadrons as one body each): time per 0.25 s tick by the number of squadrons in the air.
// usage: node load-squads.cjs <root> <ships per side> <squadrons per ship> [seconds=120]
const fs=require('fs'),path=require('path'),vm=require('vm');const [root,nS='1',nQ='6',secs='120']=process.argv.slice(2),cx=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
const da=plain(D.venator),db=plain(D.imperial);da.key='A';db.key='B';
const air=(a,b)=>Array.from({length:+nQ},(_,i)=>({craft:i%2?a:b,n:12,wingNo:1+(i/4|0)}));
const ships=(d,a,b)=>Array.from({length:+nS},()=>({design:d,air:air(a,b)}));
const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[ships('A','ywing','xwing'),ships('B','tie_sa','tie_ln')]});
const gs=[...w.groups.values()],g=gs.find(g=>g.side===0),fg=gs.find(g=>g.side===1),u=w.units.get(g.flag),t=w.units.get(fg.flag),f=[Math.cos(u.yaw),0,Math.sin(u.yaw)];
fg.sys=u.sys;let k=0;for(const id of fg.units){const x=w.units.get(id);x.sys=u.sys;x.pos=C.add(C.add(u.pos,C.mul(f,60000)),[0,0,3000*k++]);x.yaw=u.yaw+Math.PI;x.velocity=[0,0,0];for(const sid of x.squads){const s=w.squads.get(sid);s.sys=u.sys;s.pos=x.pos.slice();}}
R.orderGroup(w,fg.id,{type:'hold'});R.orderGroup(w,g.id,{type:'hold'});
let ordered=0;for(const wg of w.wings.values()){const home=w.units.get(wg.home),tgt=home.side===0?t.id:u.id;if(R.orderWing(w,wg.id,{type:'strike',target:tgt}))ordered++;}
const ts=[];let peakOut=0,peakCraft=0;const t0=process.hrtime.bigint();
for(let s=0;s<+secs;s+=.25){const a=process.hrtime.bigint();R.tick(w,.25);ts.push(Number(process.hrtime.bigint()-a)/1e6);let o=0,c=0;for(const q of w.squads.values())if((q.state==='out'||q.state==='return')&&q.n>0){o++;c+=q.n;}if(o>peakOut)peakOut=o;if(c>peakCraft)peakCraft=c;}
ts.sort((a,b)=>a-b);const sum=ts.reduce((a,b)=>a+b,0),left=[0,1].map(sd=>[...w.squads.values()].filter(q=>q.side===sd).reduce((a,q)=>a+q.n,0));
console.log(JSON.stringify({ships:+nS*2,squads:w.squads.size,wingsOrdered:ordered+'/'+w.wings.size,peakSquadsOut:peakOut,peakCraftOut:peakCraft,craftLeft:left,ticks:ts.length,meanMs:+(sum/ts.length).toFixed(2),p50:+ts[ts.length>>1].toFixed(2),p95:+ts[Math.floor(ts.length*.95)].toFixed(2),maxMs:+ts.at(-1).toFixed(2),wallS:+(Number(process.hrtime.bigint()-t0)/1e9).toFixed(1)}));
