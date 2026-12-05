// Q-15: the strategic map's close pass (the hammerhead / CR-90 duel of strategic-ram-pass test 4 and the audit's S-1), and three CR-90 on one:
// each tick the distance, the relative speed, the bearing's turn as each ship sees the other (rad/s), how far each main field lags the bearing
// (degrees), and the sinkings. Run: node cross-probe.cjs <repo root> <scene: duel|three> [seconds]
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.argv[2]),scene=process.argv[3]||'duel',T=+(process.argv[4]||120),cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
const da=plain(D[scene==='duel'?'hammerhead':'cr90']),db=plain(D.cr90);da.key='A-'+(scene==='duel'?'hammerhead':'cr90');db.key='B-cr90';
const n=scene==='three'?3:1;
const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'c',tgs:[{name:'g',ships:Array.from({length:n},()=>({design:da.key}))}]}]},[{design:db.key}]]});
const g=[...w.groups.values()].find(g=>g.side===0),fg=[...w.groups.values()].find(g=>g.side===1),us=[...w.units.values()].filter(u=>u.side===0),t=w.units.get(fg.flag),u=w.units.get(g.flag);
fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul([Math.cos(u.yaw),0,Math.sin(u.yaw)],15000));t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];
R.orderGroup(w,fg.id,{type:'hold'});R.orderGroup(w,g.id,{type:'attack',target:t.id});
const rate=(a,b)=>{const r=C.sub(b.pos,a.pos),d=C.len(r),v=C.sub(b.velocity||[0,0,0],a.velocity||[0,0,0]),c=C.cross?C.cross(r,v):[r[1]*v[2]-r[2]*v[1],r[2]*v[0]-r[0]*v[2],r[0]*v[1]-r[1]*v[0]];return C.len(c)/(d*d);};
const lag=(a,b)=>{const f=a.shieldFace;if(!f)return null;const r=C.sub(b.pos,a.pos),d=C.len(r);return Math.acos(Math.max(-1,Math.min(1,C.dot(f,r)/d)))*180/Math.PI;};
const rows=[],sum={minD:Infinity,maxRelV:0,maxRate:0,maxLag:0,maxLagNear:0,sunk:[]};let seen=(w.events||[]).length;
for(let s=0;s<T;s+=.25){R.tick(w,.25);const time=+(s+.25).toFixed(2),E=(w.events||[]).slice(seen);seen=(w.events||[]).length;
 for(const e of E)if(/撃沈/.test(e.text||'')&&e.id)sum.sunk.push({t:time,id:e.id,text:e.text});
 for(const a of us){if(!R.alive(a)||!R.alive(t))continue;const d=C.len(C.sub(t.pos,a.pos)),rv=C.len(C.sub(t.velocity||[0,0,0],a.velocity||[0,0,0])),om=rate(a,t),la=lag(a,t),lt=lag(t,a);
  sum.minD=Math.min(sum.minD,d);sum.maxRelV=Math.max(sum.maxRelV,rv);sum.maxRate=Math.max(sum.maxRate,om);sum.maxLag=Math.max(sum.maxLag,la??0,lt??0);if(d<3000)sum.maxLagNear=Math.max(sum.maxLagNear,la??0,lt??0);
  if(Math.round(time*4)%4===0||d<1000)rows.push([time,a.id,Math.round(d),+rv.toFixed(1),+om.toFixed(4),la==null?null:+la.toFixed(1),lt==null?null:+lt.toFixed(1)]);}
 if(!R.alive(t)&&us.every(a=>!R.alive(a)))break;if(!R.alive(t)||us.every(a=>!R.alive(a)))break;}
sum.final=[...us,t].map(x=>({id:x.id,alive:R.alive(x),shield:x.shieldMax>0?+(x.shield/x.shieldMax).toFixed(3):null,armor:x.armor!=null?+(+x.armor).toFixed(3):null,secLost:(x.secLost||[]).length,modsDown:(x.mods||[]).filter(v=>!(v>0)).length}));sum.limitRadS=C.SHIELD_CROSS?C.SHIELD_CROSS.k*C.SHIELD_FIELD.faceTurnRad:null;sum.faceTurnRad=C.SHIELD_FIELD.faceTurnRad;sum.aliveAttackers=us.filter(a=>R.alive(a)).length;sum.targetAlive=R.alive(t);sum.time=w.time;
console.log(JSON.stringify({scene,sum,rows:rows.slice(-400)},null,0));
