// Q-15 three CR-90 on one: the events (collisions, sinkings) and the attackers' mutual distances near the loss. Run: node three-ev.cjs <root>
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.argv[2]),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
const da=plain(D.cr90),db=plain(D.cr90);da.key='A-cr90';db.key='B-cr90';
const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'c',tgs:[{name:'g',ships:Array.from({length:3},()=>({design:da.key}))}]}]},[{design:db.key}]]});
const g=[...w.groups.values()].find(g=>g.side===0),fg=[...w.groups.values()].find(g=>g.side===1),us=[...w.units.values()].filter(u=>u.side===0),t=w.units.get(fg.flag),u=w.units.get(g.flag);
fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul([Math.cos(u.yaw),0,Math.sin(u.yaw)],15000));t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];
R.orderGroup(w,fg.id,{type:'hold'});R.orderGroup(w,g.id,{type:'attack',target:t.id});
let seen=(w.events||[]).length;
const S0=new Map();const T=+(process.argv[3]||40);
for(let s=0;s<T;s+=.25){R.tick(w,.25);const E=(w.events||[]).slice(seen);seen=(w.events||[]).length;
 for(const e of E)if(w.time>T-5)console.log(w.time.toFixed(2),'EV',e.id||'',e.text);
 if(w.time>T-5)for(const x of us)if(R.alive(x)||x.fate)console.log(w.time.toFixed(2),'SEC',x.id,JSON.stringify((x.sec||x._sec||[]).map(q=>+(+q.s).toFixed(2))),'lost',JSON.stringify(x.secLost),'shield',x.shieldMax>0?(x.shield/x.shieldMax).toFixed(3):'-');
 if(w.time>=T-4){const ms=[...(w.missiles?.values?.()||w.missiles||[])];console.log(w.time.toFixed(2),'missiles',['u3','u4','u5'].map(id=>id+':'+ms.filter(m=>m.target===id).map(m=>(m.kind||m.k||'?')+'@'+(m.pos?C.len(C.sub(m.pos,(w.units.get(id)||{pos:[0,0,0]}).pos)).toFixed(0):'?')).join(',')).join(' '),'| fate',us.map(x=>x.id+':'+(x.fate||'')).join(' '));}if(false){const live=us.filter(x=>R.alive(x));const pair=[];for(let i=0;i<live.length;i++)for(let j=i+1;j<live.length;j++)pair.push(live[i].id+'-'+live[j].id+':'+C.len(C.sub(live[i].pos,live[j].pos)).toFixed(0));
  console.log(w.time.toFixed(2),'pairs',pair.join(' '),'| hp',us.map(x=>x.id+':'+(R.alive(x)?(x.shieldMax>0?(x.shield/x.shieldMax).toFixed(2):'-')+'/'+(+x.armor).toFixed(2)+'/pass='+(x.pass?x.pass.phase+x.pass.side:'')+'/v='+C.len(x.velocity).toFixed(0):'dead')).join(' '));}}
