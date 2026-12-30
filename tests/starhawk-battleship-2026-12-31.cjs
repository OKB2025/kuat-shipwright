// 2026-12-31 the user's Starhawk-class Battleship (docs/starhawk-battleship-2026-12-31.md). Run: node --test tests/starhawk-battleship-2026-12-31.cjs
// The whole calculation of this design takes minutes: the figures are read from its stored ones.
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const KEY='starhawk',gz=f=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,f)))),design=()=>gz('assets/source/examples/'+KEY+'.json.gz'),shown=gz('data/examples/'+KEY+'/prepared.json.gz').displayStats;

test('in the list as a ship of the New Republic, with the guns it was sent with, each part of the generation it was sent with',()=>{
 const row=data.designs[KEY],n={},d=design();for(const f of d.fits){n[f.k]=(n[f.k]||0)+1;assert.ok(!f.float,f.id);assert.equal(f.techGen,6);}
 assert.equal(row.faction,'rebel');assert.deepEqual(n,{oct40:10,quad70Side:24,ionH70:40,ion:4,itl:2,trc:6,shipMsl:2,pd:36});assert.equal(d.techGen,6);assert.equal(C.EXAMPLE_DOCTRINES?.[KEY]?.type??'battleship','battleship');
 const old=d.parts.filter(p=>p.techGen!=null&&p.techGen!==6);assert.equal(old.length,13);for(const p of old){assert.equal(p.techGen,5,p.label);assert.ok(['sensor','localField'].includes(p.k),p.label);}/* the Imperial's domes and tractor control it carries (user「古いものは古いままでいいのでは？」) */
});
test('its figures: nothing to warn of, every craft and man aboard',()=>{
 for(const w of shown.warnings||[])assert.equal(w.lv,'info',w.text);assert.equal(shown.jumpOK,true);assert.equal(shown.generation,6);assert.ok(shown.crewCapacity>=shown.crew+7200);
 const a=shown.plannedAviation;if(a){assert.equal(a.requestedCount,84);assert.equal(a.deployableCount,84);}
});
test('its mouth goes through the three walls behind the ring, down to the flight deck',()=>{
 const s=C.deserialize(design());C.hullGeo(s);assert.equal(s.hatches.length,1);const h=s.hatches[0],bay=s.parts.find(p=>p.id===h.bay);assert.equal(h.hullOwner,undefined);
 assert.ok(Math.abs(Math.abs(h.a[2]-h.b[2])-118)<.01);assert.ok(Math.abs(h.w-70)<.01);const front=bay.c[0]+bay.room[0]/2;let walls=0;
 for(const p of s.parts){if(p.k!=='struct'||p.form!=='mesh')continue;const T=C.structTriangles(p);for(let i=0;i<T.length;i+=9){const v=[0,1,2].map(k=>[T[i+k*3+2]-.17,T[i+k*3+1]-768.2,T[i+k*3]]),x=(a,b)=>a[0]*b[1]-a[1]*b[0],A=x(v[0],v[1]),B=x(v[1],v[2]),D=x(v[2],v[0]);
  if((A>0)!==(B>0)||(B>0)!==(D>0)||!(A+B+D))continue;const at=(B*v[0][2]+D*v[1][2]+A*v[2][2])/(A+B+D);if(at>front-60&&at<front+200)walls++;}}
 assert.equal(walls,0);
});
