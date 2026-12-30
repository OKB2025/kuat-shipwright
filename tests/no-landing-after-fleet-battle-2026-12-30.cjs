// 2026-12-30 (user「艦隊戦オンリーに続きの陸戦は要らないのでは」「そもそも揚陸ボタンで行うものはもう無いのでは」): a landing is offered in a planet assault only.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),root=path.resolve(__dirname,'..');
const {run}=require('./helpers/trial-page.cjs')(root),src=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
// a group over an inhabited world with troops aboard: what its card says of a landing (the check of its holds is given)
const card=(siege,more='')=>run(`(()=>{const was=voy.w,g={id:1,side:0,sys:0,units:[1]};voy.w={time:0,siege:${siege},landings:[],groups:new Map([[1,g]]),units:new Map(),sector:{systems:[{name:'ナブー',pop:1,held:1,planet:{kind:1}}]}};${more};GV.lcK='1|0|0|1';GV.lc={ok:true,troops:6912};try{return voyLandingHTML(g);}finally{voy.w=was;}})()`);
test('a fleet battle without a planet assault offers no landing, before its end or after',()=>{
 assert.equal(card('null'),'');assert.equal(card('null',"voy.w.result={winner:0,time:9,reason:'break'}"),'');
});
test('a planet assault keeps its landing',()=>assert.match(card('{sys:0,attacker:0,defender:1}'),/data-vact="land">揚陸作戦（陸戦兵力 6,912 名）/));
test('the result window has no landing in it',()=>{
 assert.ok(!/data-vresult="land|地上へ降りられます|voyLandingAfter/.test(src));const i=src.indexOf('aria-label="艦隊戦の結果"');assert.ok(i>0&&src.slice(i,i+1500).includes('編成画面へ'));
});
test('a mission still takes a world from its map',()=>assert.match(src,/data-msn="land:\$\{esc\(sys\)\}">揚陸作戦/));
