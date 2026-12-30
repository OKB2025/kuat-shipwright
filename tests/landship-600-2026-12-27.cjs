// 2026-12-27 (user「陸上戦艦を作りたい人が現れたので地上兵器のサイズを最大600メートルまで拡大」; docs/landship-600-2026-12-27.md): vehicles of up to 600 m, and what a long one needs of the trial (js/app.js) and of the ground under it (js/gfx.js).
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{settled}=require('./helpers/small-walker.cjs'),trialOf=require('./helpers/walker-trial.cjs');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),flight=trialOf(root),{C,G,run,view,trial,step,look}=flight,plain=v=>JSON.parse(JSON.stringify(v)),read=f=>fs.readFileSync(path.join(root,f),'utf8');
// A box on wheels a twenty-fourth of its length across (25 m at 600 m): `axles` pairs of them, each with its arm to the body in an edit group of its own.
function longCar(L,{axles=6,d=L/24}={}){
 const s=C.newShip({...C.HULLS.block,L,W:L*.16,H:L*.1},'長い装輪車','vehicle');s.zoning='parts';s.zoningVersion=1;const low=d*.6;C.ensurePrimaryHull(s,{newDesign:true}).c=[L/2,low+L*.05,0];let id=s.nextId;const add=p=>{s.parts.push({id:id++,...p});return id-1;},z=L*.08+d*.35;
 add({k:'chargeStore',c:[L*.4,low+L*.05,0],d:L*.03,room:[L*.03,L*.03,L*.03]});add({k:'cockpit',c:[L*.6,low+L*.05,0],d:1.2,room:[1.2,1.2,1.2]});
 s.groups=Array.from({length:axles},(_,i)=>{const x=L*(.08+.84*i/(axles-1)),parts=[1,-1].flatMap(n=>[add({k:'wheel',c:[x,d/2,n*z],s:[d,d,d*.3],form:'cylinder',taper:0,exterior:true,surfaceNormal:[0,0,n]}),add({k:'struct',c:[x+d*.2,d*.7,n*(z-d*.35)],s:[d*.8,d*.3,d*.8],form:'box',taper:0,exterior:true})]);return {id:id++,parts,fits:[],groups:[]};});
 s.nextId=id;return settled(C,s);
}
const drive=async(s,ground,sec)=>{const own=G.landFloor;G.landFloor=(k,u,v)=>{const h=ground(u,v);return [h,h];};Object.assign(view,{gl:{},drawLand:()=>{},pland:{},land:null,city:null});trial.place='tatooine';
 try{const t=await flight.start(s,((d)=>({len:d[0],width:d[1],height:d[2]}))(C.computeStats(s).dims));trial.place=null;t.landUV=[0,0];run('trialReset()');look([1,0,0]);step(.5);const from=[...t.P],k=t.walk.w;let off=0;t.pedal={go:1};step(sec,{dt:1/10,each:()=>{off=Math.max(off,...k.feet.map(f=>Math.abs(f.y||0)));}});return {t,k,gone:C.len(C.sub(t.P,from)),off,warn:t.warn,field:t.field.r,uv:plain(t.landUV)};}finally{G.landFloor=own;flight.stop();trial.place=null;}};

