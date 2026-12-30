// 2026-12-27 (user「設計が増えてきたので、種別や陣営ごとに畳んで」): the lists of designs fold by kind, then by faction. What is checked here is that no design
// goes missing or is listed twice, that kind and faction come from the designs' own files, and that what the player opened is kept.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),plain=v=>JSON.parse(JSON.stringify(v));
const store=new Map(),c=vm.createContext({console,navigator:{language:'en-US'},store}),run=s=>vm.runInContext(s,c);
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/lang-en.js','js/i18n.js'])run(fs.readFileSync(path.join(root,file),'utf8'));
run(`const C=Core,R=Rts,CRAFT_OPEN=true,esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;'),fLen=n=>n+' m',num=String,ja=String,LS={get:k=>store.get(k)??null,set:(k,v)=>{store.set(k,v);return true;}},voyFacName=k=>R.FACTIONS[k]?.name||k,unpack=async d=>JSON.parse(d);
 let ship=null,delConfirm=null,fleet={source:'imperial',saves:[]};const voy={saves:[],designs:new Map(),setup:null},voyEdFac=()=>'republic',voyEnUI=()=>false,I18N=null,T=s=>s,LocalExamples={kept:new Set(),busy:new Set(),sha:k=>YardFleetData.blueprints[k]?.sha256||'',at:s=>'here'};`);/* 2026-12-30 (docs/one-design-list-2026-12-30.md) the player's designs and the game's are in one list: what was checked of two lists is checked of the one */
const section=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);run(app.slice(i,j));};
section('const EXAMPLES = Object.entries(','const titleState =');section('const shipPic = (key','\n');section('const winHead =','\n')/* 2026-12-29 the head of the title's pages */;section('function fleetOptions(','function fleetRoster()');section('function voyEmbarkedSources()','function voyBattleWingListHTML(');
// 2026-12-30 (docs/files-new-settings-2026-12-30.md) The page of designs shows pictures and filters; the folds stay in the lists of the patrol and of the drop-downs: a list of that form holds what is checked of them here.
run("const foldedList=()=>foldHTML('designs',foldRows(designRows(designItems(),d=>`<li${d.on?' aria-current=\"true\"':''}><b>${esc(d.name)}</b><button type=\"button\" data-design-open=\"${esc(d.src)}\">開く</button></li>`)),h=>`<ul>${h}</ul>`)");
const count=(html,re)=>(html.match(re)||[]).length,listings=run('JSON.stringify(Object.fromEntries(Object.entries(YardFleetData.blueprints).filter(([,b])=>b.listing).map(([k,b])=>[k,b.listing])))'),L=JSON.parse(listings);
const reset=()=>{store.clear();run('foldState=null;ship=null;');};
// the headings a design is under, read off the page
function pathsOf(html,attr){
 const out={},stack=[];for(const m of html.matchAll(/<details class="dfold"|<\/details>|<summary[^>]*><b[^>]*>([^<]*)<\/b>(?:<small[^>]*>([^<]*)<\/small>)?|<(?:button|li|option)[^>]*? ?(data-[a-z-]+|value)="([^"]*)"/g)){
  if(m[0].startsWith('<details'))stack.push([]);else if(m[0]==='</details>')stack.pop();else if(m[1]!==undefined)stack.at(-1).push(m[1],...(m[2]?[m[2]]:[]));else if(m[3]===attr)(out[m[4]]=out[m[4]]||[]).push(stack.flat().join(' > '));}
 return out;
}

