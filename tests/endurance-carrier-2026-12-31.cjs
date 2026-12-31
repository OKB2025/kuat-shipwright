// 2026-12-31 the user's Endurance-class Fleet Carrier (docs/endurance-carrier-2026-12-31.md). Run: node --test tests/endurance-carrier-2026-12-31.cjs
// The whole calculation of this design takes a minute and more: the figures are read from its stored ones.
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const KEY='endurance',gz=f=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,f)))),design=()=>gz('assets/source/examples/'+KEY+'.json.gz'),shown=gz('data/examples/'+KEY+'/prepared.json.gz').displayStats;

test('in the list as a carrier of the New Republic, with the guns it was sent with, all of the sixth generation',()=>{
 const row=data.designs[KEY],n={},d=design();for(const f of d.fits){n[f.k]=(n[f.k]||0)+1;assert.ok(!f.float,f.id);assert.equal(f.techGen,6);}
 assert.equal(row.faction,'rebel');assert.deepEqual(n,{twin40Dome:12,quad40Ion:8,pdQuad01:20,trc:4});assert.equal(d.techGen,6);assert.ok((C.EXAMPLE_DOCTRINES?.[KEY]?.roles??['carrier']).includes('carrier'));
});
test('its 132 craft and their stores are aboard, with nothing to warn of',()=>{
 assert.deepEqual(J(shown.warnings||[]),[]);assert.equal(shown.jumpOK,true);assert.equal(shown.generation,6);assert.ok(shown.crewCapacity>=shown.crew+1600);
 const a=shown.plannedAviation;if(a){assert.equal(a.requestedCount,132);assert.equal(a.deployableCount,132);}assert.equal(design().plannedAir.reduce((q,r)=>q+r.count,0),132);
});
test('its three wide mouths and the main one are open down to their decks, and nothing stands on those decks',()=>{
 const d=design();for(const h of [...d.hatches,...d.parts.flatMap(p=>p.hullData?.hatches||[])])h.open=1;/* the main hangar's door, shut at rest, stands open */const s=C.deserialize(d);C.hullGeo(s);assert.equal(s.hatches.length,6);const T=s.parts.filter(p=>p.k==='struct').map(p=>[p,C.structTriangles(p)]).filter(q=>q[1]?.length);
 for(const h of s.hatches){const bay=s.parts.find(p=>p.id===h.bay),ax=h.n[0]?0:2,sg=Math.sign(h.n[ax]),o=[0,1,2].filter(k=>k!==ax),mid=h.a.map((v,k)=>(v+h.b[k])/2+.17),half=ax===0?bay.room[0]/2:bay.room[1]/2,front=sg*bay.c[ax]+half;if(h.id===277||h.id===278)continue;/* these have doors of their own in the skin */
  const at=[];for(const [p,t] of T)for(let i=0;i<t.length;i+=9){const v=[0,1,2].map(k=>[t[i+k*3+o[0]]-mid[o[0]],t[i+k*3+o[1]]-mid[o[1]],sg*t[i+k*3+ax]]),x=(a,b)=>a[0]*b[1]-a[1]*b[0],A=x(v[0],v[1]),B=x(v[1],v[2]),D=x(v[2],v[0]);
   if((A>0)!==(B>0)||(B>0)!==(D>0)||!(A+B+D))continue;const z=(B*v[0][2]+D*v[1][2]+A*v[2][2])/(A+B+D);if((z>front+.5||h.id!==276&&z>front-half*.9&&z<front-3)/* 2026-12-31 the user's newer file: the room behind the bow mouth is cut out for the front half of its deck */&&z<front+40)at.push(p.label+' '+z.toFixed(1));}
  assert.deepEqual(at,[],String(h.id));}
});
