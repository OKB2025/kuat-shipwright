#!/usr/bin/env node
// Refresh the fleet catalogue from the editable examples, without building meshes.
// Examples:
//   node scripts/update-ship-examples.cjs --keys imperial,venator
//   node scripts/update-ship-examples.cjs --keys cr90,nebulonb --patch /tmp/fleet-small.json
//   node scripts/update-ship-examples.cjs --keys cr90 --patch /tmp/fleet.json --audit /tmp/physical.json
//   node scripts/update-ship-examples.cjs --merge /tmp/fleet-small.json
// Unselected entries retain their version and the voyage refreshes them lazily.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const SOURCE_FILES=['data/reference.js','data/imperial2.js','js/core.js'];
const plain=value=>JSON.parse(JSON.stringify(value));
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
const stable=value=>JSON.stringify(value,(key,item)=>item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.keys(item).sort().map(name=>[name,item[name]])):item);
function sourceHashes(root){return Object.fromEntries(SOURCE_FILES.map(file=>[file,sha(fs.readFileSync(path.join(root,file)))]));}
function loadRuntime(root,{engine=false}={}){
 const context=vm.createContext({console,performance,...(engine?{setTimeout,clearTimeout,structuredClone,URL}:{})});
 for(const file of ['data/reference.js','data/imperial2.js','data/user-examples.js'/* 2026-12-02 the user's designs the builds read: a file of the tools, not of the game */,'data/fleet.js','js/core.js',...(engine?['js/gfx.js','js/engine.js']:[])])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
 return vm.runInContext(engine?'({C:Core,R:Rts,data:YardFleetData,E:YardEngine})':'({C:Core,R:Rts,data:YardFleetData})',context);
}
// 2026-12-20 (user「同封する設計というだけの話でそれ以上のものではないはずだけど」): the examples are the user's files (assets/source/examples/,
// reaching the tools as USER_EXAMPLES: Core.exampleSourceKeys, Core.buildDesign) and nothing else. Whether one is a ship with a fleet catalogue row
// or a craft stored as a saved design only, its name and its faction are read from the design itself; Core keeps no entry for it.
const sourceShips=new WeakMap();
function exampleDesign(C,key){let m=sourceShips.get(C);if(!m)sourceShips.set(C,m=new Map());if(!m.has(key))m.set(key,C.buildDesign(key));return m.get(key);}
const isExample=(C,key)=>C.exampleSourceKeys().includes(key);
// 2026-12-27 A ground vehicle of 60 m and more (AT-SP) is no ship either: a saved design only, so no fleet is offered it and its figures as a ship are not shipped.
const isCraftExample=(C,key)=>{const d=exampleDesign(C,key);return d.shipClass==='vehicle'||d.shipClass==='facility'/* 2026-12-27 a building on the ground */||C.isCraft(d);};
const isShipExample=(C,key)=>isExample(C,key)&&!isCraftExample(C,key);
function exampleKeys(C,data){return C.exampleSourceKeys().filter(key=>!isCraftExample(C,key));}
// The first catalogue row of a ship that has none yet: its name and faction as the design gives them.
// 2026-12-27 (user「プロヴォケイターは共和国艦として扱う」): a design whose own faction was changed takes its row along; the row kept the one it was first made with.
function rowSeed(C,data,key){const old=data.designs[key],ship=isShipExample(C,key);if(!ship)return old;const d=exampleDesign(C,key),own=Object.hasOwn(C.DESIGN_FACTIONS,d.faction)&&d.faction!=='any'?d.faction:null;if(old)return own&&own!==old.faction?{...old,side:C.DESIGN_FACTIONS[own],faction:own}:old;const faction=own||'empire';return {key,name:d.name||key,side:C.DESIGN_FACTIONS[faction],faction};}
// The craft: stored as a saved design only, without a catalogue row.
function designOnlyKeys(C,data){return C.exampleSourceKeys().filter(key=>isCraftExample(C,key));}
// The saved design of an example, prepared exactly as for a catalogue ship (generateMeasuredEntry):
// built by the authoring tool, then the ordinary load steps, then serialized.
// 2026-11-23 A user's remodel keeps its fittings where the designer put them, as the game does when it loads a design
// (engine.js remounts with keepFitPose); the stock builders' fittings are seated afresh as before.
// 2026-12-02 The same for the user's finished example designs (then Core.isUserExample; 2026-12-20 Core keeps no such list).
// 2026-12-20 every example is a user's file now: its fittings stay where the designer put them.
const keepPose=()=>({keepFitPose:true});
function generateBlueprint(C,key){
 if(!isExample(C,key))throw new Error('Unknown example design: '+key);
 // 2026-11-27 (save-format review) the figures are worked out once before saving, so the design carries the structures' material record
 // (structuralMaterial) as a catalogue ship's does and opens without working it out again (was: craft examples were saved without it).
 const build=()=>{const ship=C.buildDesign(key);C.syncCompartments(ship);C.remount(ship,keepPose(C,key));C.syncCompartments(ship);if(typeof C.computeStats==='function')C.computeStats(ship);return C.serialize(ship);};
 return typeof C.withFrozenStructures==='function'?C.withFrozenStructures(build):build();
}
// The catalogue describes choices; exact surface meshes stay in worker-built
// combat profiles. Keep every engineering figure and explicitly require that
// physical profile before this compact row can sail.
function compactCatalogProfile(profile){
 if(!profile||typeof profile!=='object')throw new Error('Invalid fleet profile metadata');
 const {surface,...metadata}=profile;return {...metadata,catalogOnly:true};
}
function compactCatalogEntry(entry){return {...entry,p:compactCatalogProfile(entry.p)};}
function compactPatch(patch){return {...patch,entries:Object.fromEntries(Object.entries(patch.entries||{}).map(([key,entry])=>[key,compactCatalogEntry(entry)]))};}
function generateEntry(C,R,key,previous,sources,options={}){
 if(!isShipExample(C,key))throw new Error('Not a selectable ship example: '+key);
 if(!previous)throw new Error('Missing fleet metadata: '+key);
 return generateEntryFromShip(C,R,key,C.buildDesign(key),previous,sources,options);
}
// Re-measure an actual saved design through the same engineering pipeline as
// factory generation. Callers must identify saved-layout provenance in their
// report; a replay does not claim that the current factory rebuilt the layout.
function generateEntryFromBlueprint(C,R,key,blueprint,previous,sources,options={}){
 if(!isShipExample(C,key))throw new Error('Not a selectable ship example: '+key);
 if(!previous)throw new Error('Missing fleet metadata: '+key);
 // A saved design is measured the way the game's engine measures it: deserialize and the load steps without
 // the authoring freeze of structure triangulations (withFrozenStructures), which gave venator a different
 // crit than the engine computes (physics review 2026-11-12).
 return generateMeasuredEntry(C,R,key,C.deserialize(plain(blueprint)),previous,sources,options);
}
function generateEntryFromShip(C,R,key,ship,previous,sources,options={}){
 const measure=()=>generateMeasuredEntry(C,R,key,ship,previous,sources,options);return typeof C.withFrozenStructures==='function'?C.withFrozenStructures(measure):measure();
}
function generateMeasuredEntry(C,R,key,ship,previous,sources,options={}){
 C.syncCompartments(ship);C.remount(ship,keepPose(C,key));C.syncCompartments(ship);
 const stats=C.computeStats(ship),profile=C.fleetProfile(stats,ship.name,ship),info=R.designInfo(stats,profile),blueprint=C.serialize(ship),complement=C.builtinComplement(key);
 if(profile.profileVersion!==C.FLEET_PROFILE_VERSION)throw new Error('Stale generated fleet profile: '+key);
 if(!(info.mass>0)||!Number.isFinite(info.mass)||!Number.isFinite(info.cost))throw new Error('Invalid generated engineering figures: '+key);
 const entry=plain({...previous,key,name:ship.name||previous.name/* 2026-12-20 (user「英語名を標準にして」) the example is its design: the row takes the design's own name, not the one an earlier row kept */,cls:stats.cls?.name||previous.cls,p:compactCatalogProfile(profile),info,
  ...(ship.paint?{paint:ship.paint}:{}),...(complement?{air:complement.air||[],ground:complement.ground||[]}:Array.isArray(previous.air)?{air:previous.air.filter(r=>!C.RETIRED_CRAFT_TYPES?.has(r?.type))}:{}),/* a kept complement loses craft types taken out of the catalogue (Eta-2, user decision 2026-11-16) */
  model:{profileVersion:C.FLEET_PROFILE_VERSION,costVersion:C.COST_MODEL.version,costSignature:C.costModelSignature(),exampleProfileVersion:C.EXAMPLE_PROFILE_VERSION,/* 2026-11-23 the whole calculation-model key: the engine uses the row as the ship's profile only under this key */modelKey:C.profileModelKey(),/* 2026-12-23 #178 the part kinds there were: one added later leaves the row good (Core.storedKinds) */kinds:C.modelKinds(),surface:!!profile.surface,blueprintSha256:sha(stable(blueprint)),sourceSha256:sources}});
 if(options.onBuilt)options.onBuilt({key,ship,stats,profile,entry,blueprint});
 return entry;
}
function createPatch(C,entries,sources,baselineSha){return {schemaVersion:1,baselineSha,sourceSha256:sources,profileVersion:C.FLEET_PROFILE_VERSION,costVersion:C.COST_MODEL.version,costSignature:C.costModelSignature(),entries:Object.fromEntries(Object.entries(entries).map(([key,entry])=>[key,compactCatalogEntry(entry)]))};}
function mergePatches(data,patches,C,sources,options={}){
 const additions=options.allowNewKeys??[];
 if(!Array.isArray(additions)||new Set(additions).size!==additions.length||additions.some(key=>typeof key!=='string'||data.designs[key]||!isShipExample(C,key)))throw new Error('Invalid explicitly approved catalogue additions');
 const allowed=new Set(additions),entries={};
 for(const patch of patches){
  if(patch.schemaVersion!==1||patch.profileVersion!==C.FLEET_PROFILE_VERSION||patch.costVersion!==C.COST_MODEL.version||patch.costSignature!==C.costModelSignature()||stable(patch.sourceSha256)!==stable(sources))throw new Error('Fleet patch was generated from different model sources');
  for(const [key,entry]of Object.entries(patch.entries||{})){
   if((!data.designs[key]&&!allowed.has(key))||!isShipExample(C,key))throw new Error('Unknown fleet patch entry: '+key);
   if(entry.key!==key||entry.p?.profileVersion!==C.FLEET_PROFILE_VERSION||entry.model?.profileVersion!==C.FLEET_PROFILE_VERSION||entry.model?.costVersion!==C.COST_MODEL.version||entry.model?.costSignature!==C.costModelSignature()||stable(entry.model?.sourceSha256)!==stable(sources))throw new Error('Inconsistent fleet patch entry: '+key);
   const compact=compactCatalogEntry(entry);if(entries[key]&&stable(entries[key])!==stable(compact))throw new Error('Conflicting fleet patch entries: '+key);
   entries[key]=compact;
  }
 }
 for(const key of additions)if(!entries[key])throw new Error('Approved catalogue addition has no generated entry: '+key);
 return {...plain(data),designs:{...plain(data.designs),...plain(entries)}};
}
function parseArgs(args){
 const options={keys:[],merges:[],check:false,output:null,patch:null,audit:null,list:false,blueprints:null};
 for(let i=0;i<args.length;i++){
  const arg=args[i];
  if(['--output','--patch','--keys','--merge','--audit','--blueprints'].includes(arg)){
   const value=args[++i];if(!value||value.startsWith('--'))throw new Error(arg+' requires a value');
   if(arg==='--keys')options.keys.push(...value.split(',').filter(Boolean));else if(arg==='--merge')options.merges.push(value);else options[arg.slice(2)]=value;
  }else if(arg==='--check')options.check=true;else if(arg==='--list')options.list=true;else if(arg.startsWith('-'))throw new Error('Unknown option: '+arg);else options.keys.push(arg);
 }
 if(options.patch&&(options.output||options.check||options.merges.length))throw new Error('--patch cannot be combined with --output, --check or --merge');
 if(options.merges.length&&options.keys.length)throw new Error('--merge cannot be combined with ship keys');
 if(options.output&&options.check)throw new Error('--output cannot be combined with --check');
 if(options.audit&&options.merges.length)throw new Error('--audit cannot be combined with --merge; audit the generation that builds the physical ships');
 if(options.blueprints&&options.merges.length)throw new Error('--blueprints requires physical generation');
 options.keys=[...new Set(options.keys)];return options;
}
// 2026-12-26 #191 Where the library for solids has failed (js/core.js solidFault), figures of this run may come from the older calculation: they are not stored with the bundled designs.
function solidsSound(C,key){if(C.solidFault())throw Error('The library for solids failed while building '+key+': its figures come from the older calculation; nothing was written');}
function main(args=process.argv.slice(2)){
 const options=parseArgs(args),root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),sources=sourceHashes(root),{C,R,data}=loadRuntime(root),all=exampleKeys(C,data);
 if(options.list){console.log(all.join('\n'));return;}
 const keys=options.keys.length?options.keys:all;for(const key of keys)if(!all.includes(key))throw new Error('Unknown ship catalogue key: '+key);
 let baselineSha=null;try{baselineSha=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{}
 const auditTools=options.audit?require('./audit-ship-examples.cjs'):null,audit=options.audit?{source:'current',baselineCommit:baselineSha,sourceSha256:sources,generatedAt:new Date().toISOString(),modelVersion:C.PROPULSION_MODEL_VERSION,profileVersion:C.FLEET_PROFILE_VERSION,allKeys:keys,availableKeys:all,verification:auditTools.verification,sourceValidated:false,models:[]}:null;
 const checkpointAudit=()=>{if(!audit)return;const destination=path.resolve(options.audit),temporary=destination+'.tmp';fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(temporary,JSON.stringify(auditTools.summarize(audit),null,2)+'\n');fs.renameSync(temporary,destination);};
 checkpointAudit();
 let patch;
 if(options.merges.length){
  const patches=[];for(const file of options.merges)patches.push(compactPatch(JSON.parse(fs.readFileSync(path.resolve(file),'utf8'))));
  const merged=mergePatches(data,patches,C,sources);
  patch=createPatch(C,Object.fromEntries([...new Set(patches.flatMap(p=>Object.keys(p.entries)))].map(key=>[key,merged.designs[key]])),sources,baselineSha);
 }else{
  const entries={};for(const key of keys){const started=performance.now();entries[key]=generateEntry(C,R,key,rowSeed(C,data,key),sources,{onBuilt:({ship,stats,profile,blueprint})=>{solidsSound(C,key)/* before anything is written: the audit, a blueprint, a patch */;if(audit){audit.models.push(auditTools.auditBuilt(C,key,ship,stats,profile));checkpointAudit();}if(options.blueprints){const destination=path.resolve(options.blueprints,key+'.json');fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,JSON.stringify(blueprint)+'\n');}}});solidsSound(C,key);if(options.patch){const destination=path.resolve(options.patch);fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination+'.tmp',JSON.stringify(createPatch(C,entries,sources,baselineSha))+'\n');fs.renameSync(destination+'.tmp',destination);}process.stderr.write(`Generated ${key} (${Math.round(performance.now()-started)} ms)\n`);}
  solidsSound(C,keys.join(', '));patch=createPatch(C,entries,sources,baselineSha);
 }
 if(stable(sources)!==stable(sourceHashes(root)))throw new Error('Model sources changed during generation; rerun after the implementation is stable');
 if(audit){audit.sourceValidated=true;checkpointAudit();}
 if(options.patch){const destination=path.resolve(options.patch);fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,JSON.stringify(patch)+'\n');console.log(`Generated ${Object.keys(patch.entries).length} ship profiles at ${destination}`);return;}
 if(options.check){const stale=Object.keys(patch.entries).filter(key=>stable(data.designs[key])!==stable(patch.entries[key]));if(stale.length){console.error('Ship fleet catalogue is stale: '+stale.join(', '));process.exitCode=1;}else console.log(`Verified ${Object.keys(patch.entries).length} ship profiles (model ${C.FLEET_PROFILE_VERSION})`);return;}
 const result=mergePatches(data,[patch],C,sources);result.built=new Date().toISOString().slice(0,10);
 // v24 The catalogue lives in per-ship files (scripts/example-files.cjs): write the combat side of each
 // regenerated ship there and assemble data/fleet.js. Designs are refreshed by scripts/refresh-examples.cjs.
 if(options.output){const destination=path.resolve(options.output);fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,'// Fleet profiles of the editable examples, generated by scripts/update-ship-examples.cjs.\nconst YardFleetData='+JSON.stringify(result)+';\n');}
 else{const F=require('./example-files.cjs'),manifest=F.readManifest(root);for(const key of Object.keys(patch.entries))F.storeShip(root,manifest,key,{row:result.designs[key],sources});manifest.built=result.built;F.writeManifest(root,manifest);F.assemble(root);}
 const destination=path.resolve(options.output||path.join(root,'data/fleet.js'));
 console.log(`Updated ${Object.keys(patch.entries).length} ship profiles (model ${C.FLEET_PROFILE_VERSION}) at ${destination}`);
}
module.exports={solidsSound,SOURCE_FILES,sourceHashes,loadRuntime,exampleKeys,rowSeed,designOnlyKeys,generateBlueprint,generateEntry,generateEntryFromShip,generateEntryFromBlueprint,createPatch,mergePatches,compactCatalogProfile,compactCatalogEntry,compactPatch,parseArgs,stable};
if(require.main===module){try{main();}catch(error){console.error(error.message);process.exitCode=1;}}
