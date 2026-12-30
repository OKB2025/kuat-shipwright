'use strict';
// Where to fight: the kinds of battle, the worlds of each, the sides, and what 「ここで戦う」 puts into the battle's setup (docs/planet-picker-2026-12-30.md). How it looks needs a real browser.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js');
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
const fresh=(saved,lang)=>{
 const c=vm.createContext({console,performance,navigator:{language:lang||'ja'}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),c,{filename:f});
 vm.runInContext(`const store={},R=Rts,T=s=>KSI18n.t(s),esc=String,LS={get:k=>store[k]??null,set:(k,v)=>{store[k]=v;}};if(${JSON.stringify(saved||null)})store['yard.mission1']=${JSON.stringify(saved?JSON.stringify(saved):'')};
 const GM_U=10,gmP=at=>[at[0]*GM_U,at[1]*GM_U],GM_BOX=[22,4,196,212],GMAP={},voy={setup:null,draft:null},SYSTEMS=Galaxy.BY,patrolOpt={sys:'kuat'},patrolSave=()=>{},$=()=>null,titleState={},renderTitle=()=>{},requestAnimationFrame=()=>{},gmGlideEnd=()=>{},fmIc=()=>'',voyFacName=k=>R.FACTIONS[k].name,MS=null;
 const voySector=s=>R.makeSector(s.region,s.seed),voySideOb=()=>({}),voyEnsureDesigns=()=>{};\n`+cut('const MM_KEY=','\n// ---------- space battle ----------'),c);
 return code=>{const v=vm.runInContext(code,c);return v&&typeof v==='object'?JSON.parse(JSON.stringify(v)):v;};};
const run=fresh();

test('the table of the worlds\' ground is the one their own data gives',()=>{assert.ok(app.includes(require(path.join(root,'scripts/build-planet-picker.cjs')).table()),'node scripts/build-planet-picker.cjs');});

test('every kind that is offered has worlds, and they are what it says',()=>{
 for(const era of ['cw','gcw'])for(const id of run('PP_TILES.map(t=>t[0])')){if(id==='any')continue;const l=run(`mm.era='${era}';${id==='siege'?"ppKeys('','siege')":`ppKeys('${id}','fleet')`}`);assert.ok(l.length>0,era+' '+id);assert.equal(new Set(l).size,l.length);}
 for(const id of run('Object.keys(PP_KINDS)'))assert.ok(run(`mm.era='cw';ppKeys('${id}','fleet').length`)>0,id);
 assert.deepEqual(run("mm.era='gcw';ppKeys('battle','fleet').sort()"),run("Object.keys(Galaxy.BATTLES).filter(k=>Galaxy.BATTLES[k].ek==='gcw').sort()"));
 // the rocks are where a battle has them, the shipyards where the map has them
 assert.deepEqual(run("ppKeys('rocks','fleet').sort()"),run("Object.keys(Galaxy.BY).filter(k=>Rts.rockSystems({systems:[{gal:k}]}).length).sort()"));assert.ok(run("ppKeys('yard','fleet')").includes('fondor'));
 assert.equal(run("ppKeys('','fleet').length"),run('Galaxy.SYSTEMS.length'));assert.deepEqual(run("ppKeys('theater','fleet').length+0"),run("Galaxy.THEATERS.filter(t=>t.era===mm.era).length"));
});

test('a world that can be attacked here is one the siege\'s own rules accept, and no other',()=>{
 const o=run(`Galaxy.SYSTEMS.map(s=>{const S=Rts.makeSector(s.key,13),x=S.systems.find(q=>q.gal===s.key);return [s.key,ppFact(s.key).siege,!!x&&(Rts.beltOnly(x)||x.pop>0&&!!x.planet&&x.planet.kind!==3&&!Rts.sceneNoBody(s.key))];})`);
 for(const [k,here,rule] of o)assert.equal(here,rule,k);for(const k of ['kaliida','terminus','bespin'])assert.equal(run(`ppFact('${k}').siege`),false,k);
});

