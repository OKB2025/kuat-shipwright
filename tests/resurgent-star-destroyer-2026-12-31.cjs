// 2026-12-31 the user's Resurgent-class Star Destroyer (docs/resurgent-star-destroyer-2026-12-31.md). Run: node --test tests/resurgent-star-destroyer-2026-12-31.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const KEY='resurgent',gz=f=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,f)))),design=()=>gz('assets/source/examples/'+KEY+'.json.gz'),shown=gz('data/examples/'+KEY+'/prepared.json.gz').displayStats;

test('in the list as a battleship of the Empire, with the guns it was sent with, all of the sixth generation',()=>{
 const row=data.designs[KEY],d=design(),n={};assert.equal(row.faction,'empire');assert.equal(row.name,'Resurgent-class Star Destroyer');for(const f of d.fits){n[f.k]=(n[f.k]||0)+1;assert.ok(!f.float,f.id);assert.equal(f.techGen,6);}
 assert.deepEqual(n,{triple480:3,triple320:4,twin240:2,quad175:8,ion:2,ionH70:2,triple25F:2,ciws8:24,shipMsl:2,trc:5});for(const p of d.parts)if(p.techGen!=null)assert.equal(p.techGen,6,p.label);
 assert.deepEqual(J(C.EXAMPLE_DOCTRINES?.[KEY]??{type:'battleship',roles:['line']}),{type:'battleship',roles:['line']});
});
test('its figures: nothing to warn of, every craft and man aboard',()=>{
 for(const w of shown.warnings||[])assert.equal(w.lv,'info',w.text);assert.equal(shown.jumpOK,true);assert.equal(shown.generation,6);assert.ok(shown.crewCapacity>=shown.crew+8000);
 const a=shown.plannedAviation;if(a){assert.equal(a.requestedCount,168);assert.equal(a.deployableCount,168);}
});
test('seven mouths, each with a deck behind it that is as wide as the mouth',()=>{
 const s=C.deserialize(design());C.hullGeo(s);assert.equal(s.hatches.length,7);const faces={};
 for(const h of s.hatches){faces[h.face]=(faces[h.face]||0)+1;assert.equal(h.portal,true);const bay=s.parts.find(p=>p.id===h.bay);assert.equal(bay?.k,'hangar');assert.ok(Math.hypot(...h.a.map((v,i)=>v-h.b[i]))<=bay.room[0]+.01);}
 assert.deepEqual(faces,{bottom:1,stbd:3,port:3});
});
