// Fire control and power by the guns that fire now.
// - control capacity: fire-control rooms + sensor domes, m3 per controlled turret set so the ISD controls exactly its 19 non-PD turrets
// - controlled turrets: the largest shot first; the rest fire by eye, out to VIS m
// - power: the spare reactor power goes to the turrets firing now, controlled ones first, each in proportion to its power today,
//   none above the most its turret takes before heat runs away (model-volume cooling, as tubes.cjs); what one cannot take goes on
// - a shot is the bolt + compression (COMP of it per 10 km of range); loss rises with turret heat (as tubes.cjs)
// usage: node control.cjs [distance m list, e.g. 15000,1500]
const TT=4.184e21,VIS=2000,COMP=.1,WMAX=.5,w=(w0,f)=>w0+(WMAX-w0)*f*f,f3=v=>Number(v).toPrecision(3);
const ships=['cr90','nebulonb','arquitens','acclamator','munificent','providence','mc80home','venator','imperial'];
const D=Object.fromEntries(ships.map(k=>[k,require('./'+k+'.json')]));const MV=require('./meshvol.json'),vol=g=>MV[g.k].byComponentM3??MV[g.k].meshM3;
const ref=D.imperial.guns.find(g=>/175TT 2連装重ターボ/.test(g.name)),r=ref.powerW*w(ref.heatFrac,.5)/(vol(ref)*.5);
const ctlVol=o=>(o.fireControlVolume||0)+(o.sensorVolume||0),isd=D.imperial,perTurret=ctlVol(isd)/isd.guns.filter(g=>!g.pd).length;
console.log('control: '+f3(perTurret)+' m3 (fire-control rooms + sensor domes) per controlled turret');
const dists=(process.argv[2]||'15000,1500').split(',').map(Number);
for(const k of ships){const o=D[k],d=o.draw,spare=o.power-d.hotel-d.systems-d.dissipators;
 const T=o.guns.filter(g=>!g.pd).map(g=>{const w0=g.heatFrac||.05,V=vol(g);let peak=0;for(let f=.001;f<=1;f+=.001)peak=Math.max(peak,r*V*f/w(w0,f));return {g,w0,V,peak};});
 const cap=Math.floor(ctlVol(o)/perTurret+1e-9);T.slice().sort((a,b)=>(b.g.tt+(b.g.ion||0))-(a.g.tt+(a.g.ion||0))).forEach((t,i)=>t.ctl=i<cap);
 console.log(`\n== ${o.name}: control ${f3(ctlVol(o))} m3 → ${Math.min(cap,T.length)} of ${T.length} turrets; spare ${f3(spare)} W`);
 for(const dist of dists){const firing=T.filter(t=>!(process.argv[3]==='ionoff'&&(t.g.ion||0)>0)&&dist<=(t.ctl?t.g.rangeM:Math.min(t.g.rangeM,VIS)));for(const t of T)t.share=0;let left=spare;
  for(const grp of [firing.filter(t=>t.ctl),firing.filter(t=>!t.ctl)]){let open=grp.slice();for(let it=0;it<60&&open.length&&left>0;it++){const W=open.reduce((n,t)=>n+t.g.powerW,0);const capped=open.filter(t=>left*t.g.powerW/W>=t.peak-t.share);if(!capped.length){for(const t of open)t.share+=left*t.g.powerW/W;left=0;break;}for(const t of capped){left-=t.peak-t.share;t.share=t.peak;}open=open.filter(t=>!capped.includes(t));}}
  const used=spare-left;console.log(`  at ${dist/1000} km: ${firing.length} turrets fire (${firing.filter(t=>t.ctl).length} controlled), power used ${(100*used/spare).toFixed(0)}%`);
  const rows={};for(const t of firing){const g=t.g;let fill=t.share>0?null:0;for(let f=.0005;f<=1&&fill==null;f+=.0005)if(r*t.V*f/w(t.w0,f)>=t.share)fill=f;const loss=w(t.w0,fill??.3),E=(g.tt+(g.ion||0))/g.barrels*(1+COMP*g.rangeM/10000)*TT,P=t.share/g.barrels;
   const key=g.name.slice(0,24)+(t.ctl?' [管制]':' [目視]');(rows[key]||(rows[key]={n:0,s:[],today:g.cycle})).n++;rows[key].s.push(E/(P*(1-loss)));}
  for(const [kk,v] of Object.entries(rows))console.log(`    ${v.n} × ${kk}: every ${f3(v.s.reduce((a,b)=>a+b,0)/v.s.length)} s (today ${f3(v.today)} s)`);}}
