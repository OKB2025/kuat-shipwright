// Heat allowance by the turret's footprint (fm × wm of its model box) instead of its volume.
const ships=['cr90','nebulonb','arquitens','acclamator','munificent','providence','mc80home','venator','imperial'];
const D=Object.fromEntries(ships.map(k=>[k,require('./'+k+'.json')]));const f3=v=>Number(v).toPrecision(3);
const WMAX=.5,w=(w0,f)=>w0+(WMAX-w0)*f*f,foot=g=>g.dims[0]*g.dims[1];
const ref=D.imperial.guns.find(g=>/175TT 2連装重ターボ/.test(g.name));
const best=(g,r,size)=>{const w0=g.heatFrac||.05,P=f=>r*size*f/w(w0,f);let b=0;for(let f=.001;f<=1;f+=.001)b=Math.max(b,P(f)*(1-w(w0,f)));return b;};
const rV=ref.powerW*w(ref.heatFrac,.5)/(ref.boxV*.5),rA=ref.powerW*w(ref.heatFrac,.5)/(foot(ref)*.5);
console.log('ref footprint',f3(foot(ref)),'m2; rA',f3(rA),'W/m2');
console.log('ship | gun | footprint m2 | box m3 | TT/volley | heat now W/m2 | rate × now: by volume | by footprint | interval no gas s | interval with gas s');
const seen=new Set();
for(const k of ships)for(const g of D[k].guns){if(g.pd)continue;const id=k+g.name;if(seen.has(id))continue;seen.add(id);
 const w0=g.heatFrac||.05,now=g.powerW*(1-w0),bV=best(g,rV,g.boxV),bA=best(g,rA,foot(g)),E=now*g.cycle,ch=E/bA;
 console.log([k,g.name.slice(0,22),f3(foot(g)),f3(g.boxV),f3(g.tt+(g.ion||0)),f3(w0*g.powerW/foot(g)),f3(bV/now),f3(bA/now),f3(ch),f3(ch+(g.gasS||0))].join(' | '));}
