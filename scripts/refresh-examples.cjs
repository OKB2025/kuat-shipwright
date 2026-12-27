#!/usr/bin/env node
// Regenerate the example files (scripts/example-files.cjs) with the authoring tool.
//
//   node scripts/refresh-examples.cjs [--keys a,b] [--jobs 3]
//   node scripts/refresh-examples.cjs --ground-records [--keys a,b]   only the vehicles' ground records (Core.groundRecord) from
//                                                                      the stored designs; every other file stays as it is
//   node scripts/refresh-examples.cjs --battle-records [--keys a,b]   the same for their battle records (Core.vehicleBattleRecord), some 25 s
//                                                                      each: needed after a change of the penetration's or the profile's model
//
// The examples are saved designs: the game opens data/examples/<key>/design.json.gz like a user's
// save and never rebuilds them. This script is how an author changes them on purpose (a new or
// corrected example, a new calculation-model version): every selected example is rebuilt by
// Core.buildDesign in its own process. Catalogue ships get their design and their combat row (computed
// from that design); craft and the older sample designs get their design only. A side whose content
// changed is rewritten; an unchanged side is left as it is. data/fleet.js is then assembled from the
// files. Nothing is written unless every selected example builds (a failed run leaves the repository as it was). Nothing here depends on the hashes of the source files.
//
// A model change that alters computed figures needs a version bump (Core.EXAMPLE_PROFILE_VERSION, see
// docs/prepared-examples.md) and then this refresh, so the stored rows carry the new model.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process');
const F=require('./example-files.cjs'),G=require('./update-ship-examples.cjs');
// The largest ships first, so the long builds overlap the short ones.
const HEAVY=['subjugator','executor','mandator2','lucrehulk','lh3210','mc80liberty','recusant','recusantDn','providenceDn','providence','munificent'];
function parse(args){
 const o={keys:[],jobs:3,worker:null,out:null,ground:false,battle:false};
 for(let i=0;i<args.length;i++){const a=args[i];
  if(a==='--keys')o.keys.push(...String(args[++i]||'').split(',').filter(Boolean));
  else if(a==='--jobs')o.jobs=Math.max(1,Math.floor(Number(args[++i])||1));
  else if(a==='--ground-records')o.ground=true;
  else if(a==='--battle-records')o.battle=true;
  else if(a==='--worker')o.worker=args[++i];else if(a==='--out')o.out=args[++i];
  else throw Error('Unknown option: '+a);}
 return o;
}
// A vehicle's ground record as it is stored: of the design as the game loads it (ready: {d,S} of that, when at hand).
function groundRaw(C,blueprint,ready){
 let d=ready?.d;if(!d){d=C.deserialize(JSON.parse(JSON.stringify(blueprint)));C.remount(d,{keepFitPose:true});C.syncCompartments(d);}
 const record=C.groundRecord(d,ready?.S);if(!record)throw Error('No ground record');return JSON.stringify({...record,blueprintSha256:F.sha(F.stable(blueprint))});
}
// Its battle record as it is stored, with what it was made from: the calculation model and the design.
function battleRaw(C,key,blueprint,ready){
 let d=ready?.d;if(!d){d=C.deserialize(JSON.parse(JSON.stringify(blueprint)));C.remount(d,{keepFitPose:true});C.syncCompartments(d);}
 const record=C.vehicleBattleRecord(d,ready?.S);if(!record)throw Error('No battle record');return JSON.stringify({format:'ks-vehicle-battle',v:2,key,modelKey:C.profileModelKey(),kinds:C.modelKinds(),blueprintSha256:F.sha(F.stable(blueprint)),...record});
}
// 2026-12-26 --ground-records, --battle-records: the narrow step after a change of the ground battle's rules or for designs stored before it.
function vehicleRecords(root,keys,{ground=false,battle=false}){
 const manifest=F.readManifest(root),{C}=G.loadRuntime(root),all=Object.keys(manifest.ships).filter(k=>manifest.ships[k].listing?.vehicle),done=[];
 for(const key of keys)if(!all.includes(key))throw Error('Not a bundled vehicle: '+key);
 for(const key of keys.length?keys:all){const blueprint=JSON.parse(require('node:zlib').gunzipSync(fs.readFileSync(path.join(root,F.designPath(key)))));done.push([key,{...(ground?{groundRaw:groundRaw(C,blueprint)}:{}),...(battle?{battleRaw:battleRaw(C,key,blueprint)}:{})}]);G.solidsSound(C,key);}
 for(const [key,raws] of done){const r=F.storeShip(root,manifest,key,raws);console.log(`${key.padEnd(14)} ground ${r.ground||'-'} battle ${r.battle||'-'}`);}
 F.writeManifest(root,manifest);F.assemble(root);
}
// Build one ship and leave its row and blueprint in out/<key>.row.json and out/<key>.blueprint.json.
function worker(root,key,out){
 // Test hook (tests/refresh-examples-atomic.cjs): the listed examples fail on purpose.
 if(String(process.env.KS_REFRESH_FAIL_KEYS||'').split(',').includes(key))throw Error('forced failure for '+key);
 const sources=G.sourceHashes(root),{C,R,data,E}=G.loadRuntime(root,{engine:true});let blueprint=null,entry=null,prepared=null;
 // The saved design is made by the authoring tool; a catalogue ship's row is then computed from that saved design
 // loaded back (deserialize and the ordinary load steps), the path the game takes, so the stored figures equal
 // what the game computes for the design it opens (2026-11-12: the in-memory build differed by up to 5e-4 on
 // six ships). The row names the saved design by the stable hash of the file written here.
 // The design is serialized after the authoring build's own statistics run, as before (generateBlueprint alone
 // gives a different venator design), so the stored designs do not change; the row is then computed again from it.
 // 2026-11-27 a ship with surface sections also gets its prepared figures (example-files.cjs prepared.json.gz): the surface part of
 // the profile and the display statistics, from the same measurement as its row, so the game's worker can fly or fight it without the
 // performance calculation (user「公試だけでなく艦隊戦も読み込めるように」).
 if(G.exampleKeys(C,data).includes(key)){G.generateEntry(C,R,key,G.rowSeed(C,data,key),sources,{onBuilt:b=>{blueprint=b.blueprint;}});
  // 2026-11-28 (record v2) the closed-door armoured-area record (js/core.js armoredMaterialArea) is worked out again from the saved
  // design as the game loads it (deserialize, remount keeping the fit pose, syncCompartments): the authoring build's state gives the
  // record another key, so the record it saved was never used when the example was opened (tests/armored-record.cjs).
  if(blueprint?.armoredMaterial){const r=C.deserialize(JSON.parse(JSON.stringify(blueprint)));delete r._armoredRecord;C.remount(r,{keepFitPose:true});C.syncCompartments(r);C.armoredMaterialArea(r,0);const rec=C.cleanArmoredRecord(r._armoredRecord);if(rec)blueprint.armoredMaterial=rec;}
  entry=G.compactCatalogEntry(G.generateEntryFromBlueprint(C,R,key,JSON.parse(JSON.stringify(blueprint)),G.rowSeed(C,data,key),sources));entry.model={...entry.model,blueprintSha256:F.sha(F.stable(blueprint))};
  // The prepared figures are worked out by the game worker's own steps for an example (js/engine.js handleFleet: deserialize the
  // saved design, remount keeping the fit pose, derive the compartments, then computeStats, fleetProfile and statsOut). The row's
  // steps (generateMeasuredEntry) derive the compartments twice and gave an Imperial-class a different exposed share in one
  // module (0.081 against 0.071), so the whole profile is stored from the worker's steps and stands for the computation.
  if(entry.model.surface){const d=C.deserialize(JSON.parse(JSON.stringify(blueprint)));C.remount(d,{keepFitPose:true});C.syncCompartments(d);const S=C.computeStats(d),p=C.fleetProfile(S,d.name,d);
   prepared={format:'ks-example-prepared',v:2,key,modelKey:C.profileModelKey(),kinds:C.modelKinds(),displayKey:E.displayProjectionHash(),blueprintSha256:entry.model.blueprintSha256,profile:p,displayStats:E.statsOut(S,d)};}}
 else blueprint=G.generateBlueprint(C,key);
 // 2026-12-20 (user「同封する設計というだけの話でそれ以上のものではないはずだけど」): what the game lists of the example (title screen, fleet
 // choices) is read from the saved design itself, not from an entry in Core: its name, faction, overall length, class and whether it is a craft.
 // The class is the same one the catalogue row and the design screen show (computeStats' class), so the list names a ship and a craft
 // from one table; a design with no parts measures its length by its hull.
 const listed=C.deserialize(JSON.parse(JSON.stringify(blueprint))),lb=C.shipBounds(listed,{simple:true}),span=lb[3]-lb[0],len=Number.isFinite(span)&&span>0?span:+listed.hull?.L||0;
 let loaded=null;const loadedStats=()=>{if(!loaded){const d=C.deserialize(JSON.parse(JSON.stringify(blueprint)));C.remount(d,{keepFitPose:true});C.syncCompartments(d);loaded={d,S:C.computeStats(d)};}return loaded;};
 const facility=listed.shipClass==='facility'/* 2026-12-27 a building on the ground: a saved design only, under a heading of its own */,cls=listed.shipClass==='vehicle'||facility||C.isCraft(listed)?C.shipClassOf(listed).name/* 2026-12-27 a vehicle whatever its length; a craft by the class it was started as and its whole length (its hull alone made a 54 m barge a starfighter) */:entry?.cls||loadedStats().S.cls?.name||'';
 // A ship's faction is its catalogue row's (G.rowSeed: a ship with none, or 全陣営, serves the Empire); a craft keeps its own, 全陣営 if none.
 const craft=C.isCraft(listed),own=Object.hasOwn(C.DESIGN_FACTIONS,listed.faction)?listed.faction:'any',faction=craft||facility?own:entry?.faction||(own!=='any'?own:'empire');
 // 2026-12-26 (user「AT-ATと合わせて作例として実装させてみて」): a design started as a vehicle says so. The rules that go by length count one under 60 m as a craft (craft, as Core.isCraft), but it
 // does not fly: it gets no squadron figures (craft.json), so no carrier and no faction's air wing takes it, and the game lists it under its own heading.
 const vehicle=listed.shipClass==='vehicle',listing={name:listed.name||key,faction,len:Math.round(len*1000)/1000,cls,craft,...(vehicle?{vehicle:true}:{}),...(facility?{facility:true}:{}),...(listed.civil?{civil:listed.civil}/* 2026-12-27 a civilian ship's trade (Core.CIVIL_ROLES) */:{})};
 fs.writeFileSync(path.join(out,key+'.listing.json'),JSON.stringify(listing));
 // 2026-12-20 (user: a faction's standard air wing is assigned「航空機の役割から各陣営の機体をコストや使用リソースを見て自動で割り振る」): a craft's
 // figures as a carrier's squadron row keeps them (Core.designCraftSnapshot of the design as the game loads it, less the design itself, which
 // stays in design.json.gz), so the game can offer the bundled craft of a faction without building them (Rts.exampleCraftKeys, factionCraftMix).
 if(craft&&!vehicle){const {d,S}=loadedStats(),snap=C.designCraftSnapshot(d,S,key);if(!snap)throw Error('No craft figures for '+key);const {blueprint:_design,...figures}=snap;
  fs.writeFileSync(path.join(out,key+'.craft.json'),JSON.stringify({...figures,blueprintSha256:F.sha(F.stable(blueprint))}));}
 if(vehicle){fs.writeFileSync(path.join(out,key+'.ground.json'),groundRaw(C,blueprint,loadedStats()));fs.writeFileSync(path.join(out,key+'.battle.json'),battleRaw(C,key,blueprint,loadedStats()));}
 if(G.stable(sources)!==G.stable(G.sourceHashes(root)))throw Error('Model sources changed while building '+key);
 G.solidsSound(C,key);
 fs.writeFileSync(path.join(out,key+'.blueprint.json'),JSON.stringify(blueprint));
 fs.writeFileSync(path.join(out,key+'.row.json'),JSON.stringify({entry,sources}));
 if(prepared)fs.writeFileSync(path.join(out,key+'.prepared.json'),JSON.stringify(prepared,E.preparedReplacer));
}
function run(root,key,out){return new Promise(resolve=>{const started=Date.now(),child=spawn(process.execPath,['--max-old-space-size=4096',__filename,'--worker',key,'--out',out],{cwd:root,stdio:['ignore','ignore','pipe']});let err='';child.stderr.on('data',d=>{err+=d;});child.on('close',code=>resolve({key,code,err:err.trim().split('\n').slice(-3).join(' '),ms:Date.now()-started}));});}
async function main(){
 const o=parse(process.argv.slice(2)),root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
 if(o.worker){worker(root,o.worker,o.out);return;}
 if(o.ground||o.battle){vehicleRecords(root,o.keys,o);return;}
 const sources=G.sourceHashes(root),{C,data}=G.loadRuntime(root),all=[...G.exampleKeys(C,data),...G.designOnlyKeys(C,data)],keys=o.keys.length?o.keys:all;
 for(const key of keys)if(!all.includes(key))throw Error('Unknown example key: '+key);
 const order=[...keys].sort((a,b)=>(HEAVY.indexOf(a)<0?99:HEAVY.indexOf(a))-(HEAVY.indexOf(b)<0?99:HEAVY.indexOf(b))),out=fs.mkdtempSync(path.join(os.tmpdir(),'ks-refresh-')),manifest=F.readManifest(root),report=[],failed=[];
 let next=0;const lane=async()=>{while(next<order.length){const key=order[next++],r=await run(root,key,out);
  if(r.code!==0){failed.push(key+': '+r.err);console.error(`${key} failed: ${r.err}`);continue;}
  const {entry}=JSON.parse(fs.readFileSync(path.join(out,key+'.row.json'),'utf8')),raw=fs.readFileSync(path.join(out,key+'.blueprint.json'));
  if(entry&&F.sha(F.stable(JSON.parse(raw.toString('utf8'))))!==entry.model.blueprintSha256){failed.push(key+': Blueprint does not match its catalogue row');console.error(`${key} failed: blueprint does not match its row`);continue;}
  const pf=path.join(out,key+'.prepared.json'),preparedRaw=fs.existsSync(pf)?fs.readFileSync(pf):entry?null:undefined,listing=JSON.parse(fs.readFileSync(path.join(out,key+'.listing.json'),'utf8')),cf=path.join(out,key+'.craft.json'),craftRaw=fs.existsSync(cf)?fs.readFileSync(cf):null,gf=path.join(out,key+'.ground.json'),groundRaw=fs.existsSync(gf)?fs.readFileSync(gf,'utf8'):null,bf=path.join(out,key+'.battle.json'),battleRaw=fs.existsSync(bf)?fs.readFileSync(bf):null;
  built.push({key,entry,raw,preparedRaw,listing,craftRaw,groundRaw,battleRaw,ms:r.ms});console.log(`${key.padEnd(14)} built ${Math.round(r.ms/1000)} s`);}};
 // Audit 2026-11-16: nothing is written until every selected example has built and the model sources are unchanged.
 // Writing each example as it finished left data/examples rewritten without data/fleet.js and the manifest when a
 // later example failed (the stored files and their hashes then disagreed). On a failure the repository is untouched.
 const built=[];
 try{await Promise.all(Array.from({length:Math.min(o.jobs,order.length)},lane));}finally{fs.rmSync(out,{recursive:true,force:true});}
 if(G.stable(sources)!==G.stable(G.sourceHashes(root)))throw Error('Model sources changed during the refresh; nothing was written. Run it again once they are stable');
 if(failed.length)throw Error('Failed (nothing was written): '+failed.join(' | '));
 for(const {key,entry,raw,preparedRaw,listing,craftRaw,groundRaw,battleRaw,ms} of built.sort((a,b)=>order.indexOf(a.key)-order.indexOf(b.key))){const changed=F.storeShip(root,manifest,key,{row:entry,blueprintRaw:raw,preparedRaw,listing,craftRaw,groundRaw,battleRaw});
  report.push({key,...changed,seconds:Math.round(ms/1000)});console.log(`${key.padEnd(14)} design ${changed.design.padEnd(9)} combat ${String(changed.combat||'-').padEnd(9)} prepared ${String(changed.prepared||'-').padEnd(9)} craft ${String(changed.craft||'-')}`);}
 manifest.built=new Date().toISOString().slice(0,10);F.writeManifest(root,manifest);F.assemble(root);
 console.log(`Refreshed ${report.length} examples: ${report.filter(r=>r.design==='updated').length} design and ${report.filter(r=>r.combat==='updated').length} combat files rewritten, the rest unchanged`);
}
if(require.main===module)main().catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports={parse};
