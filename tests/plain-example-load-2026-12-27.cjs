// 2026-12-27 A browser whose Math.pow ends in another digit than Node's has another model key than the examples' figures were stored under (Chrome 158: C.weaponTraverseDegS of two turrets), so the engine works them out anew.
// An example without surface sections (the spaceport, CR90, Hammerhead) was then refused, though its figures had just been worked out: no such ship, and no spaceport, could be made ready there.
'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{run}=require('./helpers/trial-page.cjs')(root),D=run('YardFleetData');

test('an example whose stored figures the engine does not use is made ready with those it works out',async()=>{
 const key='orbital_spaceport',row=D.designs[key];assert.equal(row.p.catalogOnly,true);assert.equal(row.model.surface,false,'no surface sections');
 run(`globalThis._asked=[];globalThis._was=YardEngineClient.request;YardEngineClient.request=async(type,q)=>{_asked.push(q);const {catalogOnly,...p}=YardFleetData.designs[q.key].p;return q.statsOnly?{profile:_none?null:p,stats:{mass:1}}:{profile:null,stats:null,design:{},geometry:{meshes:{}},radial:null};};globalThis._none=false;`);
 try{
  const a=await run(`fleetAssetLoad('${key}',{lite:true})`);assert.equal(a.p.catalogOnly,undefined);assert.equal(a.p.len,row.p.len);assert.equal(run('fleet').assets.get(key),a);
  assert.deepEqual(JSON.parse(run('JSON.stringify(_asked.map(q=>[!!q.lite,!!q.statsOnly]))')),[[true,false],[false,true]],'asked for its figures once');
  // without any figures it is still refused, never sailed on the list's own row
  run(`fleet.assets.delete('${key}');_none=true;`);await assert.rejects(run(`fleetAssetLoad('${key}',{lite:true})`),/catalogue-only/);assert.equal(run('fleet').assets.has(key),false);
 }finally{run('YardEngineClient.request=_was;');}
});
