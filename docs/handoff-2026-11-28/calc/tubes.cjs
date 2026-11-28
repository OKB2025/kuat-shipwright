// Reactor power split among the gun tubes (barrels), + compression energy for range, + firing-heat loss that rises as the turret heats.
// usage: node tubes.cjs [compression share per 10 km = .1] [shields: full|charging]
const TT=4.184e21,ships=['cr90','nebulonb','arquitens','acclamator','munificent','providence','mc80home','venator','imperial'];
const D=Object.fromEntries(ships.map(k=>[k,require('./'+k+'.json')]));const MV=require('./meshvol.json');const f3=v=>Number(v).toPrecision(3);
const COMP=+(process.argv[2]??.1),SH=process.argv[3]||'full',WMAX=.5,w=(w0,f)=>w0+(WMAX-w0)*f*f;
// turret cooling: W per m3 of model volume per unit fill, as before (ISD 175TT heavy at today's power holds fill .5 on the upper branch)
const ref=D.imperial.guns.find(g=>/175TT 2連装重ターボ/.test(g.name)),vol=g=>MV[g.k].byComponentM3??MV[g.k].meshM3,r=ref.powerW*w(ref.heatFrac,.5)/(vol(ref)*.5);
console.log(`compression +${COMP*100}% of the bolt per 10 km of range; shields ${SH}; turret cooling ${f3(r)} W/m3 at full`);
for(const k of ships){const o=D[k],d=o.draw;const G=o.guns.filter(g=>!g.pd);const spare=o.power-d.hotel-d.systems-d.dissipators-(SH==='charging'?d.shields:0);
 const tubes=G.reduce((n,g)=>n+g.n*g.barrels,0);
 // each turret: its tubes' share, capped at the most it can take before heat runs away (the peak of rVf/w(f))
 const T=G.map(g=>{const w0=g.heatFrac||.05,V=vol(g);let peak=0,fp=0;for(let f=.001;f<=1;f+=.001){const P=r*V*f/w(w0,f);if(P>peak){peak=P;fp=f;}}return {g,w0,V,peak,fp,share:0};});
 // water-filling: split the spare equally per tube, a turret over its peak keeps its peak and the rest goes to the others
 let left=spare,open=T.slice();for(let it=0;it<50&&open.length;it++){const nt=open.reduce((n,t)=>n+t.g.n*t.g.barrels,0),per=left/nt;const over=open.filter(t=>per*t.g.barrels>t.peak-t.share/t.g.n*0);
  const capped=open.filter(t=>per*t.g.barrels>=t.peak);if(!capped.length){for(const t of open)t.share=per*t.g.barrels;break;}for(const t of capped){t.share=t.peak;left-=t.peak*t.g.n;}open=open.filter(t=>!capped.includes(t));}
 const used=T.reduce((n,t)=>n+t.share*t.g.n,0);console.log(`\n== ${o.name}: power used by the guns ${f3(used)} W = ${(100*used/spare).toFixed(0)}% of the spare`);
 console.log(`== ${o.name}: reactor ${f3(o.power)} W, spare ${f3(spare)} W = ${f3(spare/TT)} TT/s, ${tubes} tubes → ${f3(spare/TT/tubes)} TT/s per tube`);
 console.log('gun | n | tubes each | range km | bolt TT | + compression | turret W | fill | loss | shot every s (no heat) | shot every s (heat) | today s');
 const seen=new Set();for(const t of T){const g=t.g;if(seen.has(g.name))continue;seen.add(g.name);
  const bolt=(g.tt+(g.ion||0))/g.barrels,E=bolt*(1+COMP*g.rangeM/10000)*TT,P=t.share/g.barrels;
  // steady fill at this power: lower branch of P w(f) = r V f
  let fill=null;for(let f=.0005;f<=1;f+=.0005)if(r*t.V*f/w(t.w0,f)>=t.share){fill=f;break;}const loss=w(t.w0,fill??t.fp);
  console.log([g.name.slice(0,24),g.n,g.barrels,(g.rangeM/1000).toFixed(1),f3(bolt),'+'+f3(COMP*g.rangeM/10000*100)+'%',f3(t.share),f3(fill??t.fp),(loss*100).toFixed(1)+'%',f3(E/(P*(1-t.w0))),f3(E/(P*(1-loss))),f3(g.cycle)].join(' | '));}}
