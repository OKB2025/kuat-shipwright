const ships=['cr90','nebulonb','arquitens','acclamator','munificent','providence','mc80home','venator','imperial'];
const D=Object.fromEntries(ships.map(k=>[k,require('./'+k+'.json')]));
const f=v=>Number(v).toPrecision(3);
// heat density of each non-PD gun now: W of heat per m3 of turret box
const all=[];for(const k of ships)for(const g of D[k].guns)if(!g.pd)all.push({k,g,q:(g.heatFrac||.05)*g.powerW/g.boxV});
all.sort((a,b)=>a.q-b.q);console.log('turret heat density W/m3 now: min',f(all[0].q),all[0].k,all[0].g.name,'| median',f(all[all.length>>1].q),'| max',f(all.at(-1).q),all.at(-1).k,all.at(-1).g.name);
const isdHeavy=D.imperial.guns.find(g=>/175TT 2連装重ターボ/.test(g.name));const qISD=isdHeavy.heatFrac*isdHeavy.powerW/isdHeavy.boxV;
const VIS=2000,PERGUN=1000;
for(const [label,qLim] of [['A: limit = highest now (no gun slower by hardware)',all.at(-1).q],['B: limit = ISD 175TT heavy turret',qISD]]){
 console.log('\n### '+label+'  q_lim='+f(qLim)+' W/m3');
 console.log('ship | guns(non-PD) | controlled | uncontrolled→2km | spare P (shields full) | spare (shields recharging) | Σ hw max W | rate × now (full / recharging) | heat-limited Σ W');
 for(const k of ships){const o=D[k],d=o.draw,G=o.guns.filter(g=>!g.pd).sort((a,b)=>b.powerW-a.powerW);const N=G.reduce((n,g)=>n+g.n,0);
  const bridgeRatio=Math.min(.5,Math.max(.25,o.bridgeVolume*.1/(Math.max(1,N)*PERGUN)));const cap=Math.floor(o.fireControlVolume/PERGUN+bridgeRatio*N);
  let left=cap,unc=[];for(const g of G){const c=Math.min(g.n,left);left-=c;if(g.n-c>0)unc.push((g.n-c)+'×'+g.name.slice(0,14)+'('+Math.round(g.rangeM/1000)+'→'+Math.min(g.rangeM,VIS)/1000+'km)');}
  const fixed=d.hotel+d.systems+d.dissipators,spare0=o.power-fixed,spare1=spare0-d.shields;
  const hw=G.reduce((n,g)=>n+g.n*Math.max(g.powerW,qLim*g.boxV/(g.heatFrac||.05)*0)+0,0);
  // hardware max power of each gun: heat it may take ÷ its heat share
  const hwOf=g=>qLim*g.boxV/(g.heatFrac||.05),Whw=G.reduce((n,g)=>n+g.n*hwOf(g),0),Wnow=G.reduce((n,g)=>n+g.n*g.powerW,0);
  const shipHeatW=o.dissipatorW/0.015,heatOther=d.hotel*1+o.power*0.04,Wheat=Math.max(0,(shipHeatW-heatOther)/0.05);
  const r=s=>Math.min(Whw,Math.max(0,s))/Wnow;
  console.log([k,N,Math.min(cap,N),unc.join(', ')||'-',f(spare0),f(spare1),f(Whw),f(r(spare0))+' / '+f(r(spare1)),f(Wheat)].join(' | '));}
}
// per gun class, B
console.log('\n### per gun, B: hardware max rate ÷ current rate');for(const k of ships)for(const g of D[k].guns)if(!g.pd){const m=qISD*g.boxV/(g.heatFrac||.05)/g.powerW;console.log(k,g.name,'×'+f(m));}
