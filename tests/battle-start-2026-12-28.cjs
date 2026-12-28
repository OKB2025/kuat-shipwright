// 2026-12-28 (user「先に置いて計算はバックグランドで動かすようにして」, docs/battle-start-2026-12-28.md) A fleet battle begins from the figures that ship with the game, and a ship is drawn as its outer skin until its model has been
// made in the background. Before, the battle waited for the figures, the 3D model and the hit map of every class, one after another (130 s and more for nine ships, the first time after each release).
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{run}=require('./helpers/trial-page.cjs')(root),D=run('YardFleetData');
const prepared=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,`data/examples/${k}/prepared.json.gz`))).toString('utf8'));
run(`globalThis._asks=[];globalThis._answer=null;globalThis._was=YardEngineClient.request;`);
const page=async(answer,f)=>{run('_asks.length=0');run('globalThis').__answer=answer;run('YardEngineClient.request=async(type,q)=>{_asks.push([type,q.key,!!q.profileKnown,!!q.statsKnown]);return __answer(type,q);}');
 try{return await f();}finally{run('YardEngineClient.request=_was;voy.designs.clear();voy.pending.clear();voy.exReady=false;fleet.assets.clear();fleet.figures.clear();voyFiguresAsked.clear();');}};
const asks=()=>JSON.parse(run('JSON.stringify(_asks)')),shape=o=>JSON.parse(JSON.stringify(o));

test('an example goes into battle with the shipped figures, and its model is not asked for',async()=>{
 const key='gozanti',f=prepared(key),R=run('R'),C=run('C'),info=R.designInfo(f.displayStats,C.emptyDesignProfile(f.profile));
 const quick=await page((type,q)=>type==='figures'?{profile:f.profile,info,cls:f.displayStats.cls.name,planned:null}:assert.fail(type),async()=>{run('voyEnsureExamples()');assert.equal(run(`voyProfileStale(voyDesign('${key}'))`),true);
  assert.equal(await run(`voyRequireProfiles(['${key}'])`),true);assert.deepEqual(asks(),[['figures',key,false,false]]);assert.equal(run(`voyProfileStale(voyDesign('${key}'))`),false);return shape(run(`voyDesign('${key}')`));});
 // the same ship prepared with its model, as before
 const slow=await page(type=>type==='figures'?{profile:null}:{profile:f.profile,stats:f.displayStats,design:{},geometry:{meshes:{}},radial:null},async()=>{run('voyEnsureExamples()');assert.equal(await run(`voyRequireProfiles(['${key}'])`),true);assert.deepEqual(asks().map(a=>a[0]),['figures','fleet'],'figures that are not the current ones: the model is made and measured');return shape(run(`voyDesign('${key}')`));});
 for(const k of new Set([...Object.keys(quick),...Object.keys(slow)]))assert.deepEqual(quick[k]??null,slow[k]??null,k);
});
test('the model that follows takes the figures the battle already holds',async()=>{
 const key='gozanti',f=prepared(key);await page(type=>type==='figures'?{profile:f.profile,info:{len:1},cls:'',planned:null}:{profile:null,stats:null,design:{},geometry:{meshes:{}},radial:null},async()=>{run('voyEnsureExamples()');await run(`voyRequireProfiles(['${key}'])`);
  const a=await run(`fleetAsset('${key}',{lite:true})`);assert.equal(a.p,f.profile);assert.deepEqual(asks().at(-1),['fleet',key,true,true],'tens of megabytes are not sent twice');});
});
test('the stand-in is the skin the shots meet, or the height field, and leaves when the model comes',()=>{
 const G=run('Gfx'),C=run('C'),p=prepared('gozanti').profile,g=G.standGeometry(p),n=C.surfaceShell(p.surface).length;assert.ok(g.meshes.hull.geo.ni*3>=n,'every face of the skin');
 for(let a=0;a<3;a++)assert.ok(g.bounds[a+3]-g.bounds[a]>1);assert.ok(Math.abs(g.bounds[3]-g.bounds[0]-p.len)<p.len*.1,'as long as the ship');
 const {catalogOnly,...row}=D.designs.cr90.p,h=G.standGeometry(row),T=h.meshes.hull.geo,s=C.hullShape(row);assert.ok(T.ni>300);
 // closed: every edge of the height field's body is met from both sides
 const key=i=>[0,1,2].map(a=>T.pos[T.idx[i]*3+a].toFixed(3)).join(),E=new Map();for(let i=0;i<T.ni;i+=3)for(const [x,y] of [[0,1],[1,2],[2,0]]){const a=key(i+x),b=key(i+y);if(a===b)continue;E.set(a+'|'+b,(E.get(a+'|'+b)||0)+1);}
 let open=0;for(const [e,c] of E){const [a,b]=e.split('|');if((E.get(b+'|'+a)||0)!==c)open++;}assert.equal(open,0);
 let volume=0;for(let i=0;i<T.ni;i+=3){const v=[0,1,2].map(k=>Array.from(T.pos.subarray(T.idx[i+k]*3,T.idx[i+k]*3+3)));volume+=C.dot(v[0],C.cross(v[1],v[2]))/6;}assert.ok(volume>0,'its faces look outward');assert.ok(h.bounds[3]<=s.hx+1e-3&&h.bounds[4]<=s.hy+1e-3);
 const r=Object.create(G.CompatRenderer.prototype);r.fleetCache=new Map();assert.equal(r.standFleet('cr90',row),true);assert.equal(r.standFleet('cr90',row),false,'once');assert.deepEqual([...r.fleetCache.keys()],['stand:cr90']);
 r.loadFleet('cr90',{meshes:{},center:[0,0,0]});assert.deepEqual([...r.fleetCache.keys()],['cr90']);assert.equal(r.standFleet('cr90',row),false,'no stand-in beside the model');assert.equal(G.standGeometry({}),null);
});
test('the course of a fleet battle does not depend on which models have come',()=>{
 const R=run('R'),C=run('C'),keys=['cr90','hammerhead','dp20'],fly=maps=>{for(const k of keys)C.setHullRadial(k,maps?{nLon:360,nLat:180,r:new Float32Array(360*180).fill(400),R:400}:null);
  const us=keys.map((k,i)=>{const {catalogOnly,...p}=D.designs[k].p;return Object.assign(C.fleetUnit('u'+i,k,p,0),{pos:[i*60,0,0],yaw:.3*i,velocity:[5-5*i,0,0]});});
  const out=C.hullCollide(us,{joins:{},time:1,prev:u=>null,dt:.25});return JSON.stringify([out,us.map(u=>[u.pos,u.velocity])]);};
 const a=fly(false),b=fly(true);for(const k of keys)C.setHullRadial(k,null);assert.equal(a,b);
 const src=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),i=src.indexOf('const Rts = ');assert.ok(!/hullRadial|radial:/.test(src.slice(i,src.indexOf('const Ground',i)>0?src.indexOf('const Ground',i):undefined)),'the fleet battle asks for no model\'s hit map');
});
