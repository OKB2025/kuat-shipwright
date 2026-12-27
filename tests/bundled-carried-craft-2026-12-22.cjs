// 2026-12-22 #184: a bundled ship keeps the figures of the craft it plans to carry. After a new calculation version (Core.FLEET_PROFILE_VERSION)
// Core drops figures of an older one, so a ship refreshed with old copies lost part of its craft's figures (their power profile, the fuel they
// draw). scripts/build-user-examples.cjs --carried puts the bundled craft's present figures in; this fails when that step was left out.
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..'));
const {C,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const read=f=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,f))).toString('utf8')),plain=x=>JSON.parse(JSON.stringify(x));
const craftOf=ref=>JSON.parse(fs.readFileSync(path.join(root,'data/examples',ref,'craft.json'),'utf8'));
test('the bundled ships carry the present figures of the bundled craft',()=>{
 let seen=0;
 for(const key of Object.keys(data.designs).filter(k=>!data.designs[k].variantOf)/* 2026-12-27 a ship in another navy's colours has no files of its own */)for(const [where,file] of [['source',`assets/source/examples/${key}.json.gz`],['bundled',`data/examples/${key}/design.json.gz`]]){
  const raw=read(file),d=raw.design||raw;
  for(const row of d.plannedAir||[]){if(!row.design?.ref)continue;seen++;const at=`${key} ${where} ${row.design.ref}`,own=craftOf(row.design.ref);
   assert.equal(row.design.requiresBlueprint,undefined,at+': figures of an older version (run build-user-examples.cjs --carried)');
   assert.equal(row.design.craft.powerProfile.profileVersion,C.FLEET_PROFILE_VERSION,at);
   // 2026-12-23 (additional review: only mass and propulsion were compared, so old guns, heat or stores would have passed) the whole record, but for the row's own name and, in the bundled file, the reference speed Core sets on loading
   const figures=({blueprintSha256:_b,name:_n,craft,...rest})=>{const {speedReference,...c}=craft;return plain({...rest,craft:where==='source'?craft:c});};
   assert.deepEqual(figures(row.design),figures(own),at);
  }}
 assert.ok(seen>=12,'the check saw the ships that plan to carry craft: '+seen);
});
// 2026-12-23 (additional review): --carried wrote the design files one by one and their list last; broken off in between, the next run found every file up to date and left a list that did not match.
test('build-user-examples --carried writes the files and their list together, and stops when the two do not match',()=>{
 const os=require('node:os'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'ks-carried-')),src=path.join(dir,'assets/source/examples'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
 try{
  fs.mkdirSync(src,{recursive:true});const craft=JSON.parse(fs.readFileSync(path.join(root,'data/examples/tie_ln_remodel/craft.json'),'utf8')),{blueprintSha256:_own,...own}=craft;fs.mkdirSync(path.join(dir,'data/examples/tie_ln_remodel'),{recursive:true});fs.writeFileSync(path.join(dir,'data/examples/tie_ln_remodel/craft.json'),JSON.stringify(craft));
  const put=(key,mass)=>{const raw=Buffer.from(JSON.stringify({name:key,plannedAir:[{n:12,design:{...own,name:'Mine',craft:{...own.craft,mass}}}]})),gz=zlib.gzipSync(raw);fs.writeFileSync(path.join(src,key+'.json.gz'),gz);return {file:`assets/source/examples/${key}.json.gz`,gzip_sha256:sha(gz),source_sha256:sha(raw),source_bytes:raw.length};};
  const list=designs=>fs.writeFileSync(path.join(src,'manifest.json'),JSON.stringify({designs})),state=()=>fs.readdirSync(src).sort().map(f=>f+sha(fs.readFileSync(path.join(src,f)))).join(),run=()=>spawnSync(process.execPath,[path.join(root,'scripts/build-user-examples.cjs'),'--carried'],{env:{...process.env,KS_TEST_ROOT:dir},encoding:'utf8'});
  list({a:put('a',1),b:put('b',own.craft.mass)});let r=run();assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/a: 1 carried craft/);
  const m=JSON.parse(fs.readFileSync(path.join(src,'manifest.json'),'utf8')).designs;for(const k of ['a','b']){const gz=fs.readFileSync(path.join(src,k+'.json.gz')),raw=zlib.gunzipSync(gz);assert.equal(m[k].gzip_sha256,sha(gz));assert.equal(m[k].source_sha256,sha(raw));const row=JSON.parse(raw).plannedAir[0].design;assert.deepEqual(row,{...own,name:'Mine'});}
  let was=state();r=run();assert.equal(r.status,0);assert.match(r.stdout,/up to date/);assert.equal(state(),was);
  // files already new, the list still old: what a run that broke off leaves
  const old=put('b',2);put('b',own.craft.mass);list({a:put('a',3),b:old});was=state();r=run();assert.equal(r.status,1);assert.match(r.stderr,/b: the stored file does not match/);assert.equal(state(),was,'nothing written');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
