const {R,world,G,st}=require('./lib.cjs');const j=JSON.parse(process.argv[2]);
const F={e:'empire',r:'republic',c:'cis',n:'rebel'},V={a:{flow:{nodes:{w:{t:'when',k:'guns'}}}},b:{reserve:0},c:{lead:'guns'},d:{flow:{nodes:{w:{t:'when',k:'guns'}}},reserve:0,lead:'guns',loss:'hard'}}[j.cfg[2]],fd=f=>V&&R.cleanFleetDoctrine?{fleetDoctrine:R.cleanFleetDoctrine(V,F[f])}:{},w=world({A:j.A,B:j.B,fa:F[j.fa],fb:F[j.fb],d:j.d||140,seed:j.seed,extra:{s0:{staff:!!j.sa,...fd(j.fa),stance:j.sta?{kind:j.sta}:undefined},s1:{staff:!!j.sb,...fd(j.fb),stance:j.stb?{kind:j.stb}:undefined}}});
if(j.z)for(const u of w.units.values())u.pos[2]+=(u.side?1:-1)*j.z*1000;/* set off to the side */
if(j.sta)R.orderStance(w,0,{kind:j.sta},'plan');if(j.stb)R.orderStance(w,1,{kind:j.stb},'plan');
const a0=st(w,0),b0=st(w,1),wall=Date.now(),T=j.T||600;let B=null,air=0,gun=null,craft=null;const cards={},sys0=5,off=s=>{const g=[...w.groups.values()].filter(g=>g.side===s&&g.units.some(id=>R.fighting(w.units.get(id))));return g.length?g.filter(g=>g.relief?.st==='leave'||g.transit||!w.battles.has(g.sys)).length/g.length:0;};
for(let t=0;t<T&&!w.result&&Date.now()-wall<(j.wall||50000);t++){R.step(w,1);B=[...w.battles.values()][0]||B;
 let n=0;for(const s of w.squads.values())if(s.state==='out')n+=s.n;air=Math.max(air,n);
 if(gun==null)for(const u of w.units.values())if(u.firingAt&&!u.dead){const f=w.units.get(u.firingAt.id||u.firingAt);if(!f||!f.squads){}gun=Math.round(w.time);break;}}
for(const p of B?.played||[])cards[p.side+p.key]=(cards[p.side+p.key]||0)+1;
console.log(JSON.stringify({n:j.n,d:j.d,z:j.z||0,cfg0:j.cfg,cfg:(j.sa?1:0)+''+(j.sb?1:0),seed:j.seed,t:Math.round(w.time),a:+(st(w,0)/a0).toFixed(2),b:+(st(w,1)/b0).toFixed(2),win:w.result?.winner??null,air,gun,fled:[off(0),off(1)].map(x=>+x.toFixed(2)),cards:Object.keys(cards).join(' '),wall:Date.now()-wall}));
