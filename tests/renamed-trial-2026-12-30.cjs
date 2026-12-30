// 2026-12-30 (docs/renamed-trial-2026-12-30.md) A design that was given another name is flown from the ship that the Worker has: until then it was made all over again, by the Worker of the design screen and in one go.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const src=fs.readFileSync(path.join(__dirname,'worker-handover-2026-12-30.cjs'),'utf8'),kit=src.slice(src.indexOf('const root='),src.indexOf('const KEY=')).replace("require('./helpers","require('"+__dirname+"/helpers");
const {device,fixture,sig,engine}=new Function('require','process','__dirname','fs','path','vm','assert','performance','createHash',kit+';return {device,fixture,sig,engine};')(require,process,__dirname,fs,path,vm,assert,require('node:perf_hooks').performance,require('node:crypto').createHash);
const KEY=process.env.KS_KEY||'gozanti',copy=v=>JSON.parse(JSON.stringify(v));
test('another name: the same ship, its model, its figures under the new name; the next edit goes on from it',async()=>{
 const a=fixture(undefined);a.send({type:'build',id:1,key:KEY});const ship=JSON.parse((await a.until(m=>m.type==='built')).state);ship.saveId='mine';ship._client=true;a.send({type:'update',gen:1,designId:'mine',state:a.state(ship),what:['all'],reset:true,view:{}});
 const own=await a.until(m=>m.type==='stats'&&!m.early),now=JSON.parse(a.messages.filter(m=>m.state&&m.type!=='built').at(-1).state);if(own.deckHeatM3)now.deckHeatM3=own.deckHeatM3;const plain=copy(a.C.serialize(copy(now))),named={...plain,name:'暁の星'},ask=async(id,design,more={})=>{a.send({type:'fleet',id,design:copy(design),trial:true,lean:true,...more});const r=await a.until(m=>m.id===id);a.send({type:'trialEnd'});return r;};
 const was=await ask(20,plain),r=await ask(21,named);assert.equal(was.src,'editor');assert.equal(r.src,'editor');assert.equal(r.design.name,'暁の星');assert.equal(r.profile.name,'暁の星');assert.equal(sig(r.geometry),sig(was.geometry));
 const old=was.profile.name,back=v=>{const c=copy(v);(function go(o){for(const k of Object.keys(o||{}))if(o[k]==='暁の星')o[k]=old;else if(o[k]&&typeof o[k]==='object')go(o[k]);})(c);return JSON.stringify(c);};assert.equal(back(r.profile),JSON.stringify(copy(was.profile)));assert.equal(back(r.stats),JSON.stringify(copy(was.stats)));
 const b=fixture(undefined);b.send({type:'fleet',id:5,design:copy(named),statsOnly:true});const made=await b.until(m=>m.id===5);assert.equal(r.profile.name,made.profile.name);assert.equal(r.profile.craft?.name,made.profile.craft?.name,'as a ship made under that name');
 const changed=copy(named);changed.fits[0].p[0]+=.5;assert.notEqual((await ask(22,changed)).src,'editor','another ship is another ship');
});
