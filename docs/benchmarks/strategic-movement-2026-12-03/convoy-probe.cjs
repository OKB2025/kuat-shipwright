// A convoy called through the game's own functions (requestConvoy) arrives where the enemy then appears: what its supply ships do. usage: node convoy-probe.cjs <root>
const fs=require('fs'),path=require('path'),vm=require('vm');const [root]=process.argv.slice(2),cx=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx);
const designs=Object.values(D).map(d=>({key:d.key,name:d.name,p:d.p,info:d.info}));
const tf=(role,keys)=>({name:role,role,formation:'abreast',ships:keys.map((k,i)=>({design:k,name:k+i,air:[]}))});
const w=R.createWorld({seed:3,designs,convoyMode:true,sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[{ctgs:[{name:'A',tgs:[tf('line',['imperial','arquitens'])]}]},{ctgs:[{name:'B',tgs:[tf('line',['nebulonb','cr90','cr90'])]}]}]});
const g=[...w.groups.values()].find(x=>x.side===0&&x.role==='line'),S=w.sector,sd=w.sides[0];
const far=S.systems.filter(x=>!sd.home.includes(x.id)&&R.routeCost(S,sd.start,x.id)<Infinity).sort((a,b)=>R.routeCost(S,sd.start,a.id)-R.routeCost(S,sd.start,b.id))[3];
for(let i=0;i<4*7200&&g.sys!==far.id;i++){if(!g.spool&&!g.transit&&g.sys!=null)R.orderJump(w,g.id,far.id);R.tick(w,R.TICK);}
for(const id of g.units){const u=w.units.get(id);for(const x of u.sec)x.s=x.max*.5;}for(let i=0;i<8;i++)R.tick(w,R.TICK);
const r=R.requestConvoy(w,g.id);if(!r.ok){console.log('no convoy',r.why);process.exit(0);}const cv=w.convoys.get(r.id),cg=w.groups.get(cv.gid);
for(let i=0;i<4*7200&&!(cg.sys===far.id&&!cg.transit);i++)R.tick(w,R.TICK);
const us=cg.units.map(id=>w.units.get(id)),ships=us.filter(u=>u.cargo!=null),esc=us.filter(u=>u.cargo==null);
console.log('convoy at',cg.sys,'phase',cv.phase,'ships',ships.map(u=>u.p.cls.role+'/'+u.name).join(','),'escorts',esc.length,'transport?',C.transportUnit?[ships.map(u=>C.transportUnit(u)),esc.map(u=>C.transportUnit(u))]:'n/a');
// the enemy group is put 20 km from the first supply ship
const fg=[...w.groups.values()].find(x=>x.side===1),s0=ships[0];fg.sys=far.id;fg.transit=null;fg.units.forEach((id,i)=>{const t=w.units.get(id);t.sys=far.id;delete t.warp;t.pos=C.add(s0.pos,[20000,0,(i-1)*1500]);t.velocity=[0,0,0];});
const foes=()=>[...w.units.values()].filter(t=>t.side===1&&t.sys===far.id&&R.alive(t)&&!t.out),near=u=>Math.round(Math.min(...foes().map(t=>C.len(C.sub(t.pos,u.pos)))));
for(let s=0;s<=300;s+=.25){R.tick(w,.25);if(s===90)console.log('side1:',[...w.units.values()].filter(t=>t.side===1).map(t=>[t.name,t.sys,R.alive(t),t.out||'',!!t.warp,t.p.cls.craft?'craft':'',Math.round(C.len(C.sub(t.pos,ships[0].pos)))].join('/')).join(' | '));if(s%30===0)console.log(s+'s','foes',foes().length,'battle',w.battles.has(far.id),'phase',cv.phase,'spool',!!cg.spool,'transit',!!cg.transit,'| supply ships:',ships.map(u=>R.alive(u)?(u.sys===far.id?`d=${foes().length?near(u):'-'} v=${C.len(u.velocity).toFixed(0)}${u.fleeing?' fleeing':''}${u.jump?' jump':''}`:'left'):'lost').join(' ; '),'| escorts:',esc.map(u=>R.alive(u)?(u.sys===far.id?`d=${foes().length?near(u):'-'}${u.fleeing?' fleeing':''}`:'left'):'lost').join(' ; '));}
