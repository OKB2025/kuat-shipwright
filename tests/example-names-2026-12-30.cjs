// 2026-12-30 (user「艦名の言語が統一されてないのと開発時の名称がそのまま入ってる(R○○など)」「英語で揃えて」): the ships, craft, vehicles and stations the game lists have English names, in the
// Japanese game and in the English one, and no drawing number, date or file name of the making stands in a name or in what is said of a weapon
// (docs/example-names-2026-12-30.md). A design added later needs its line in data/examples/names.json; these tests name it.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib');
const root=process.env.KS_TEST_ROOT||path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8'),files=require(path.join(root,'scripts/example-files.cjs'));
const load=language=>{const x={navigator:{language}};x.globalThis=x;vm.createContext(x);for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),x,{filename:f});return x.KSI18n;};
const ja=load('ja'),en=load('en'),names=files.readNames(root),manifest=files.readManifest(root),data=files.assembled(root);
const KANA=/[\u3040-\u30ff\u3400-\u9fff]/;
// R24, S04, B02｜: a letter of the drawings with two figures, on its own. The model numbers of Star Wars have a hyphen, more letters or more figures (CR90, T-65B, DBY-827,
// ISD-72x); those of the vehicles stand after their class (HAVr A10) or are B2.
const CODE=/(?<![A-Za-z0-9\-/.]|HAVr )[A-Z]\d\d[A-Z]?(?![A-Za-z0-9\-])|兵装集|\.stl|\.json|20\d\d-\d\d-\d\d|添付|参考(?:写真|画像)|_[a-z]/;
// A ship, craft or vehicle named in Japanese: the class, the wing or the model.
const JA_NAME=/[\u30a1-\u30f6ー・IVX]{2,}級|ウイング|ウィング|スピーダー|ドロイデカ|ジャガーノート|全地形|制宙戦闘機|兵員輸送車|装甲強襲戦車/;
test('every bundled design has a name and a short one, in English',()=>{
 const keys=Object.keys(data.blueprints).sort(),seen=new Map();
 assert.deepEqual(keys.filter(k=>!names[k]),[],'designs without a line in data/examples/names.json');assert.deepEqual(Object.keys(names).filter(k=>!keys.includes(k)),[],'lines without a design');
 for(const k of keys){const n=names[k];assert.ok(n.name&&n.short,k);
  for(const s of [n.name,n.short]){assert.ok(!KANA.test(s)&&!CODE.test(s)&&!/_|｜/.test(s),`${k}: ${s}`);assert.equal(ja.t(s),s,k);assert.equal(en.t(s),s,k);}
  assert.ok(!seen.has(n.name),`${k} and ${seen.get(n.name)}: ${n.name}`);seen.set(n.name,k);assert.ok(n.short.length<=n.name.length&&n.short.length<=24,k);}
});
test('the list, the catalogue and an opened design carry that name; the design files and the records keep theirs',()=>{
 for(const [k,b]of Object.entries(data.blueprints)){assert.equal(b.listing.name,names[k].name,k);assert.equal(b.listing.short,names[k].short,k);if(b.variant)assert.equal(b.variant.name,names[k].name,k);}
 for(const [k,d]of Object.entries(data.designs)){assert.equal(d.name,names[k].name,k);if(d.p)assert.equal(d.p.name,names[k].name,k);}
 const own=JSON.parse(read('data/examples/tie_ln_remodel/craft.json'));assert.equal(data.blueprints.tie_ln_remodel.craft.name,own.name,'the key of the craft in saved fleets is worked out from its record');
});
test('no part, group or planned load of the bundled designs shows a number of the making, nor a ship, craft or vehicle by a Japanese name',()=>{
 const bad=new Set(),opened=[],look=(k,s,label)=>{if(typeof s!=='string'||!s)return;const v=ja.t(s);if(CODE.test(v)||label&&JA_NAME.test(v))bad.add(`${k}: ${v}`);};
 for(const k of Object.keys(manifest.ships)){const d=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,files.designPath(k)))));
  if((data.blueprints[k].variant?.name??d.name)!==names[k].name)opened.push(`${k}: ${d.name}`);
  for(const p of d.parts||[]){look(k,p.label);for(const c of p.hullData?.solidCuts||[])look(k,c.name);}for(const l of [d.fits,d.groups,d.decals])for(const q of l||[]){look(k,q.label);look(k,q.name);}
  for(const r of [...d.plannedAir||[],...d.plannedGround||[]]){look(k,r.name,true);look(k,r.design?.name,true);for(const h of r.heavy||[]){look(k,h.name,true);look(k,h.design?.name,true);}}}
 for(const [k,d]of Object.entries(data.designs))for(const r of [...d.air||[],...d.ground||[]])look(k,r.name,true);
 assert.deepEqual([...bad].sort(),[]);assert.deepEqual(opened,[],'an opened design has the name of the list');
});
test('no weapon or part of the lists shows such a number, in its name or in what is said of it; the types of craft and vehicles read in English',()=>{
 const {C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),bad=[];
 for(const t of ['PARTS','FITS','EQUIPMENT','LIST_PRESETS','MACHINERY_GRADES','HULLS','ORDNANCE'])for(const [k,d]of Object.entries(C[t]))for(const f of ['name','short','desc','note']){const s=d?.[f];if(typeof s!=='string'||!KANA.test(s))continue;
  const v=ja.t(s);if(CODE.test(v)||/ユーザー(?:指定|提供)/.test(v))bad.push(`${t}.${k}.${f}: ${v}`);if(v!==s){assert.doesNotMatch(en.t(s),/R24|sheet \d|\.stl|reference (?:photo|image)/,`${t}.${k}.${f}`);assert.doesNotMatch(en.t(s),KANA,`${t}.${k}.${f}`);}}
 for(const [k,v]of Object.entries(R.VEHICLES))for(const l of [ja,en])if(KANA.test(l.t(v.name))||CODE.test(l.t(v.name)))bad.push(`vehicle ${k}: ${l.t(v.name)}`);
 for(const [k,v]of Object.entries(C.VEHICLE_TYPES))if(KANA.test(ja.t(v.name)))bad.push(`vehicle type ${k}: ${ja.t(v.name)}`);
 for(const [k,c]of Object.entries(R.CRAFT))if(!c.snapshot||c.example)for(const s of [ja.t(c.name),ja.t(c.short||'')])if(KANA.test(s)&&!/^カイ級$/.test(s)||CODE.test(s))bad.push(`craft ${k}: ${s}`);
 assert.deepEqual(bad,[]);
});
test('a name saved before reads as today\'s, in both languages; a name the player typed stays',()=>{
 for(const [k,m]of Object.entries(manifest.ships)){const was=m.listing.name,now=names[k].name;if(was===now||was.length<=7)continue;
  for(const l of [ja,en]){assert.equal(l.t(was),now,k);assert.ok(l.t(`「${was}」`).includes(now),k);assert.ok(l.t(was+' ×3').startsWith(now),k);}}
 for(const [was,now]of [['ラムダ級シャトル（主翼展開駐機）','Lambda-class Shuttle（主翼展開駐機）'],['Vウイング 第1中隊','V-wing 第1中隊'],['AT-AT 全地形装甲トランスポート','AT-AT All Terrain Armored Transport'],['ヴェネター級 1,137 m・インペリアル級 1,600 m','Venator-class 1,137 m・Imperial-class 1,600 m']])assert.equal(ja.t(was),now);
 for(const s of ['Venator-class Star Destroyer 改','ドミネーター級スター・デストロイヤー改','新ヴェネター級','改 ヴェネター級','F04｜自分の管制器','C01 自分の区画','R24 自分の砲','B52 爆撃機','S04','第3艦隊','インペリアル級の艦橋を選びます。'])assert.equal(ja.t(s),s);
});
