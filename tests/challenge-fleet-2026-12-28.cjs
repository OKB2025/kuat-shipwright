// 2026-12-28 (user「作り始める」, docs/challenge-fleet-2026-12-28.md) A challenge: the player's fleet as a file, a friend's fleet from one as the enemy under the AI. The file comes from another person: what is broken, too large or
// not of this version is refused or left out, nothing half-read stays behind, and no text of it reaches the page as markup.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),plain=v=>JSON.parse(JSON.stringify(v));
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j)+'\n';},line=a=>{const i=app.indexOf(a);assert.ok(i>=0,a);return app.slice(i,app.indexOf('\n',i))+'\n';};
function device(){
 const said=[],store=[],x=vm.createContext({console:{...console,warn(){}},structuredClone,performance,navigator:{language:'ja-JP'},Blob,Response,CompressionStream,DecompressionStream,TextDecoder,atob,btoa,setTimeout,clearTimeout,said,store});
 for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),x,{filename:f});const run=s=>vm.runInContext(s,x);
 run(`var C=Core,R=Rts,GD=Ground,ship=null,num=v=>String(Math.round(v)),toast=t=>said.push(t),fleet={saves:[],assets:new Map()},forms=[],
  esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),voy={designs:new Map(),saves:[],setup:null},voyFormStore=()=>forms,voyFormPut=t=>forms.push(t),adopted=[],voyFactionsAdopt=l=>adopted.push(...l),
  voyEnsureExamples=()=>{},voyEnsureDesigns=()=>{},voyObChanged=()=>{},voyDesign=k=>voy.designs.get(k)||voy.designs.get(String(k).split('#')[0])||null,voyShipDesign=sh=>voyDesign(sh.key)||voyDesign(sh.src),
  voySideOb=(s,i)=>i?s.foeOb:s.ownOb,voyObTgs=ob=>ob.ctgs.flatMap(c=>c.tgs),voySortieShips=s=>voyObTgs(s.ownOb).filter(t=>s.sel[t.id]!==false).flatMap(t=>t.ships),Store={async list(){return store.slice();},async save(r){if(voy.full&&store.length>=voy.full)throw new Error('この端末の保存領域が足りません。');const i=store.findIndex(q=>q.id===r.id);if(i>=0)store[i]=r;else store.push(r);},async remove(id){const i=store.findIndex(q=>q.id===id);if(i>=0)store.splice(i,1);}};
  for(const [k,d] of Object.entries(YardFleetData.designs))voy.designs.set(k,{key:k,name:d.name,info:d.info,faction:R.FACTIONS[d.faction]?d.faction:'empire',p:C.emptyDesignProfile(d.p)});`);
 run(cut('async function pack(obj)','async function unpack(')+line('function fleetHash(')+line('function findSave(')+cut('// ---------- 2026-12-28 a challenge: the player','function voyDownload('));
 x.setup=(own,ships)=>{x.ships_=ships;return run(`voy.setup={name:'',own:'${own}',foe:'rebel',foeMode:'match',ai:[{strategy:'aggressive',air:'faction'},{strategy:'balanced',air:'faction'}],sel:{},foeSel:{x:false},start:[null,3],deploy:[{},{a:1}],siege:{attacker:1,sys:null,fort:2},ownOb:R.normalizeFleet({ctgs:[{tgs:[{ships:ships_}]}]})}`);};
 return {x,run,said,store};
}
const A=device(),B=device();
const small=()=>A.run(`(()=>{const o={format:'starship-yard',v:3,name:'<b>自作</b>コルベット',hull:{plan:'rect',sec:'rect',L:120,W:40,H:20},cuts:[],trenches:[],solidCuts:[],subs:[],hatches:[],armor:{hull:.5,cit:0},parts:[],fits:[]};return C.serialize(C.deserialize(o));})()`);
const load=(d,key,faction)=>{d.x.k_=key;return d.run(`({src:k_,key:k_,name:k_,air:R.defaultAir(voy.designs.get(k_).info,'${faction}',YardFleetData.designs[k_].air||[]),ground:R.canonGround([{kind:'troops',count:900}],'${faction}'),carried:[]})`);};
const export_=async d=>plain(await d.run('voyChallengeExport(voy.setup)')),import_=(d,text)=>{d.x.text_=text;return d.run('voyChallengeImport(text_)');},unpackHead=async(d,text)=>{d.x.head_=JSON.parse(text).data;return JSON.parse(await d.run('unpackCapped(head_,1e9)'));},packed=async(d,o)=>{d.x.o_=o;return JSON.stringify({format:'ks-challenge',version:1,name:'x',data:await d.run('pack(o_)')});};
let file;

