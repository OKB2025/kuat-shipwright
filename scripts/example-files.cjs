#!/usr/bin/env node
// Example files, one directory per example: the saved design, and for catalogue ships their combat data.
//
//   data/examples/<key>/design.json.gz  the saved design (gzip JSON), opened like a user's save
//   data/examples/<key>/combat.json     catalogue ships only: the fleet catalogue row (profile, figures,
//                                       price) computed from that design under the calculation model
//                                       named in row.model (profileVersion, costVersion, costSignature,
//                                       exampleProfileVersion) and bound to it by row.model.blueprintSha256
//   data/examples/<key>/prepared.json.gz  catalogue ships with surface sections only (2026-11-27): the whole profile and the
//                                       display statistics, worked out by the worker's own steps, so the game's
//                                       worker need not run the performance calculation to fly or fight the example
//                                       (js/engine.js loadPreparedFigures; bound to the row's model key and design checksum)
//   data/examples/<key>/craft.json      craft only (2026-12-20): the craft's figures as a squadron row keeps them
//                                       (Core.designCraftSnapshot less the design), bound to design.json.gz by
//                                       blueprintSha256; data/fleet.js carries them (blueprints[key].craft) so the game
//                                       offers a faction's bundled craft without building them (Rts factionCraftMix)
//   data/examples/<key>/ground.json     vehicles only (2026-12-26): what the ground battle needs of the design (Core.groundRecord),
//                                       bound to design.json.gz by blueprintSha256; data/fleet.js carries it (blueprints[key].ground)
//                                       since working a design's figures out takes too long at the game's start
//   data/examples/<key>/battle.json.gz  vehicles only (2026-12-26): what a strike on the design is worked out with in the ground battle (Core.vehicleBattleRecord: its
//                                       faces, plates, modules, legs and guns), bound to design.json.gz by blueprintSha256; the game fetches it when a ground battle
//                                       comes up (data/fleet.js names it: blueprints[key].battle)
//   data/examples/manifest.json         per example and per side: the SHA-256 of the file bytes (and of
//                                       the design JSON). No source-file hashes: an example does not depend
//                                       on the bytes of js/core.js, only on its own content.
//
// data/fleet.js, which the game loads, is assembled from these files (assemble()): the catalogue rows of
// the ships (designs) and the location and checksums of every example design (blueprints), craft and
// older sample designs included. scripts/refresh-examples.cjs regenerates the files with the authoring
// tool (Core.buildDesign) and rewrites only the files whose content changed.
//
// manifest.json also holds `variants` (2026-12-27): examples in another navy's colours, made of a listed example's own files (see assembled()).
//
//   data/examples/names.json            2026-12-30 (user「艦名の言語が統一されてないのと開発時の名称がそのまま入ってる(R○○など)」「英語で揃えて」): the name each example has on
//                                       the screen, by key: {name, short}, in English in both languages of the game. The design files keep the names they were handed over
//                                       with; assembled() puts these in the list, the catalogue rows and what is laid over an opened design (docs/example-names-2026-12-30.md)
//
//   data/examples/<key>/model.bin.gz    catalogue rows (2026-12-31): the finished 3D model (js/engine.js packModel), written by scripts/example-shapes.cjs together with the ship's print
//   data/examples/models.json           2026-12-31 by key: the SHA-256 of that file and the print it belongs to. A model whose print is no longer the ship's is not
//                                       named in data/fleet.js (nor one of a vehicle or a landing craft, `picture`, whose design is another now: `of`): the game then makes the model itself (docs/battle-opening-memory-2026-12-31.md)
//
//   node scripts/example-files.cjs --assemble   rebuild data/fleet.js from data/examples
//   node scripts/example-files.cjs --check      verify data/fleet.js and the files agree
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib'),vm=require('node:vm');
const DIRECTORY='data/examples',MANIFEST=DIRECTORY+'/manifest.json',FLEET='data/fleet.js';
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
const stable=value=>JSON.stringify(value,(key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.keys(item).sort().map(name=>[name,item[name]])):item);
const designPath=key=>DIRECTORY+'/'+key+'/design.json.gz',combatPath=key=>DIRECTORY+'/'+key+'/combat.json',preparedPath=key=>DIRECTORY+'/'+key+'/prepared.json.gz',craftPath=key=>DIRECTORY+'/'+key+'/craft.json',groundPath=key=>DIRECTORY+'/'+key+'/ground.json',battlePath=key=>DIRECTORY+'/'+key+'/battle.json.gz',modelPath=key=>DIRECTORY+'/'+key+'/model.bin.gz';
// The combat file holds the row without the design's location (the manifest and the assembly add it).
// sourceSha256 is dropped as well: rows are not tied to source-file hashes.
function combatRow(row){const {sourceSha256,preparedBlueprint,preparedFigures,...model}=row.model||{};return {...row,model};}
function combatBytes(row){return JSON.stringify(combatRow(row))+'\n';}
// mtime 0 keeps the archive bytes stable for the same design.
function designBytes(raw){return zlib.gzipSync(raw,{level:9,mtime:0});}
function readManifest(root){const file=path.join(root,MANIFEST);return fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{schemaVersion:2,built:null,ships:{}};}
function writeManifest(root,manifest){const ships=Object.fromEntries(Object.keys(manifest.ships).sort().map(k=>[k,manifest.ships[k]]));fs.mkdirSync(path.join(root,DIRECTORY),{recursive:true});fs.writeFileSync(path.join(root,MANIFEST),JSON.stringify({...manifest,schemaVersion:2,ships},null,1)+'\n');}
const modelsPath=root=>path.join(root,DIRECTORY,'models.json');
function readModels(root){const f=modelsPath(root);return fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):{};}
function writeModels(root,models){fs.writeFileSync(modelsPath(root),JSON.stringify(Object.fromEntries(Object.keys(models).sort().map(k=>[k,models[k]])),null,1)+'\n');}
function modelRows(root,shapes,ships){const out={};for(const [key,m] of Object.entries(readModels(root))){if(m.picture?m.of!==ships[key]?.design?.blueprintSha256:m.shape!==shapes[key])continue;if(sha(fs.readFileSync(path.join(root,modelPath(key))))!==m.sha256)throw Error('Model file does not match the list: '+key);out[key]={url:modelPath(key),sha256:m.sha256,...(m.picture?{picture:true}:{shape:m.shape})};}return out;}
function writeIfChanged(file,bytes){const old=fs.existsSync(file)?fs.readFileSync(file):null;if(old&&Buffer.compare(old,Buffer.from(bytes))===0)return false;fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,bytes);return true;}
// Store one example's freshly generated results. Returns which sides changed; an unchanged side is
// left exactly as it is (file and manifest entry).
function storeShip(root,manifest,key,{row,blueprintRaw,preparedRaw,listing,craftRaw,groundRaw,battleRaw}){
 const result={design:null,combat:null,prepared:null},entry=manifest.ships[key]||(manifest.ships[key]={});
 if(row){const bytes=combatBytes(row);result.combat=writeIfChanged(path.join(root,combatPath(key)),bytes)?'updated':'unchanged';entry.combat={sha256:sha(bytes)};}
 if(blueprintRaw){const raw=Buffer.isBuffer(blueprintRaw)?blueprintRaw:Buffer.from(blueprintRaw),jsonSha256=sha(raw),file=path.join(root,designPath(key));
  // Compare the design itself, so recompressing the same JSON never rewrites the file.
  let same=false;if(fs.existsSync(file)){try{same=sha(zlib.gunzipSync(fs.readFileSync(file)))===jsonSha256;}catch{}}
  if(!same){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,designBytes(raw));}result.design=same?'unchanged':'updated';
  const gz=fs.readFileSync(file);entry.design={sha256:sha(gz),jsonSha256,blueprintSha256:sha(stable(JSON.parse(raw.toString('utf8'))))};}
 // The prepared figures: written when given, removed when the ship's row is rewritten without them (no surface sections).
 if(preparedRaw){const raw=Buffer.isBuffer(preparedRaw)?preparedRaw:Buffer.from(preparedRaw),jsonSha256=sha(raw),file=path.join(root,preparedPath(key));
  let same=false;if(fs.existsSync(file)){try{same=sha(zlib.gunzipSync(fs.readFileSync(file)))===jsonSha256;}catch{}}
  if(!same){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,designBytes(raw));}result.prepared=same?'unchanged':'updated';
  entry.prepared={sha256:sha(fs.readFileSync(file)),jsonSha256};}
 else if(row&&preparedRaw===null){const file=path.join(root,preparedPath(key));if(fs.existsSync(file)){fs.rmSync(file);result.prepared='removed';}delete entry.prepared;}
 if(result.prepared===null)delete result.prepared;
 // 2026-12-20 what the game lists of the example, read from its design by scripts/refresh-examples.cjs (name, faction, length, class, craft).
 if(listing)entry.listing=listing;
 // 2026-12-20 a craft's figures (refresh-examples.cjs): written when given; a design that is no longer a craft loses them.
 if(craftRaw){const bytes=Buffer.isBuffer(craftRaw)?craftRaw.toString('utf8'):String(craftRaw),text=bytes.endsWith('\n')?bytes:bytes+'\n';result.craft=writeIfChanged(path.join(root,craftPath(key)),text)?'updated':'unchanged';entry.craft={sha256:sha(text)};}
 else if(blueprintRaw&&listing&&!listing.craft&&entry.craft){const file=path.join(root,craftPath(key));if(fs.existsSync(file)){fs.rmSync(file);result.craft='removed';}delete entry.craft;}
 // 2026-12-26 a vehicle's ground record, in the same way.
 if(groundRaw){const text=String(groundRaw).trimEnd()+'\n';result.ground=writeIfChanged(path.join(root,groundPath(key)),text)?'updated':'unchanged';entry.ground={sha256:sha(text)};}
 else if(blueprintRaw&&listing&&!listing.vehicle&&entry.ground){const file=path.join(root,groundPath(key));if(fs.existsSync(file)){fs.rmSync(file);result.ground='removed';}delete entry.ground;}
 // 2026-12-26 a vehicle's battle record, in the same way.
 if(battleRaw){const raw=Buffer.from(battleRaw),jsonSha256=sha(raw),file=path.join(root,battlePath(key));let same=false;if(fs.existsSync(file)){try{same=sha(zlib.gunzipSync(fs.readFileSync(file)))===jsonSha256;}catch{}}
  if(!same){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,designBytes(raw));}result.battle=same?'unchanged':'updated';entry.battle={sha256:sha(fs.readFileSync(file)),jsonSha256};}
 else if(blueprintRaw&&listing&&!listing.vehicle&&entry.battle){const file=path.join(root,battlePath(key));if(fs.existsSync(file)){fs.rmSync(file);result.battle='removed';}delete entry.battle;}
 return result;
}
function loadFleet(root){const cx=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(root,FLEET),'utf8'),cx);return vm.runInContext('YardFleetData',cx);}
// data/fleet.js from the per-example files: the catalogue rows, and every design file with its checksums.
function assembled(root){
 const manifest=readManifest(root),designs={},blueprints={};
 for(const key of Object.keys(manifest.ships).sort()){
  const m=manifest.ships[key];let asset=null;
  if(m.design){const gz=fs.readFileSync(path.join(root,designPath(key)));if(sha(gz)!==m.design.sha256)throw Error('Design file does not match the manifest: '+key);
   asset={url:designPath(key),sha256:m.design.sha256,jsonSha256:m.design.jsonSha256,blueprintSha256:m.design.blueprintSha256};blueprints[key]=m.listing?{...asset,listing:m.listing}:asset;
   if(m.craft){const bytes=fs.readFileSync(path.join(root,craftPath(key)));if(sha(bytes)!==m.craft.sha256)throw Error('Craft figures do not match the manifest: '+key);const craft=JSON.parse(bytes);if(craft.blueprintSha256!==m.design.blueprintSha256)throw Error('Craft figures are not of this design: '+key);blueprints[key]={...blueprints[key],craft};}
   if(m.ground){const bytes=fs.readFileSync(path.join(root,groundPath(key)));if(sha(bytes)!==m.ground.sha256)throw Error('Ground record does not match the manifest: '+key);const {blueprintSha256,...ground}=JSON.parse(bytes);if(blueprintSha256!==m.design.blueprintSha256)throw Error('Ground record is not of this design: '+key);blueprints[key]={...blueprints[key],ground};}
   if(m.battle){const gz=fs.readFileSync(path.join(root,battlePath(key)));if(sha(gz)!==m.battle.sha256)throw Error('Battle record does not match the manifest: '+key);if(JSON.parse(zlib.gunzipSync(gz)).blueprintSha256!==m.design.blueprintSha256)throw Error('Battle record is not of this design: '+key);blueprints[key]={...blueprints[key],battle:{url:battlePath(key),sha256:m.battle.sha256,jsonSha256:m.battle.jsonSha256}};}}
  if(!m.combat)continue;
  const bytes=fs.readFileSync(path.join(root,combatPath(key))),row=JSON.parse(bytes);
  if(sha(bytes)!==m.combat.sha256)throw Error('Combat file does not match the manifest: '+key);
  let figures=null;if(m.prepared){const gz=fs.readFileSync(path.join(root,preparedPath(key)));if(sha(gz)!==m.prepared.sha256)throw Error('Prepared figures do not match the manifest: '+key);figures={url:preparedPath(key),sha256:m.prepared.sha256,jsonSha256:m.prepared.jsonSha256};}
  designs[key]={...row,model:{...row.model,...(asset?{preparedBlueprint:{...asset}}:{}),...(figures?{preparedFigures:figures}:{})}};
 }
 // 2026-12-27 Examples in another navy's colours (manifest.variants, by key): {of, name, faction, paint, livery, ground: the force it lands, where the other navy's would not do}. No file of their own: the entry names the
 // design file and the figures of the example it is made from, and what is laid over them (Core.applyVariant: name, faction, paint and bands, nothing with
 // a weight). Without `of` the entry lays its paint and bands over the example of the same key. The rows are written out in full when the game loads them
 // (expandVariants), so data/fleet.js carries each ship's figures once. The shuttles listed for the other navy stay behind: its own craft fill the hangar.
 for(const key of Object.keys(manifest.variants||{}).sort()){
  const {of,ground,...v}=manifest.variants[key],from=of||key,b=blueprints[from];if(!b?.listing)throw Error('Variant '+key+' is of an example that is not there: '+from);
  if(!of){blueprints[key]={...b,variant:v};if(designs[key])designs[key]={...designs[key],...(v.paint?{paint:v.paint}:{})};continue;}
  if(manifest.ships[key])throw Error('Variant has the key of an example: '+key);if(b.craft||b.ground||b.variant||!v.name||!SIDES[v.faction])throw Error('Variant cannot be made: '+key);
  blueprints[key]={url:b.url,sha256:b.sha256,jsonSha256:b.jsonSha256,blueprintSha256:b.blueprintSha256,listing:{...b.listing,name:v.name,faction:v.faction},variant:{of,...v}};
  if(designs[from])designs[key]={key,variantOf:from,name:v.name,side:SIDES[v.faction],faction:v.faction,...(v.paint?{paint:v.paint}:{}),...(ground?{ground}:{})};
 }
 nameExamples(root,manifest,designs,blueprints);
 // 2026-12-28 the prints of the ships' models (scripts/example-shapes.cjs): a device keeps a model while its print stands (js/engine.js, docs/kept-models-2026-12-28.md).
 return {version:2,designs,blueprints,built:manifest.built,shapes:manifest.shapes||{},models:modelRows(root,manifest.shapes||{},manifest.ships)};
}
const namesPath=root=>path.join(root,DIRECTORY,'names.json');
function readNames(root){const f=namesPath(root);return fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):{};}
// 2026-12-30 The names of the screen (data/examples/names.json) over those of the design files. A row of a ship's own load that names another example takes that
// example's name too. The record of a craft (blueprints[key].craft) keeps the name of its file: the key of the craft in saved fleets is worked out from it.
function nameExamples(root,manifest,designs,blueprints){
 const names=readNames(root),was=new Map();
 for(const key of Object.keys(blueprints)){const n=names[key]?.name,l=blueprints[key].listing;if(l&&n)was.set(manifest.ships[key]?.listing?.name||l.name,n);}
 for(const key of Object.keys(blueprints)){const n=names[key],b=blueprints[key];if(!n||!b.listing)continue;const same=b.listing.name===n.name;b.listing={...b.listing,name:n.name,short:n.short};if(!same||b.variant)b.variant={...b.variant,name:n.name}/* only where the design file says another */;}
 for(const [key,d] of Object.entries(designs)){const n=names[key]?.name;if(n){d.name=n;if(d.p&&!d.variantOf)d.p={...d.p,name:n};}
  for(const k of ['air','ground'])if(Array.isArray(d[k])&&d[k].some(r=>was.has(r?.name)))d[k]=d[k].map(r=>was.has(r?.name)?{...r,name:was.get(r.name)}:r);}
}
const SIDES={empire:'銀河帝国',republic:'銀河共和国',cis:'独立星系連合',rebel:'反乱同盟'};
function expandVariants(data){for(const [k,v] of Object.entries(data.designs))if(v.variantOf){const b=JSON.parse(JSON.stringify(data.designs[v.variantOf]));if(v.faction!==b.faction)delete b.air;data.designs[k]={...b,...v,p:{...b.p,name:v.name}};}}
function fleetSource(data){return '// Fleet profiles and saved designs of the examples, assembled by scripts/example-files.cjs from data/examples.\nconst YardFleetData='+JSON.stringify(data)+';\n('+expandVariants+')(YardFleetData);\n';}
function assemble(root){const data=assembled(root),bytes=fleetSource(data);return writeIfChanged(path.join(root,FLEET),bytes);}
function check(root){const data=assembled(root),current=fs.readFileSync(path.join(root,FLEET),'utf8');return current===fleetSource(data);}
module.exports={readNames,modelPath,readModels,writeModels,DIRECTORY,MANIFEST,FLEET,sha,stable,designPath,combatPath,preparedPath,craftPath,groundPath,battlePath,combatRow,readManifest,writeManifest,storeShip,assembled,assemble,check,loadFleet};
if(require.main===module){
 const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),arg=process.argv[2];
 try{
  if(arg==='--assemble')console.log(assemble(root)?'Assembled '+FLEET:FLEET+' is current');
  else if(arg==='--check'){if(check(root))console.log(FLEET+' matches '+DIRECTORY);else{console.error(FLEET+' is stale; run node scripts/example-files.cjs --assemble');process.exitCode=1;}}
  else throw Error('usage: example-files.cjs --assemble | --check');
 }catch(error){console.error(error.message);process.exitCode=1;}
}
