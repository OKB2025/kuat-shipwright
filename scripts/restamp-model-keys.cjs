#!/usr/bin/env node
// Write the keys of the examples' stored figures anew after a change of how Core writes the key (Core.profileModelKey, Core.costSignature),
// without working the figures out again.
//
//   node scripts/restamp-model-keys.cjs --from <commit> [--check]
//
// <commit>: one whose js/core.js still writes the key the old way and has today's tables (normally the branch's base on main). A stored key
// is changed only when it is the one that core gives, that is, when the figures are good there, and only when that core and today's have the
// same model versions and the same part, fitting and price tables, number for number: then the figures are the same ones and only the text
// of the key differs. Rows that already have today's key are left. Anything else is listed and nothing is written: such a row needs
// scripts/refresh-examples.cjs. --check: only say what would be written. See docs/model-key-engines-2026-12-27.md.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),zlib=require('node:zlib'),{execFileSync}=require('node:child_process');
const F=require('./example-files.cjs'),G=require('./update-ship-examples.cjs'),SOURCES=['data/reference.js','data/imperial2.js','js/core.js'];
function coreAt(root,ref){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ks-restamp-'));
 try{for(const f of ['data/user-examples.js','data/fleet.js']){fs.mkdirSync(path.dirname(path.join(dir,f)),{recursive:true});fs.copyFileSync(path.join(root,f),path.join(dir,f));}
  for(const f of SOURCES){fs.mkdirSync(path.dirname(path.join(dir,f)),{recursive:true});fs.writeFileSync(path.join(dir,f),execFileSync('git',['show',ref+':'+f],{cwd:root,maxBuffer:1<<28}));}
  return {...G.loadRuntime(dir).C,COST_KIND:costKind(dir)};}
 finally{fs.rmSync(dir,{recursive:true,force:true});}
}
// The price group of each part kind (COST_KIND), which Core does not export: its line in the source.
const costKind=root=>/^\s*(?:const |,)?COST_KIND\s*=.*$/m.exec(fs.readFileSync(path.join(root,'js/core.js'),'utf8'))?.[0]||'';
// What the key says beside its hashes of the tables: 'f<v>.c<v>.<price signature>.e<v>.v<versions>.t<hash>:<hash>' without the signature and the hashes.
const versions=key=>String(key).replace(/^(f[^.]*\.c[^.]*)\.[^.]*/,'$1').replace(/\.t\d+:.*$/,'');
// The first place where two tables differ, or ''. Functions are not compared: neither key holds them.
function differs(a,b,at=''){
 if(Object.is(a,b)||typeof a==='function'&&typeof b==='function')return '';if(!a||!b||typeof a!=='object'||typeof b!=='object')return at||'.';
 for(const k of new Set([...Object.keys(a),...Object.keys(b)])){const d=differs(a[k],b[k],at+'.'+k);if(d)return d;}return '';
}
const TABLES=['PARTS','FITS','COST_MODEL','COST_KIND','COST_INSTALL','COST_MOUNT_INSTALL','REACTOR_GRADES','PROPULSION','DRIVE_PROFILES','MACHINERY_GRADES','SOLAR','SOLAR_PANEL_PRESETS','WING','WING_PLANFORM_PRESETS','HEAT','ENERGY_MODEL','CRAFT_SYSTEMS','SURFACE_MATERIALS'];
function restamp(root,old,now,{write=true}={}){
 const refused=[],done=[],kept=[],changed=[];for(const t of TABLES){const d=old[t]===undefined&&now[t]===undefined?'':differs(old[t],now[t]);if(d)changed.push(t+d);}
 if(versions(old.profileModelKey())!==versions(now.profileModelKey()))changed.push('versions '+versions(old.profileModelKey())+' / '+versions(now.profileModelKey()));
 // The new keys of a stored thing, or null when it stays as it is.
 const fresh=(m,what)=>{const kinds=old.storedKinds(m),key=now.profileModelKey(kinds),cost=now.costModelSignature(kinds);
  if(m.modelKey===key&&(m.costSignature===undefined||m.costSignature===cost)){kept.push(what);return null;}
  if(m.modelKey!==old.profileModelKey(kinds)||m.costSignature!==undefined&&m.costSignature!==old.costModelSignature(kinds)){refused.push(what);return null;}
  done.push(what);return {modelKey:key,...(m.costSignature===undefined?{}:{costSignature:cost})};};
 const manifest=F.readManifest(root),file=f=>path.join(root,f),writes=[];
 for(const key of Object.keys(manifest.ships)){const s={},m=manifest.ships[key];
  if(m.combat){const row=JSON.parse(fs.readFileSync(file(F.combatPath(key)),'utf8')),n=fresh(row.model,key+' combat.json');if(n)s.row={...row,model:{...row.model,...n}};}
  // The other two are changed in their text, so that every figure stays as it was written.
  for(const [side,at,raw] of [['prepared',F.preparedPath,'preparedRaw'],['battle',F.battlePath,'battleRaw']])if(m[side]){const text=zlib.gunzipSync(fs.readFileSync(file(at(key)))).toString('utf8'),f=JSON.parse(text),n=fresh(f,key+' '+side+'.json.gz');
   if(n){const was='"modelKey":'+JSON.stringify(f.modelKey);if(text.split(was).length!==2)throw Error('Not one model key in '+at(key));s[raw]=text.replace(was,()=>'"modelKey":'+JSON.stringify(n.modelKey));}}
  if(Object.keys(s).length)writes.push([key,s]);}
 const ok=!refused.length&&!changed.length;
 if(ok&&write&&writes.length){for(const [key,s] of writes)F.storeShip(root,manifest,key,s);F.writeManifest(root,manifest);F.assemble(root);}
 return {ok,changed,refused,done,kept};
}
module.exports={restamp,versions,differs};
if(require.main===module){
 const args=process.argv.slice(2),ref=args[args.indexOf('--from')+1],check=args.includes('--check'),root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
 if(!args.includes('--from')||!ref||ref.startsWith('-')){console.error('usage: restamp-model-keys.cjs --from <commit> [--check]');process.exit(1);}
 const r=restamp(root,coreAt(root,ref),{...G.loadRuntime(root).C,COST_KIND:costKind(root)},{write:!check});
 if(r.changed.length)console.error('The model itself changed: '+r.changed.join(', '));
 if(r.refused.length)console.error('Not good at '+ref+' either (scripts/refresh-examples.cjs makes them anew): '+r.refused.join(', '));
 console.log(`${r.ok?check?'To write':'Written':'Nothing written; would be'}: ${r.done.length}; already today's: ${r.kept.length}; refused: ${r.refused.length}`);
 if(!r.ok)process.exitCode=1;else if(!check&&r.done.length)console.log('Now: node scripts/update-asset-manifest.cjs');
}
