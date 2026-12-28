'use strict';
/* 2026-12-28 (user「もしかしてネピュラ級が窓がないのもそれが理由？」「自動の窓がついてないということは窓をパーツとしてつけてる可能性があるので直して。」): nineteen bundled ships had the windows the game draws switched off
   (lights 'off') and windows and lamps of their own as parts. The parts are off, the drawn windows are on; what stays is the window in front of the bridge or the cockpit. docs/ship-windows-2026-12-28.md */
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,f))));
// key: the window parts that stay, by label
const KEPT={nebula:['艦橋・窓の帯'],proclamator:['艦橋・窓の帯'],vindicator:['艦橋・窓'],enforcer:['艦橋・窓'],immobilizer418:['艦橋・窓'],
 nebulon_b:['艦橋・窓の帯','艦橋・窓','艦橋・窓の下の縁','艦橋・窓の間の箱'],nebulon_b_imperial:['艦橋・窓の帯','艦橋・窓','艦橋・窓の下の縁','艦橋・窓の間の箱'],
 vigil:['艦橋・窓の帯','艦橋・窓下の顎','艦橋・窓'],raider_ii:['艦橋・窓の帯','艦橋・窓下の顎','艦橋・窓'],marauder:['舷側・六角の扉の灯'/* the red mark round the docking door */,'艦橋・窓','艦橋・窓の枠'],
 cr90:['艦橋の窓','艦橋窓の枠と桟'],consular:['艦橋の窓','艦首の感知器・ドッキング灯'],charger_c70:['艦橋の窓','艦首の感知器・ドッキング灯'],dp20:['操縦席の窓'],hammerhead:['艦橋の窓'],gr75:['船橋の窓'],
 gozanti:['艦橋・窓の縁','艦橋・窓'],brahatok:['艦橋の窓'],jtype327:['操縦席の窓']};
const GUIDE=/縦の誘導灯/; // the guide lights of a hatch are the hangar's own

for(const [k,keep] of Object.entries(KEPT))test(k+': the drawn windows are on, and of the window parts only those of the bridge are left',()=>{
 for(const f of [`assets/source/examples/${k}.json.gz`,`data/examples/${k}/design.json.gz`]){const d=read(f);assert.equal(d.lights,'white',f);
  assert.deepEqual(d.parts.filter(p=>p.k==='struct'&&/窓|灯/.test(p.label||'')&&!GUIDE.test(p.label)).map(p=>p.label),keep,f);
  const ids=new Set(d.parts.map(p=>p.id)),fits=new Set(d.fits.map(p=>p.id));for(const g of d.groups||[]){for(const i of g.parts)assert.ok(ids.has(i),`${g.name}: part ${i} is there`);for(const i of g.fits||[])assert.ok(fits.has(i),`${g.name}: gun ${i} is there`);
   assert.ok(g.parts.length||(g.fits||[]).length||(g.groups||[]).length||(g.hatches||[]).length,g.name+' is not empty');}}
});
test('the game draws windows on every one of them',()=>{
 const cx=vm.createContext({console,navigator:{language:'en-US'},window:{},document:undefined,performance});for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 const C=vm.runInContext('Core',cx);for(const k of Object.keys(KEPT))assert.equal(C.hullLights(C.deserialize(read(`data/examples/${k}/design.json.gz`))),'white',k);
});