test('the side that holds a world defends it, and the last choice is kept where it can be',()=>{
 run("mm.mode='fleet';mm.era='cw';mm.own='';voy.setup=null");
 assert.deepEqual(run("ppSides('sluisvan')"),[{own:'cis',foe:'republic',role:'att'},{own:'republic',foe:'cis',role:'def'}].map((o,i,l)=>run("Galaxy.allegiance('cw','sluisvan')")==='cis'?{...l[1-i],role:o.role}:o));
 for(const era of ['cw','gcw'])for(const k of run('Galaxy.SYSTEMS.map(s=>s.key)'))for(const mode of ['fleet','siege']){const l=run(`mm.era='${era}';mm.mode='${mode}';ppSides('${k}')`);assert.equal(l.length,2,k);for(const o of l){assert.notEqual(o.own,o.foe);assert.ok(run(`Galaxy.ERAS['${era}'].factions`).includes(o.own));}if(mode==='siege'){assert.deepEqual(l.map(o=>o.role),['att','def']);assert.notEqual(l[0].own,l[1].own,k);}}
 run("mm.mode='fleet';mm.era='gcw';mm.own='rebel';mm.role='att'");assert.equal(run("ppSide('coruscant').own"),'rebel');assert.equal(run("ppSide('hoth').own"),'rebel');run("mm.own=''");assert.equal(run("ppSide('hoth').own"),run('Galaxy.BATTLES.hoth.own'));
});

// (a field battle needs a ship on either side)
const FLEETS=`designs:['procursator','munificent'].map(k=>({key:k,name:k,faction:YardFleetData.designs[k].faction,p:Core.emptyDesignProfile(Core.referenceSpeedProfile(YardFleetData.designs[k].p,k)),info:YardFleetData.designs[k].info})),fleets:['procursator','munificent'].map((design,i)=>({ctgs:[{name:'c'+i,tgs:[{tag:'t'+i,name:'t'+i,ships:[{design,name:'s',air:[],ground:[],troops:0,landers:[]}]}]}]}))`;
const setup=`voySetup0={own:'empire',foe:'rebel',seed:77,region:'kuat',sel:{},siege:null,rocks:null,field:Rts.normalizeField({})}`;
test('what is chosen goes into the battle, and only that',()=>{
 run(`var ${setup};mm.mode='fleet';mm.kind='yard';mm.era='cw';mm.fleetSys='fondor';mm.own='republic';mm.role='def'`);
 let s=run('ppApply(voySetup0)');assert.equal(s.region,'fondor');assert.deepEqual([s.own,s.foe,s.rocks],['republic','cis',null]);assert.equal(s.field.world,true);
 // 2026-12-31 where docks stand by themselves the yard itself is fought for, with the first of its aims until another is chosen (docs/yard-targets-2026-12-30.md); before: s.siege null
 assert.deepEqual([s.siege.yard,s.siege.attacker,s.siege.base??null],['raze',1,null]);s=run("mm.goal='berth';ppApply(voySetup0)");assert.equal(s.siege.yard,'berth');assert.equal(run("mm.goal='';mm.fleetSys='sluisvan';ppApply(voySetup0).siege"),null,'a yard without such docks: an ordinary battle over it');run("mm.fleetSys='fondor';ppApply(voySetup0)");
 // the battle is fought at the world itself (before: at the middle of its main route, a neighbour more often than not)
 assert.equal(run(`{const w=Rts.createWorld({region:'fondor',seed:77,field:voySetup0.field,sides:[{faction:'republic'},{faction:'cis'}],${FLEETS}});w.sector.systems[w.field.sys].gal}`),'fondor');
 s=run("mm.kind='rocks';mm.fleetSys='geonosis';ppApply(voySetup0)");assert.equal(s.rocks.where,'belt');s=run("mm.kind='';mm.fleetSys='naboo';ppApply(voySetup0)");assert.equal(s.rocks,null,'the rocks this page put there go again');
 s=run("voySetup0.rocks={where:'all',density:'dense'};ppApply(voySetup0)");assert.equal(s.rocks.where,'all','those the player asked for stay');
 s=run("mm.mode='siege';mm.fleetSys='ryloth';mm.own='republic';mm.role='att';ppApply(voySetup0)");const at=run("voySector(voySetup0).systems.find(x=>x.gal==='ryloth').id");assert.equal(s.siege.sys,at);assert.equal(s.siege.attacker,run("ppSide('ryloth').role")==='def'?1:0);
 s=run("mm.fleetSys='bothawui';ppApply(voySetup0)");assert.ok(s.siege.base,'a world held from its ring of rocks');s=run("mm.mode='fleet';mm.kind='theater';mm.fleetSys='th_ryloth';ppApply(voySetup0)");assert.deepEqual([s.region,s.siege],['th_ryloth',null]);
 s=run("voySetup0.field=null;mm.kind='';mm.fleetSys='naboo';ppApply(voySetup0)");assert.equal(s.field,null,'a fleet that is to look for the enemy still does');s=run("mm.kind='gas';mm.fleetSys='endor';ppApply(voySetup0)");assert.equal(s.field.world,true);
});

