// Charging efficiency falls as a turret's heat builds up.
// waste w(f) = w0 + (wmax - w0) f^2   (f: turret heat fill 0..1, w0: the gun's waste now)
// heat leaves the turret to the ship's cooling at R(f) = r V f   (V: turret box m3)
// steady state: P w(f) = r V f.  Useful charge = P (1 - w(f)).  r is set so the ISD 175TT heavy turret
// at today's power sits at f = 0.5.  cap = c V (J), c set so that turret holds 10 s of its steady heat.
const ships=['cr90','nebulonb','arquitens','acclamator','munificent','providence','mc80home','venator','imperial'];
const D=Object.fromEntries(ships.map(k=>[k,require('./'+k+'.json')]));const f3=v=>Number(v).toPrecision(3);
const WMAX=+(process.argv[2]||.5);const w=(w0,f)=>w0+(WMAX-w0)*f*f;
const ref=D.imperial.guns.find(g=>/175TT 2連装重ターボ/.test(g.name)),r=ref.powerW*w(ref.heatFrac,.5)/(ref.boxV*.5);
console.log('wmax',WMAX,'r =',f3(r),'W per m3 at full');
// for a gun: the power that holds fill f is P(f)=rVf/w(f); useful U(f)=P(1-w)
const rows=[];const seen=new Set();
for(const k of ships)for(const g of D[k].guns){if(g.pd)continue;const id=k+g.name;if(seen.has(id))continue;seen.add(id);
 const w0=g.heatFrac||.05,V=g.boxV,P=f=>r*V*f/w(w0,f),U=f=>P(f)*(1-w(w0,f));
 let best=0,bf=0;for(let f=.001;f<=1;f+=.001){const u=U(f);if(u>best){best=u;bf=f;}}
 // fill at today's power: solve P(f)=Pnow (P rises with f up to some point)
 let fn=null;for(let f=.0005;f<=1;f+=.0005)if(P(f)>=g.powerW){fn=f;break;}
 const eff=fn==null?null:1-w(w0,fn),usefulNow=g.powerW*(1-w0);
 rows.push([k,g.name.slice(0,22),fn==null?'over (heat runs away)':f3(fn),eff==null?'-':f3(eff),f3(best/usefulNow),f3(bf),f3(P(bf)/g.powerW)]);}
console.log('ship | gun | fill at today power | charge efficiency there | best sustained charge ÷ today | fill at best | power at best ÷ today');for(const x of rows)console.log(x.join(' | '));
