#!/usr/bin/env node
// The prints of the bundled ships' models (data/examples/manifest.json: shapes; data/fleet.js: YardFleetData.shapes).
//
//   node scripts/example-shapes.cjs [--keys a,b] [--jobs 4]     work the prints out again and store the ones that changed, with the finished models that belong to them
//   node scripts/example-shapes.cjs --keys a,b --add           the same, and their models come with the game from now on (of the ships that the automatic fleets sail they do anyway: autoShips)
//   node scripts/example-shapes.cjs --pictures a,b [--jobs 4]   the models of vehicles and landing craft, as a landing shows them (without keys: all that data/examples/models.json has)
//   node scripts/example-shapes.cjs --check [--keys a,b]        only compare
//
// 2026-12-28 (docs/kept-models-2026-12-28.md) A device keeps the finished model of a bundled ship for as long as its print stands, whatever else a release changes. A print is taken over all that the game's Worker answers of the
// ship but its figures (js/engine.js exampleShape): so after a change of what a ship looks like, or of its design, run this; the tests (tests/example-shapes-*.cjs) name the ships it is due for.
// Each ship is built in a process of its own (5 to 100 s).
// 2026-12-31 (docs/battle-opening-memory-2026-12-31.md) The finished model itself is stored beside the design (data/examples/<key>/model.bin.gz, js/engine.js packModel), so that no phone has to make it in the middle of a battle.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),zlib=require('node:zlib'),crypto=require('node:crypto'),{spawn}=require('node:child_process');
const F=require('./example-files.cjs'),G=require('./update-ship-examples.cjs');
const gunzip=f=>JSON.parse(zlib.gunzipSync(fs.readFileSync(f)).toString('utf8'));
// {key: print} of the ships asked for, with one loaded game.
// The file of a finished model: its shapes, and what the design it answers with has other than the design file (js/engine.js packModel, designPatch).
const modelFile=(E,geometry,raw,identity)=>{const design=E.designPatch(raw,JSON.parse(identity));return Buffer.from(E.packModel({geometry,...(design?{design}:{})},b=>zlib.gzipSync(b,{level:9}).length));};
// finished(key, bytes): is given each one's model as a file.
function prints(root,keys,finished){
 const {C,data,E}=G.loadRuntime(root,{engine:true}),out={};
 for(const key of keys){
  const row=data.designs[key],b=data.blueprints[key];if(!row||!b?.url)throw Error('Not a bundled ship: '+key);
  const raw=gunzip(path.join(root,b.url)),d=C.applyVariant(C.deserialize(structuredClone(raw)),b.variant||null);delete d.consolidatedParts;C.remount(d,{keepFitPose:true});C.syncCompartments(d);
  const f=row.model.preparedFigures?gunzip(path.join(root,row.model.preparedFigures.url)):{profile:row.p};
  if(C.solidFault())throw Error(key+': the library for solids did not run; its print would be of the older calculation');
  out[key]=crypto.createHash('sha256').update(E.exampleShape(d,f,finished&&(m=>finished(key,modelFile(E,m.geometry,raw,m.identity))))).digest('hex').slice(0,16);
 }
 return out;
}
// The model of a vehicle or a landing craft as a landing shows it: the bytes of its file.
function picture(root,key){
 const {C,data,E}=G.loadRuntime(root,{engine:true}),b=data.blueprints[key];if(!b?.url||data.designs[key])throw Error('Not a bundled vehicle or craft: '+key);
 const raw=gunzip(path.join(root,b.url)),d=C.applyVariant(C.deserialize(structuredClone(raw)),b.variant||null);delete d.consolidatedParts;C.remount(d,{keepFitPose:true});C.syncCompartments(d);if(C.solidFault())throw Error(key+': the library for solids did not run');
 const serial=C.serialize(d);return modelFile(E,E.pictureModel(d,serial),raw,JSON.stringify(serial));
}
const pictureKeys=root=>Object.entries(F.readModels(root)).filter(([,m])=>m.picture).map(([k])=>k);
function storePictures(root,got,file){
 const list=F.readModels(root),ships=F.readManifest(root).ships,changed=[];
 for(const key of got){const bytes=fs.readFileSync(file(key)),to=path.join(root,F.modelPath(key)),old=fs.existsSync(to)?fs.readFileSync(to):null;if(!old||!zlib.gunzipSync(old).equals(zlib.gunzipSync(bytes))){fs.writeFileSync(to,bytes);changed.push(key);}
  list[key]={sha256:F.sha(fs.readFileSync(to)),of:ships[key].design.blueprintSha256,picture:true};}
 F.writeModels(root,list);return changed.sort();
}
const shipKeys=root=>Object.keys(F.loadFleet(root).designs).sort();
// models: the directory that the packed models go to (<key>.gz).
async function all(root,keys,jobs,models=null,what='--worker'){
 const left=[...keys],out={},one=key=>new Promise((resolve,reject)=>{const p=spawn(process.execPath,[__filename,what,key,...(models?['--models',models]:[])],{env:{...process.env,KS_TEST_ROOT:root}});let o='',e='';p.stdout.on('data',b=>o+=b);p.stderr.on('data',b=>e+=b);p.on('close',code=>{const m=/^print ([a-f0-9]{16})$/m.exec(o);code||!m?reject(Error(key+': '+(e||o).slice(0,600))):resolve(m[1]);});});
 await Promise.all(Array.from({length:Math.min(jobs,left.length)},async()=>{while(left.length){const k=left.shift();out[k]=await one(k);process.stderr.write(k+' '+out[k]+'\n');}}));return out;
}
<<<<<<< HEAD
// The designs whose print takes minutes each: a test file each (tests/example-shapes-deathstar-2026-12-31.cjs and the like), so that the one of all the others stays within its time.
const HEAVY=['deathstar','deathstar_guns'];
module.exports={HEAVY,prints,shipKeys,all};
=======
// The ships of the automatic fleets and flotillas, by the lists of js/app.js (VOY_FLEET_DOCTRINE, VOY_ROLE_TF, VOY_FLOTILLAS, VOY_ERA_FLEET). Their models come with the game, and those of the ships that data/examples/models.json names besides;
// any other ship's is made on the device, as all were: what is published has a limit (docs/battle-opening-memory-2026-12-31.md).
function autoShips(root){
 const lines=fs.readFileSync(path.join(root,'js/app.js'),'utf8').split('\n'),ships=new Set(shipKeys(root)),out=new Set();
 for(const [i,l] of lines.entries()){if(!/^const VOY_(FLEET_DOCTRINE|ROLE_TF|FLOTILLAS|ERA_FLEET)\b/.test(l))continue;let end=i;while(!/^\};/.test(lines[end])&&!(end===i&&/;\s*$/.test(l)))end++;for(const m of lines.slice(i,end+1).join('\n').replace(/\/\*[^]*?\*\/|^\s*\/\/.*$/gm,'').matchAll(/[a-z][a-z0-9_]+/g))if(ships.has(m[0]))out.add(m[0]);}
 return [...out].sort();
}
// The models beside the prints: the files whose content is another are written, and the list of them (data/examples/models.json) goes with the prints. A ship that is gone takes its model along.
function storeModels(root,ships,got,file,add=false){
 const list=F.readModels(root),auto=new Set(autoShips(root)),changed=[];for(const key of Object.keys(list))if(!list[key].picture&&!ships.includes(key)){fs.rmSync(path.join(root,F.modelPath(key)),{force:true});delete list[key];}
 for(const [key,shape] of Object.entries(got)){if(!add&&!list[key]&&!auto.has(key))continue;const bytes=fs.readFileSync(file(key)),to=path.join(root,F.modelPath(key)),old=fs.existsSync(to)?fs.readFileSync(to):null;
  if(!old||!zlib.gunzipSync(old).equals(zlib.gunzipSync(bytes))){fs.writeFileSync(to,bytes);changed.push(key);}list[key]={sha256:F.sha(fs.readFileSync(to)),shape};}
 F.writeModels(root,list);return changed.sort();
}
module.exports={prints,shipKeys,all,storeModels,autoShips,picture,pictureKeys,storePictures};
>>>>>>> r37
if(require.main===module)(async()=>{
 const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),args=process.argv.slice(2),opt=n=>{const i=args.indexOf(n);return i<0?null:args[i+1];};
 if(opt('--picture')){fs.writeFileSync(path.join(opt('--models'),opt('--picture')+'.gz'),zlib.gzipSync(picture(root,opt('--picture')),{level:9,mtime:0}));console.log('print '+'0'.repeat(16));return;}
 if(args.includes('--pictures')){const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ks-models-')),keys=(/^--/.test(opt('--pictures')||'--')?'':opt('--pictures')).split(',').filter(Boolean),of=keys.length?keys:pictureKeys(root);await all(root,of,Math.max(1,+opt('--jobs')||4),tmp,'--picture');const done=storePictures(root,of,k=>path.join(tmp,k+'.gz'));fs.rmSync(tmp,{recursive:true});F.assemble(root);console.log('models: '+(done.join(', ')||'every one stands')+'\nnow run node scripts/update-asset-manifest.cjs');return;}
 if(opt('--worker')){const to=opt('--models');console.log('print '+prints(root,[opt('--worker')],to&&((k,b)=>fs.writeFileSync(path.join(to,k+'.gz'),zlib.gzipSync(b,{level:9,mtime:0}))))[opt('--worker')]);return;}
 const ships=shipKeys(root),keys=(opt('--keys')||'').split(',').filter(Boolean),bad=keys.filter(k=>!ships.includes(k));if(bad.length)throw Error('Not a bundled ship: '+bad.join(', '));
 const tmp=args.includes('--check')?null:fs.mkdtempSync(path.join(os.tmpdir(),'ks-models-')),got=await all(root,keys.length?keys:ships,Math.max(1,+opt('--jobs')||4),tmp),manifest=F.readManifest(root),old=manifest.shapes||{},changed=Object.keys(got).filter(k=>got[k]!==old[k]).sort();
 if(args.includes('--check')){console.log(changed.length?'changed: '+changed.join(', '):'every print stands');process.exitCode=changed.length?1:0;return;}
 manifest.shapes=Object.fromEntries(ships.filter(k=>got[k]||old[k]).map(k=>[k,got[k]||old[k]]));F.writeManifest(root,manifest);const models=storeModels(root,ships,got,k=>path.join(tmp,k+'.gz'),args.includes('--add'));fs.rmSync(tmp,{recursive:true});F.assemble(root);console.log((models.length?'models: '+models.join(', ')+'\n':'')+(changed.length?'stored: '+changed.join(', ')+'\nnow run node scripts/update-asset-manifest.cjs':'every print stands'));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
