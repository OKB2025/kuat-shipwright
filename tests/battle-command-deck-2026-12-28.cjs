// 2026-12-28 The command deck (司令盤; user, of three proposals after RTS games: 「1 司令盤」): the watched battle is commanded in the view itself.
// docs/battle-command-deck-2026-12-28.md. The functions are taken out of js/app.js and run on a real battle of js/core.js, seen straight from above.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),css=read('js/design-ui.css'),cx=vm.createContext({console,navigator:{language:'en-US'}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js','js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,R,D,KSI18n}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs,KSI18n})',cx),plain=x=>JSON.parse(JSON.stringify(x));
const source=(a0,b0)=>{const a=app.indexOf(a0),b=app.indexOf(b0,a+a0.length);assert.ok(a>=0&&b>a,a0);return app.slice(a,b);},line=a0=>source(a0,'\n')+'\n';
const DECK=source('// ---------- the command deck','// ---------- flying a ship of a battle ----------');
function battle(){
 const ship=(design,name,air)=>({design,name,air:air||[],troops:0}),sq=n=>R.defaultAir(plain(D.venator.info),'republic').slice(0,n).map((q,i)=>({...plain(q),groupNo:1,wingNo:i<2?1:2}));
 const w=R.createWorld({mode:'test',region:'kuat',sensors:false,seed:11,designs:['venator','dreadnaught_vwing','munificent'].map(k=>plain(D[k])),sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],
  fleets:[{ctgs:[{name:'第1合同任務群',tgs:[{name:'第11任務群',formation:'abreast',ships:[ship('venator','Home',sq(4)),ship('dreadnaught_vwing','Alpha')]},{name:'第12任務群',formation:'abreast',ships:[ship('dreadnaught_vwing','Beta'),ship('dreadnaught_vwing','Gamma')]}]}]},{ctgs:[{name:'敵',tgs:[{name:'敵1',formation:'abreast',ships:[ship('munificent','Tyrant'),ship('munificent','Victor')]}]}]}]});
 const us=[...w.units.values()],by=n=>us.find(u=>u.name===n),sys=by('Home').sys;for(const u of us){u.sys=sys;w.groups.get(u.group).sys=sys;}
 [['Home',0,0],['Alpha',0,8000],['Beta',-12000,0],['Gamma',-12000,8000],['Tyrant',20000,0],['Victor',20000,9000]].forEach(([n,x,z])=>{by(n).pos=[x,0,z];});
 const c=vm.createContext({console,C,R,performance:{now:()=>c.now},now:1000,w,sys,calls:[]});
 vm.runInContext(`const esc=String,num=String,toast=t=>calls.push(['toast',t]),$=()=>null,requestDraw=()=>{},setTimeout=()=>0,clearTimeout=()=>{};
  const tv={add:(a,b,k=1)=>a.map((x,i)=>x+b[i]*k),sub:(a,b)=>a.map((x,i)=>x-b[i]),len:a=>Math.hypot(...a),scale:(a,k)=>a.map(x=>x*k)};
  const voy={w,sel:{group:null,ctg:null,sys:null,dest:null,units:[],wing:null,foe:null},cmd:null,orders:false,multi:false,screen:'ops',tac:{sys:null,c:[0,0],mpp:300},tab:'ships'};
  const trial={on:true,spectate:true,rts:{w,sys},battle:{spectate:true,E:null,O:[0,0,0],follow:null,followSq:null},P:[0,0,0],jump:null,specCam:'fleet',camLen:100};
  const view={canvas:{getBoundingClientRect:()=>({left:0,top:0,right:874,bottom:402,width:874,height:402})},cam:{r:20000,fov:.8},project:p=>[400+p[0]/100,200+p[2]/100,0],ray:(x,y)=>{const p=[(x-400)*100,-40000,(y-200)*100],l=Math.hypot(...p);return {o:[0,40000,0],d:p.map(v=>v/l)};}/* 2026-12-28 an eye 40 km over the middle (it was a parallel view: the sphere round a fleet needs one) */};
  const spaceWorld=u=>u.pos,spaceWorldPos=p=>p,trialApply=(E,v)=>v,trialApplyT=(E,v)=>v,voyFleetCam=()=>{trial.specCam='fleet';trial.fleetFit=true;},voySpecCan=()=>true,voy3DSeen=()=>true,voyContactPos=u=>u&&!u.unseen?u.pos:null,voyStage=()=>5,voyFoeName=u=>u.name,voyWeakArc=()=>'stern',voyShort=String,shipTag=String,voyClock=String,crewShare=()=>null;
  const voyRenderSide=()=>calls.push(['side']),voyOrdersOpen=()=>{voy.orders=true;calls.push(['window']);},voyGo=x=>calls.push(['go',x]),voyPilot=id=>calls.push(['pilot',id]),voySpectateCmd=x=>calls.push(['spec',x]),voyFormHTML=()=>'<p>form</p>',voyTgStatus=g=>g.name,voySidebarClick=()=>{};
  const voyFleetView=()=>{const us=R.systemUnits(w,sys).filter(u=>u.side===0),c=us.reduce((a,u)=>tv.add(a,u.pos,1/us.length),[0,0,0]);return {c,span:Math.max(...us.map(u=>tv.len(tv.sub(u.pos,c)))),n:us.length};};
 `,c);
 for(const s of [source('const voyLive = ','const voyTgShort'),line('const voyCommon = '),line('const VOY_CMD_HINT = '),line('const VOY_ORDER = '),line('const voyStanding = '),source('function voyStateName(','function voyBoardBrief('),source('function voyWingOrderText(','function voyWingFollowText('),source('function voyApply(o)','// Own ships in t'),source('function voyTapUnit(','function voyMapTap('),DECK])vm.runInContext(s,c);
 const run=code=>vm.runInContext(code,c),at=u=>`${400+u.pos[0]/100},${200+u.pos[2]/100}`;run('deckSync()');
 return {run,w,by,c,at,tap:u=>{c.now+=1000;run(`deckTap(${at(u)})`);},place:(x,z)=>{c.now+=1000;run(`deckTap(${400+x/100},${200+z/100})`);},press:k=>{c.now+=1000;run(`deckPress(${JSON.stringify(k)})`);},group:n=>[...w.groups.values()].find(g=>g.name===n),wings:[...w.wings.values()]};
}
test('a numbered tag and an enemy: two taps send the task group to attack; an empty place turns it that way',()=>{
 const b=battle(),tags=b.run('deckTags().map(t=>[t.no,t.k[0],t.name])');assert.deepEqual(plain(tags),[[1,'g','第11任務群'],[2,'g','第12任務群'],[3,'w','飛行隊']],'the task groups, then the squadrons');
 b.press('tag:g:'+b.group('第12任務群').id);assert.deepEqual(plain(b.run('deckUnits().map(u=>u.name)')),['Beta','Gamma']);
 b.tap(b.by('Tyrant'));assert.equal(b.group('第12任務群').order.type,'attack');assert.equal(b.group('第12任務群').order.target,b.by('Tyrant').id);assert.notEqual(b.group('第11任務群').order.type,'attack','the other group is left alone');
 b.place(-9000,-5000);const o=b.group('第12任務群').order;/* 2026-12-28 the user: a tap turns the fleet (docs/sphere-heading-2026-12-28.md); it was a move to the place */assert.equal(o.type,'course');assert.ok(Math.abs(o.hdg-Math.atan2(-9000,3000))<1e-6,'from the group\'s middle toward the place');assert.ok(!o.climb,'seen from above, a place beside the fleet is level');
});
test('nothing selected: a tap gives no order; an enemy is looked at, and lets go again',()=>{
 const b=battle(),was=plain([...b.w.groups.values()].map(g=>g.order));b.place(3000,3000);b.tap(b.by('Victor'));assert.equal(b.run('voy.sel.foe'),b.by('Victor').id);assert.match(b.run('deckSelHTML()'),/敵 Victor/);b.tap(b.by('Victor'));assert.equal(b.run('voy.sel.foe'),null);
 assert.deepEqual(plain([...b.w.groups.values()].map(g=>g.order)),was);assert.equal(b.run('deckCmdHTML()'),'','no orders are offered for nobody');
 b.by('Tyrant').unseen=true;b.press('tag:g:'+b.group('第11任務群').id);b.tap(b.by('Tyrant'));assert.notEqual(b.group('第11任務群').order.type,'attack','an enemy the sensors have not found cannot be tapped');
});
test('ships: the first tap takes the task group, the second the ship, two quick ones ride with it',()=>{
 const b=battle();b.tap(b.by('Beta'));assert.equal(b.run('voyTacSel().kind'),'tg');b.tap(b.by('Beta'));assert.equal(b.run('voyTacSel().kind'),'ship');assert.deepEqual(plain(b.run('deckUnits().map(u=>u.name)')),['Beta']);
 b.tap(b.by('Victor'));assert.equal(b.by('Beta').order.type,'attack');assert.notEqual(b.by('Gamma').order.type,'attack');
 b.press('cmd:group');assert.equal(b.by('Beta').order.type,'group','back under the group\'s orders');
 b.press('none');assert.equal(b.run('voyTacSel().kind'),null);b.c.now+=1000;b.run(`deckTap(${b.at(b.by('Gamma'))})`);b.c.now+=200;b.run(`deckTap(${b.at(b.by('Gamma'))})`);assert.deepEqual(plain(b.c.calls.filter(x=>x[0]==='spec')),[['spec','follow:'+b.by('Gamma').id]]);
});
test('the squadrons as one: strike, hold the air over a place, stay by a ship, come home; one of them alone',()=>{
 const b=battle();assert.equal(b.wings.length,2);b.press('tag:w');b.tap(b.by('Tyrant'));for(const x of b.wings){assert.equal(x.order.type,'strike');assert.equal(x.order.target,b.by('Tyrant').id);assert.equal(x.order.approach,'stern','from where its defence is weakest');}
 b.press('appr:bow');assert.ok(b.wings.every(x=>x.order.approach==='bow'));
 b.place(4000,-4000);for(const x of b.wings)assert.deepEqual([x.order.type,plain(x.order.point).map(v=>Math.round(v)+0)],['cap',[4000,0,-4000]]);
 b.press('cmd:escort');assert.equal(b.run('voy.cmd.type'),'escort');b.tap(b.by('Alpha'));assert.ok(b.wings.every(x=>x.order.type==='escort'&&x.order.target===b.by('Alpha').id));assert.equal(b.run('voy.cmd'),null);
 b.press('cmd:standby');assert.ok(b.wings.every(x=>x.order.type==='standby'));
 b.press('wing:'+b.wings[1].id);b.tap(b.by('Victor'));assert.equal(b.wings[1].order.type,'strike');assert.equal(b.wings[0].order.type,'standby');
});
test('発艦 sends the selected ships\' squadrons up around their carrier, and calls them back once they are out',()=>{
 const b=battle();b.press('tag:g:'+b.group('第11任務群').id);assert.match(b.run('deckCmdHTML()'),/<span>発艦<\/span>/);b.press('cmd:launch');assert.ok(b.wings.every(x=>x.order.type==='cap'));assert.deepEqual(plain(b.wings[0].order.point),plain(b.by('Home').pos));
 for(const q of b.w.squads.values())q.state='out';assert.match(b.run('deckCmdHTML()'),/<span>帰艦<\/span>/);b.press('cmd:launch');assert.ok(b.wings.every(x=>x.order.type==='standby'));
 b.press('tag:g:'+b.group('第12任務群').id);assert.match(b.run('deckCmdHTML()'),/data-deck="cmd:launch"[^>]*disabled/,'no squadrons aboard: the button is dead');
});
test('six orders in the same places, for a group, some ships, one ship and the squadrons; 護衛 waits for a ship, その他 opens the whole window',()=>{
 const b=battle(),keys=()=>plain(b.run('[...deckCmdHTML().matchAll(/data-deck="cmd:(\\w+)"/g)].map(m=>m[1])'));
 b.press('tag:g:'+b.group('第12任務群').id);assert.deepEqual(keys(),['auto','hold','form','guard','launch','more']);b.press('unit:'+b.by('Beta').id);assert.deepEqual(keys(),['auto','hold','group','guard','helm','more']);b.press('cmd:helm');assert.deepEqual(plain(b.c.calls.at(-1)),['pilot',b.by('Beta').id]);
 b.press('tag:w');assert.deepEqual(keys(),['auto','standby','cap','escort','appr','more']);
 b.press('tag:g:'+b.group('第12任務群').id);b.press('cmd:hold');assert.equal(b.group('第12任務群').order.type,'hold');b.press('cmd:guard');assert.match(b.run('deckSelHTML()'),/護衛する味方艦をタップ<\/p><button[^>]*data-deck="nocmd"/);b.place(1000,-15000);assert.equal(b.group('第12任務群').order.type,'hold','a miss is no order');
 b.tap(b.by('Home'));assert.equal(b.group('第12任務群').order.type,'escort');assert.equal(b.run('voy.cmd'),null);b.press('cmd:form');assert.match(b.run('deckPopHTML()'),/陣形と速力/);b.place(0,-15000);assert.equal(b.run('deck.pop'),null);assert.equal(b.group('第12任務群').order.type,'escort','the tap that shuts the sheet is no order');
 b.press('cmd:more');assert.deepEqual(plain(b.c.calls.at(-1)),['window']);assert.equal(b.run('deckOn()'),false,'the window has the taps while it is open');b.place(0,-20000);assert.equal(b.group('第12任務群').order.type,'escort');
});
test('「＋」 makes a numbered tag of ships picked one by one, across task groups',()=>{
 const b=battle();b.press('add');b.tap(b.by('Alpha'));b.tap(b.by('Gamma'));assert.deepEqual(plain(b.run('deckUnits().map(u=>u.name)')),['Alpha','Gamma']);b.press('add');
 const t=plain(b.run('deckTags().map(t=>[t.no,t.k])'));assert.equal(t.length,4);assert.deepEqual(t[2],[3,'s:0']);assert.equal(t[3][1],'w','the squadrons stay last');b.press('none');b.press('tag:s:0');b.tap(b.by('Victor'));assert.deepEqual(['Alpha','Gamma','Beta','Home'].map(n=>b.by(n).order.type==='attack'),[true,true,false,false]);
 b.by('Alpha').dead=true;b.by('Gamma').dead=true;assert.equal(b.run('deckTags().length'),3,'a tag with nobody left goes away');
 b.by('Alpha').dead=false;b.press('tag:s:0');b.press('drop');assert.equal(b.run('deck.sets.length'),0);
});
// 2026-12-28 docs/sphere-heading-2026-12-28.md
test('sent off on a course, a group keeps its place on the screen: the view goes along with it',()=>{
 const b=battle(),look=()=>plain(b.run('deckLook(voyFleetView())')).c,was=look();b.press('tag:g:'+b.group('第12任務群').id);b.place(-9000,-5000);assert.equal(b.group('第12任務群').order.type,'course');const now=look();for(let i=0;i<3;i++)assert.ok(Math.abs(now[i]-was[i])<1e-6,'nothing jumps');
 for(const n of ['Beta','Gamma']){const p=b.by(n).pos;b.by(n).pos=[p[0]+50000,p[1]+30000,p[2]-7000];}const on=look();assert.deepEqual([0,1,2].map(i=>Math.round(on[i]-was[i])),[50000,30000,-7000]);
 b.run('deckFocus(null)');assert.deepEqual(plain(b.run('deck.off')),[0,0]);
});
test('the fleet view goes to a group, along with two fingers and to a place of the small map',()=>{
 const b=battle(),look=()=>plain(b.run('deckLook(voyFleetView())'));assert.deepEqual(look().c,[-6000,0,4000],'the whole fleet');
 b.c.now+=1000;const k=JSON.stringify('tag:g:'+b.group('第12任務群').id);b.run(`deckPress(${k})`);b.c.now+=150;b.run(`deckPress(${k})`);assert.deepEqual(look().c,[-12000,0,4000]);assert.ok(look().span<b.run('voyFleetView().span'));
 b.run('deckPan(400,200,390,200)');assert.deepEqual(look().c,[-11000,0,4000],'the ground goes with the fingers');b.run('deckLookAt([20000,0,1000])');assert.deepEqual(look().c,[20000,0,1000]);b.run('deckFocus(null)');assert.deepEqual(look().c,[-6000,0,4000]);
 b.run('deck.off=[500,500];voy.w=w;deck.w=null;deckSync()');assert.deepEqual(plain(b.run('deck.off')),[0,0],'another battle starts from the whole fleet');
});
test('keys: E and W step through the tags, Z X F G C are the orders, Esc shuts what is open before it opens the window',()=>{
 const b=battle(),key=(code,o={})=>b.run(`deckKey(${JSON.stringify({code,...o})})`);assert.equal(key('KeyE'),true);assert.equal(b.run('voySelGroup().name'),'第11任務群');key('KeyE');assert.equal(b.run('voySelGroup().name'),'第12任務群');key('KeyE');assert.equal(b.run('deckWings().length'),2);key('KeyW');assert.equal(b.run('voySelGroup().name'),'第12任務群');
 assert.equal(key('Escape'),false,'nothing open: Esc is the window\'s, as it was');b.press('cmd:guard');assert.equal(key('Escape'),true);assert.equal(b.run('voy.cmd'),null);key('KeyQ');assert.equal(b.run('voyTacSel().kind'),null);assert.equal(key('Digit3'),false);assert.equal(key('Space'),false,'the clock keeps its keys');
 assert.match(source('function voySpectateKey(e)','\n}'),/deckKey\(e\)\) return true;/);
});
test('the screen: what is pressed is at least 40 px, the clock keeps its seven speeds, 命令 opens the window, and the taps of the view go to the deck',()=>{
 const html=source('function voySpectateHudHTML()','\n}');for(const k of ['data-spec="pause"','data-deck="speed"','data-spec="faster"','data-spec="speed:${k}"','data-deck="cam"','data-spec="orders"','data-spec="prev"','data-spec="side"','data-spec="next"','data-trial-cmd="shot"','data-trial-cmd="mute"','data-spec="alert"','data-spec="siege"','data-deck="ops"','data-dk="map"'])assert.ok(html.includes(k),k);
 for(const [sel,min] of [['.dk-b',44],['.dk-c',50],['.dk-tag',44],['.dk-chip',52],['.dk-w',44],['.dk-x',44],['.dk-mapbig',40]]){const m=new RegExp('(?:^|\\})\\'+sel+'\\{([^}]*)\\}','m').exec(css);assert.ok(m,sel);const h=/(?:min-)?height:(\d+)px/.exec(m[1]);assert.ok(h&&+h[1]>=min,sel+' '+(h&&h[1]));}
 assert.match(app,/voy3DTap\(e\.clientX, e\.clientY\); else if \(trial\.spectate && trial\.rts\) deckTap\(e\.clientX, e\.clientY\); else trialSkyTap\(e\.clientX, e\.clientY, e\.pointerType\);/);/* 2026-12-28 changed (user「地上兵器や艦船、航空機の操作UIも…作り直して」, docs/control-ui-2026-12-28.md): a tap flown by hand goes to trialSkyTap */assert.match(app,/if \(deckOn\(\)\) \{ deckSync\(\); if \(deck\.pop\) deck\.pop = null; else deckUnit\(/);
});
test('every word of the deck has an English form',()=>{
 const jp=/[぀-ヿ㐀-鿿]/,words=new Set();const b=battle(),eat=h=>{for(const m of String(h).matchAll(/>([^<>]+)</g))words.add(m[1].trim());for(const m of String(h).matchAll(/aria-label="([^"]+)"/g))words.add(m[1]);},all=()=>eat('<p>'+b.run('deckTagsHTML()+deckSelHTML()+deckCmdHTML()+deckPopHTML()')+'</p>');
 for(const g of b.w.groups.values())g.name=g.side?'Foe':'Force '+g.id;for(const u of b.w.units.values())u.name=u.name;
 all();b.tap(b.by('Victor'));all();for(const k of ['tag:g:'+b.group('Force '+b.by('Beta').group).id,'cmd:guard','cmd:guard','cmd:form','unit:'+b.by('Beta').id,'add','add','drop','tag:w','cmd:cap','cmd:escort','cmd:escort'].filter(Boolean)){b.press(k);all();}b.tap(b.by('Tyrant'));all();b.press('cmd:appr');all();b.press('none');b.press('add');all();
 eat(source('function voySpectateHudHTML()','\n}').replace(/\$\{[^{}]*\}/g,''));for(const [t] of b.c.calls.filter(x=>x[0]==='toast').map(x=>[x[1]]))words.add(t);for(const m of DECK.matchAll(/toast\((?:out \? )?'([^']+)'(?: : '([^']+)')?\)/g)){words.add(m[1]);if(m[2])words.add(m[2]);}
 const bad=[...words].filter(x=>jp.test(x)&&!/\$\{/.test(x)).map(x=>[x,KSI18n.english(x)]).filter(([,e])=>jp.test(e));assert.deepEqual(bad,[]);assert.ok(words.size>40,'words seen: '+words.size);
});
test('the guides lead to the deck: a tag, then the enemy; the open window is shut first; a folded clock is opened first',()=>{
 const b=battle();b.run(`const voy3D=()=>true,vtutUnit3D=u=>[400+u.pos[0]/100,200+u.pos[2]/100];let seen=[];const vtutVis=()=>true;const vtutQ=()=>seen.length?seen:null;`);for(const s of [source('function deckGuide(','\nfunction vtutCtgPick('),source('function vtutClock(','\nconst')||''])b.run(s.replace(/\n\/\/[^\n]*$/,''));
 const foes='()=>[...w.units.values()].filter(u=>u.side===1)',g=air=>plain(b.run(`deckGuide(sys,${foes}${air?',true':''})`));
 assert.match(g().sel,/data-deck="tag:g:/);b.press(b.run('deckTags()[0].k').replace(/^/,'tag:'));assert.deepEqual(g().pt,[600,200],'the nearest enemy');b.by('Tyrant').pos=[90000,0,0];b.by('Victor').pos=[90000,0,9000];assert.match(String(g().wait),/視点を引くか/,'one off the screen is not pointed at');b.by('Tyrant').pos=[20000,0,0];b.by('Victor').pos=[20000,0,9000];assert.match(g(true).sel,/data-deck="tag:w"/);b.press('tag:w');assert.ok(g(true).pt);
 b.run('voy.orders=true;voy.over3d=true');assert.match(g().sel,/vs-winbar \[data-vgo="3d"\]/);
 b.run('voy.speed=4;voy.lastSpeed=4');const f=n=>plain(b.run(`vtutClock({sel:'#trialHud [data-spec="speed:${n}"]',hint:'x'})`));assert.match(f(16).sel,/data-deck=speed/);assert.equal(f(16).hint,'時間のボタンから「16×」を選ぶ');b.run('voy.speed=0;voy.lastSpeed=1');assert.match(f(1).sel,/data-spec=pause/);b.run('seen=[1]');assert.equal(f(16).hint,'x','where the list is in sight it is as it was');
});
// 2026-12-28 what the independent review of the first version found
test('a force chosen anywhere else takes the place of the squadrons; the view does not carry over to another system or another opening',()=>{
 const b=battle();b.press('tag:w');assert.equal(b.run('deckWings().length'),2);b.run(`voySelect({group:'${b.group('第12任務群').id}'})`);assert.equal(b.run('deckWings().length'),0,'chosen in the command window');b.tap(b.by('Victor'));assert.equal(b.group('第12任務群').order.type,'attack');assert.ok(b.wings.every(x=>x.order?.type!=='strike'));
 b.press('tag:w');b.run(`voyTapUnit(w.units.get('${b.by('Beta').id}'))`);assert.equal(b.run('deckWings().length'),0);
 b.run("deck.off=[900,900];deck.at=['x'];voy.orders=true;trial.rts.sys='other';deckSync()");assert.deepEqual(plain(b.run('[deck.off,deck.at]')),[[0,0],null],'also while the window is open');
 assert.match(source('function voySpectateInit(','\n}'),/Object\.assign\(deck, \{at: null, off: \[0, 0\]/);
});
test('a ship is hit along its whole hull, whichever way it lies; the guide points at nobody the sensors have not found',()=>{
 const b=battle(),u=b.by('Beta');u.p.len=6000;u.yaw=Math.PI/2;assert.equal(b.run(`deckHit(${400+u.pos[0]/100},${200+u.pos[2]/100+28})?.name`),'Beta','its bow');assert.equal(b.run(`deckHit(${400+u.pos[0]/100+30},${200+u.pos[2]/100})?.name??null`),null,'abeam of it is empty space');
 assert.match(app,/voySelect\(\{\}\);[^\n]*campGuide\('キャンペーン · 第55任務群との模擬戦'/);assert.match(source('function deckGuide(','\n}'),/!u\.judged && voyContactPos\(u\)/);assert.match(app,/!start\.other && performance\.now/);
});
test('制空 takes the place even where a ship is',()=>{
 const b=battle();b.press('tag:w');b.press('cmd:cap');b.tap(b.by('Tyrant'));for(const x of b.wings){assert.equal(x.order.type,'cap');assert.deepEqual(plain(x.order.point),[20000,0,0]);}assert.equal(b.run('voy.cmd'),null);
});
test('the other half of the mouse pans, a list shuts when chosen from, undetected enemies are not weighed, the formation editor opens from the sheet',()=>{
 assert.match(app,/mode = e\.button && trial\.spectate && trial\.specCam === 'fleet' \? 'pan' : 'trialPending'/);assert.match(source('function voySpectateCmd(c)','\n}'),/startsWith\('speed:'\) \|\| c\.startsWith\('cam:'\)\) deck\.pop = null/);
 assert.match(source('function voySpectateHudUpdate(full)','\n}'),/foe\.filter\(u => R\.fighting\(u\) && R\.foundShip\(w, 0, u\)\)/)/* 2026-12-28 nor by a faint return */;assert.match(DECK,/\.dk-pop \[data-vfed\]/);
});
test('a click anywhere is taken in its stride: with the window open, on an arrow, beside everything',()=>{
 const b=battle();b.run("const on={};var document={addEventListener:(k,f)=>{(on[k]=on[k]||[]).push(f);}};bindDeck();");const click=sel=>b.run(`on.click.forEach(f=>f({target:{closest:q=>q===${JSON.stringify(sel)}?{dataset:{tarrow:'au'+w.units.get('${b.by('Tyrant').id}').id}}:null}}))`);
 click(null);b.run('voy.orders=true');click('.th-tarrow');assert.deepEqual(plain(b.run('deck.off')),[0,0]);b.run('voy.orders=false');click('.th-tarrow');assert.notDeepEqual(plain(b.run('deck.off')),[0,0],'the view goes to the enemy');
});
test('an enemy tracked but not identified has one name wherever it is spoken of; the guide keeps out of an open list and off the title of the window',()=>{
 const b=battle(),k=source('const voyKnown = ','\nfunction voyOrderText(')+source('function voyOrderText(','\n');b.by('Tyrant').stage=4;
 const c=vm.createContext({voy:{w:b.w},esc:String,VOY_ORDER:{},voyStage:u=>u.stage??5,voyFoeName:u=>(u.stage??5)>=5?u.name:'未識別（追跡）'});vm.runInContext(source('function voyStateName(','\n')+'\n'+k,c);const say=n=>vm.runInContext(`voyOrderText({type:'attack',target:'${b.by(n).id}'},true)`,c);
 assert.equal(say('Tyrant'),'攻撃：未識別（追跡）');assert.match(say('Victor'),/Victor/);for(const [j,e] of [['攻撃：未識別（追跡）','Attack: Unidentified (Tracking)'],['敵 未識別','Enemy, unidentified']])assert.equal(KSI18n.english(j),e);
 b.run('const voy3D=()=>true,vtutQ=()=>null');b.run(source('function vtutClock(','\n}')+'\n}');b.run("deck.pop='form'");assert.deepEqual(plain(b.run("vtutClock({sel:'x',hint:'h'})")),{wait:'h'});b.run('deck.pop=null');assert.equal(b.run("vtutClock({sel:'x',hint:'h'}).sel"),'x');
});