test('an area of several worlds, an old scenario and one without the mark meet where they did',()=>{
 for(const k of ['kuat','geonosis','th_ryloth'])for(const seed of [13,99])assert.equal(run(`{const S=Rts.makeSector('${k}',${seed}),l=S.routes[0].nodes,w=Rts.createWorld({region:'${k}',seed:${seed},field:Rts.normalizeField({}),sides:[{faction:'empire'},{faction:'rebel'}],${FLEETS}});w.field.sys===l[l.length>>1]}`),true);
 assert.equal(run("'world' in Rts.normalizeField({})"),false);assert.equal(run("Rts.normalizeScenario({region:'fondor',field:{world:true},sides:[]}).field.world"),true);
});

test('the place stays with the battle when its page is opened, and when it is fought again',()=>{
 run(`var ${setup};mm.mode='fleet';mm.kind='yard';mm.era='cw';mm.fleetSys='fondor';mm.own='republic';mm.role='def';ppApply(voySetup0)`);
 assert.deepEqual(run(`{let field=voySetup0.field;[1,2,3].map(()=>{const w=Rts.createWorld({region:'fondor',seed:77,field,sides:[{faction:'republic'},{faction:'cis'}],${FLEETS}});field=Rts.fieldState(w);return w.sector.systems[w.field.sys].gal;})}`),['fondor','fondor','fondor']);
});

test('a filter stays only where it means something, and what this page set by itself goes again',()=>{
 for(const mode of ['patrol','siege'])assert.deepEqual(run(`ppKeys('theater','${mode}')`),[],mode);
 run("mm.mode='fleet';mm.kind='theater';mm.fleetSys='th_ryloth';missionMapOpen('patrol')");assert.deepEqual(run('[mm.mode,mm.kind]'),['patrol','']);
 let s=run("mm.mode='fleet';mm.kind='gas';mm.era='gcw';mm.fleetSys='endor';mm.face=false;voySetup0.siege=null;voySetup0.field=null;ppApply(voySetup0)");assert.equal(s.field.world,true);s=run("mm.kind='';mm.fleetSys='naboo';ppApply(voySetup0)");assert.equal(s.field,null,'looking for the enemy comes back');
 run("mm.kind='gas';mm.fleetSys='endor';ppApply(voySetup0)");s=run("mm.kind='theater';mm.era='cw';mm.fleetSys='th_ryloth';ppApply(voySetup0)");assert.equal(s.field,null,'in a theatre too');run("mm.era='gcw'");
 s=run("mm.kind='rocks';mm.fleetSys='geonosis';voySetup0.rocks={where:'all',density:'dense'};ppApply(voySetup0)");assert.equal(s.rocks.where,'all','rocks the player set before stay as they are');s=run("mm.kind='';mm.fleetSys='naboo';ppApply(voySetup0)");assert.equal(s.rocks.where,'all');
});

test('an enemy put together by hand and the side chosen on the battle\'s page stay',()=>{
 let s=run("mm.mode='fleet';mm.kind='';mm.era='gcw';mm.own='empire';mm.fleetSys='hoth';voySetup0.foe='cis';voySetup0.foeMode='manual';voy.setup=voySetup0;ppApply(voySetup0)");assert.deepEqual([s.own,s.foe],['empire','cis']);
 s=run("voySetup0.foeMode='match';ppApply(voySetup0)");assert.equal(s.foe,'rebel');
 run("voySetup0.own='republic';voySetup0.foe='cis';voySetup0.region='fondor';ppKeep(voySetup0)");assert.deepEqual(run('[mm.own,mm.era]'),['republic','cw']);run("voy.setup=null;mm.kind='';mm.own=''");
});

