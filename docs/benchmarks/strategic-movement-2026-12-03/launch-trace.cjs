// Trace of a squadron from launch: its place in its carrier's frame each second until 20 s or its loss. Found 2026-12-03: every squadron launched by the
// Imperial I's main hangar door (recessed, facing forward; the example since 2026-11-24) was lost against its own hull as it came off the rail.
// usage: node launch-trace.cjs <root> [design=imperial] [craft=tie_ln]
const fs=require('fs'),path=require('path'),vm=require('vm');const root=process.argv[2],cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
const da=plain(D[process.argv[3]||'imperial']),db=plain(D.venator);da.key='A';db.key='B';
const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air:[{craft:process.argv[4]||'tie_ln',n:12,wingNo:1}]}],[{design:'B',air:[]}]]});
const gs=[...w.groups.values()],g=gs.find(g=>g.side===0),fg=gs.find(g=>g.side===1),u=w.units.get(g.flag),t=w.units.get(fg.flag),f=[Math.cos(u.yaw),0,Math.sin(u.yaw)];
fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul(f,60000));t.velocity=[0,0,0];R.orderGroup(w,fg.id,{type:'hold'});R.orderGroup(w,g.id,{type:'hold'});
const wing=[...w.wings.values()][0];R.orderWing(w,wing.id,{type:'strike',target:t.id});const s=[...w.squads.values()][0];
console.log('mouths',JSON.stringify((u.p.mouths||[]).map(m=>({p:m.p.map(x=>+x.toFixed(0)),n:m.n,o:m.o,d:m.d,sl:m.sl}))),'half',C.hullHalf(u.p).map(x=>+x.toFixed(0)));
for(let k=0;k<80;k++){R.tick(w,.25);const l=C.hullLocal(u,s.pos);if(k%4===3||s.state==='lost')console.log((k*.25+.25).toFixed(2),s.state,JSON.stringify(s.ops&&{k:s.ops.k,m:s.ops.m,ph:s.ops.ph}),'n',s.n,'local',l.map(x=>+x.toFixed(0)).join(','),'h',s.h.map(x=>+x.toFixed(2)).join(','),'v',C.len(s.vel||[0,0,0]).toFixed(0),wing.phase);if(s.state==='lost')break;}