test('every bundled design is listed once, under the kind and faction its own file gives',()=>{
 reset();const at=pathsOf(run('foldedList()'),'data-design-open');const places=run('EXAMPLES.filter(e=>e.place).map(e=>e.key)');assert.deepEqual(Object.keys(at).sort(),Object.keys(L).filter(k=>!places.includes(k)).sort())/* 2026-12-30 the game's own places (ports, buildings) are no designs of the list */;
 for(const [k,l] of Object.entries(L))if(!places.includes(k)){assert.equal(at[k].length,1,k+' listed once');assert.match(at[k][0],l.facility?/^地上施設/:l.vehicle?/^地上兵器/:l.craft?/^(スターファイター|シャトル・輸送艇)/:/^艦艇/,k);assert.ok(at[k][0].endsWith(run(`foldFaction(${JSON.stringify(l.faction)})`)),k+' '+at[k][0]);}
 assert.match(at.at_te[0],/地上兵器 > 銀河共和国/,'a vehicle two armies used is under the faction of its design');assert.match(at.lambda_shuttle[0],/^シャトル・輸送艇/);assert.match(at.x_wing_remodel[0],/^スターファイター > 新共和国/);assert.match(at.at_rt[0],/^地上兵器/,'a small vehicle whose class reads スターファイター');
});
test('the page of designs holds every bundled design once, and its filters leave the ones of that side and kind',()=>{
 reset();const picks=()=>[...run('filesHTML()').matchAll(/data-file-pick="([^"]+)"/g)].map(m=>m[1]),want=plain(run('EXAMPLES.filter(e=>!e.place).map(e=>[e.key,e.faction,e.kind])'));run("Object.assign(filesState,{tab:'ex',faction:'all',kind:'all'})");
 assert.deepEqual(picks().sort(),want.map(x=>x[0]).sort());assert.equal(run('filesState.pick'),null);
 for(const f of new Set(want.map(x=>x[1])))for(const k of ['all',...new Set(want.map(x=>x[2]))]){run(`Object.assign(filesState,{faction:${JSON.stringify(f)},kind:${JSON.stringify(k)}})`);assert.deepEqual(picks().sort(),want.filter(x=>x[1]===f&&(k==='all'||x[2]===k)).map(x=>x[0]).sort(),f+' '+k);}
 run("Object.assign(filesState,{faction:'all',kind:'all',q:'venator'})");assert.ok(picks().includes('venator'));assert.ok(picks().length<want.length);run("Object.assign(filesState,{tab:'own',q:''})");assert.deepEqual(picks(),[],'none of them is the player’s own');
});
// 2026-12-27 (user's report by way of the channel: DSD1, LM-432, OG-9, AT-RT and BARC read スターファイター): the class went by the length of the hull alone.
test('the class shown beside a vehicle or a small craft is the one its design was started as',()=>{
 for(const [k,l] of Object.entries(L)){if(l.vehicle)assert.equal(l.cls,'車両',k);else if(l.craft){const id=run(`(()=>{const e=exampleOf(${JSON.stringify(k)});return e.kind;})()`);assert.equal(id==='fighter'?'スターファイター':'小型艇（シャトル・揚陸艇）',l.cls,k);}}
 for(const k of ['jv7_shuttle','lambda_shuttle','theta_barge','hmp_gunship','laat_i_gunship','laat_c_carrier','droch_boarder','sheathipede_shuttle'])assert.match(L[k].cls,/^小型艇/,k);
 run('savedIds=new Set()');assert.equal(run(`savedClassText({id:'z',cls:'ウォーカー／スターファイター',classId:'vehicle'})`),'ウォーカー／車両','a record from before reads right too');assert.equal(run(`savedClassText({id:'z',cls:'迎撃機／スターファイター',classId:'starfighter'})`),'迎撃機／スターファイター');
});
test('a design added later goes under its heading by its listing alone',()=>{
 const rows=JSON.parse(run(`JSON.stringify(foldRows([{kind:'ground',faction:'empire',html:'a'},{kind:'ship',faction:'u_guard',html:'b'},{kind:'ship',faction:'rebel',html:'c'},{kind:'ship',faction:'any',html:'d'},{kind:'ship',faction:'empire',html:'e'}]).map(r=>[r.html,...r.path]))`));
 assert.deepEqual(rows,[['e','艦艇','銀河帝国'],['c','艦艇','新共和国'],['b','艦艇','全陣営'],['d','艦艇','全陣営'],['a','地上兵器','銀河帝国']]);
 assert.deepEqual(plain(run(`foldRows([{kind:'ship',faction:'cis',html:''},{kind:'ship',faction:'empire',html:''}],{first:'cis'}).map(r=>r.path)`)),[['独立星系連合'],['銀河帝国']],'one kind alone needs no heading for it, and the asked faction leads');
});
test('headings count their designs, start closed, show the chosen one, and keep what the player opened',()=>{
 reset();const kinds=run('JSON.stringify(EXAMPLES.map(e=>e.kind))'),n=JSON.parse(kinds).filter(k=>k==='ground').length;let html=run('foldedList()');
 assert.equal(count(html,/<details class="dfold" open/g),0);assert.match(html,new RegExp('<summary data-fold="designs/地上兵器"><b>地上兵器</b><span class="fold-n">'+n+'</span>'));
 run(`ship={saveId:'fresh',reference:'imperial',name:exampleOf('at_te').name}`);html=run('foldedList()');assert.equal(count(html,/<details class="dfold" open/g),2,'its kind and its faction');assert.match(html,/<i>選択中<\/i><span>AT-TE/);assert.match(html,/<li aria-current="true">(?:(?!<li).)*data-design-open="at_te"/s);assert.equal(count(html,/aria-current/g),1);
 run(`foldRemember('designs/地上兵器',false);foldRemember('designs/艦艇',true);foldState=null;`);html=run('foldedList()');
 assert.match(html,/<details class="dfold"><summary data-fold="designs\/地上兵器">/,'closed by the player, though the chosen design is in it');
 run(`ship={reference:'imperial',name:exampleOf('tector').name}`);assert.match(run('foldedList()'),/<li aria-current="true">(?:(?!<li).)*data-design-open="tector"/s,"the example is told by its name: Tector's file carries another reference");
 for(const bad of ['5','[]','"x"','{'])assert.equal(run(`LS.set('yard.folds1',${JSON.stringify(bad)});foldState=null;foldRemember('a',true);foldState=null;foldStates().a`),1,'a damaged record is started again: '+bad);assert.match(html,/<details class="dfold" open><summary data-fold="designs\/艦艇">/);
});
test('saved designs are all listed whatever their record says, and a record from before is told by its class and its file',async()=>{
 reset();const saves=[{id:'a',savedAt:9,name:'新',classId:'destroyer',cls:'主力／スター・デストロイヤー',faction:'empire'},{id:'b',savedAt:8,name:'機',classId:'starfighter',faction:'rebel'},{id:'c',savedAt:7,name:'歩',cls:'小型／スターファイター',faction:'empire',data:JSON.stringify({shipClass:'vehicle'})},
  {id:'d',savedAt:6,name:'車',cls:'／車両',faction:'cis'},{id:'e',savedAt:5,name:'計算中のもの',cls:'計算中',provisional:true},{id:'f',savedAt:4,name:'消えた陣営',cls:'／コルベット',faction:'u_gone'},{id:'g',savedAt:3,name:'艇',cls:'／小型艇（シャトル・揚陸艇）',faction:'any'},{id:'h',savedAt:2,name:'壊れた',cls:'／スターファイター',data:'{'},{id:'i',savedAt:1,name:'写し',example:'at_te',cls:'／スターファイター',faction:'republic'}];
 run(`var saves=${JSON.stringify(saves)}`);await run('savedKindsReady(saves)');run('listedSaves=saves');const html=run('foldedList()'),at=pathsOf(html,'data-design-open'),own=k=>at['save:'+k];
 assert.deepEqual(Object.keys(at).sort(),[...Object.keys(L).filter(k=>!run(`examplePlace(${JSON.stringify(k)})`)),...saves.map(s=>'save:'+s.id)].sort());assert.ok(Object.values(at).every(p=>p.length===1));
 assert.deepEqual('abcdefghi'.split('').map(k=>own(k)[0].split(' > ')[0]),['艦艇','スターファイター','地上兵器','地上兵器','艦艇','艦艇','シャトル・輸送艇','スターファイター','地上兵器']);
 assert.equal(run('JSON.stringify(saves)'),JSON.stringify(saves),'no record is changed');
 assert.equal(count(run(`foldHTML('x',foldRows(designRows(designItems(saves.slice(0,1),[]),d=>'<li>'+d.name+'</li>')))`),/<details/g),0,'one design needs no heading');
 run('ship={saveId:"d"}');assert.match(run('foldedList()'),/<details class="dfold" open><summary data-fold="designs\/地上兵器">/);run('listedSaves=[]');
});
test('the drop-downs offer the same values as before, each once, with the chosen one selected',()=>{
 reset();run(`fleet.saves=voy.saves=saves`);const values=html=>[...html.matchAll(/<option value="([^"]*)"/g)].map(m=>m[1]);
 const f=run('fleetOptions()'),ships=run('Object.keys(YardFleetData.designs).filter(k=>!C.exampleFleetHidden(k))');assert.deepEqual(values(f).sort(),['current',...plain(ships),...plain(run('saves.map(s=>"save:"+s.id)'))].sort());assert.equal(count(f,/ selected[ >]/g),1);assert.match(f,/<option value="imperial" selected /);
 const sq=run('voyCraftOptions(([k,c])=>`<option value="${k}"${c===R.CRAFT.laat?" selected ":""}>${c.name}</option>`)')/* 2026-12-30 the list a faction's wings are chosen from; the squadron's own list is gone, so the saved designs are no longer in it (docs/battle-prep-2026-12-30.md) */,craft=run('Object.entries(R.CRAFT).filter(([,c])=>!c.design||c.example).map(([k])=>k)');assert.deepEqual(values(sq).sort(),[...plain(craft)].sort());assert.equal(count(sq,/ selected[ >]/g),1);
 for(const m of (f+sq).matchAll(/data-fold-path="([^"]*)"/g)){const p=JSON.parse(m[1].replace(/&quot;/g,'"'));assert.ok(p.length>=1&&p.length<=2);}
});
test('the new headings read in English',()=>{
 for(const s of [...plain(run('Object.values(DESIGN_KINDS)')),'選択中','設計を選ぶ','地上兵器 · 銀河帝国','シャトル・輸送艇 · 全陣営'])assert.doesNotMatch(run(`KSI18n.t(${JSON.stringify(s)})`),/[぀-ヿ㐀-鿿]/,s);
});
