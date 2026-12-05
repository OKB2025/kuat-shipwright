// Q-15 re-review: the strategic map duel (hammerhead on a holding CR-90, as q15-cross-probe duel); each tick in [t0,t1] the attacker's
// throttle (u.maneuver), the engines' acceleration now (acc) and rated (acc0), the wanted speed before and after the crossing cap, its speed,
// the distance. Run: node trace.cjs <root> <t0> <t1>
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.argv[2]),t0=+process.argv[3],t1=+process.argv[4],cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
const da=plain(D.hammerhead),db=plain(D.cr90);da.key='A-hammerhead';db.key='B-cr90';
const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'c',tgs:[{name:'g',ships:[{design:da.key}]}]}]},[{design:db.key}]]});
const g=[...w.groups.values()].find(g=>g.side===0),fg=[...w.groups.values()].find(g=>g.side===1),u=w.units.get(g.flag),t=w.units.get(fg.flag);
fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul([Math.cos(u.yaw),0,Math.sin(u.yaw)],15000));t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];
R.orderGroup(w,fg.id,{type:'hold'});R.orderGroup(w,g.id,{type:'attack',target:t.id});
const cap=C.shieldCrossCap;let cur=null;
C.shieldCrossCap=function(x,want){const out=cap.apply(this,arguments);if(x===u)cur={want:+C.len(want).toFixed(1),cap:+C.len(out).toFixed(1),capped:C.len(out)<C.len(want)-1e-6};return out;};
for(let s=0;s<t1;s+=.25){const pm=C.propulsionMotion(u),man=u.maneuver;R.tick(w,.25);
 if(w.time>=t0&&w.time<=t1){const d=C.len(C.sub(t.pos,u.pos));console.log(JSON.stringify({T:w.time,d:+d.toFixed(0),maneuver:man==null?null:+(+man).toFixed(3),acc:+pm.acc.toFixed(2),acc0:+pm.acc0.toFixed(2),...(cur||{want:null}),v:+C.len(u.velocity).toFixed(1),pass:u.pass?u.pass.phase:null}));}cur=null;}
