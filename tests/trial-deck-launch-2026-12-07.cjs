'use strict';
/* 2026-12-07 (#68, user「運用甲板は待機だけ」「格納区画と甲板がどれだけ接してるかで格納から待機の速度が変わる」): the trial's launches take the craft
   standing ready on the flown ship's operations decks, as the fleet battle and the strategic map do. trialDeckTake is read from js/app.js and run
   with a stand-in trial and Core, so the rule itself is checked without a browser. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),vm=require('vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const start=app.indexOf('function trialDeckTake(take){'),end=app.indexOf('\n}\n',start)+3;assert.ok(start>0);
const make=(p,{hangar=1,crew=1}={})=>{const cx={trial:{p,battle:null,deck:null},C:{fleetSystems:()=>({hangar}),fleetCrewEff:()=>crew},Math,Number,Infinity};vm.createContext(cx);vm.runInContext(app.slice(start,end),cx);return cx;};
test('a profile without deck figures launches as before',()=>{const cx=make({});assert.equal(cx.trialDeckTake(true),null);assert.equal(cx.trial.deck,null);});
test('the decks start full, each launch takes one, and they fill again at deckFeed',()=>{
 const cx=make({deckReady:3,deckFeed:.5});for(let i=0;i<3;i++)assert.equal(cx.trialDeckTake(true),null,'launch '+i);
 assert.ok(Math.abs(cx.trialDeckTake(false)-2)<1e-9,'the next stands ready in 1/0.5 s');
 cx.trial.battle={b:{time:1},me:{p:{}}};assert.ok(Math.abs(cx.trialDeckTake(false)-1)<1e-9,'half way after 1 s');
 cx.trial.battle.b.time=2;assert.equal(cx.trialDeckTake(true),null,'one up after 2 s');
 cx.trial.battle.b.time=100;cx.trialDeckTake(false);assert.equal(cx.trial.deck.n,3,'never above what the floors hold');
});
test('a damaged hangar or a short crew slows the decks; a deck no craft stands on never launches',()=>{
 const cx=make({deckReady:1,deckFeed:1},{hangar:.5,crew:.5});cx.trial.battle={b:{time:0},me:{p:{}}};assert.equal(cx.trialDeckTake(true),null);
 assert.ok(Math.abs(cx.trialDeckTake(false)-4)<1e-9,'1 craft at 1×0.5×0.5 a second');
 const none=make({deckReady:.6,deckFeed:1});assert.equal(none.trialDeckTake(false),Infinity);
 const stuck=make({deckReady:2,deckFeed:0});stuck.trialDeckTake(true);stuck.trialDeckTake(true);assert.equal(stuck.trialDeckTake(false),Infinity);
});
