// 2026-11-30 Fire-control devices counted by what they are (handoff 2026-11-28 item 9; user: the CR-90's radar is the finned unit above and
// below the mid-body, drawn as ordinary parts; the ISD's structure 670 directs 3 turrets). A part's fireControl gives its count; the parts of
// one device share fireControlGroup and count once. Saved designs without such a part keep the earlier name and hull rules.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const C=vm.runInContext('Core',context),copy=x=>JSON.parse(JSON.stringify(x));
const stored=key=>C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))));
const manifest=JSON.parse(fs.readFileSync(path.join(root,'assets/source/cr90/hull-manifest.json'),'utf8'));

test('the CR-90 radar: two units of ordinary parts at the measured source bounds, one device directing one turret',()=>{
 const s=stored('cr90'),radar=s.parts.filter(p=>/レーダーの/.test(p.label||''));
 assert.equal(radar.length,12,'per unit: a turntable, four frame plates, the array panel');
 for(const p of radar){assert.equal(p.k,'struct');assert.ok(['cylinder','trap'].includes(p.form),p.form);assert.equal(p.skinAsset,undefined);}
 const panels=radar.filter(p=>p.fireControl);assert.equal(panels.length,2);assert.ok(panels.every(p=>p.fireControl===1&&p.fireControlGroup==='cr90-radar'));
 // every part stays within its unit's source bounds (no swelling beyond the original)
 for(const u of manifest.detached_radar_units){const [lo,hi]=u.game_bounds_m,mine=radar.filter(p=>u.label==='dorsal'?p.c[1]>16:p.c[1]<16);assert.equal(mine.length,6);
  for(const p of mine){const b=C.partAABB(p);for(let i=0;i<3;i++){assert.ok(b[i]>=lo[i]-.02&&b[i+3]<=hi[i]+.02,`${p.label} ${i}: ${b[i]}..${b[i+3]} vs ${lo[i]}..${hi[i]}`);}}}
 assert.equal(C.fireControlTurrets(s),2,'bridge 1, radar 1 (user「CR-90 … 艦橋1、レーダー1」)');
});
test('the radar units left the STL hull render; the payload is the one recorded',()=>{
 assert.equal(manifest.detached_radar_units.length,2);assert.equal(manifest.detached_radar_triangles,1300);
 const asset=vm.runInContext('YardReferenceData.assets.cr90_stl_hull',context);assert.equal(asset.faces,manifest.render_triangles);assert.equal(asset.faces,206939-1300);
 const payload=Buffer.from(asset.data,'base64');assert.equal(require('node:crypto').createHash('sha256').update(payload).digest('hex'),manifest.packed_sha256);
});
test('the count follows the value, not the name: a renamed device keeps it, a named part without the value adds nothing',()=>{
 const isd=stored('imperial');assert.equal(C.fireControlTurrets(isd),19);
 const fc=isd.parts.find(p=>p.id===670);assert.equal(fc.fireControl,3);fc.label='改名した装置';assert.equal(C.fireControlTurrets(isd),19,'renamed, still 3');
 const t=C.deserialize(copy(C.serialize(isd)));assert.equal(t.parts.find(p=>p.id===670).fireControl,3,'kept through save and load');assert.equal(C.fireControlTurrets(t),19);
 const cr=stored('cr90');for(const p of cr.parts)if(p.fireControl)p.fireControlGroup='x'+p.id;assert.equal(C.fireControlTurrets(cr),3,'two separate devices would count twice');
 for(const p of cr.parts){delete p.fireControl;delete p.fireControlGroup;}assert.equal(C.fireControlTurrets(cr),2,'a design saved before: the hull rule still counts its radar');
});
test('load validation: only a whole count from 1 to 64 is kept',()=>{
 const s=stored('cr90'),o=copy(C.serialize(s)),p=o.parts.find(q=>q.fireControl);for(const [v,keep] of [[2,true],[0,false],[1.5,false],[65,false],['3',false]]){p.fireControl=v;const t=C.deserialize(copy(o));assert.equal(t.parts.find(q=>q.id===p.id).fireControl,keep?v:undefined,String(v));}
});
