// Heat allowance by the volume the turret model's mesh encloses (meshvol.json, sum over components), ISD 175TT heavy turret as reference.
const ships=['cr90','nebulonb','arquitens','acclamator','munificent','providence','mc80home','venator','imperial'];
const D=Object.fromEntries(ships.map(k=>[k,require('./'+k+'.json')]));const CT=require('./meshvol.json');const f3=v=>Number(v).toPrecision(3);
const WMAX=.5,w=(w0,f)=>w0+(WMAX-w0)*f*f,area=g=>CT[g.k].byComponentM3??CT[g.k].meshM3;
const ref=D.imperial.guns.find(g=>/175TT 2連装重ターボ/.test(g.name));
const best=(g,r,size)=>{const w0=g.heatFrac||.05,P=f=>r*size*f/w(w0,f);let b=0;for(let f=.001;f<=1;f+=.001)b=Math.max(b,P(f)*(1-w(w0,f)));return b;};
const rA=ref.powerW*w(ref.heatFrac,.5)/(area(ref)*.5),rV=ref.powerW*w(ref.heatFrac,.5)/(ref.boxV*.5),rB=ref.powerW*w(ref.heatFrac,.5)/(ref.dims[0]*ref.dims[1]*.5);
console.log('ref model volume',f3(area(ref)),'m3');console.log('ship | gun | model m3 | box footprint m2 | heat now W/m3 model | rate × now: volume | box footprint | model volume | interval no gas | with gas');
const seen=new Set(),dens=[];
for(const k of ships)for(const g of D[k].guns){if(g.pd)continue;const id=k+g.name;if(seen.has(id))continue;seen.add(id);
 const w0=g.heatFrac||.05,now=g.powerW*(1-w0),bA=best(g,rA,area(g)),ch=now*g.cycle/bA;dens.push(w0*g.powerW/area(g));
 console.log([k,g.name.slice(0,22),f3(area(g)),f3(g.dims[0]*g.dims[1]),f3(w0*g.powerW/area(g)),f3(best(g,rV,g.boxV)/now),f3(best(g,rB,g.dims[0]*g.dims[1])/now),f3(bA/now),f3(ch),f3(ch+(g.gasS||0))].join(' | '));}
dens.sort((a,b)=>a-b);console.log('spread of heat per model m3:',f3(dens.at(-1)/dens[0]),'x');
