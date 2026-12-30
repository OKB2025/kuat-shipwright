// 2026-12-30 (user「他の残ってるものも同様に」) docs/files-new-settings-2026-12-30.md: one page of designs, one page for a new design, the settings in four groups.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.join(__dirname,'..'),page=fs.readFileSync(path.join(root,'index.html'),'utf8'),{run}=require('./helpers/trial-page.cjs')(root);
const all=(h,re)=>[...h.matchAll(re)].map(m=>m[1]);
test('every class and every size of before can be started from the four kinds',()=>{
 const cls=[],veh=[];for(const g of ['ship','craft','ground','base']){const h=run(`titleGroup('${g}');titleNewHTML()`);cls.push(...all(h,/data-title-class="(\w+)"/g));veh.push(...all(h,/data-title-vehicle="(\w+)"/g));assert.equal(all(h,/data-title-group="(\w+)" aria-pressed="true"/g)[0],g);assert.ok(h.indexOf('data-title-start')<h.indexOf('data-title-group'),'the start stands in the head');assert.equal(h.match(/data-title-start/g).length,1);for(const k of ['data-title-hull','data-title-gen','data-title-zoning','data-title-name'])assert.ok(h.includes(k),k);}
 assert.deepEqual(cls.sort(),JSON.parse(run('JSON.stringify(C.SHIP_CLASSES.map(c=>c.id))')).sort());assert.deepEqual(veh,JSON.parse(run('JSON.stringify(TITLE_VEHICLE_SIZES)')));
 for(const k of JSON.parse(run('JSON.stringify(Object.values(NEW_PICS))')))assert.ok(fs.existsSync(path.join(root,'data/examples',k,'pic.webp')),k);
});
test('a kind keeps what was set in it, and takes a class of its own when it is chosen',()=>{
 run("titleGroup('ship');Object.assign(titleState,{cls:'frigate',L:333})");run("titleGroup('ship')");assert.equal(run('titleState.L'),333,'pressed again it changes nothing');
 run("titleGroup('ground')");assert.equal(run('titleState.cls'),'vehicle');run("titleGroup('ship')");assert.deepEqual([run('titleState.cls'),run('titleState.L')],['frigate',333]);
 run("titleGroup('craft')");assert.equal(run('titleState.cls'),'starfighter');assert.equal(run('titleState.L'),run("C.shipClassRow('starfighter').def"));run("titleGroup('nothing')");assert.equal(run('titleState.cls'),'starfighter');
});
test('the first shape is drawn in its own proportions, whatever its size',()=>{
 for(const [L,W,H] of [[3,2,1],[1600,785,262],[160000,160000,160000],[10,400,2]]){const s=run(`Object.assign(titleState,{L:${L},W:${W},H:${H}});newPreview()`),poly=all(s,/points="([^"]*)"/g).map(p=>p.split(' ').map(q=>q.split(',').map(Number)));assert.equal(poly.length,2);for(const p of poly.flat())assert.ok(p.every(Number.isFinite)&&p[0]>=-1&&p[0]<=261&&p[1]>=-1&&p[1]<=85,p.join());}
});
test('each setting is in one group, and in no other place',()=>{
 const at={};for(const t of ['look','sound','play','keep'])at[t]=run(`titleState.set='${t}';soundSettingsHTML()`);
 for(const [k,t] of [['data-title-look="bloom"','look'],['data-viewfix="restore"','look'],['data-viewfix="compat"','look'],['data-rotflip','look'],['id="soundSettings"','sound'],['data-title-stick','play'],['data-pad-diag','play'],['data-language','keep'],['data-title-credits','keep']])for(const g in at)assert.equal(at[g].includes(k),g===t,k+' '+g);
 const body=page.slice(page.indexOf('<body'),page.indexOf('<script',page.indexOf('id="toastOver"')));for(const k of ['data-viewfix','data-title-credits','data-pad-diag','id="newHulls"','id="btnTitle"'])assert.ok(!body.includes(k),k);
});
test('the tutorials stand under 練習 alone, and the way to the settings is in the menu of the design screen',()=>{
 const nav=page.slice(page.indexOf('id="titleMenu"'),page.indexOf('</nav>',page.indexOf('id="titleMenu"')));assert.equal(nav.match(/data-tut="start"/g).length,1);assert.equal(nav.match(/data-vtut="start"/g).length,1);
 assert.deepEqual(JSON.parse(run('JSON.stringify(DS_POPS.menu().map(x=>x[0]))')).slice(0,2),['#btnMenu','#btnSettings']);
});