test('a vehicle of 600 m stays one through a file, and the texts say so; its wheels carry it by the same rules as a small one\'s',()=>{
 const s=longCar(600),t=C.deserialize(plain(C.serialize(s)));assert.equal(C.shipClassOf(t).id,'vehicle');assert.equal(C.isCraft(t),false,'from 60 m the rules of ships hold');
 const f=C.rollFigures(s),W=C.MOTION.roll;assert.equal(f.wheels,12);assert.ok(Math.abs(f.speedMps-W.speed*Math.sqrt(12.5))<1e-6,'speed by the radius of its wheels');
 for(const file of ['index.html','js/lang-en.js','js/app.js'])assert.doesNotMatch(read(file),/全長 1\.5(?: m)?〜300 m|1\.5–300 m/,file);
 const range=C.shipClassRow('vehicle');assert.deepEqual([range.min,range.max],[1.5,600],'2026-12-30 the page of a new design writes the range of the kind itself; the old menu that spelled it out is gone');
});
test('it drives, and the open ground of its trial is as wide as its length or its guns ask; that of a shorter one is as before',async()=>{
 const flat=()=>300,big=await drive(longCar(600),flat,30);assert.ok(big.gone>900,big.gone+' m');assert.equal(big.warn,'');assert.equal(big.field,12000);
 assert.equal((await drive(longCar(300),flat,1)).field,7000);
 run('globalThis.was=[trial.p,trial.turrets]');try{const r=(len,reach)=>{flight.x.q={len,reach};return run('trial.p={len:q.len};trial.turrets=[{reach:q.reach}];[trialFieldR(),trialGroundReach()*Math.max(...TRIAL_GROUND_MARKS.at)+q.len]');};const [far,mark]=r(600,18e3);assert.ok(far>mark,`${far} m reaches past the mark at ${mark} m`);assert.equal(r(300,18e3)[0],7000);}finally{run('[trial.p,trial.turrets]=was');}
});
test('a ridge between its first and last wheels, higher than its wheels take up, stops a long vehicle; the lower one it goes over',async()=>{
 // the ridge lies across the way 1,000 m ahead: v grows against the way (as in the tests of the land)
 const s=longCar(600),r=12.5,limit=C.MOTION.roll.play*r,ridge=h=>(u,v)=>300+h*Math.exp(-(((-v-1000)/90)**2));
 const low=await drive(s,ridge(3),40),high=await drive(s,ridge(25),40);
 assert.ok(low.gone>1600,`${low.gone} m over the low one`);assert.ok(low.off<=limit,`${low.off} m`);
 assert.ok(high.gone<1000,`${high.gone} m: it halts before the high one`);assert.ok(high.warn,'and says why');assert.ok(high.off<=limit+.5,`no wheel hangs ${high.off} m off the ground`);
});
test('a long vehicle on small wheels never stands where it can go neither way: it starts on ground it can leave, and backs out of what it has rolled into',async()=>{
 const rugged=(u,v)=>300+(Math.hypot(u,v)<260?12*Math.cos(u/13)*Math.cos(v/13):0),t=await drive(longCar(300),rugged,20);assert.ok(Math.hypot(...t.uv)>100,`it starts ${t.uv} off the rugged ground`);assert.ok(t.gone>150,t.gone+' m');
 assert.deepEqual((await drive(longCar(300),()=>300,1)).uv,[0,0],'on good ground it starts where it did');assert.deepEqual((await drive(longCar(60),rugged,1)).uv,[0,0],'and a short one always');
 // the craters of Geonosis, as they are
 run(`SYSTEMS.geonosis={name:'geonosis',planet:{radius:6.12e6,kind:5},sun:[.7,.6,.3],floor:0}`);Object.assign(view,{gl:{},drawLand:()=>{},pland:{},land:null,city:null});trial.place='geonosis';const s=longCar(300,{axles:8,d:6}),D=C.computeStats(s).dims;
 try{const q=await flight.start(s,{len:D[0],width:D[1],height:D[2]});look([1,0,0]);const p=[...q.P];q.pedal={go:1};step(20,{dt:1/10});assert.ok(C.len(C.sub(q.P,p))>20);assert.ok(q.warn);const stop=[...q.P];q.pedal={brake:1};step(12,{dt:1/10});assert.ok(C.len(C.sub(q.P,stop))>20,'it backs out');}finally{flight.stop();trial.place=null;}
});
test('the ground worked out where no fine tile is drawn is kept, and is the same as worked out anew',()=>{
 const at=[[1,1234.5,-777.25],[2,-88000.1,41234.7],[4,15161,11248],[5,-3e5,77.7],[6,.5,.5],[8,96000,-96000]],a=at.map(p=>plain(G.landFloor(...p,null)));for(let i=0;i<17000;i++)G.landFloor(6,i*16,0,null)/* more points than are kept */;
 assert.deepEqual(at.map(p=>plain(G.landFloor(...p,null))),a);const fresh=trialOf(root).G;assert.deepEqual([...at].reverse().map(p=>plain(fresh.landFloor(...p,null))).reverse(),a);
 // places a whole number of tiles or of kinds apart do not share their point
 for(const k of [2,4,6])for(const [u,v]of [[1000,1000],[1000+1048576,1000],[1000,1000+1048576],[-1000,1000]]){const c=G.LAND.tile/G.LAND.cells,x=Math.floor(u/c)*c,z=Math.floor(v/c)*c;assert.ok(Math.abs(G.landFloor(k,x,z,null)[0]-G.landAt(k,x,z,c*.8))<1e-9,[k,u,v].join());}
});
