// Gun duels, base vs candidate: two ships attack each other from rest; reports winner, time, damage delivered.
// usage: node gunduel.cjs <root> <a> <t> <dist_m> [seeds=3] [seconds=900]
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const [root,ak,tk,distS,seedsS,secS]=process.argv.slice(2),dist=+distS,SEEDS=+(seedsS||3),SEC=+(secS||900);
const cx=vm.createContext({console:{log(){},warn(){},error:console.error}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),F0=vm.runInContext('YardFleetData',cx).designs,copy=x=>JSON.parse(JSON.stringify(x)),PO=process.env.PROFILES?Object.assign({},...process.env.PROFILES.split(',').map(f=>fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):{})):{},F=new Proxy(F0,{get:(o,k)=>PO[k]?{p:PO[k]}:o[k]});
const out=[];
for(let seed=1;seed<=SEEDS;seed++){
 const a=C.fleetUnit('a',ak,copy(F[ak].p),0),t=C.fleetUnit('t',tk,copy(F[tk].p),1);
 a.pos=[0,0,0];t.pos=[dist,0,(seed-2)*500];a.yaw=0;t.yaw=Math.PI;a.velocity=[0,0,0];t.velocity=[0,0,0];
 a.order={...a.order,type:'attack',target:'t',fire:true};t.order={...t.order,type:'attack',target:'a',fire:true};
 const b=C.fleetBattle([a,t],true);b.seed=seed;const dealt={a:0,t:0},n={a:0,t:0},first={a:null,t:null};let end=null;
 for(let s=0;s<SEC/0.25;s++){const sh=C.fleetTick(b,.25,{})||[];for(const q of sh){if(q.from in dealt&&!q.ff){dealt[q.from]+=(q.gun||0)*.25;n[q.from]++;if(first[q.from]==null)first[q.from]=b.time;}}
  if(a.dead||t.dead){end=b.time;break;}}
 const I=u=>+C.fleetIntegrity(u).toFixed(3),S=u=>u.shieldMax>0?+(u.shield/u.shieldMax).toFixed(3):0;
 out.push({seed,end,winner:a.dead&&t.dead?'both':a.dead?tk:t.dead?ak:'none',hull:{[ak]:I(a),[tk]:I(t)},shield:{[ak]:S(a),[tk]:S(t)},dealtTT:{[ak]:+dealt.a.toPrecision(4),[tk]:+dealt.t.toPrecision(4)},shots:{[ak]:n.a,[tk]:n.t},firstShot:{[ak]:first.a,[tk]:first.t}});
}
console.log(JSON.stringify({root,ak,tk,dist,runs:out}));
