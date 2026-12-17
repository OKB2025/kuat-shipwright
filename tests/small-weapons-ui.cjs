const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),context=vm.createContext({console,navigator:{language:'en-US'}});
const manifest=JSON.parse(fs.readFileSync(path.join(root,'index.html'),'utf8').match(/window\.KS_FILES=(\{[^\n]+\});/)[1]);
for(const file of [...manifest.data,manifest.core,'js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const run=code=>vm.runInContext(code,context),plain=v=>JSON.parse(JSON.stringify(v));
run(`const C=Core,T=x=>x,fW=v=>v+' W',I18N=KSI18n,num=(v,d=0)=>Number(v).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}),esc=String,storeCapText=()=>'',st={tab:'arm'},selItem=()=>null,curFit=()=>'claser'/* 2026-11-24 the weapon preview's cylinder card for craft lasers (craftLaserHTML) reads these */;let ship=C.newShip({L:150,W:50,H:35,sec:'rect',plan:'rect'},'Small-weapon UI');`);
for(const[start,end]of [['const fTT =','const fG ='],['const PART_KEYS =','const partOffered ='],['function fitBtn(','const fmtM ='],['function craftLaserOptions(','function changeCraftLaser('],['function designWeaponPreviewHTML(','function designUIPlacementHTML(']]){const a=app.indexOf(start),b=app.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,start);run(app.slice(a,b));}
run('function editorCraftDesign(){return !!C.shipClassFor(ship.hull.L,ship.shipClass).craft;}');
const keys=['quad500MT','twin500MT','single500MT','single6MT','twin6MT','sphyrnaTwin500MT'],C_laser=bore=>run('C.laserShotKt('+bore+')/C.KT_PER_TT');
test('small naval weapon energy retains MT precision and converts total volleys at the GT boundary',()=>{
 for(const[v,expected]of [[1e-7,'100 kt'],[2e-9,'2 kt'],[4e-9,'4 kt'],[.000006,'6 MT'],[.000012,'12 MT'],[.0005,'500 MT'],[.001,'1 GT'],[.002,'2 GT'],[.2,'200 GT'],[.5,'500 GT'],[1,'1.0 TT']])assert.equal(run('fTT('+v+')'),expected);
});
/* 2026-12-17 R24 conversion (user「記録ごと消して、古い保存はR24の部品に置き換えて」): old — C.CORVETTE_WEAPON_KEYS listed the six guns and (since earlier on 2026-12-17) each was a retired part, hidden from both catalogs
   (catalogHidden); the six kinds and C.CORVETTE_WEAPON_KEYS are now deleted and each old key loads as its R24 gun. Now: none of the old keys is in
   either catalog or in C.FITS, each maps to its R24 gun, and those R24 guns (quad200, twin200, pd) are each listed once on both catalogs */
const R24_OF={quad500MT:'quad200',twin500MT:'twin200',single500MT:'pd',single6MT:'pd',twin6MT:'pd',sphyrnaTwin500MT:'pd'};
test('the authoritative corvette family is selectable once on both ship and compact craft catalogs',()=>{
 assert.equal(run('C.CORVETTE_WEAPON_KEYS'),undefined);
 for(const length of [150,10]){run('ship.hull.L='+length);const listed=plain(run('weaponKeys()'));for(const key of keys){assert.equal(listed.filter(k=>k===key).length,0,key+' is out of the catalog');assert.equal(run('C.FITS['+JSON.stringify(key)+']'),undefined,key+' deleted');assert.equal(run('C.canonicalWeaponKind('+JSON.stringify(key)+')'),R24_OF[key],key+' loads as '+R24_OF[key]);}
  for(const key of new Set(Object.values(R24_OF)))assert.equal(listed.filter(k=>k===key).length,1,key+' is present once');}
});
/* 2026-12-17 R24 conversion (user「記録ごと消して、古い保存はR24の部品に置き換えて」): old — the six corvette keys' cards and previews (volleys 800 GT, 400 GT, 626.82 kt, 100 MT, 2.18 MT, 400 MT; two by the laser rule, four by
   C.GUN_RULES.turbolaserShot); the keys are deleted, so the same card and preview checks run on the R24 guns they load as: quad200 4 × 200 GT = 800 GT,
   twin200 2 × 200 GT = 400 GT, pd 2 × 1 MT = 2 MT, all turbolasers with a feed compartment, the volley being boltTT × barrels */
test('catalog cards display total volleys while each weapon preview shows its per-barrel rating',()=>{
 const expected={quad200:'800 GT',twin200:'400 GT',pd:'2 MT'},r24=Object.keys(expected);assert.deepEqual([...new Set(keys.map(k=>R24_OF[k]))].sort(),r24.slice().sort());
 for(const key of r24){const q=JSON.stringify(key);assert.equal(run('C.FITS['+q+'].gunRule.kind'),'turbolaser',key);assert.equal(run('C.needsCapacitor({k:'+q+'})'),true,key);
  assert.equal(expected[key],run('fTT(C.FITS['+q+'].boltTT*C.FITS['+q+'].barrels)'),key+' volley of its turbolaser shot');}
 for(const key of r24){const html=run('fitBtn('+JSON.stringify(key)+',false,"fit")');assert.ok(html.includes(expected[key]),key+' total volley');assert.doesNotMatch(html,/undefined|NaN/);for(const text of [...html.matchAll(/>([^<>]+)</g)].map(m=>m[1]))assert.doesNotMatch(run('KSI18n.t('+JSON.stringify(text)+')'),/[\u3040-\u30ff\u3400-\u9fff]/,key+' full card');assert.doesNotMatch(run('KSI18n.t(C.FITS['+JSON.stringify(key)+'].name)'),/[\u3040-\u30ff\u3400-\u9fff]/,key+' English name');}
 for(const key of r24){const preview=run('designWeaponPreviewHTML({k:'+JSON.stringify(key)+'})'),bolt=run('C.weaponChargeSpec({k:'+JSON.stringify(key)+'}).boltTT');assert.ok(preview.includes('data-weapon-stat="output" data-value="'+bolt+'"'),key+' per-barrel preview');assert.doesNotMatch(preview,/undefined|NaN/);}
});

test('dedicated PD and aircraft cards show calibrated per-shot units and the removed ion gun stays out of the catalog',()=>{
 const listed=plain(run('weaponKeys()'));assert.equal(listed.includes('cion'),false);
 // 2026-11-24 gun rules: a laser's shot is its bore's (pd 0.40 m, monCalPD 0.178 m, craft 0.17 / 0.30 / 0.12 m); were 100 kt and the
 // 6 / 72 / 1.2 kt pulses of the old 0.12-0.18 s periods.
 // 2026-11-25 expectation changed (user「では0.3を800kt、0.05を50ktと扱い0.02まで口径を指定できるように」「面積比例で」; expectation-changes-2026-11-25.md): an aircraft
 // laser's shot is C.craftLaserKt(bore): claser 0.17 m 276.29 kt (was 118.28 kt), claserH 0.30 m 800 kt (was 436 kt), cturret 0.12 m 152 kt a
 // barrel, 304 kt a volley (was 42.88 / 85.76 kt). The ship's point defence (pd, monCalPD: C.laserShotKt) was unchanged by that rule (2026-12-05 phase B: monCalPD is 181.68 kt a barrel, pd stays 800).
 for(const [key,unit,volley]of [['pd','1 MT','2 MT']/* 2026-12-17 R24 turret swap (user「威力を下げなくていい、1MTの軽ターボレーザーという扱いにして」): old 800 kt / 1.6 MT (the 0.40 m laser bore), now 1 MT a shot, 2 MT a volley */,/* 2026-12-05 expectation changed (parts consolidation phase B, P-10: ship lasers take the small-craft yield formula, C.laserShotKt = C.craftLaserKt(bore / 0.75)): 181.68 / 545.03 kt (were 133.13 / 399.38) */['monCalPD','182 kt','546 kt']/* 2026-12-17 R24 turret swap (point-defence answer, applied to monCalPD: a light turbolaser of the drawing's 182 kt): old 181.68 / 545.03 kt by laserShotKt(bore), now 182 / 546 kt */,['claser','118.28 kt','118.28 kt'],['claserH','436 kt','436 kt'],['cturret','42.88 kt','85.76 kt']]/* 2026-11-25, later (user「同じ威力と置き換え」): the types' bores were replaced by those of the same shot, so the cards read as before the yield rule changed (276.29 / 800 / 152 kt held only between the two decisions) */){
  const html=run('fitBtn('+JSON.stringify(key)+',false,"fit")');assert.ok(html.includes('1発・1砲身 '+unit));assert.ok(html.includes('一斉射 '+volley));
  for(const field of ['name','short','desc','evidence'])assert.doesNotMatch(run('KSI18n.t(C.FITS['+JSON.stringify(key)+']['+JSON.stringify(field)+'])'),/[\u3040-\u30ff\u3400-\u9fff]/,key+' '+field);
 }
 for(const key of ['pd','monCalPD']){const bolt=run('C.FITS.'+key+'.boltTT');assert.equal(run('C.FITS.'+key+'.gunRule.kind'),'turbolaser',key);assert.ok(Math.abs(bolt-run('C.FITS.'+key+'.gunRule.shotKt/C.KT_PER_TT'))<=1e-12*bolt,key+' shot of the drawing');const preview=run('designWeaponPreviewHTML({k:'+JSON.stringify(key)+'})');assert.ok(preview.includes('data-weapon-stat="output" data-value="'+bolt+'"'));}/* 2026-12-17 R24 turret swap (user「1MTの軽ターボレーザーという扱いにして」「砲の太さ0.4の規則も破棄で」): old pd = laserShotKt(0.40 m) and monCalPD = laserShotKt(its bore), now light turbolasers whose shot is the R24 drawing's (gunRule.shotKt 1000 / 182 kt); the craft lasers below keep their bore rule */
 for(const [key,bore]of [['claser',null],['claserH',null],['cturret',null]]/* 2026-11-25, later (user「同じ威力と置き換え」): an aircraft laser's own bore (the rule's boreM) is the one of the same shot, no longer 0.17 / 0.30 / 0.12 m */){const bolt=run('C.FITS.'+key+'.boltTT'),rule=bore??run('C.FITS.'+key+'.gunRule.boreM');assert.ok(Math.abs(bolt-(run('C.FITS.'+key+'.craft')?run('C.craftLaserKt('+rule+')/C.KT_PER_TT')/* 2026-11-25: the aircraft rule, was C.laserShotKt */:C_laser(rule)))<=1e-12*bolt,key+' shot of its bore');const preview=run('designWeaponPreviewHTML({k:'+JSON.stringify(key)+'})');assert.ok(preview.includes('data-weapon-stat="output" data-value="'+bolt+'"'));}
});

test('the restored native Venator side gun appears once with 70 TT per barrel and a 140 TT volley',()=>{
 assert.deepEqual(plain(run('C.VENATOR_SIDE_WEAPON_KEYS')),['venSide70']);assert.equal(plain(run('weaponKeys()')).filter(k=>k==='venSide70').length,1);const html=run('fitBtn("venSide70",false,"fit")');assert.match(html,/70TT×2 舷側/);assert.match(html,/1発・1砲身 70 TT/);assert.match(html,/一斉射 140 TT/);assert.doesNotMatch(html,/undefined|NaN/);const preview=run('designWeaponPreviewHTML({k:"venSide70"})');assert.match(preview,/data-weapon-stat="output" data-value="70">70 TT<\/dd>/);for(const field of ['name','short','desc','evidence','rateEvidence'])assert.doesNotMatch(run('KSI18n.t(C.FITS.venSide70['+JSON.stringify(field)+'])'),/[\u3040-\u30ff\u3400-\u9fff]/,field+' translation');
});