test('from the battle\'s page the map opens on the place it is set to',()=>{
 run(`${setup};voySetup0.region='hoth';voy.setup=voySetup0;ppFrom(voySetup0)`);assert.deepEqual(run('[mm.mode,mm.fleetSys,mm.era,mm.view]'),['fleet','hoth','gcw','map']);
 run("voySetup0.region='th_ryloth';voySetup0.own='republic';voySetup0.foe='cis';ppFrom(voySetup0)");assert.deepEqual(run('[mm.kind,mm.fleetSys,mm.era]'),['theater','th_ryloth','cw']);
 run("voySetup0.siege={attacker:1,sys:null,fort:2};ppFrom(voySetup0)");assert.equal(run('mm.mode'),'siege');assert.equal(run('ppFact(mm.fleetSys).siege'),true);run('voy.setup=null');
});

test('the way last used is remembered, and what is not known is put right',()=>{
 let r=fresh({mode:'fleet',fleetSys:'hoth'});assert.deepEqual(r('[mm.mode,mm.fleetSys,mm.way]'),['fleet','hoth','kinds'],'as kept before this page');
 r("ppDo('map')");assert.equal(r('mm.way'),'map');r("missionMapOpen('fleet')");assert.equal(r('mm.view'),'map');r=fresh({mode:'x',fleetSys:'nowhere',era:'y',kind:7});assert.deepEqual(r('[mm.mode,mm.fleetSys,mm.era,mm.kind]'),['fleet','kuat',null,'']);
 r=fresh();r("missionMapOpen('fleet')");assert.equal(r('mm.view'),'kinds');r("ppDo('tile:city')");assert.deepEqual(r('[mm.view,mm.kind,mm.mode]'),['map','city','fleet']);assert.ok(r("ppKeys().includes(mm.fleetSys)"));r("ppDo('back')");assert.equal(r('mm.view'),'kinds');r("ppDo('tile:siege')");assert.equal(r('mm.mode'),'siege');
 const n=r('ppKeys().length');const first=r('mm.fleetSys'),seen=new Set();for(let i=0;i<n;i++){r("ppDo('next')");seen.add(r('mm.fleetSys'));}assert.equal(r('mm.fleetSys'),first,'all the way round');assert.equal(seen.size,n);r("ppDo('mode:patrol')");assert.equal(r('mm.mode'),'patrol');r("missionMapOpen('patrol','sandbox');ppDo('back')");assert.equal(r('titleState.mode'),'sandbox');
});

test('a world is found by its name in either kana, in English and by its region',()=>{
 const f=(q,r=run)=>r(`ppFind(${JSON.stringify(q)},ppOrder())`);assert.equal(f('ライロス')[0],'ryloth');assert.equal(f('らいろす')[0],'ryloth');assert.equal(f('ryloth')[0],'ryloth');assert.equal(f('スルイスヴァン')[0],'sluisvan');assert.equal(f('zzzz').length,0);
 const l=f('コア');assert.ok(l.length>5);assert.ok(f('').length===run('Galaxy.SYSTEMS.length'));
});

test('the objectives at a shipyard are shown only when the battle has them',()=>{
 run("mm.mode='fleet';mm.kind='yard'");if(run('Array.isArray(Rts.YARD_GOALS)'))return;assert.deepEqual(run("ppGoals('fondor')"),[]);
 const r=fresh();if(!r("Object.isExtensible(Rts)"))return;r("Rts.YARD_GOALS=[{id:'raze',name:'造船所の破壊'},{id:'take',name:'造船所の占領'}];Rts.yardWorldOk=s=>s.gal==='fondor';mm.mode='fleet';mm.kind='yard'");assert.equal(r("ppGoals('fondor').length"),2);assert.equal(r("ppGoals('kuat').length"),0);
});

