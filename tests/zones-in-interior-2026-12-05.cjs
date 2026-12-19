// 2026-12-05 user「区画が内装に出てこないのは何故？ 区画と同じパーツは削除で。ハッチを作る機能として格納区画のパーツは残す」.
// The zone editor is reached from the interior's own lists, and the parts that only repeat a zone (cargo hold, heat converter)
// leave the list of parts to place. The hangar part stays (hatches are made on it). The kinds stay defined so that a zone and an
// already-placed part keep working.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),en=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8');
const mk=()=>{const s=C.newShip({L:300,W:120,H:80,sec:'rect',plan:'rect'},'Zone list fixture');s.parts=[{id:1,k:'gen',c:[200,40,0],d:20},{id:2,k:'fuel',c:[200,40,30],d:5}];s.nextId=3;return s;};

// 2026-12-06 the heat zone is gone and the heat converter (hdis) is back in the list (user「熱エネルギー変換装置は復活させて」):
// only the cargo hold repeats a zone now.
test('the parts that repeat a zone are hidden from the list; the hangar part and the heat converter stay',()=>{
 assert.deepEqual([...C.ZONE_ONLY_PARTS],['cargo','hdis','chargeStore'])/* 2026-12-19 #156 expectation changed (review item; user「貯蔵庫や格納庫と同じような区画に充電区画を追加」): the charging zone's part is placed through its zone, as the cargo hold */;assert.equal(C.PARTS.hdis.catalogHidden,true,'2026-12-16 #117 expectation changed (user「区画の種類に戻す」: the heat converter zone is a zone kind again and the converter part leaves the list)');
 const zoneParts=Object.values(C.ZONE_KINDS).filter(z=>!z.structureOnly/* 2026-12-07 #89b expectation changed: a structure's control-systems or command fill serves as that part, which stays in the catalogue as a placeable part */).map(z=>z.part).filter(Boolean).sort();
 assert.deepEqual([...C.ZONE_ONLY_PARTS.filter(k=>k!=='hdis'),'hangar'].sort(),zoneParts,'every zone kind with a part is either hidden or the hangar');/* 2026-12-16 #135 expectation changed (user「熱変換・乗員は甲板へ自動割り当て」): the heat zone kind is gone again — a ship's converters are given out over its decks — so hdis is a hidden part with no zone kind of its own; it was [...ZONE_ONLY_PARTS,'hangar'] */
 for(const k of C.ZONE_ONLY_PARTS){assert.equal(C.PARTS[k].catalogHidden,true,k);assert.notEqual(C.PARTS[k].retired,true,k+' stays a working kind');}
 assert.notEqual(C.PARTS.hangar.catalogHidden,true);assert.notEqual(C.PARTS.hangar.retired,true);
 assert.match(app,/const partOffered = k => !!C\.PARTS\[k\]&&\(!C\.PARTS\[k\]\.catalogHidden\|\|C\.ZONE_ONLY_PARTS\.includes\(k\)&&!C\.PARTS\[k\]\.retired&&partsZoning\(\)\)/,'the list of parts to place leaves hidden kinds out (2026-12-16 #135 expectation changed: but a craft without decks places the zone-only parts, user「区画化しない（全部パーツ配置）」)');
});

test('a design that already holds a cargo hold or a heat converter keeps them and their work',()=>{
 const a=mk(),b=mk();b.parts.push({id:3,k:'cargo',c:[100,0,0],d:30,room:[40,30,30],autoFit:false},{id:4,k:'hdis',c:[40,0,0],d:30,room:[30,30,30],autoFit:false});b.nextId=5;
 const A=C.computeStats(a),B=C.computeStats(b),back=C.deserialize(JSON.parse(JSON.stringify(C.serialize(b))));
 assert.deepEqual(back.parts.map(p=>p.k).sort(),['cargo','fuel','gen','hdis']);
 assert.ok(B.cargoCapacity>A.cargoCapacity,'the hold still carries');
 assert.ok(B.heat.disCap>A.heat.disCap,'the converter still converts heat');
});

test('the interior list of parts to place has a row that opens the zone editor',()=>{
 assert.match(app,/:\[\['zones','区画割'\]/,'the interior categories start with the zone editor');
 assert.match(app,/key==='user'\|\|key==='zones'\|\|designUICatalog\(key\)\.length/,'the zone row is shown although it lists no part (found in the browser check)');
 assert.match(app,/if\(d\.designCategory==='zones'\)\{designUIOpen\('zones'\);return;\}/);
});

test('the interior list of placed things shows the zones; a row opens the editor on that zone',()=>{
 const a=app.indexOf('function zoneListHTML(){'),b=app.indexOf('\nfunction zonesHTML(',a);assert.ok(a>0&&b>a);
 const s=mk();s.zones=undefined;const R=C.zoneReport(s);assert.ok(R.zones.length>=1);
 const sb=vm.createContext({C,R,esc:x=>String(x),T:x=>x,ja:n=>Math.round(n).toLocaleString('ja-JP'),zoneReportNow:()=>R});
 vm.runInContext(app.slice(a,b),sb);
 const html=vm.runInContext('zoneListHTML()',sb);
 for(const z of R.zones)assert.match(html,new RegExp(`data-design-open="zones" data-zone-leaf="${z.id}"`));
 assert.doesNotMatch(html,/NaN|undefined/);
 sb.zoneReportNow=()=>null;assert.equal(vm.runInContext('zoneListHTML()',sb),'');
 assert.match(app,/\(designUI\.space==='interior'\?zoneListHTML\(\):''\)/,'only the interior list shows zones');
 assert.match(app,/if\(d\.zoneLeaf&&Number\.isFinite\(\+d\.zoneLeaf\)\)\{st\.zone\.leaf=\+d\.zoneLeaf;st\.zone\.cut=null;\}designUIOpen\(d\.designOpen\)/);
});

test('the new texts have English entries',()=>{
 for(const k of ['区画は部品ではなく、船体と構造物の中を割ったものです。押すと区画割が開きます。'/* 2026-12-11 #110: the text now says the zones divide the inside of the hull and structures, not the room left by the parts (user「空き区画は差し引く必要はない」) */,'区画割'])assert.ok(en.includes(JSON.stringify(k)+': '),k);
});
