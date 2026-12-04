// Q-19 / Q-18: the audit's scene (an ISD 9 km off an MC80 home-one, two CR-90 and 12 X-wings, strategic map). For each ship: the ion stops
// (part, seconds given, when it came back), the refills started, sunk or not, over S seconds. Run: node isd-mc80.cjs <repo root> <seconds>
const fs=require('fs'),vm=require('vm'),path=require('path');const root=process.argv[2],S=+process.argv[3]||300;
const cx=vm.createContext({console:{log(){},warn(){},error(){}}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx);
const {C,R}=vm.runInContext('({C:Core,R:Rts})',cx),D=vm.runInContext('YardFleetData',cx).designs,plain=d=>JSON.parse(JSON.stringify(d));
const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:['mc80home','cr90','imperial'].map(k=>plain(D[k])),sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'mc80home',air:[{craft:'xwing',n:12}]},{design:'cr90'},{design:'cr90'}],[{design:'imperial'}]]});
const U=[...w.units.values()],home=U[0].sys;for(const g of w.groups.values())g.sys=home;U.filter(u=>u.side===1).forEach(u=>{u.sys=home;u.pos=C.add(U[0].pos,[9000,0,0]);});
const stops=[],back=[],refills=[],sunk=[];let seen=0,bridgeStop=null;
for(let t=0;t<S;t+=.25){R.tick(w,.25);for(;seen<w.events.length;seen++){const e=w.events[seen],u=w.units.get(e.id),who=u?u.design:'?';
 if(/イオンで停止/.test(e.text)){stops.push({t:e.t,who,text:e.text});}else if(/復旧$/.test(e.text))back.push({t:e.t,who,text:e.text});else if(/再充填開始/.test(e.text))refills.push({t:e.t,who});else if(/撃沈/.test(e.text))sunk.push({t:e.t,who,text:e.text});}
 if(U.every(u=>!R.alive(u))||U.filter(u=>u.side===1).every(u=>!R.alive(u))||U.filter(u=>u.side===0).every(u=>!R.alive(u)))break;}
const off=U.map(u=>({who:u.design,alive:R.alive(u),offNow:(u.ionOff||[]).map(x=>({part:u.p.modules[x.i].name,k:u.p.modules[x.i].k,until:+x.until.toFixed(1),left:+(x.until-w.time).toFixed(1),heldKt:+((u.ionSt?.J?.[x.i]||0)/C.ION_KT).toFixed(0),allowKt:+(C.ionAllowJ(u.p.modules[x.i])/C.ION_KT).toFixed(1)}))}));
const longest=stops.map(s=>({...s,sec:+(s.text.match(/（(\d+) 秒/)||[])[1]})).sort((a,b)=>b.sec-a.sec).slice(0,8);
console.log(JSON.stringify({time:w.time,stops:stops.length,back:back.length,longest,refills,sunk,off},null,1));