test('the pictures are there, light, and the ones the code names',()=>{
 const dir=path.join(root,'data/worlds'),files=fs.readdirSync(dir).filter(f=>f.endsWith('.webp')).sort(),h=crypto.createHash('sha256');let n=0;for(const f of files){const b=fs.readFileSync(path.join(dir,f));h.update(b);n+=b.length;assert.ok(b.length<(f==='_pins.webp'?200000:30000),f+' '+b.length);}
 assert.equal(run('PP_V'),h.digest('hex').slice(0,10),'PP_V in js/app.js');assert.ok(n<1.2e6,'all together '+n);
 const keys=run("PP_PINS.split(' ')");for(const k of keys){assert.ok(files.includes(k+'.webp'),k);assert.ok(run(`!!Galaxy.BY['${k}']`),k);}assert.deepEqual(run("Galaxy.SYSTEMS.map(s=>s.key)").filter(k=>!keys.includes(k)).sort(),['kaliida','terminus'],'worlds without a body have no picture');
 for(const id of run('PP_TILES.map(t=>PP_TILE_PIC[t[0]]||t[0])'))assert.ok(files.includes('_'+id+'.webp'),id);
});

test('the zoom into the battle ends on the picture the card shows, and on no world where there is none',()=>{
 const src=cut('function diveLayers(','function diveStart('),drawn=[];const Ctx=()=>new Proxy({canvas:null},{get:(t,k)=>k==='canvas'?t.canvas:k==='getTransform'?()=>({a:1}):/Gradient$/.test(k)?()=>({addColorStop(){}}):(...a)=>{drawn.push([k,...a]);},set:()=>true});
 const canvas=()=>{const c={width:0,height:0},g=Ctx();c.getContext=()=>new Proxy({},{get:(t,k)=>k==='canvas'?c:g[k],set:()=>true});return c;},images=[];
 const c=vm.createContext({console,window:{},document:{createElement:canvas},Image:class{set src(v){images.push(v);this.onload?.();}}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),c,{filename:f});
 vm.runInContext(`const R=Rts,GM_U=10,gmP=at=>[at[0]*GM_U,at[1]*GM_U],gmAreaAt=()=>({x:900,y:900,w:80,u:1}),gmSkyPaint=()=>{},gmThin=()=>1,gmLight=()=>{},gmLine2D=()=>{},gmLegLine=()=>{},gmRouteLine=()=>({pts:[]}),GM_LANE_L=0,GM_ROUTE_L=0,GM_REG_COL={},gmStarDraw=()=>{},VC={},KIND_COLOR={};`+cut('const PP_PINS=','const ppPic=')+src+';this.go=k=>{const S=Rts.makeSector(k,77);return diveLayers(S,S.systems.findIndex(x=>x.gal===k),874,402).length;};this.pins=PP_PINS.split(" ");',c);
 for(const k of c.pins){images.length=0;assert.equal(c.go(k),5,k);assert.deepEqual(images.map(u=>u.split('?')[0]),[`data/worlds/${k}.webp`]);}
 images.length=drawn.length=0;c.go('kaliida');assert.deepEqual(images,[]);assert.ok(!drawn.some(d=>d[0]==='clip'));
});

test('every word of the page has its English',()=>{
 const r=fresh(null,'en-US'),jp=/[\u3040-\u30ff\u3400-\u9fff]/;const words=new Set(r("[...PP_TILES.flatMap(t=>[t[1],t[2]]),...Object.values(PP_KINDS).map(k=>k[0]),...PP_MODES.map(m=>m[1])]"));
 const src=cut('const MM_KEY=','\n// ---------- space battle ----------').replace(/\/\/[^\n]*/g,'').replace(/\/\*[^]*?\*\//g,'');for(const m of src.matchAll(/>([^<>${}`']*[\u3040-\u30ff\u3400-\u9fff][^<>${}`']*)</g))words.add(m[1].trim());for(const m of src.matchAll(/(?:aria-label|placeholder)="([^"$]+)"/g))words.add(m[1]);
 for(const t of ['地図','一覧','攻める','守る','自軍','攻略できる星','すべての星','地表なし','惑星なし','衛星 3','衛星なし','岩の環','民間船の往来 高 · 敵の出現 低','ここから出発','ここで戦う','7か所','クローン戦争の戦域','クワットから出発','不明'])words.add(t);
 for(const t of r("[...Object.values(World.BIOMES).map(b=>b.name),...Galaxy.SYSTEMS.flatMap(s=>[ppFact(s.key).ring,s.note,s.short,s.name]).filter(Boolean),'側']"))words.add(t);
 const left=[...words].filter(w=>jp.test(r(`T(${JSON.stringify(w)})`)));assert.deepEqual(left,[]);
});
