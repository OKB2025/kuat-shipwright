#!/usr/bin/env node
// The prints of the bundled ships' models (data/examples/manifest.json: shapes; data/fleet.js: YardFleetData.shapes).
//
//   node scripts/example-shapes.cjs [--keys a,b] [--jobs 4]     work the prints out again and store the ones that changed
//   node scripts/example-shapes.cjs --check [--keys a,b]        only compare
//
// 2026-12-28 (docs/kept-models-2026-12-28.md) A device keeps the finished model of a bundled ship for as long as its print stands, whatever else a release changes. A print is taken over all that the game's Worker answers of the
// ship but its figures (js/engine.js exampleShape): so after a change of what a ship looks like, or of its design, run this; the tests (tests/example-shapes-*.cjs) name the ships it is due for.
// Each ship is built in a process of its own (5 to 100 s).
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const F=require('./example-files.cjs'),G=require('./update-ship-examples.cjs');
const gunzip=f=>JSON.parse(zlib.gunzipSync(fs.readFileSync(f)).toString('utf8'));
// {key: print} of the ships asked for, with one loaded game.
function prints(root,keys){
 const {C,data,E}=G.loadRuntime(root,{engine:true}),out={};
 for(const key of keys){
  const row=data.designs[key],b=data.blueprints[key];if(!row||!b?.url)throw Error('Not a bundled ship: '+key);
  const d=C.applyVariant(C.deserialize(gunzip(path.join(root,b.url))),b.variant||null);delete d.consolidatedParts;C.remount(d,{keepFitPose:true});C.syncCompartments(d);
  const f=row.model.preparedFigures?gunzip(path.join(root,row.model.preparedFigures.url)):{profile:row.p};
  if(C.solidFault())throw Error(key+': the library for solids did not run; its print would be of the older calculation');
  out[key]=crypto.createHash('sha256').update(E.exampleShape(d,f)).digest('hex').slice(0,16);
 }
 return out;
}
const shipKeys=root=>Object.keys(F.loadFleet(root).designs).sort();
async function all(root,keys,jobs){
 const left=[...keys],out={},one=key=>new Promise((resolve,reject)=>{const p=spawn(process.execPath,[__filename,'--worker',key],{env:{...process.env,KS_TEST_ROOT:root}});let o='',e='';p.stdout.on('data',b=>o+=b);p.stderr.on('data',b=>e+=b);p.on('close',code=>{const m=/^print ([a-f0-9]{16})$/m.exec(o);code||!m?reject(Error(key+': '+(e||o).slice(0,600))):resolve(m[1]);});});
 await Promise.all(Array.from({length:Math.min(jobs,left.length)},async()=>{while(left.length){const k=left.shift();out[k]=await one(k);process.stderr.write(k+' '+out[k]+'\n');}}));return out;
}
// The designs whose print takes minutes each: a test file each (tests/example-shapes-deathstar-2026-12-31.cjs and the like), so that the one of all the others stays within its time.
const HEAVY=['deathstar','deathstar_guns'];
module.exports={HEAVY,prints,shipKeys,all};
if(require.main===module)(async()=>{
 const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),args=process.argv.slice(2),opt=n=>{const i=args.indexOf(n);return i<0?null:args[i+1];};
 if(opt('--worker')){console.log('print '+prints(root,[opt('--worker')])[opt('--worker')]);return;}
 const ships=shipKeys(root),keys=(opt('--keys')||'').split(',').filter(Boolean),bad=keys.filter(k=>!ships.includes(k));if(bad.length)throw Error('Not a bundled ship: '+bad.join(', '));
 const got=await all(root,keys.length?keys:ships,Math.max(1,+opt('--jobs')||4)),manifest=F.readManifest(root),old=manifest.shapes||{},changed=Object.keys(got).filter(k=>got[k]!==old[k]).sort();
 if(args.includes('--check')){console.log(changed.length?'changed: '+changed.join(', '):'every print stands');process.exitCode=changed.length?1:0;return;}
 manifest.shapes=Object.fromEntries(ships.filter(k=>got[k]||old[k]).map(k=>[k,got[k]||old[k]]));F.writeManifest(root,manifest);F.assemble(root);console.log(changed.length?'stored: '+changed.join(', ')+'\nnow run node scripts/update-asset-manifest.cjs':'every print stands');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
