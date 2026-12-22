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
 for(const key of Object.keys(data.designs))for(const [where,file] of [['source',`assets/source/examples/${key}.json.gz`],['bundled',`data/examples/${key}/design.json.gz`]]){
  const raw=read(file),d=raw.design||raw;
  for(const row of d.plannedAir||[]){if(!row.design?.ref)continue;seen++;const at=`${key} ${where} ${row.design.ref}`,own=craftOf(row.design.ref);
   assert.equal(row.design.requiresBlueprint,undefined,at+': figures of an older version (run build-user-examples.cjs --carried)');
   assert.equal(row.design.craft.powerProfile.profileVersion,C.FLEET_PROFILE_VERSION,at);
   assert.equal(row.design.craft.mass,own.craft.mass,at);assert.deepEqual(plain(row.design.craft.powerProfile.propulsion??null),plain(own.craft.powerProfile.propulsion??null),at);
  }}
 assert.ok(seen>=12,'the check saw the ships that plan to carry craft: '+seen);
});
