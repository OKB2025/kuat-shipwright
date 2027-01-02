'use strict';
// Use the same catalogue geometries and folded wing animation as flight. The
// flight controls only need the dimensions and performance in craft.json.
const {test} = require('node:test');
const fs = require('node:fs'), path = require('node:path'), z = require('node:zlib'), assert = require('node:assert/strict');
const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname,'..'));
const {x,run} = require('./helpers/trial-page.cjs')(root);
const read = file => fs.readFileSync(path.join(root,'data/examples',file));
const models = {};
function craft(key){
 if(!models[key]){
  x.d=JSON.parse(z.gunzipSync(read(key+'/design.json.gz')));
  models[key]={design:x.d,geometry:run('Gfx.fleetGeometry(C.deserialize(d),{trial:true})')};
 }
 return models[key];
}
const {trial,C,Gfx,World,P}=run('({trial,C,Gfx,World,P:SYSTEMS.lothal.planet})')
run('view={gl:{},pland:{},setFigures(){},drawLand(){}};toast=(t)=>window.lastToast=t;fxPuff=()=>{};sndAt=()=>{}')
for(const key of ['tie_ln_remodel','lambda_shuttle']) test(key+' can start on the strip, take off, approach, land and go around',()=>{
 const {design,geometry}=craft(key),art=JSON.parse(read(key+'/craft.json'))
 const [len,width,height]=art.dims,p={len,width,height,name:art.name,maxSpeed:art.craft.speed,turnRate:1.4,accel:art.craft.accelG*9.81},asset={key:'trial-real',design,geometry,p}
 function start(k) {
   Object.assign(trial,{asset,p,start:k,sysKey:'lothal',on:true,craft:true,ground:false,mode:'trial',low:true,chart:null,field:null,ruins:null,t:0,V:[0,0,0],vf:0,land:null,rig:null,landFold:null,swSolo:null,systemsUnit:null,battlePlan:null,foils:null,turrets:[],launchers:[],fx:[],disabled:false})
   run('Object.assign(trial,trialInitialPose(trialSys()));trialAirStep(null);trialLandBegin();trialFoilReset()')
   assert.equal(run('trialStartOpt().k'),k)
   assert.ok(run('trialLandButtonHTML()').includes('data-trial-cmd="land"'))
   assert.ok(!run("trialStarts().some(o=>o.k==='land')"))
 }
 function step(t=1){for(let i=0;i<t;i++){run('trialFoilStep(.05);trialLandMove(.05,false)')}}
 function stand(){
   assert.equal(trial.land?.phase,'stand',x.lastToast)
   assert.equal(trial.land.site.runway,true)
   const clearance=run('tv.len(trial.P)-trialSys().planet.radius-World.LOTHAL.level-.24-(trial.asset.geometry.center[1]-trial.asset.geometry.bounds[1]-trialFoilRise())')
   assert.ok(Math.abs(clearance)<.0001,'clearance '+clearance)
   assert.ok(run('!trial.foilUnit||trial.foilUnit.fo.d.every(v=>v===0)'))
   assert.equal(run('trialLandLabel()'),'離陸')
 }
 function up(){run('trialLandCommand()');step(430);assert.equal(trial.land,null);assert.ok(C.len(trial.P)-P.radius-World.LOTHAL.level>120);assert.ok(run('!trial.foilUnit||trial.foilUnit.fo.d.every(v=>v===1)'))}
 start('lothalRunway');step();stand()
 const {u,v}=trial.land.site
 assert.equal(run('trialLandFit')(u,v+20,0,true),null)
 assert.equal(run('trialLandFit')(u-100,v+30,0,true),null)
 up()
 run('view.city={}')
 start('lothalField');run('trialLandCommand()')
 for(let i=0;i<3000&&trial.land?.phase!=='stand';i++)step()
 stand()
 up()
 start('lothalField');run('trialLandCommand();trialLandMove(.05,false);trialLandCommand()');assert.equal(trial.land,null)
 if(key==='lambda_shuttle'){start('lothalField');run('trial.foilUnit.fo.jam[0]=true;trialLandCommand()');step();assert.equal(trial.land,null);assert.match(x.lastToast,/翼/)}
 start('lothalBase');run('trialLandCommand()');step();assert.equal(trial.land,null);assert.match(x.lastToast,/滑走路/)
 start('lothalRunway');run('trialChart();Gfx.cityWorld(2);Gfx.cityHit(trialRuins(true),[trial.chart.u,trial.chart.v,.24],[0,0,-1],600**3,false)');step();assert.equal(trial.land,null);assert.match(x.lastToast,/滑走路/)
 trial.sysKey='scarif';assert.equal(run('trialLandGear()'),null)
 start('lothalField');run('trialLandCommand()');step()
 assert.equal(trial.land?.phase,'fly')
 const {u:cx,v:cz}=trial.land.site
 Gfx.cityHit(run('trialRuins(true)'),[cx,cz,.24],[0,0,-1],600**3,false)
 step()
 assert.equal(trial.land,null)
 assert.match(x.lastToast,/滑走路/)
});

