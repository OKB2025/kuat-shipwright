// 2026-12-30 (user「作例艦と保存艦の表示上の区別を無くし、ダウンロード済みか否かを表示」): one list for the designs shipped with the game and the player's own, each marked with whether its
// file is on this device. Checked: the marks follow the verified cache, a design that is not here is fetched when it is opened or says why it cannot be, a copy and an opened design never touch
// the design they came from, and designs of one name can be told apart.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),plain=v=>JSON.parse(JSON.stringify(v));
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return app.slice(i,j);};
const file=n=>{const json=Buffer.from(JSON.stringify({name:'file of '+n,shipClass:'frigate'})),gz=zlib.gzipSync(json);return {gz,url:'data/examples/'+n+'/design.json.gz',sha256:crypto.createHash('sha256').update(gz).digest('hex')};};
function setup(){
 const files={alpha:file('alpha'),beta:file('beta')},net={on:true,asked:[]},stored=new Map(),toasts=[],records=new Map(),opened=[];
 const cache={match:async k=>stored.has(k)?new Response(stored.get(k)):undefined,put:async(k,r)=>{stored.set(k,Buffer.from(await r.arrayBuffer()));},keys:async()=>[...stored.keys()].map(url=>({url})),delete:async k=>stored.delete(k?.url||k)};
 const c=vm.createContext({console:{...console,warn(){}},setTimeout,clearTimeout,URL,Blob,Response,DecompressionStream,TextDecoder,crypto:globalThis.crypto,navigator:{onLine:true},document:{baseURI:'https://game.test/',querySelectorAll:()=>[]},toasts,records,opened,net,
  caches:{open:async()=>cache},fetch:async u=>{net.asked.push(String(u));if(!net.on)throw new TypeError('Failed to fetch');const f=Object.values(files).find(f=>String(u).endsWith(f.url));return f?new Response(f.gz):new Response('',{status:404});}});
 const run=s=>vm.runInContext(s,c);run('var window=globalThis;');run(read('js/asset-cache.js'));
 const row=(k,name,len)=>({url:files[k].url,sha256:files[k].sha256,jsonSha256:'0'.repeat(64),listing:{name,faction:'empire',len,cls:'フリゲート',craft:false}});
 run(`const YardFleetData=${JSON.stringify({blueprints:{alpha:row('alpha','アルファ級',900),beta:row('beta','ベータ級',500)},designs:{}})};let ship=null,CRAFT_OPEN=true,delConfirm=null,openTurn=0,now=new Date(new Date().getFullYear(),5,15,12,14,5).getTime(),n=0;
 const I18N=null,T=s=>s,esc=s=>String(s??''),fLen=n=>n+' m',LS={get:()=>null,set:()=>true},voyFacName=k=>k,voyDoctrineOf=()=>null,newSaveId=()=>'new'+(++n),pack=async o=>'j1:'+JSON.stringify(o),unpack=async s=>JSON.parse(s.slice(3)),prepareSavedCombat=()=>{},toast=m=>toasts.push(m),
 C={DESIGN_FACTIONS:{empire:'銀河帝国',any:'全陣営'},applyVariant:d=>d,shipClassFor:()=>null,exampleFleetHidden:()=>false,cleanFamily:v=>v||'',exampleFamily:k=>'ex:'+k,exampleOneOff:()=>false},LocalDB={tx:async()=>0},shipPic=()=>'',showTitle=()=>{},closeSheet=()=>{},titleState={panel:'load'},titleVisible=()=>true,$=()=>null,openPlace=()=>[ship,titleState.panel,openTurn],loadSaved=id=>opened.push('save:'+id),openExample=k=>opened.push(k);
 const Store={list:async()=>[...records.values()],find:async id=>records.get(id)||null,save:async r=>{records.set(r.id,JSON.parse(JSON.stringify(r)));return 'local';},remove:async id=>{records.delete(id);}};`);
 run(cut('const EXAMPLES = Object.entries(','const titleState ='));run(cut('const LocalExamples = {','let savingCurrent = false;'));run(cut('// Copy a design, the player','const SAVE_CONVERSION_FLAGS'));
 const at=k=>run(`LocalExamples.at(LocalExamples.sha(${JSON.stringify(k)}))`),press=d=>run(`(async()=>{const seen=[];await designRowPress({dataset:${JSON.stringify(d)}},()=>seen.push('left'),()=>seen.push('again'));return JSON.stringify(seen);})()`).then(JSON.parse);
 return {run,net,stored,toasts,records,opened,at,press,files};
}
test('a design is marked by what the cache holds, and opening one that is not here brings it',async()=>{
 const {run,net,at,press,opened,files}=setup();await run('LocalExamples.scan()');assert.equal(at('alpha'),'none');run("filesState.tab='ex'");assert.match(run('filesHTML()'),/未ダウンロード<\/i> <b data-dl-n="none">2<\/b>/);
 const going=run("LocalExamples.need('alpha')");await new Promise(r=>setTimeout(r));assert.equal(at('alpha'),'get');assert.equal(await going,true);assert.equal(at('alpha'),'here');
 assert.deepEqual(await press({designOpen:'alpha'}),['left']);assert.deepEqual(plain(opened),['alpha']);assert.equal(net.asked.length,1,'not fetched twice');
 run('LocalExamples.kept=new Set()');await run('LocalExamples.scan()');assert.equal(at('alpha'),'here','a new visit reads it off the cache');assert.equal(at('beta'),'none');assert.equal(net.asked.length,1);
 // Two that ask at once (the background download and a press) share one fetch.
 await Promise.all([run(`LocalExamples.fetch('${files.beta.url}','${files.beta.sha256}')`),run("LocalExamples.need('beta')")]);assert.equal(net.asked.length,2);assert.equal(at('beta'),'here');
});
test('without a connection a design that is not here says so and the list stays; one that is here opens',async()=>{
 const {run,net,at,press,opened,toasts,records}=setup();await run("LocalExamples.need('alpha')");net.on=false;toasts.length=0;
 assert.deepEqual(await press({designOpen:'beta'}),[],'the screen is not left');assert.deepEqual(plain(opened),[]);assert.match(toasts.at(-1),/「ベータ級」はまだダウンロードしていないため、開くには通信が必要です/);assert.equal(at('beta'),'none');
 assert.deepEqual(await press({designCopy:'beta'}),['again']);assert.equal(records.size,0);
 assert.deepEqual(await press({designOpen:'alpha'}),['left']);
 assert.match((await run("LocalExamples.said('beta',new Error('作例の設計ファイルを読み込めません：beta（Failed to fetch）'))")).message,/通信が必要です/);assert.equal((await run("LocalExamples.said('alpha',new Error('x'))")).message,'x','another failure keeps its own words');
});
test('a copy is a new design of the player’s, whoever made the first, and deleting takes two separate presses',async()=>{
 const {run,press,records,toasts}=setup();records.set('own',{id:'own',kind:'ship',name:'私の艦',savedAt:5,len:300,faction:'empire',guest:true,data:'j1:{"name":"私の艦"}'});
 await press({designCopy:'alpha'});await press({designCopy:'save:own'});assert.equal(records.size,3);const [,a,b]=[...records.values()];
 assert.deepEqual([a.name,a.example,a.len,JSON.parse(a.data.slice(3)).name],['アルファ級','alpha',900,'アルファ級']);assert.equal(b.name,'私の艦');assert.equal(b.guest,undefined);assert.equal(records.get('own').savedAt,5);assert.notEqual(b.id,'own');
 await run('savesRead()');const acts=[];for(const tab of ['own','ex'])for(const m of run(`filesState.tab='${tab}';filesState.pick=null;filesHTML()`).matchAll(/data-file-pick="([^"]+)"/g))acts.push(run(`filesState.pick='${m[1]}';filesActsHTML()`));const n=re=>acts.filter(h=>re.test(h)).length;assert.equal(acts.length,5);assert.equal(n(/data-design-del=/),3,'only what the player saved can be deleted');assert.equal(n(/data-design-copy=/),5);assert.equal(n(/data-design-open=/),5);
 await press({designDel:'own'});await press({designDel:'own'});assert.ok(records.has('own'),'a double tap is no answer');await press({designCopy:'alpha'});run('delConfirm&&(delConfirm.at-=1000)');await press({designDel:'own'});assert.ok(records.has('own'),'another press takes the question back');
 run('delConfirm.at-=1000');await press({designDel:'own'});assert.equal(records.has('own'),false);assert.equal(toasts.at(-1),'削除しました');
});
test('designs of one name are told apart by when they were saved, to the second where the minute is the same',()=>{
 const {run}=setup(),r=(id,ago)=>`{id:'${id}',kind:'ship',name:'アルファ級',len:900.4,savedAt:now-${ago}000,faction:'empire',classId:'frigate',data:'j1:{}'}`;run(`listedSaves=[${r('a',0)},${r('b',4)},${r('c',90000)}]`);
 const items=JSON.parse(run('JSON.stringify(designItems())')),same=items.filter(d=>d.name==='アルファ級');assert.deepEqual(same.map(d=>d.src),['save:a','save:b','save:c','alpha']);
 const when=same.slice(0,3).map(d=>d.when);assert.equal(new Set(when).size,3);assert.match(when[0],/\d+:\d+:\d+/);assert.match(when[2],/^\D*\d+\/\d+ \d+:\d+$/);
 // A save from the previous year must also show its year.
 const previous=run('new Date(now).getFullYear()-1');
 assert.equal(run('whenText(new Date(new Date(now).getFullYear()-1,5,15,12,14).getTime())'),previous+'/6/15 12:14');
 const options=run('designOptions(designItems())');assert.equal(new Set([...options.matchAll(/<option[^>]*>([^<]*)/g)].map(m=>m[1])).size,5,'and in a drop-down');assert.match(options,/ベータ級（未ダウンロード）<\/option>/);
});
test('an account that cannot be reached: the list says so and still holds the rest; a design read before still opens',async()=>{
 const {run}=setup();run('Store.list=async()=>{throw new Error("offline");}');assert.equal(await run('savesRead()'),false);assert.match(run('filesHTML(false)'),/保存した設計を読めませんでした/);assert.match(run("filesState.tab='ex';filesHTML(false)"),/data-file-pick="alpha"/);
 const c=vm.createContext({console}),store=cut('const Store = {','// The designs shipped with the game are files');vm.runInContext("const $=()=>({hidden:true}),LS={get:()=>null},renderSaves=()=>{},window={};let up=true;"+store,c);
 const go=s=>vm.runInContext(s,c);go("Store.init=async()=>{};Store.db={};Store.col=()=>({get:async()=>{if(!up)throw new Error('offline');return {docs:[{id:'s',exists:true,data:()=>({kind:'ship',name:'S',savedAt:1,data:'j1:{}'})}]};}})");
 assert.equal((await go("Store.find('s')")).name,'S');go('up=false');assert.equal((await go("Store.find('s')")).name,'S');await assert.rejects(go('Store.list()'));go('Store.last=null');await assert.rejects(go("Store.find('s')"));
});
test('a design that comes late opens only if the player waited for it, and only the last one pressed',async()=>{
 const {run,press,opened}=setup(),both=Promise.all([press({designOpen:'alpha'}),press({designOpen:'beta'})]);assert.deepEqual(await both,[[],['left']]);assert.deepEqual(plain(opened),['beta']);
 const s=setup(),going=s.press({designOpen:'alpha'});s.run("titleState.panel=null");assert.deepEqual(await going,[]);assert.deepEqual(plain(s.opened),[]);assert.equal(s.at('alpha'),'here','it is on the device all the same');
});
test('an old reading of the account is never kept over a save, and says that it is old',async()=>{
 const c=vm.createContext({console}),store=cut('const Store = {','// The designs shipped with the game are files');vm.runInContext("const $=()=>({hidden:true}),LS={get:()=>null},renderSaves=()=>{},window={};let up=true,held=null;const docs=new Map([['s',{kind:'ship',name:'old',savedAt:1,data:'x'}]]);"+store,c);const go=s=>vm.runInContext(s,c);
 go("Store.init=async()=>{};Store.db={};Store.col=()=>({get:async()=>{if(!up)throw new Error('offline');const snap={docs:[...docs].map(([id,d])=>({id,exists:true,data:()=>({...d})}))};if(held)await held;return snap;},doc:id=>({set:async r=>{docs.set(id,r);},delete:async()=>{docs.delete(id);}})})");
 assert.equal((await go("Store.find('s')")).stale,undefined);let free;c.free=new Promise(r=>free=r);go('held=free');const slow=go('Store.list()');await go("Store.save({id:'s',kind:'ship',name:'new',savedAt:2,data:'y'})");free();await slow;
 go('up=false');const r=await go("Store.find('s')");assert.equal(r.name,'new','the list under way since before the save is not kept');assert.equal(r.stale,true);await go("Store.remove('s')");assert.equal(await go("Store.find('s')"),null);
 const load=cut('async function loadSaved(id) {','async function exportDesign()');assert.match(load,/if \(converted && !stale\)/,'a converted copy of an old reading is not written back');assert.match(cut('async function copyDesign(src)','// The buttons for a design'),/const \{guest, stale, [^}]*\.\.\.own\} = rec/);
});
test('a list whose choice is set again holds one chosen design',()=>{
 for(const m of app.matchAll(/\.replace\(\/ selected([^\/]*)\/g,''\)/g))assert.equal(' <option value="a" selected data-dl="" data-at="here">'.replace(new RegExp(' selected'+m[1],'g'),''),' <option value="a" data-dl="" data-at="here">',m[0]);
});
test('the ports and buildings of the game are in no list of designs; what the player saved of one stays, and the game still has them',()=>{
 const c=vm.createContext({console,navigator:{language:'ja'}}),run=s=>vm.runInContext(s,c);for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])run(read(f));
 run(`const C=Core,CRAFT_OPEN=true,I18N=null,T=s=>s,esc=s=>String(s??''),fLen=n=>n+' m',LS={get:()=>null,set:()=>true},voyFacName=k=>k,delConfirm=null,shipPic=()=>'',LocalExamples={sha:()=>'',at:()=>'here'};let ship=null,fleet={source:'current',saves:[]};`);run(cut('const EXAMPLES = Object.entries(','const titleState ='));run(cut('function fleetOptions(','function fleetRoster()'));
 // By the class the design was started as, no list of names: a port or a building made later is one too.
 const cls=JSON.parse(run('JSON.stringify(C.SHIP_CLASSES.filter(c=>c.port||c.ground).map(c=>c.name))'));assert.deepEqual(cls,['宇宙港・宇宙ステーション','地上施設']);
 const places=JSON.parse(run('JSON.stringify(EXAMPLES.filter(e=>e.place).map(e=>e.key))')),made=JSON.parse(run('JSON.stringify(Object.entries(YardFleetData.blueprints).filter(([,b])=>b.listing).map(([k,b])=>[k,b.listing.cls]))')).filter(([,x])=>cls.includes(x)).map(([k])=>k);
 assert.deepEqual(places.sort(),made.sort());for(const k of ['orbital_spaceport','ground_spaceport','kuat_harbor_control','kuat_harbor_tier_m','kuat_harbor_tier_l','kuat_harbor_tier_xl','kuat_ring_gate','ground_shield_gate'])assert.ok(places.includes(k),k);assert.equal(places.includes('golan_m3185'),false,'the player’s battle station is a design');assert.equal(places.includes('deathstar1'),false);
 const lists=run('filesHTML()+(filesState.tab="ex",filesHTML())+fleetOptions(true)+fleetOptions(false)+JSON.stringify(designItems(listedSaves,shipExamples(true)))');for(const k of places)assert.equal(lists.includes('"'+k+'"'),false,k);assert.ok(lists.includes('"golan_m3185"'));
 assert.equal(+run('filesHTML()').match(/data-dl-n="here">(\d+)</)[1],run('EXAMPLES.length')-places.length,'nor are they counted');
 run("listedSaves=[{id:'mine',kind:'ship',name:'私の宇宙港',len:13685,cls:'宇宙港・宇宙ステーション',classId:'port',faction:'empire',savedAt:9,here:true}]");assert.match(run("Object.assign(filesState,{tab:'own',pick:'save:mine'});filesHTML()+filesActsHTML()"),/data-file-pick="save:mine"[\s\S]*data-design-del="mine"[\s\S]*data-design-open="save:mine"/);
 for(const k of places){assert.ok(run(`YardFleetData.blueprints['${k}'].url`),'its file is still one of those fetched');assert.ok(run(`exampleOf('${k}').name`));}assert.match(app,/assets:\[\.\.\.Object\.values\(YardFleetData\.blueprints/);
});
test('what the player saved is a list of its own, the newest first, and the examples another',()=>{
 const {run}=setup();run("listedSaves=[{id:'a',name:'古い艦',len:100,savedAt:1},{id:'b',name:'新しい艦',len:50,savedAt:9}].map(r=>({kind:'ship',faction:'empire',classId:'frigate',here:true,...r}))");
 const on=tab=>[...run(`filesState.tab='${tab}';filesHTML()`).matchAll(/data-file-pick="([^"]+)"/g)].map(m=>m[1]);assert.deepEqual(on('own'),['save:b','save:a']);assert.deepEqual(on('ex'),['alpha','beta']);
});
test('every new line has its English',()=>{
 const c=vm.createContext({console,navigator:{language:'en-US'}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),c);
 for(const s of ['ダウンロード済み','未ダウンロード','取得中','艦の一覧','Venator-class（未ダウンロード）','「Venator-class」をダウンロード中…','「Venator-class」はまだダウンロードしていないため、開くには通信が必要です。つながる場所でもう一度開いてください','「Venator-class」をダウンロードできませんでした。少し待ってからもう一度開いてください','設計をダウンロード中 3 / 151','設計を準備中 3 / 151','設計を準備しました 3 / 151','設計の準備が完了しました','複製して保存しました（この端末）','設計を読み込む…','今の設計','「Venator-class」のダウンロードに時間がかかっています。印が「ダウンロード済み」に変わったら、もう一度開いてください','保存先につながらないため、最後に読めた時の「Venator-class」を開きました','保存した設計を読めませんでした。通信を確かめて、もう一度開いてください。','ほかの設計や新規船体に切り替えても「元に戻す」で前の設計へ戻れます。残しておく設計は保存してください。'])assert.doesNotMatch(c.KSI18n.t(s),/[぀-ヿ㐀-鿿]/,s);
});
