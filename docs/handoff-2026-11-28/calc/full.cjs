// All the spare reactor power goes into the guns firing now (in proportion to each gun's power today); nothing holds a turret back.
// The share of the input lost as heat rises with the turret's heat: w(f) = w0 + (WMAX - w0) f^2. The turret sheds r V f (model volume).
// If the turret cannot shed its loss even full (P w(1) > r V), it sits at f = 1 and the rest of its heat spills into the ship's
// whole-vessel heat (the converters: rated heat ≈ dissipatorW / disPowerK .015). Spill beyond the converters' spare fills the ship store.
// usage: node full.cjs [WMAX=.5] [ionoff]
const TT=4.184e21,COMP=.1,WMAX=+(process.argv[2]||.5),w=(w0,f)=>w0+(WMAX-w0)*f*f,f3=v=>Number(v).toPrecision(3);
const ships=['cr90','nebulonb','arquitens','acclamator','munificent','providence','mc80home','venator','imperial'];
const D=Object.fromEntries(ships.map(k=>[k,require('./'+k+'.json')]));const MV=require('./meshvol.json'),vol=g=>MV[g.k].byComponentM3??MV[g.k].meshM3;
const ref=D.imperial.guns.find(g=>/175TT 2連装重ターボ/.test(g.name)),r=ref.powerW*w(ref.heatFrac,.5)/(vol(ref)*.5);
for(const k of ships){const o=D[k],d=o.draw,spare=o.power-d.hotel-d.systems-d.dissipators;
 const G=o.guns.filter(g=>!g.pd&&!(process.argv[3]==='ionoff'&&(g.ion||0)>0)),Wt=G.reduce((n,g)=>n+g.powerW,0);
 const conv=o.dissipatorW/.015,otherHeat=d.hotel+o.power*.04,room=Math.max(0,conv-otherHeat);let spill=0,lost=0;const rows={};
 for(const g of G){const P=spare*g.powerW/Wt,V=vol(g),w0=g.heatFrac||.05;let f=null;for(let x=.0005;x<=1;x+=.0005)if(r*V*x/w(w0,x)>=P){f=x;break;}
  const loss=w(w0,f??1),heat=P*loss,shed=f==null?r*V:heat;if(f==null)spill+=heat-shed;lost+=heat;
  const E=(g.tt+(g.ion||0))/g.barrels*(1+COMP*g.rangeM/10000)*TT,every=E/(P/g.barrels*(1-loss));
  const key=g.name.slice(0,24);(rows[key]||(rows[key]={n:0,f:f??1,loss,every,today:g.cycle})).n++;}
 console.log(`\n== ${o.name}: spare ${f3(spare)} W all to the guns; lost as heat ${f3(lost)} W (${(100*lost/spare).toFixed(1)}%); turret heat spilling to the ship ${f3(spill)} W; ship converters spare ${f3(room)} W`+(spill>room?` → ship store (${f3(o.heatCapJ)} J) fills in ${f3(o.heatCapJ/(spill-room))} s`:''));
 for(const [kk,v] of Object.entries(rows))console.log(`   ${v.n} × ${kk}: turret heat ${v.f>=1?'FULL':v.f.toFixed(2)}, loss ${(100*v.loss).toFixed(1)}%, every ${f3(v.every)} s (today ${f3(v.today)} s)`);}
