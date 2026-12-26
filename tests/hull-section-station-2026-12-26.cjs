// 2026-12-26 (docs/hull-section-station-2026-12-26.md): a hull keeps its cross-sections by station, 4,000 to its length (secAt), and a hull with a trench in its side judged every point of a
// station by the section at the place of whichever point had been asked there first (v3InHull). What was in the ship so hung on the order of the questions, and with it the walls of the box round the
// machinery: an Imperial I weighed 865.8 t more when its fittings were mounted before its figures were worked out than when they were not. The station's own section answers now.
// Run: node --test tests/hull-section-station-2026-12-26.cjs
'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require('../scripts/update-ship-examples.cjs').loadRuntime(root),plain=v=>JSON.parse(JSON.stringify(v));
const L=1600,W=1000,H=260,STEP=L/4000,trench={id:90,side:'both',from:.05,to:.9,level:.5,height:18,depth:12,taper:false};
const profile=()=>({plan:'wedge',sec:'warship',L,W,H,bowW:.02,bowH:.1,stern:1,deckWidth:0,belt:.08,chineHeight:.5,keelWidth:0,bowFree:true,stations:[[0,1,1],[1,.02,.1]]});
// A wedge with a trench along its sides: old, the hull itself; else a hull that is a structure, as the bundled ships have it.
function wedge(old,trenches=[plain(trench)]){
 const s=C.newShip({...profile(),assembly:!old},'Wedge');s.parts=[];s.fits=[];s.hatches=[];if(old)s.trenches=trenches;
 else{s.hullStructureVersion=1;s.parts=[{id:1,k:'struct',form:'hull',yaw:0,pitch:0,roll:0,c:[L/2,H/2,0],s:[L,W,H],hullProfile:{...profile(),assembly:false},hullData:{cuts:[],trenches,solidCuts:[],subs:[],hatches:[]}}];}
 s.nextId=100;return s;
}
// Three places in each station (its two ends and its middle), at heights and widths about the sloping skin and the trench's wall.
const points=[];for(let k=400;k<3600;k+=97)for(const at of [-.45,0,.45])for(const y of [60,100,128,150,200])for(let i=0;i<24;i++){const x=(k+at)*STEP,half=W/2*(1-x/L*.98);points.push([x,y,half*(i+.5)/24],[x,y,-(half-12+i*.5+.01)]);}
// A trench counts in the stations it runs right through. Its ends fall within a station here (a station: 0.4 m): the hull is whole up to them and for the rest of that station, whoever asked first.
for(const split of [false,true])test(`where a trench${split?' with straight walls':''} ends within a station the hull is whole up to the end, and the order does not matter there either`,()=>{
 const from=.05+.13/4000,to=.9+.13/4000,s=()=>wedge(true,[{...plain(trench),from,to,...(split?{mode:'split'}:{})}]),wall=x=>-(C.sectionBase(s().hull,x).hw-6),ends=[from*L,to*L];
 const list=ends.flatMap(e=>[-1,-.5,-.2,-.05,-.001,0,.001,.05,.14,.5,1].map(d=>[e+d,H/2,wall(e+d)])),ask=l=>{const w=s(),m=new Map(l.map(q=>[q,C.insideOriginalEnvelope(w,q)]));return list.map(q=>m.get(q));};
 const there=ask(list);assert.deepEqual(ask(list.slice().reverse()),there);list.forEach((q,i)=>{const deep=Math.min(q[0]-ends[0],ends[1]-q[0]);if(deep<0)assert.equal(there[i],true,'outside the trench, '+q[0]);else if(deep>STEP)assert.equal(there[i],false,'in the trench, '+q[0]);});
});
for(const old of [false,true])test(`what lies in a hull with a trench does not hang on which point was asked first (${old?'the hull itself':'a hull structure'})`,()=>{
 const ask=list=>{const s=wedge(old),out=new Map(list.map(q=>[q,C.insideOriginalEnvelope(s,q)]));return points.map(q=>out.get(q));},there=ask(points),back=ask(points.slice().reverse());
 assert.ok(there.includes(true)&&there.includes(false),'points on both sides of the skin');assert.equal(there.filter((v,i)=>v!==back[i]).length,0,'answers that changed with the order');
 // one point at a time, each in a ship of its own
 for(let i=0;i<points.length;i+=997)assert.equal(ask([points[i]])[i],there[i]);
});
test('the walls of the box round the machinery, and the ship\'s mass and price, are the same whatever was asked before',()=>{
 const figures=before=>{const s=wedge(false);s.armor={hull:.5,cit:4};for(const [id,k,x] of [[20,'hyper',500],[21,'gen',900]])s.parts.push({id,k,c:[x,130,0],d:150});C.syncCompartments(s);for(const q of before)C.insideOriginalEnvelope(s,q);const S=C.computeStats(s);return plain({citArea:S.citArea,citWalls:S.citWalls,mass:S.mass,cost:S.cost});};
 const none=figures([]),there=figures(points),stations=Array.from({length:4001},(_,k)=>k*STEP),low=figures(stations.map(x=>[Math.max(0,x-.49*STEP),130,0])),high=figures(stations.map(x=>[Math.min(L,x+.49*STEP),130,0]));
 assert.ok(none.citArea>0);for(const f of [there,low,high])assert.deepEqual(f,none);
});
