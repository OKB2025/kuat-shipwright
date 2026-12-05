'use strict';
// E-12 (judgment audit 2026-12-04, fixed 2026-12-05): a ship launcher's line of fire meets the sensors and the engines that stand
// outside the hull, by their own shapes. It met the structures and the fittings' boxes only, so a launcher could fire through an
// ISD-72x dome or an engine bell. No stored example launcher changes (all nine examples with launchers compared, 2026-12-05).
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const load=key=>C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))));
test('a sensor dome, then an engine, set in a launcher\'s line close it; clear of the line they do not',()=>{
 const s=load('acclamator'),f=s.fits.find(x=>x.id===64);assert.ok(f&&C.isShipLauncher(f));assert.equal(C.launcherClearance(s,f),true,'clear as stored');
 const g=C.launcherGeometry(f),at=C.add(g.muzzles[0],C.mul(g.axis,40)),id=Math.max(...s.parts.map(p=>p.id))+1;
 s.parts.push({id,k:'sensor',label:'test dome',c:at,d:12});assert.equal(C.launcherClearance(s,f),false,'a sensor in the line');
 s.parts.at(-1).c=C.add(at,C.mul(C.norm(C.cross(g.axis,Math.abs(g.axis[1])>.9?[1,0,0]:[0,1,0])),60));assert.equal(C.launcherClearance(s,f),true,'the same sensor 60 m to the side');
 s.parts.pop();s.parts.push({id,k:'engine',label:'test engine',c:at,d:12,dir:[-1,0,0]});assert.equal(C.launcherClearance(s,f),false,'an engine in the line');
});
