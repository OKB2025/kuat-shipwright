// Three small ships under way as a task group are ordered onto a small ship: does the group's frame (tf.ref) brake while all of them fly passes? usage: node measure8.cjs <root>
const fs=require('fs'),path=require('path'),vm=require('vm');const [root]=process.argv.slice(2),cx=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
const da=plain(D.cr90),db=plain(D.gozanti);da.key='A';db.key='B';
const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'c',tgs:[{name:'g',formation:'abreast',ships:[{design:'A'},{design:'A'},{design:'A'}]}]}]},[{design:'B'}]]});
const g=[...w.groups.values()].find(g=>g.side===0),fg=[...w.groups.values()].find(g=>g.side===1),u=w.units.get(g.flag),t=w.units.get(fg.flag),us=g.units.map(id=>w.units.get(id)),f=[Math.cos(u.yaw),0,Math.sin(u.yaw)];
fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul(f,60000));t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];R.orderGroup(w,fg.id,{type:'hold'});
R.orderGroup(w,g.id,{type:'move',point:C.add(u.pos,C.mul(f,400000))});for(let s=0;s<60;s+=.25)R.tick(w,.25);
const ref0=g.tf.ref.slice();console.log('before the attack order: frame speed',Math.hypot(g.tf.vel[0],g.tf.vel[2]).toFixed(0),'m/s');
R.orderGroup(w,g.id,{type:'attack',target:t.id});
for(let s=0;s<=300;s+=.25){R.tick(w,.25);if(s%30===0)console.log(s+'s frame speed',Math.hypot(g.tf.vel[0],g.tf.vel[2]).toFixed(1),'frame moved',Math.round(C.len(C.sub(g.tf.ref,ref0))),'m | on a pass',us.filter(x=>x.pass).length,'of',us.filter(x=>R.alive(x)).length,'| target',R.alive(t)&&!t.out?'alive':'out','| ships from frame',us.filter(x=>R.alive(x)).map(x=>Math.round(C.len(C.sub(x.pos,g.tf.ref)))).join('/'));}
