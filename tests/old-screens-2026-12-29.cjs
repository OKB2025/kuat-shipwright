'use strict';
// 2026-12-29 (user「UIが変わった中残ってる昔の画面もちゃんと新しいUIに合わせて全て作り直して」) docs/old-screens-2026-12-29.md
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),page=read('index.html'),ui=read('js/design-ui.css'),en=read('js/lang-en.js');
const rule=(css,sel)=>{const i=css.indexOf(sel+'{');assert.ok(i>=0,sel);return css.slice(i+sel.length+1,css.indexOf('}',i+sel.length));};
const px=(r,k)=>+(r.match(new RegExp('(?:^|;)\\s*'+k+':(\\d+(?:\\.\\d+)?)px'))||[])[1];
const ground=(()=>{const a=app.indexOf(' s.textContent = `.gnd{position:fixed'),b=app.indexOf('document.head.appendChild(s)',a);assert.ok(a>0&&b>a);return app.slice(a,b);})();

test('the shared buttons, tabs and fields are 44 px high wherever an old screen uses them',()=>{
 for(const [css,sel] of [[ground,'}.gnd-b'],[page,'.ve-orbat'],[page,'.ob-name'],[page,'.voy select,.voy input[type=number]'],[page,'.gm-ctl button'],[page,'.gm-era-btn'],[page,'.gm-list-b button'],[ui,'#voyFed :is(input,select)']/* 2026-12-30 the formation editor fills the screen (docs/battle-prep-2026-12-30.md) */])assert.ok(px(rule(css,sel),'min-height')>=44,sel);
});
test('no letters under 12 px on the fleet pages, the maps and the ground battle',()=>{
 const from=(a,b)=>{const i=page.indexOf(a),j=page.indexOf(b,i);assert.ok(i>0&&j>i,a);return page.slice(i,j);};
 const parts=[from('\n.voy-setupscreen{','/* v17 loading screen'),from('/* v15 order of battle','/* v13.2 3D spectating */'),ground];
 for(const css of parts)for(const m of css.matchAll(/font(?:-size)?:[^;}]*?\b(\d+(?:\.\d+)?)px/g))assert.ok(+m[1]>=12,m[0]);
});
test('a page of the title has its way back at the left of its head, and starts at its top',()=>{
 const i=app.indexOf('const winHead ='),code=app.slice(i,app.indexOf('\n',i)),cx=vm.createContext({});vm.runInContext(code+';out=winHead("名前","<i></i>")',cx);
 assert.match(cx.out,/^<div class="tpanel-head"><button[^>]*data-title-back aria-label="戻る">.*<\/button><h2>名前<\/h2><i><\/i><\/div>$/);
 for(const k of ['titleNewHTML','soundSettingsHTML','campHubHTML']){const a=app.indexOf('function '+k+'(');assert.match(app.slice(a,app.indexOf('\n}',a)),/winHead\(/,k);}
 const a=app.indexOf('function renderTitle()');assert.match(app.slice(a,app.indexOf('\n}',a)),/panel\.dataset\.at !== at\) \{ panel\.dataset\.at = at; panel\.scrollTop = 0; \}/);
});
test('what stood at the foot of the title is in the settings',()=>{
 const a=app.indexOf('function soundSettingsHTML()'),s=app.slice(a,app.indexOf('\n}',a));
 for(const k of ['data-landscape','data-rotflip','data-pad-diag','data-title-credits'])assert.match(s,new RegExp(k),k);
 assert.doesNotMatch(page.slice(page.indexOf('<footer class="title-foot">'),page.indexOf('</footer>',page.indexOf('<footer class="title-foot">'))),/<button/,'2026-12-30 there and nowhere else');
});
test('the heads of the fleet pages and the maps: back at the left, one main button at the right',()=>{
 const a=app.indexOf('function voyRenderSetup()'),s=app.slice(a,app.indexOf('\n}',a)),h=s.slice(s.indexOf('<header class="voy-head fm-hd vpr-hd">'));
 assert.ok(h.indexOf('aria-label="${up')<h.indexOf('<h2>')&&h.indexOf('<h2>')<h.indexOf('data-voy="start"'));
 for(const k of ['el.innerHTML=`<button type="button" class="fm-b ic" data-pp="back" aria-label="戻る">'/* 2026-12-30 where to fight is a page of its own (docs/planet-picker-2026-12-30.md) */,'<header class="pp-top ms-head"><button type="button" class="fm-b ic" data-msn="title"'])assert.ok(app.includes(k),k);
 assert.match(app,/head\.innerHTML = `\$\{st\.started \? '' : `<button type="button" class="fm-b ic" data-msn="edit-back"/);
});
test('the windows of the battle close with one ×, which the tutorial names',()=>{
 for(const k of ['作戦マップ','艦隊指揮'])assert.ok(app.includes(`class="btn sm x" data-vgo="3d" aria-label="${k}の窓を閉じる" title="閉じる">\${deckIcon('close')}</button>`),k);
 assert.ok(app.includes('「×」を押して戦場に戻る'));assert.ok(en.includes('"「×」を押して戦場に戻る"'));assert.ok(!app.includes('「閉じる」を押して戦場に戻る'));
 for(const m of app.matchAll(/deckIcon\('(\w+)'\)/g))assert.match(app.slice(app.indexOf('const DECK_ICONS =')).split('\n')[0]+app,new RegExp('[{ ,]'+m[1]+': \''),m[1]);
});
test('the ground battle: way back and speed at the left, what is seldom pressed behind one button',()=>{
 const a=app.indexOf('<header class="gnd-top play">'),h=app.slice(a,app.indexOf('</header>',a)),box=h.slice(h.indexOf('data-gv="menubox"'));
 assert.ok(h.indexOf('data-gv="quit"')<h.indexOf('data-gv="speed"')&&h.indexOf('data-gv="view3d"')<h.indexOf('data-gv="menu"'));
 for(const k of ['zoom','turn','auto'])assert.ok(box.includes(`data-gv="${k}"`),k);
 // the menu opens and shuts by its button, and shuts by whatever else is pressed
 const i=app.indexOf(" { const m = GV.el.querySelector('[data-gv=\"menubox\"]')"),code=app.slice(i,app.indexOf('\n',i));assert.ok(i<app.indexOf("if (a === 'start') { GD.start(b)"),'before any other button is served');
 const m={hidden:true},at={setAttribute(k,v){this[k]=v;}},GV={el:{querySelector:q=>q.includes('menubox')?m:at}},press=k=>Function('GV','a',code+'return 1;')(GV,k);
 press('menu');assert.equal(m.hidden,false);assert.equal(at['aria-expanded'],'true');press('menu');assert.equal(m.hidden,true);press('menu');assert.equal(press('start'),1);assert.equal(m.hidden,true);assert.equal(press('start'),1);assert.equal(m.hidden,true);
});
test('the design windows stand beside or under the ship, not over it',()=>{
 assert.match(app,/classList\.toggle\('design-side',active&&designUI\.drawer&&\['edit','list','performance','zones','gunsys'\]\.includes\(layout\)\)/);
 assert.match(ui,/\.design-side\.ds-drawer \.viewport\{left:calc\(var\(--ds-w\)/);
});
test('the code of screens that no longer open is gone',()=>{
 for(const k of ['voyPilotBusy','voyBusy','voyShipRows','voyCarriedEditHTML','fleetOrderText','spec-orders'])assert.ok(!app.includes(k)&&!page.includes(k),k);
});
test('2026-12-30 the pages of the menu and the list of ships go back by the same arrow; no arrow is typed as a letter',()=>{
 const html=read('index.html'),app=read('js/app.js'),css=read('js/design-ui.css'),back=[...html.matchAll(/<button[^>]*class="tmenu tback"[^>]*>(.*?)<\/button>/g)].map(m=>m[1]);assert.equal(back.length,4)/* 2026-12-30 was 5: the campaign has no list between (docs/campaign-screens-2026-12-30.md) */;
 for(const b of back){assert.match(b,/<path d="M15 5l-7 7 7 7"\/>/);assert.doesNotMatch(b,/←/);}
 const head=html.slice(html.indexOf('<header class="gal-head">'));assert.match(head.slice(0,400),/<path d="M15 5l-7 7 7 7"\/>/);assert.match(css,/\.gal-seg button\[aria-pressed=true\]\{background:var\(--accent-soft\);border-color:var\(--accent\)/);
});
