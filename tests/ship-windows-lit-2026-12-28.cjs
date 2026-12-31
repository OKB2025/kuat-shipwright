'use strict';
/* 2026-12-28 (user「同じように直す」, of the ships whose drawn windows were already on): twenty-two bundled ships had windows and lamps as parts as well as the windows the game draws. The parts are off;
   what stays is the window in front of the bridge, the lights that guide craft in and the red marks. docs/ship-windows-2026-12-28.md */
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,f))));
const CIS=/砲列連絡灯|砲列用通路窓|艦首舷灯|艦首側灯格納部|上層部連絡窓|連絡窓遮光庇|進入管制窓|連続監視窓|管制室側面灯|周視灯|後楼整備灯|艦隊連絡窓/,TOWER=/航法窓|整備灯|窓灯|灯火/;
// key: what is gone, what stays (the bridge's window first), the number of parts
const SHIPS={invisible_hand:[CIS,['前面艦橋窓・緑帯','後楼・横通式窓帯','旗艦艦橋・前方観測窓','発着灯'],591/* 2026-12-31 one more on this one, the Providence, the Munificent and the Recusant: the slave circuit (docs/slave-circuit-2026-12-31.md) */],providence:[CIS,['前面艦橋窓・緑帯','塔頂管制窓・暗帯','塔頂観測室・前面連続窓','発着灯'],493/* 2026-12-30 491 before: the port store in two boxes, each inside the hull (docs/interior-inside-2026-12-29.md) */],
 provocator:[/前部観測窓|舷窓|翼端の観測窓|側面小窓|航法窓/,['艦橋｜主観測窓帯','艦橋前面の観測窓'],571],gladiator:[/前部観測窓|舷窓|翼端の観測窓/,['艦橋｜主観測窓帯','艦橋前面の観測窓','標識灯列'],527],
 secutor:[/暗色窓面|後退窓|高層観測窓|低層観測窓/,['艦橋ポッドの連続観測窓','後方着艦灯'],659],republic_sd:[/縦長灯/,['艦橋・観測帯','指揮所・側面観測窓'/* each of the fourteen has a command room behind it: without them the ship's sensors fall by 80% */,'発着灯'],383],bulk_freighter:[/機械の窓|格子窓/,['船橋・窓の奥','船橋・窓の灯'],380],
 venator:[/誘導灯|標識灯/,['前方観測窓'],309],procursator:[TOWER,['指揮室の連続窓','上段の連続窓'],256],allegiance:[TOWER,['指揮室の連続窓'],522],tector:[TOWER,['指揮室の連続窓'],257],imperial:[TOWER,['指揮室の連続窓'],251],
 imperial2:[TOWER,['指揮室の連続窓'],241],mon_mothma:[TOWER,['指揮室の連続窓'],245],dominator:[TOWER,['指揮室の連続窓'],342],freighter_spacecraft:[/箱の窓|腰の窓/,['操舵室・窓','操舵室・前の灯'],147],
 munificent:[/灯窓列|下層側窓帯/,['艦橋・正面および舷側の展望窓'],261/* 2026-12-30 258 before, for the same reason */],munificent_container:[/灯窓列|下層側窓帯/,['艦橋・正面および舷側の展望窓'],731],container_transport:[/窓灯|青い灯|舷側の灯|正面の灯|格子窓/,['船首・船橋の窓帯'],354],
 ton_falk:[/覗視窓/,['主艦橋・窓帯','艦首の誘導灯'],300],victory:[/誘導灯|標識灯/,['観測窓','赤色灯'],217],recusant:[null,['艦橋・緑色の窓帯'],371]};

for(const [k,[gone,keep,parts]] of Object.entries(SHIPS))test(k+': one set of windows, those the game draws, and the bridge\'s own',()=>{
 for(const f of [`assets/source/examples/${k}.json.gz`,`data/examples/${k}/design.json.gz`]){const d=read(f),struct=d.parts.filter(p=>p.k==='struct');assert.notEqual(d.lights,'off',f);assert.equal(d.parts.length,parts,f);
  if(gone)assert.deepEqual(struct.filter(p=>gone.test(p.label||'')).map(p=>p.label),[],f);
  else assert.deepEqual(struct.filter(p=>/舷灯|艦橋細部/.test(p.label||'')&&['#ffefad','#8fe8b7'].includes(p.paint)).map(p=>p.label),[],'the lit pieces of '+f);
  for(const l of keep)assert.ok(struct.some(p=>(p.label||'').includes(l)),f+': '+l);
  const ids=new Set(d.parts.map(p=>p.id)),fits=new Set(d.fits.map(p=>p.id));for(const g of d.groups||[]){for(const i of g.parts)assert.ok(ids.has(i),`${g.name}: part ${i} is there`);for(const i of g.fits||[])assert.ok(fits.has(i),`${g.name}: gun ${i} is there`);}}
});