test('all 13 parking spots share two real assets, with folded wings and map damage',async()=>{
 const asked=[];
 x.pictureRequest=async(job,{key,picture})=>{
   asked.push([job,key,picture]);
   return craft(key);
 };
 run('YardEngineClient.request=pictureRequest');
 run('view.eye=()=>[0,0,0];view.fleetCache=new Map();view.loadFleet=(k,g)=>view.fleetCache.set(k,g);requestDraw=()=>{}');
 Object.assign(trial,{p:{len:20,width:13,height:8},ground:false,sysKey:'lothal',start:'lothalField',chart:null,ruins:null,land:null,field:null,battlePlan:null,low:true,V:[0,0,0]});
 run('Object.assign(trial,trialInitialPose(trialSys()));trialAirStep(null);trialChart()');
 const draw=run('lothalParkedDraw');
 assert.equal(draw().length,0);
 await new Promise(resolve=>setImmediate(resolve));
 const row=draw(), keys=Array.from(row,t=>t.key);
 assert.equal(keys.filter(k=>k==='apron:tie_ln_remodel').length,12);
 assert.equal(keys.filter(k=>k==='apron:lambda_shuttle').length,1);
 assert.equal(new Set(row.map(t=>t.id)).size,13);
 assert.deepEqual(Object.values(row.find(t=>t.apronKind===36).foils),[0,0]);
 assert.equal(run('view.fleetCache.size'),2);
 assert.ok(row.every(t=>t.pos.every(Number.isFinite)&&t.rot.every(Number.isFinite)));
 assert.equal(asked.length,2);
 assert.ok(asked.every(([job,k,pic])=>job==='fleet'&&models[k]&&pic));
 const S=trial.chart.land, first=Gfx.lothalParked(S,null,null)[0], t=first.tower;
 // The very same map and assets in the ground battle's local frame.
 const F=World.LOTHAL.airfield, flight=trial.P;
 Object.assign(trial,{ground:true,landS:S,landUV:[S.lothal[0]+F.x,S.lothal[1]+F.z],P:[0,P.radius+World.LOTHAL.level,0]});
 const ground=draw();
 assert.equal(ground.length,13);
 assert.deepEqual(Array.from(ground,q=>q.id),Array.from(row,q=>q.id));
 assert.ok(ground.every(q=>q.pos.every(Number.isFinite)&&Math.abs(q.pos[0])<160&&Math.abs(q.pos[2])<60));
 assert.equal(asked.length,2);
 Object.assign(trial,{ground:false,landS:null,landUV:null,P:flight});
 Gfx.cityWorld(P.kind);
 Gfx.cityHit(run('trialRuins(true)'),[t.u,t.v,.24+t.h*.6],[0,0,-1],600**3,false);
 assert.ok(!draw().some(q=>q.id==='apron-'+first.id));
 trial.sysKey='scarif';
 assert.equal(draw().length,0);
});

test('the runway start requires every landing foot, including its outer edge, to fit',()=>{
 const leg={x:0,z:20,rim:[[1,21]]},g={G:{legs:[leg]},legs:[leg],ok:true};
 Object.assign(trial,{sysKey:'lothal',asset:{_gear:g,geometry:{rig:{gear:g.G}}}});
 const available=()=>run("trialStarts().some(q=>q.k==='lothalRunway')");
 assert.equal(available(),true);
 leg.rim[0][1]=21.01;
 assert.equal(available(),false);
 assert.equal(run("trialStarts().some(q=>q.k==='land')"),true);
});
