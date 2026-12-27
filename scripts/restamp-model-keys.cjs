#!/usr/bin/env node
// 2026-12-27 Write the keys of the examples' stored figures anew after the change of how Core writes numbers into the key (Core.keyNumber: the first 30 bits; until then every digit), without working the figures out again.
//
//   node scripts/restamp-model-keys.cjs [--check]
//
// A stored key is changed only when it is the one that today's Core gives with every digit written out: then every table, price and version in the key is what it was when the figures were made, and only the text of the key
// differs. Figures that already have today's key are left. If any other key is found nothing is written and its owner is named: those need scripts/refresh-examples.cjs. Run it with Node 22, which made the figures (another
// version gives other last digits, and finds none of them good). --check: only say what would be written. A branch that made examples with the older Core runs it after taking main in. docs/model-key-engines-2026-12-27.md
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),vm=require('node:vm');
const F=require('./example-files.cjs');
const WRITTEN=/^const keyNumber=.*$/m;
function runtime(root,whole){
 const cx=vm.createContext({console,performance});
 for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js']){let text=fs.readFileSync(path.join(root,f),'utf8');
  if(whole&&f==='js/core.js'){if(!WRITTEN.test(text))throw Error('js/core.js has no keyNumber');text=text.replace(WRITTEN,()=>'const keyNumber=v=>v;');}
  vm.runInContext(text,cx,{filename:f});}
 return vm.runInContext('Core',cx);
}
function restamp(root,{write=true}={}){
 const old=runtime(root,true),now=runtime(root,false),refused=[],done=[],kept=[];
 // The new keys of a stored thing, or null when it stays as it is.
 const fresh=(m,what)=>{const kinds=now.storedKinds(m),is=C=>m.modelKey===C.profileModelKey(kinds)&&(m.costSignature===undefined||m.costSignature===C.costModelSignature(kinds));
  if(is(now)){kept.push(what);return null;}if(!is(old)){refused.push(what);return null;}
  done.push(what);return {modelKey:now.profileModelKey(kinds),...(m.costSignature===undefined?{}:{costSignature:now.costModelSignature(kinds)})};};
 const manifest=F.readManifest(root),file=f=>path.join(root,f),writes=[];
 for(const key of Object.keys(manifest.ships)){const s={},m=manifest.ships[key];
  if(m.combat){const row=JSON.parse(fs.readFileSync(file(F.combatPath(key)),'utf8')),n=fresh(row.model,key+' combat.json');if(n)s.row={...row,model:{...row.model,...n}};}
  // The other two are changed in their text, so that every figure stays as it was written.
  for(const [side,at,raw] of [['prepared',F.preparedPath,'preparedRaw'],['battle',F.battlePath,'battleRaw']])if(m[side]){const text=zlib.gunzipSync(fs.readFileSync(file(at(key)))).toString('utf8'),f=JSON.parse(text),n=fresh(f,key+' '+side+'.json.gz');
   if(n){const was='"modelKey":'+JSON.stringify(f.modelKey);if(text.split(was).length!==2)throw Error('Not one model key in '+at(key));s[raw]=text.replace(was,()=>'"modelKey":'+JSON.stringify(n.modelKey));}}
  if(Object.keys(s).length)writes.push([key,s]);}
 const ok=!refused.length;
 if(ok&&write&&writes.length){for(const [key,s] of writes)F.storeShip(root,manifest,key,s);F.writeManifest(root,manifest);F.assemble(root);}
 return {ok,refused,done,kept};
}
module.exports={restamp};
if(require.main===module){
 const args=process.argv.slice(2),check=args.includes('--check');if(args.some(a=>a!=='--check')){console.error('usage: restamp-model-keys.cjs [--check]');process.exit(1);}
 const r=restamp(path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{write:!check});
 if(r.refused.length)console.error('Not good under today\'s tables (scripts/refresh-examples.cjs makes them anew): '+r.refused.join(', '));
 console.log(`${r.ok?check?'To write':'Written':'Nothing written; would be'}: ${r.done.length}; already today's: ${r.kept.length}; refused: ${r.refused.length}`);
 if(!r.ok)process.exitCode=1;else if(!check&&r.done.length)console.log('Now: node scripts/update-asset-manifest.cjs');
}
