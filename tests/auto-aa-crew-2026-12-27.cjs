'use strict';
/* 2026-12-27 (user「減らす」): an automated point defence mount takes no more than 5 (docs/auto-aa-crew-2026-12-27.md); a mount of the first generation,
   a manned one and every other gun keep their count. */
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const root=path.join(__dirname,'..'),context=vm.createContext({console,performance,structuredClone,URL,setTimeout,clearTimeout});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),context,{filename:f});
const C=vm.runInContext('Core',context),M=C.CREW_PROFILES.manual,A=C.CREW_PROFILES.automated;
const near=(a,b,m)=>assert.ok(Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(b)),`${m||''} ${a} vs ${b}`);
const load=k=>C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples',k+'.json.gz')))));

test('every point defence gun, automated: at most 5 a mount, and never more than before',()=>{
 let n=0;for(const k in C.FITS){const d=C.FITS[k];if(d.cat!=='w'||d.craft||k==='shipMsl')continue;const f={k,s:1},auto=C.fitMountCrew({...f,crewProfile:'automated'}),was=(C.fitSpec(f).crew||0)*A.gunMountK,pd=C.weaponRoles(C.fitSpec(f)).pointDefense;
  if(pd){n++;near(auto,Math.min(was,5),k);}else near(auto,was,k+' is not a point defence gun');
  near(C.fitMountCrew({...f,techGen:1}),(C.fitSpec(f).crew||0)*M.gunMountK,k+' manned');/* 2026-12-28 (user「等級「なし」はなくして」, docs/no-unset-generation-2026-12-28.md): the full hands are the first generation's; one with none written is of the fourth now */}
 assert.ok(n>=7,`${n} point defence guns`);
});

test('by generation: the first keeps its hands, the others and none take the 5',()=>{
 const f={k:'pdTwin03',s:1,crewProfile:'automated'};near(C.fitMountCrew({...f,techGen:1}),C.FITS.pdTwin03.crew*A.gunMountK,'first');for(const g of [2,3,4,5,6])near(C.fitMountCrew({...f,techGen:g}),5,'generation '+g);near(C.fitMountCrew(f),5,'none');
});

test('the Raider: her 8 anti-air mounts take 5 each, and her whole crew has a berth',()=>{
 const s=load('raider_ii'),S=C.computeStats(s),aa=s.fits.filter(f=>f.k==='quadL200MT');assert.equal(aa.length,8);
 for(const f of aa)assert.ok(S.crewFits[f.id]>=5&&S.crewFits[f.id]<5.5,`mount ${S.crewFits[f.id]}`);/* 5 and the hands of its charge */
 assert.ok(S.crewAboard>=S.crew,`${S.crewAboard} of ${S.crew} housed`);
});
