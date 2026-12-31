'use strict';
// 2026-12-27 (user「民間船も調べて複数種類作りゲーム内に組み込み…」「例えばミュニファスントの武装や装甲を無くしてコンテナを大量に吊るした高速輸送船などもあっていいかも」): docs/civil-ships-2026-12-27.md.
// The faction 民間, a civilian design's trade, and the freighters and shuttles.
const path=require('node:path'),fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
const design=k=>JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'design.json.gz')))),KEYS=['container_transport','munificent_container','bulk_freighter','cargo_spaceship','freighter_spacecraft','aril_freighter'],CRAFT={trade_light_freighter:'light',yt_950:'light',k7_nubian:'light',interior_shuttle:'shuttle',space_yacht:'shuttle'},ROLE={bulk_freighter:'bulk',freighter_spacecraft:'bulk'},holds=d=>d.parts.filter(p=>p.zoneFill==='storage');

test('a civilian design keeps its faction and its trade; no other design has a trade',()=>{
 const base=()=>{const o=J(C.serialize(C.newShip({...C.HULLS.block,L:60,W:12,H:10},'x','corvette')));return o;};
 for(const role of Object.keys(C.CIVIL_ROLES)){const o={...base(),faction:'civil',civil:role},s=C.deserialize(J(o)),q=J(C.serialize(s));assert.equal(q.faction,'civil');assert.equal(q.civil,role);assert.equal(C.cleanDesignBlueprint(q)?.civil,role,'also as a carried design');}
 assert.equal(C.deserialize({...base(),faction:'civil',civil:'constructor'}).civil,undefined);assert.equal(C.deserialize({...base(),faction:'civil'}).civil,undefined);
 assert.equal(C.deserialize({...base(),faction:'empire',civil:'tug'}).civil,undefined);assert.equal(C.deserialize({...base(),civil:'tug'}).civil,undefined);
});

test('the civilian examples are listed as such, and are no fighting side\'s own',()=>{
 for(const k of KEYS){const l=data.blueprints[k].listing,row=data.designs[k];assert.equal(l.faction,'civil');assert.equal(l.civil,ROLE[k]||'container');assert.equal(row.faction,'civil');assert.equal(row.side,C.DESIGN_FACTIONS.civil);assert.ok(row.p.len>90);}
 for(const [k,role] of Object.entries(CRAFT)){const l=data.blueprints[k].listing;assert.equal(l.faction,'civil');assert.equal(l.civil,role);assert.equal(l.craft,true);assert.match(l.cls,/シャトル/);const c=R.CRAFT[R.exampleCraftKeys[k]];assert.equal(c.role,'transport',k+': no fighter');assert.equal(c.faction,'civil');}
 assert.equal(R.FACTIONS.civil,undefined,'a trade, not a side in a battle');
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),serves=/const voyServes = [^\n]*/.exec(app)[0];assert.equal(/civil/.test(serves),false,'お任せ takes what serves a side: a civilian ship is picked by hand');
});

test('the containers are real holds, part by part, made of nothing special',()=>{
 for(const [k,n] of [['container_transport',158],['munificent_container',560],['bulk_freighter',4],['cargo_spaceship',10],['freighter_spacecraft',5],['aril_freighter',64]]){const d=design(k),h=holds(d).filter(p=>!/庫/.test(p.label)/* 2026-12-30: its three stores of gas and stores, zone boxes until then, are structures too (docs/zone-by-structure-2026-12-30.md) */);assert.equal(h.length,n,k);assert.ok(h.every(p=>p.k==='struct'&&p.zoneFill==='storage'));assert.ok(h.every(p=>{const z=d.zoneContents[C.ZONE_STRUCT_BASE+p.id];return k==='munificent_container'?z?.gas===1&&z.compress===3/* full of compressed gas (user「貨物は圧縮で大量積載して結構遅めでいい」) */:z?.supply===.5;}),'loaded');assert.ok(d.parts.every(p=>C.PARTS[p.k]),'kinds of the parts list only');}
});

test('the converted Munificent has no gun, no plating and no antenna, and is slow under its load of compressed gas',()=>{
 const d=design('munificent_container'),a=data.designs.munificent,b=data.designs.munificent_container;assert.equal(d.fits.length,0);assert.ok(d.parts.every(p=>!p.solidArmor&&!p.faceArmor));assert.equal(d.armor.cit,0);assert.equal(d.armor.hull,0);
 assert.ok(b.p.accel<a.p.accel*.3/* 2026-12-28 (expectation changed, user「加速も変える」, docs/ship-generations-2026-12-27.md): was .2; the warship's engines are generation 1 now and it is slower (1,921 G, was 3,018), the container ship is as it was */,`${b.p.accel} / ${a.p.accel}`);assert.ok(!d.parts.some(p=>/送信翼|アンテナ|通信用マスト|主機覆い/.test(p.label)));assert.ok(d.parts.filter(p=>p.k==='sensor').every(p=>p.d<=1.5));{/* 2026-12-31 (user「連合の艦にも載せる」, docs/slave-circuit-2026-12-31.md): counted in posts; the warship's are held by her circuit now, and the freighter keeps her people */const posts=d=>d.p.crewNeed+(d.p.autoCrew||0);assert.ok(posts(b)<posts(a)*.3);}
 const w=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/munificent/design.json.gz'))));assert.ok(w.fits.length>30&&w.faction==='cis','the warship itself is as it was');
});
