// 2026-11-30 Fire-control devices counted by what they are (handoff 2026-11-28 item 9; user: the CR-90's radar is the finned unit above and
// below the mid-body, drawn as ordinary parts; the ISD's structure 670 directs 3 turrets). A part's fireControl gives its count; the parts of
// one device share fireControlGroup and count once. A part without the value keeps the earlier name rule (the CR-90 hull rule is gone:
// the hull asset no longer holds the radar).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const C=vm.runInContext('Core',context),copy=x=>JSON.parse(JSON.stringify(x));
const stored=key=>C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))));
const manifest=JSON.parse(fs.readFileSync(path.join(root,'assets/source/cr90/hull-manifest.json'),'utf8'));

test('the CR-90 radar: two units of ordinary parts at the measured source bounds, one device directing one turret',()=>{
 const s=stored('cr90'),radar=s.parts.filter(p=>/レーダーの/.test(p.label||''));
 assert.equal(radar.length,20,'per unit: a turntable, six frame plates, two beams, the array panel');
 for(const p of radar){assert.equal(p.k,'struct');assert.ok(['cylinder','trap'].includes(p.form),p.form);assert.equal(p.skinAsset,undefined);}
 const panels=radar.filter(p=>p.fireControl);assert.equal(panels.length,2);assert.ok(panels.every(p=>p.fireControl===1&&p.fireControlGroup==='cr90-radar'));
 // every part stays within its unit's source bounds (no swelling beyond the original)
 for(const u of manifest.detached_radar_units){const [lo,hi]=u.game_bounds_m,mine=radar.filter(p=>u.label==='dorsal'?p.c[1]>16:p.c[1]<16);assert.equal(mine.length,10);
  for(const p of mine){const b=C.partAABB(p);for(let i=0;i<3;i++){assert.ok(b[i]>=lo[i]-.02&&b[i+3]<=hi[i]+.02,`${p.label} ${i}: ${b[i]}..${b[i+3]} vs ${lo[i]}..${hi[i]}`);}}}
 assert.equal(C.fireControlTurrets(s),2,'bridge 1, radar 1 (user「CR-90 … 艦橋1、レーダー1」)');
 // each unit's parts form one connected piece standing on the hull's mid-body (reference review 2026-12-01: the panel stood apart before
 // its beams were added); the turntable touches the hub's end cap at the unit's source bound
 for(const flip of [false,true]){const mine=radar.filter(p=>flip?p.c[1]<16:p.c[1]>16),B=mine.map(p=>C.partAABB(p)),touch=(a,b)=>[0,1,2].every(i=>a[i]<=b[i+3]+.02&&b[i]<=a[i+3]+.02);
  const seen=new Set([0]),todo=[0];while(todo.length){const i=todo.pop();for(let j=0;j<B.length;j++)if(!seen.has(j)&&touch(B[i],B[j])){seen.add(j);todo.push(j);}}assert.equal(seen.size,mine.length,(flip?'ventral':'dorsal')+' parts are one piece');}
});
test('the radar parts are exterior: the stock refit puts no machinery inside them, and the flag survives save and load',()=>{
 // physics review 2026-12-01: before the flag, the main power distribution room was placed inside the ventral array panel
 const s=stored('cr90'),radar=s.parts.filter(p=>/レーダーの/.test(p.label||''));assert.ok(radar.every(p=>p.exterior===true));
 const inside=(p,q)=>{const b=C.partAABB(p);return q.every((v,i)=>v>=b[i]-1e-6&&v<=b[i+3]+1e-6);};
 for(const q of s.parts)if(!/レーダーの/.test(q.label||'')&&!C.isShapePart(q))for(const p of radar)assert.ok(!inside(p,q.c),`${C.partLabel(q)} #${q.id} sits inside ${p.label} #${p.id}`);
 // every part's centre and the points through its body are outside the hull space (an exterior part is never hull space, and the radar's room is also
 // cut out of the reference hull's collision union: reviews 2026-12-01)
 for(const p of radar){const b=C.partAABB(p);for(const f of [[.5,.5,.5],[.25,.5,.5],[.75,.5,.5],[.5,.25,.5],[.5,.75,.5],[.5,.5,.25],[.5,.5,.75]]){const q=[0,1,2].map(i=>b[i]+(b[i+3]-b[i])*f[i]);if(C.inPart?C.inPart(p,q)!==false:true)assert.equal(C.insideOriginalEnvelope(s,q),false,p.label+' '+f+' is not hull space');}}
 const t=C.deserialize(copy(C.serialize(s)));assert.ok(t.parts.filter(p=>/レーダーの/.test(p.label||'')).every(p=>p.exterior===true));
});
test('the radar units left the STL hull render; the payload is the one recorded',()=>{
 assert.equal(manifest.detached_radar_units.length,2);assert.equal(manifest.detached_radar_triangles,1300);
 const asset=vm.runInContext('YardReferenceData.assets.cr90_stl_hull',context);assert.equal(asset.faces,manifest.render_triangles);assert.equal(asset.faces,206939-1300);
 const payload=Buffer.from(asset.data,'base64');assert.equal(require('node:crypto').createHash('sha256').update(payload).digest('hex'),manifest.packed_sha256);
});
test('the count follows the value, not the name: a renamed device keeps it; a part without the value counts only by the old name rule',()=>{
 const isd=stored('imperial');assert.equal(C.fireControlTurrets(isd),19);
 const fc=isd.parts.find(p=>p.id===670);assert.equal(fc.fireControl,3);fc.label='改名した装置';assert.equal(C.fireControlTurrets(isd),19,'renamed, still 3');
 const t=C.deserialize(copy(C.serialize(isd)));assert.equal(t.parts.find(p=>p.id===670).fireControl,3,'kept through save and load');assert.equal(C.fireControlTurrets(t),19);
 const cr=stored('cr90');for(const p of cr.parts)if(p.fireControl)p.fireControlGroup='x'+p.id;assert.equal(C.fireControlTurrets(cr),3,'two separate devices would count twice');
 for(const p of cr.parts){delete p.fireControl;delete p.fireControlGroup;}assert.equal(C.fireControlTurrets(cr),1,'without the radar value only the bridge counts (the hull asset no longer holds the radar; the hull rule is gone)');
});
test('load validation: only a whole count from 1 to 64 is kept',()=>{
 const s=stored('cr90'),o=copy(C.serialize(s)),p=o.parts.find(q=>q.fireControl);for(const [v,keep] of [[2,true],[0,false],[1.5,false],[65,false],['3',false]]){p.fireControl=v;const t=C.deserialize(copy(o));assert.equal(t.parts.find(q=>q.id===p.id).fireControl,keep?v:undefined,String(v));}
});
