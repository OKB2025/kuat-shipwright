// S-16/S-18 probe, as tests/strategic-air-fight.cjs meets two fleets: the ISD 60 km ahead of the MC80, facing it; all ordered to attack.
const fs=require('fs'),vm=require('vm'),path=require('path');const [root,seedArg,secArg,distArg,mode]=process.argv.slice(2),seed=+seedArg||13,secs=+secArg||300,dist=+distArg||60000;
const cx=vm.createContext({console:{log(){},warn(){},error(){}}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx);
const {C,R}=vm.runInContext('({C:Core,R:Rts})',cx),D=vm.runInContext('YardFleetData',cx).designs,plain=d=>JSON.parse(JSON.stringify(d));
const w=R.createWorld({mode:'test',region:'kuat',seed,sensors:false,designs:['mc80home','cr90','imperial'].map(k=>plain(D[k])),sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'mc80home',...(mode&&mode.includes('noair')?{}:{air:[{craft:'xwing',n:12}]})},{design:'cr90'},{design:'cr90'}],[{design:'imperial'}]]});
const U=[...w.units.values()],reb=U.filter(u=>u.side===0),emp=U.filter(u=>u.side===1),u0=reb.find(u=>u.design==='mc80home'),f=[Math.cos(u0.yaw),0,Math.sin(u0.yaw)];
for(const g of w.groups.values())if(g.side===1){g.sys=u0.sys;}
for(const t of emp){t.sys=u0.sys;t.pos=C.add(u0.pos,C.mul(f,dist));t.yaw=u0.yaw+Math.PI;t.velocity=[0,0,0];t.warp=null;t.jump=null;for(const q of w.squads.values())if(q.home===t.id){q.sys=u0.sys;q.pos=[...t.pos];}}
for(const u of reb){u.velocity=[0,0,0];R.orderUnit(w,u.id,{type:'attack',target:emp[0].id});}for(const u of emp){R.orderUnit(w,u.id,{type:"attack",target:u0.id});if(mode&&mode.startsWith("down")){u.shield=0;u.order={...u.order,shield:"hold"};}}
const st=u=>`${u.design}:${u.dead?'D('+u.fate+')':''}${u.out?'O':''} sh=${(u.shieldMax>0?u.shield/u.shieldMax:0).toFixed(2)} sec=${(u.secLost||[]).length} mods=${((u.mods||[]).reduce((a,b)=>a+b,0)/Math.max(1,(u.mods||[]).length)).toFixed(3)} ar=${(+u.armor).toFixed(3)}${u.localFieldTT?' lf='+u.localFieldTT.map(v=>v.toFixed(1)).join('/'):''}`;
const out=[];let tDead={};
for(let t=.25;t<=secs+1e-9;t+=.25){R.tick(w,.25);for(const u of U)if(u.dead&&tDead[u.id]==null)tDead[u.id]=t;if(Math.abs(t%30)<1e-6)out.push('t='+t+' d='+Math.round(C.len(C.sub(u0.pos,emp[0].pos)))+' '+U.map(st).join(' | ')+' || '+[...w.squads.values()].map(s=>s.craft+':'+s.n+':'+s.state).join(','));}
console.info(out.join('\n'));console.info('DEAD',JSON.stringify(Object.fromEntries(Object.entries(tDead).map(([k,v])=>[w.units.get(k).design+'/'+k,v]))));
