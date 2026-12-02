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
  assert.equal(JSON.stringify(built.parts.map(part)),JSON.stringify(own.parts.map(part)),key+': parts');assert.equal(JSON.stringify(built.fits.map(fit)),JSON.stringify(own.fits.map(fit)),key+': fittings');/* 2026-12-02 compared as text: the two lists are arrays of different realms (the runtime's and this file's), which deepEqual tells apart although the contents are the same (the full run failed here for that reason alone) */}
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
// 2026-12-02 (reference-fidelity review) every one of the eighteen, every field: the load steps add no part and no fitting, remove none,
// move and resize none. What they write is listed here, with the measured sizes (/tmp/ks-verify/20261202-userex-fielddiff, recorded in
// docs/user-examples-and-prices-2026-12-02.md): the hull's stored outline (hullProfile, hullData), the engine mounts' and turrets' derived
// supports (engineMountSupport, mountSupport with base/low within 1 mm), defaults written out (yaw, offsetX, offsetZ = 0; loft's 0.9999… = 1),
// a fitting's derived pose flags (tilt, localMount, launcherBlocked), and a compartment's depth d fitted to its room (the Mandator II's
// distributed reactor room #2268 330 -> 304.32 m and the Acclamator's main reactor #14 by 0.29 m; elsewhere rounding only).
test('all eighteen, every field: the stored example differs from the user\'s file only in what the load steps derive',()=>{
 const PART=new Set(['hullProfile','hullData','engineMountSupport','loft','yaw','offsetX','offsetZ','d']),FIT=new Set(['tilt','localMount','launcherBlocked','base','low','mountSupport']),DEPTH={mandator2:{2268:26},acclamator:{14:.3}},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 for(const key of C.USER_EXAMPLE_KEYS){const own=JSON.parse(file(key)),stored=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz'))));
  for(const [list,allowed] of [['parts',PART],['fits',FIT]]){assert.equal(JSON.stringify(stored[list].map(p=>p.id)),JSON.stringify(own[list].map(p=>p.id)),key+': the same '+list+' in the same order');
   own[list].forEach((p,i)=>{const q=stored[list][i];for(const f of new Set([...Object.keys(p),...Object.keys(q)])){if(same(p[f],q[f]))continue;assert.ok(allowed.has(f),`${key} ${list} #${p.id}: ${f} differs`);
    if(f==='d')assert.ok(Math.abs(p.d-q.d)<=(DEPTH[key]?.[p.id]||1e-9),`${key} #${p.id}: depth ${p.d} -> ${q.d}`);
    if(f==='base'||f==='low')assert.ok(Math.abs((p[f]||0)-(q[f]||0))<1e-3,`${key} #${p.id}: ${f}`);
    if(f==='yaw'||f==='offsetX'||f==='offsetZ')assert.ok(p[f]===undefined&&q[f]===0,`${key} #${p.id}: ${f}`);
    if(f==='loft')assert.ok(p.loft.flat().every((v,j)=>Math.abs(v-q.loft.flat()[j])<1e-12),`${key} #${p.id}: loft`);}});}}
});
