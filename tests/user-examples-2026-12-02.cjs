// 2026-12-02 Eighteen examples are the designs the user corrected and handed over (cooling and propulsion; handoff 2026-11-28
// "排熱を修正した作例はこっちで作って渡す"). They are taken as they are: Core.buildDesign(key) is the user's file, loaded, with
// none of the builders' passes; the stored example is that design after the game's ordinary load steps.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{test}=require('node:test'),{execFileSync}=require('node:child_process');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),U=require(path.join(root,'scripts/update-ship-examples.cjs')),{C,data}=U.loadRuntime(root);
const dir=path.join(root,'assets/source/user-examples-2026-12-02'),manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8')),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const file=key=>zlib.gunzipSync(fs.readFileSync(path.join(root,manifest.designs[key].file))),report=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,manifest.report.file))));
const SMALL=['gr75','mc30c','frigate','dreadnaught','acclamator'];
test('the eighteen designs are the user\'s files, hash for hash, and the report names the same eighteen',()=>{
 const keys=Object.keys(manifest.designs).sort();assert.equal(keys.length,18);assert.deepEqual(keys,[...C.USER_EXAMPLE_KEYS].sort());
 assert.deepEqual(report.ships.filter(s=>s.changed).map(s=>s.id).sort(),keys);assert.equal(sha(zlib.gunzipSync(fs.readFileSync(path.join(root,manifest.report.file)))),manifest.report.source_sha256);
 for(const key of keys){const raw=file(key),row=report.ships.find(s=>s.id===key);assert.equal(sha(raw),manifest.designs[key].source_sha256,key);assert.equal(sha(raw),row.fileSha256,key+': the report\'s hash');}
 assert.deepEqual(report.ships.filter(s=>!s.changed).map(s=>s.id).sort(),[...manifest.unchanged].sort());
});
test('the block in data/imperial2.js is these files and Core lists the same keys',()=>{
 assert.match(execFileSync(process.execPath,[path.join(root,'scripts/build-user-examples.cjs'),'--check'],{env:{...process.env,KS_TEST_ROOT:root}}).toString(),/18 designs/);
});
test('buildDesign gives the user\'s design: the same parts and fittings, nothing added, nothing reseated',()=>{
 const part=p=>JSON.stringify([p.id,p.k,p.form,p.c,p.s,p.outline,p.label]),fit=f=>JSON.stringify([f.id,f.k,f.p,f.a,f.host]);
 for(const key of SMALL){const built=C.buildDesign(key),own=C.deserialize(JSON.parse(file(key)));
  assert.equal(built.parts.length,manifest.designs[key].parts,key);assert.equal(built.fits.length,manifest.designs[key].fits,key);
  assert.deepEqual(built.parts.map(part),own.parts.map(part),key+': parts');assert.deepEqual(built.fits.map(fit),own.fits.map(fit),key+': fittings');}
 assert.equal(C.isUserExample('imperial'),true);assert.equal(C.isUserExample('venator'),false);assert.equal(C.isUserExample('cr90'),false);
});
test('the stored example is that design after the load steps, and weighs what the user\'s report says',()=>{
 for(const key of SMALL){const stored=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))),own=JSON.parse(file(key));
  assert.equal(stored.parts.length,own.parts.length,key);assert.equal(stored.fits.length,own.fits.length,key);
  assert.deepEqual(stored.parts.map(p=>[p.id,p.k]),own.parts.map(p=>[p.id,p.k]),key+': the same parts in the same order');
  assert.deepEqual(stored.fits.map(f=>[f.id,f.k]),own.fits.map(f=>[f.id,f.k]),key+': the same fittings in the same order');
  assert.equal(U.stable(C.withFrozenStructures(()=>U.generateBlueprint(C,key))),U.stable(stored),key+': the stored design is the generated one');}
 for(const key of ['gr75','mc30c','dreadnaught','acclamator']){const row=report.ships.find(s=>s.id===key),info=data.designs[key].info;
  assert.ok(Math.abs(info.mass/row.after.massT-1)<1e-9,`${key}: mass ${info.mass} t, the report ${row.after.massT} t`);}
});
test('what the user changed is there: the MC30c carries two heavy missiles; speed and acceleration are the report\'s',()=>{
 const count=(s,k)=>s.fits.filter(f=>f.k===k).length,mc=C.buildDesign('mc30c');assert.equal(count(mc,'shipMsl'),2,'was eight small launchers');assert.equal(count(mc,'single500'),16);assert.equal(count(mc,'monCalPD'),10);
 for(const key of ['gr75','mc30c','dreadnaught','acclamator']){const row=report.ships.find(s=>s.id===key).after.propulsion,p=data.designs[key].p;
  assert.ok(Math.abs(p.maxSpeed/row.terminalSpeedMps-1)<1e-6,`${key}: top speed ${p.maxSpeed} m/s, the report ${row.terminalSpeedMps} m/s`);assert.ok(row.workingNozzles===row.nozzleCount,key+': every nozzle works');}
});
