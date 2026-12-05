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
test('data/user-examples.js is these files, the game does not load it, and Core lists the same keys',()=>{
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
// 2026-12-02 (reference-fidelity review, twice) every one of the eighteen, every field, compared value by value (key order aside): the
// load steps add no part and no fitting, remove none, move, turn and resize none. What they may write is listed here, each with its
// own check (measured: docs/benchmarks/user-examples-2026-12-02/detail.json):
//  - d: a compartment's depth is the cube root of its room, and the room itself is the user's (the first version of this test
//    allowed 26 m on the Mandator II's #2268 and 0.3 m on the Acclamator's #14 by name; the rule replaces those two allowances);
//  - engineMountSupport: the cache key only, or the whole derived support where the user's file carried none (Onager);
//  - mountSupport, base, low: a turret's derived support, every number within 1 mm;
//  - yaw, offsetX, offsetZ: the default 0 written out; loft: 0.9999… = 1;
//  - tilt, localMount: an empty value (false, null) dropped, never a direction (the Mandator II's six sloped launchers lost theirs
//    until deserialize kept it); launcherBlocked is not on the list: it must be the user's;
//  - top level: shieldTarget's default 1, the material records (derived caches, their keys), nextId, and hatch ids renumbered
//    when they clash (carrier), nothing else of a hatch.
test('all eighteen, every field: the stored example differs from the user\'s file only in what the load steps derive',()=>{
 const obj=x=>x&&typeof x==='object',walk=(a,b,p,o)=>{if(a===b)return o;if(obj(a)&&obj(b)&&Array.isArray(a)===Array.isArray(b)&&(!Array.isArray(a)||a.length===b.length)){for(const k of new Set([...Object.keys(a),...Object.keys(b)]))walk(a[k],b[k],p+'.'+k,o);}else o.push([p,a,b]);return o;};
 const near=(o,tol)=>o.every(([,a,b])=>typeof a==='number'&&typeof b==='number'&&Math.abs(a-b)<=tol),empty=v=>v===undefined||v===null||v===false;
 for(const key of C.USER_EXAMPLE_KEYS){const own=JSON.parse(file(key)),stored=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz'))));
  for(const f of new Set([...Object.keys(own),...Object.keys(stored)])){if(f==='parts'||f==='fits')continue;const o=walk(own[f],stored[f],f,[]);if(!o.length)continue;
   if(f==='shieldTarget')assert.ok(own[f]===undefined&&stored[f]===1,key+': shieldTarget');
   else if(f==='hatches')assert.ok(o.every(([p,a,b])=>/^hatches\.\d+\.id$/.test(p)&&Number.isInteger(a)&&Number.isInteger(b)),key+': hatches differ beyond their ids: '+o[0][0]);
   // 2026-12-05 (E-11: what a sensor is for and whether a command room is the droid computer are marks on the part, not read from its
   // name) the load step writes the marks' version; the user's files predate it.
   else if(f==='partRoleVersion')assert.ok(own[f]===undefined&&stored[f]===C.PART_ROLE_VERSION,key+': partRoleVersion');
   else assert.ok(['armoredMaterial','structuralMaterial','nextId'].includes(f),`${key}: ${f} differs (${o[0][0]})`);}
  // 2026-12-04 (user: the ISD-72x's local field generator comes with the dome, at half size) the generator at each ISD-72x's root is
  // derived on load (syncDomeFields): the user's generator under a dome is adopted and resized, a missing one is added. Those parts are
  // checked against what loading the user's own file derives, and left out of the field-by-field comparison below.
  const derived=new Set(stored.parts.filter(p=>p.fieldRoot).map(p=>p.id)),loaded=C.deserialize(structuredClone(own));
  for(const id of derived){const q=stored.parts.find(p=>p.id===id),r=loaded.parts.find(p=>p.id===id);assert.ok(r&&r.fieldRoot&&r.k==='localField'&&r.fieldSensorId===q.fieldSensorId,key+': generator #'+id+' is what loading derives');
   assert.ok(Math.abs(r.d-q.d)<1e-9&&r.c.every((v,j)=>Math.abs(v-q.c[j])<1e-6),key+': generator #'+id+' sits where loading puts it');}
  // 2026-12-04 (user「ISDの射撃管制装置はまだ部品化されてないの？」→ fixed size, 3 turrets) the one builder change to the two Imperial
  // designs: their fire-control device #670 is replaced by the part of its kind at its own place and size (Core.isdFireDirectorPart).
  if(key==='imperial'||key==='imperial2'){const p=own.parts.find(x=>x.id===670),q=stored.parts.find(x=>x.id===670);
   assert.ok(p&&q&&q.equipmentId==='isdFireDirector'&&q.skinAsset==='isd_fire_director'&&q.form==='reference'&&q.fireControl===undefined&&q.mesh===undefined,key+': #670 is the fire director');
   assert.ok(q.c.every((v,j)=>Math.abs(v-p.c[j])<1e-9)&&q.s.every((v,j)=>Math.abs(v-p.s[j])<1e-9),key+': #670 keeps its place and size');derived.add(670);}
  const keep=(list,a)=>list==='parts'?a.filter(p=>!derived.has(p.id)):a;
  for(const list of ['parts','fits']){const mine=keep(list,own[list]),theirs=keep(list,stored[list]);assert.equal(JSON.stringify(theirs.map(p=>p.id)),JSON.stringify(mine.map(p=>p.id)),key+': the same '+list+' in the same order');
   mine.forEach((p,i)=>{const q=theirs[i];for(const f of new Set([...Object.keys(p),...Object.keys(q)])){const o=walk(p[f],q[f],'',[]);if(!o.length)continue;const at=`${key} ${list} #${p.id}: ${f}`;
    if(list==='parts'&&f==='d'){assert.ok(Array.isArray(q.room)&&JSON.stringify(q.room)===JSON.stringify(p.room),at+': the room is the user\'s');assert.ok(Math.abs(q.d-Math.cbrt(q.room[0]*q.room[1]*q.room[2]))<1e-9,at+': the depth is the room\'s');}
    else if(list==='parts'&&f==='engineMountSupport')assert.ok(p[f]===undefined||o.every(([path])=>path==='.sourceKey'),at+' differs beyond its cache key: '+o[0][0]);
    else if(list==='parts'&&(f==='yaw'||f==='offsetX'||f==='offsetZ'))assert.ok(p[f]===undefined&&q[f]===0,at);
    else if(list==='parts'&&f==='loft')assert.ok(near(o,1e-12),at);
    else if(list==='fits'&&(f==='base'||f==='low'||f==='mountSupport'))assert.ok(near(o,1e-3),at+': '+o.find(([,a,b])=>!(Math.abs(a-b)<=1e-3))?.[0]);
    // 2026-12-05 (E-11) a file without the marks' version gets them from the old name rule, once: comms on a sensor whose name says
    // communications only (the two ISDs' #106), droidControl on a command room named for the droid computer (none of the eighteen).
    else if(list==='parts'&&f==='comms')assert.ok(p[f]===undefined&&q[f]===true&&(q.k==='sensor'||q.k==='scanner')&&C.legacyCommsLabel(q.label),at);
    else if(list==='parts'&&f==='droidControl')assert.ok(p[f]===undefined&&q[f]===true&&q.k==='command'&&/ドロイド制御/.test(q.label||''),at);
    else if(list==='fits'&&(f==='tilt'||f==='localMount'))assert.ok(empty(p[f])&&q[f]===undefined,at+': a pose was dropped');
    else assert.fail(at+' differs');}});}}
});