test('a fleet goes into a file and comes out as the enemy of another device, with the design of an own ship',async()=>{
 A.x.saved_=small();const data=await A.run('pack(saved_)');A.run('voy').saves.push({id:'mine1',kind:'ship',name:'<b>自作</b>コルベット',savedAt:5,cls:'コルベット',data});
 A.x.setup('republic',[load(A,'venator','republic'),load(A,'acclamator','republic'),{src:'save:mine1',key:'save:mine1-5',name:'一番艦'},{src:'save:gone',key:'save:gone',name:'設計の無い艦'}]);
 file=await export_(A);assert.equal(file.ships,3);assert.equal(file.left,1);assert.equal(file.designs,1);assert.ok(!file.text.includes('mine1'),'the ids of the sender stay with him');
 B.x.setup('empire',[load(B,'imperial','empire')]);const c=await import_(B,file.text),s=B.run('voy.setup');
 assert.equal(s.foe,'republic');assert.equal(s.foeMode,'manual');assert.equal(s.ai[1].strategy,'aggressive');assert.equal(s.siege,null);assert.deepEqual(plain(s.foeSel),{});assert.deepEqual(plain([s.start[1],s.deploy[1]]),[null,{}]);assert.equal(s.own,'empire','the own side stays');
 assert.equal(c.ships,3);assert.deepEqual(plain(c.left),{ships:0,craft:0});const ships=plain(B.run('voyObTgs(voy.setup.foeOb).flatMap(t=>t.ships)'));assert.deepEqual(ships.map(q=>q.name),['venator','acclamator','一番艦']);
 const before=plain(A.run('voyObTgs(voy.setup.ownOb)[0].ships'));for(const i of [0,1]){assert.deepEqual(ships[i].air,before[i].air);assert.deepEqual(ships[i].ground,before[i].ground,'troops and vehicles as they were');}
 assert.equal(B.store.length,1);assert.ok(B.store[0].guest);assert.equal(ships[2].src,'save:'+B.store[0].id);assert.match(B.store[0].name,/（挑戦状）$/);assert.equal(B.store[0].data,data);
});
test('the same file again adds no second copy of the design; a design sent again corrected comes in beside the old one',async()=>{
 await import_(B,file.text);assert.equal(B.store.length,1);
 const raw=await unpackHead(A,file.text);A.x.d_=raw.designs[0].data;const d=JSON.parse(await A.run('unpackCapped(d_,1e9)'));d.name='直した艦';A.x.d_=d;raw.designs[0].data=await A.run('pack(d_)');
 await import_(B,await packed(A,raw));assert.equal(B.store.length,2);assert.equal(plain(B.run('voyObTgs(voy.setup.foeOb)[0].ships[2]')).src,'save:'+B.store[1].id);
});
test('the enemy fights under the AI in the menu’s battle',()=>{
 B.run(`{const s=voy.setup;for(const ob of [s.ownOb,s.foeOb])for(const t of voyObTgs(ob))t.ships=t.ships.filter(q=>!/^save/.test(q.src));
  sc=R.normalizeScenario({region:'kuat',seed:7,sides:[{faction:s.own,control:'player',fleet:s.ownOb},{faction:s.foe,control:'ai',strategy:s.ai[1].strategy,fleet:s.foeOb}]});w=R.scenarioWorld(sc,[...new Set(voy.designs.values())].map(d=>({key:d.key,name:d.name,p:d.p,info:d.info})),voyShipDesign,{});for(let i=0;i<40;i++)R.step(w,.25);}`);
 const w=B.run('w');assert.equal(w.sides[1].ai,true);assert.equal(w.sides[0].ai,false);assert.equal(w.sides[1].faction,'republic');assert.equal([...w.units.values()].filter(u=>u.side===1&&!u.dead).length,2);assert.ok([...w.squads.values()].some(q=>q.side===1));
});
test('what is no challenge, cut short, of a later version or too large is refused with a reason, and changes nothing',async()=>{
 const was=JSON.stringify(plain(B.run('voy.setup'))),n=B.store.length,no=async(text,why)=>{await assert.rejects(async()=>import_(B,text),e=>{assert.match(e.message,why);return true;});assert.equal(JSON.stringify(plain(B.run('voy.setup'))),was);assert.equal(B.store.length,n);};
 await no('',/挑戦状のファイルではないか/);await no(file.text.slice(0,-20),/途中で切れています/);await no('[]',/挑戦状のファイルではありません/);await no('{"format":"ks-scenario","sides":[]}',/挑戦状のファイルではありません/);await no('null',/挑戦状のファイルではありません/);
 const o=JSON.parse(file.text);await no(JSON.stringify({...o,version:2}),/新しい版/);await no(JSON.stringify({...o,version:'1'}),/ではありません/);await no(JSON.stringify({...o,data:'z1:'+o.data.slice(3,200)}),/壊れています/);await no(JSON.stringify({...o,data:'z1:@@@'}),/壊れています/);await no(JSON.stringify({...o,data:'x'}),/壊れています/);
 await no('x'.repeat(16e6+1),/大きすぎます/);for(const v of [null,1,[],{},{fleet:null},{fleet:{ctgs:[]}},{fleet:{ctgs:[null,{tgs:7}]}}])await no(await packed(B,v),/壊れています|艦隊が入っていません/);
 const ship={src:'venator',key:'venator'},many=k=>({fleet:{ctgs:[{tgs:Array.from({length:4},()=>({ships:Array.from({length:k},()=>ship)}))}]}});await no(await packed(B,many(16)),/艦が多すぎます/);
 await no(await packed(B,{fleet:{ctgs:[{tgs:[{ships:[{...ship,air:Array(24001).fill({craft:'x',n:1})}]}]}]}}),/部隊が多すぎます/);await no(await packed(B,{designs:Array.from({length:41},(_,i)=>({ref:'d'+i,data:'z1:'}))}),/設計が多すぎます/);
 await no(await packed(B,{fleet:{ctgs:[{tgs:[{ships:[{src:'no_such_ship'}]}]}]}}),/この版で使える艦が入っていません/);
});
test('a small file that grows without end when unpacked is stopped on the way',async()=>{
 const o=JSON.stringify({format:'ks-challenge',version:1,name:'x',data:await B.run(`pack('0'.repeat(7e7))`)});assert.ok(o.length<2e5);await assert.rejects(async()=>import_(B,o),/大きすぎます/);
});
test('a broken design costs its own ships only; an unknown ship, craft or vehicle stays out and is counted',async()=>{
 const n=B.store.length,raw={faction:'cis',fleet:{ctgs:[{tgs:[{ships:[{src:'munificent',key:'munificent',air:[{craft:'nope',n:4},{craft:'constructor',n:4}],ground:[{name:'x',battalions:[{companies:[{type:'x',troops:'9<img>',vehicles:{nope:3,aat:2,constructor:1}}]}]}]},{src:'save:d1',key:'save:d1'},{src:'save:d2'},{src:'save:mine1'},{src:'current'},{src:'constructor'}]}]}]},designs:[{ref:'d1',data:'z1:xx'},{ref:'d2',data:await B.run(`pack({parts:1})`)},{ref:'../x',data:'z1:'}]};
 const c=await import_(B,await packed(B,raw));assert.equal(c.ships,1);assert.equal(c.left.ships,5);assert.equal(c.left.craft,2);assert.equal(B.store.length,n);
 const co=plain(B.run('voyObTgs(voy.setup.foeOb)[0].ships[0].ground[0].battalions[0].companies[0]'));assert.deepEqual(co,{name:'',type:'infantry',troops:0,vehicles:{aat:2}});assert.equal(B.run('voy.setup.foe'),'cis');
});
test('names from the file reach the page as text; what was left out and another version are said',async()=>{
 const c=await import_(B,await packed(B,{name:'<img src=x onerror=1>',faction:'x',game:{profile:1},fleet:{ctgs:[{name:'<i>',tgs:[{ships:[{src:'cr90'},{src:'nope'}]}]}]}}));assert.equal(B.run('voy.setup.foe'),'rebel');
 const h=B.run('voyChallengeHTML(voy.setup)');assert.doesNotMatch(h,/<img|<i>/);assert.match(h,/この版で使えない艦 1 隻/);assert.match(h,/版が違います/);assert.match(h,/data-chfile/);assert.match(h,/data-voy="chout"/);
 B.run(`voy.setup.foeMode='match'`);assert.doesNotMatch(B.run('voyChallengeHTML(voy.setup)'),/版が違います/,'gone with the enemy fleet it spoke of');assert.ok(c);
});
// 2026-12-28 what the independent review found (docs/challenge-fleet-2026-12-28.md「見直し」)
test('a vehicle design’s name is plain text wherever it is shown; a faction with a home that is none gets its base’s, and the maps still draw',async()=>{
 const vd={format:'ks-vehicle',name:'<img src=x onerror=alert(1)>',platform:'vehicle',body:{L:8,W:4,H:3},weapons:[]};B.x.vd_=vd;const ok=B.run('GD.normalizeVehicleDesign?GD.normalizeVehicleDesign({...vd_,format:undefined}):null');
 await import_(B,await packed(B,{faction:'u_evil',factionDef:{id:'u_evil',name:'<b>x</b>',base:'cis',home:'constructor',eras:['constructor','cw'],strategy:'constructor',ground:{companies:['constructor','constructor','constructor','constructor'],vehicles:{constructor:{aat:1}}}},fleet:{ctgs:[{formation:'constructor',tgs:[{role:'constructor',turnMode:'constructor',formation:'constructor',ships:[{src:'cr90',ground:[{battalions:[{companies:[{troops:10,vehicles:{q:2},vdesigns:{q:{...vd,format:undefined}}}]}]}]}]}]}]}}));
 const d=plain(B.run('R.factionDef(voy.setup.foe)'));assert.equal(d.id,'u_evil');assert.notEqual(d.home,'constructor');assert.deepEqual(d.eras,['cw']);assert.equal(d.strategy,'balanced');assert.ok(d.ground.companies.every(k=>k!=='constructor'));assert.doesNotMatch(JSON.stringify(d),/</);
 const t=plain(B.run('voyObTgs(voy.setup.foeOb)[0]'));assert.equal(t.formation,'abreast');assert.ok(!t.role&&!t.turnMode);if(ok){const v=Object.keys(t.ships[0].ground[0].battalions[0].companies[0].vehicles);assert.equal(v.length,1);B.x.v_=v[0];assert.doesNotMatch(B.run('R.VEHICLES[v_].name'),/[<>]/);}
 assert.match(app,/name: cadreVehName\(v\), n: `\$\{num\(n\)\}両`/);assert.match(app,/function cadreVehName\(k\) \{[^\n]*`<span data-l10n-skip>\$\{esc\(/);/* 2026-12-30 the list of vehicles on the preparation page is made of the unit's parts (docs/battle-prep-2026-12-30.md) */B.run("R.unregisterFaction('u_evil')");
});
test('one heavy craft design in every row is refused before it is worked out; a design it does not use registers no faction',async()=>{
 const heavy={fleet:{ctgs:[{tgs:[{ships:[{src:'cr90',air:Array.from({length:400},()=>({craft:'a',n:1,storedDesign:0}))}]}]}]},storedDesigns:[{name:'x',craft:{role:'fighter'},pad:'0'.repeat(4e6)}]},f=await packed(B,heavy),t0=performance.now();await assert.rejects(async()=>import_(B,f),/部隊が多すぎます/);assert.ok(performance.now()-t0<3000);
 await import_(B,await packed(B,{faction:'cis',factionDef:{id:'u_none',name:'x'},fleet:{ctgs:[{tgs:[{ships:[{src:'cr90'}]}]}]}}));assert.equal(B.run('!!R.FACTIONS.u_none'),false);
});
test('a design the player made his own out of a guest’s is never written over; a save that fails takes back what was kept',async()=>{
 const C=device();C.x.setup('empire',[load(C,'imperial','empire')]);await import_(C,file.text);const g=C.store[0];C.store[0]={...g,name:'自分の改造',data:'mine'};delete C.store[0].guest;await import_(C,file.text);assert.equal(C.store.length,2);assert.equal(C.store[0].data,'mine');assert.notEqual(C.store[1].id,g.id);
 assert.match(app,/s\.saveId = rec\.guest \? newSaveId\(\) : rec\.id;/);
 const D=device();D.x.setup('empire',[load(D,'imperial','empire')]);const two=await unpackHead(A,file.text);A.x.d_=two.designs[0].data;const d=JSON.parse(await A.run('unpackCapped(d_,1e9)'));d.name='二番';A.x.d_=d;two.designs.push({...two.designs[0],ref:'d2',data:await A.run('pack(d_)')});two.fleet.ctgs[0].tgs[0].ships.push({src:'save:d2',key:'save:d2'});
 const was=JSON.stringify(plain(D.run('voy.setup')));D.run('voy.full=1');await assert.rejects(async()=>import_(D,await packed(A,two)),/保存領域/);assert.equal(D.store.length,0);assert.equal(JSON.stringify(plain(D.run('voy.setup'))),was);
});
test('a made faction travels with its fleet',async()=>{
 A.run(`R.registerFaction({id:'u_guard',name:'星域防衛隊',base:'rebel',color:'#22CC99'})`);A.x.setup('u_guard',[load(A,'cr90','rebel')]);const f=await export_(A);await import_(B,f.text);assert.equal(B.run('voy.setup.foe'),'u_guard');assert.equal(B.run(`R.FACTIONS.u_guard.name`),'星域防衛隊');assert.equal(plain(B.run('adopted')).at(-1).id,'u_guard');
});
test('a guest’s design is none of the player’s own: お任せ and the lists it draws on leave it out; the scenario’s file goes through the same checks',()=>{
 assert.match(app,/d\.saveId && !voyIsGuest\(d\.saveId\)/);assert.match(app,/r\.kind === 'ship' && !r\.guest && !voy\.designs\.has/);
 const imp=cut('async function voyScenarioImport(text)','// ---------- 2026-12-28 a challenge');assert.match(imp,/R\.guestGround\(sh\.ground\)/);assert.match(imp,/Store\.save\(await voyDesignRecord\(r\)\)/);assert.doesNotMatch(cut('async function voyDesignRecord','// The file of what'),/r\.guest/,'the mark is never taken from a file');
});
test('every line of it has its English',()=>{
 const y=vm.createContext({navigator:{language:'en-US'}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),y,{filename:f});const t=s=>vm.runInContext('KSI18n',y).t(s),jp=/[぀-ヿ㐀-鿿]/,src=cut('// ---------- 2026-12-28 a challenge: the player','function voyDownload(')+cut("if (d.voy === 'chout')","if (d.voy === 'sccopy')")+read('js/core.js').split('2026-12-28 a challenge: a fleet sent as a file')[1].split('// The order of battle the battle model takes')[0];
 const seen=[];for(const m of src.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g,'7').matchAll(/new Error\(['`]([^'`]+)['`]\)|>([^<>]*[ぁ-ん][^<>]*)<|toast\('([^']+)'\)/g)){const q=(m[1]||m[2]||m[3]).trim();if(jp.test(q)&&!/new Error|=>|\$/.test(q))seen.push(q);}
 assert.ok(seen.length>=20,seen.length+'');for(const q of [...seen,'読み込めません：挑戦状のファイルではありません','「x」が敵軍になりました','挑戦状を書き出しました（艦 3 隻・自作の設計 1 種）','挑戦状を書き出しました（艦 3 隻・自作の設計 1 種）。設計が見つからない艦 1 隻は入っていません','挑戦状を作れません：出撃させる艦がありません'])assert.doesNotMatch(t(q),jp,q);
});
