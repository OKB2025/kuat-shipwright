// Q-15 debug: the strategic map duel; log u3's want before/after the crossing cap and after hullAvoid, and its velocity, near the close pass.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.argv[2]),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
const da=plain(D.hammerhead),db=plain(D.cr90);da.key='A-hammerhead';db.key='B-cr90';
const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'c',tgs:[{name:'g',ships:[{design:da.key}]}]}]},[{design:db.key}]]});
const g=[...w.groups.values()].find(g=>g.side===0),fg=[...w.groups.values()].find(g=>g.side===1),us=[...w.units.values()].filter(u=>u.side===0),t=w.units.get(fg.flag),u=w.units.get(g.flag);
fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul([Math.cos(u.yaw),0,Math.sin(u.yaw)],15000));t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];
R.orderGroup(w,fg.id,{type:'hold'});R.orderGroup(w,g.id,{type:'attack',target:t.id});
const cap=C.shieldCrossCap,avoid=C.hullAvoid;let log=[],cur=null;
C.shieldCrossCap=function(u,want,foes,acc,floors){const out=cap.apply(this,arguments);if(u.side===0){const f=foes[0],vf=f.velocity||[0,0,0],r=C.sub(f.pos,u.pos),d=C.len(r),v=C.sub(want,vf),sp=C.len(v),rv=C.dot(r,v),tc=rv/(sp*sp),miss=C.len(C.sub(r,C.mul(v,tc)));cur={sp:+sp.toFixed(1),rv:+(rv/d).toFixed(1),along:+(sp*tc).toFixed(0),miss:+miss.toFixed(0),t:w.time,want:want.map(x=>+x.toFixed(1)),cap:out.map(x=>+x.toFixed(1)),acc:+(+acc).toFixed(2),floors:floors?JSON.stringify(floors):null,pass:u.pass?u.pass.phase:null,ram:!!u.ram};}return out;};
C.hullAvoid=function(u){const out=avoid.apply(this,arguments);if(u.side===0&&cur&&cur.t===w.time){cur.avoid=out.map(x=>+x.toFixed(1));}return out;};
for(let s=0;s<60;s+=.25){R.tick(w,.25);const a=us[0];const d=C.len(C.sub(t.pos,a.pos));if(w.time>44.5&&w.time<48.6)log.push({...(cur||{}),T:w.time,d:+d.toFixed(0),vel:a.velocity.map(x=>+x.toFixed(1)),tv:(t.velocity||[0,0,0]).map(x=>+x.toFixed(1)),dy:+(a.pos[1]-t.pos[1]).toFixed(0)});cur=null;}
for(const r of log)console.log(JSON.stringify(r));
