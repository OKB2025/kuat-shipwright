const ships=['cr90','nebulonb','arquitens','acclamator','munificent','providence','mc80home','venator','imperial'];
const D=Object.fromEntries(ships.map(k=>[k,require('./'+k+'.json')]));const f3=v=>Number(v).toPrecision(3);
const WMAX=.5,w=(w0,f)=>w0+(WMAX-w0)*f*f;const ref=D.imperial.guns.find(g=>/175TT 2連装重ターボ/.test(g.name)),r=ref.powerW*w(ref.heatFrac,.5)/(ref.boxV*.5);
const seen=new Set();console.log('ship | gun | range km | gas s | cycle now s | gas share now | heat-model interval with gas s | without gas s | rate gain by dropping gas');
for(const k of ships)for(const g of D[k].guns){if(g.pd)continue;const id=k+g.name;if(seen.has(id))continue;seen.add(id);
 const gas=g.gasS||0,w0=g.heatFrac||.05,V=g.boxV,P=f=>r*V*f/w(w0,f),U=f=>P(f)*(1-w(w0,f));let best=0;for(let f=.001;f<=1;f+=.001)best=Math.max(best,U(f));
 // energy of one volley as today's mean useful power × cycle; charging at the best useful power takes E/best
 const E=g.powerW*(1-w0)*g.cycle,charge=E/best;
 console.log([k,g.name.slice(0,22),(g.rangeM/1000).toFixed(1),f3(gas),f3(g.cycle),(100*gas/g.cycle).toFixed(0)+'%',f3(charge+gas),f3(charge),'×'+f3((charge+gas)/charge)].join(' | '));}
