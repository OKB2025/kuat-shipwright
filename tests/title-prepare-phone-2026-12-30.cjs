// 2026-12-30 (user「まだ再読み込みする」; docs/title-prepare-phone-2026-12-30.md) On a phone neither the title nor a save makes a design's models ahead: it takes the page past what the phone's browser lets it have.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),a=app.indexOf('const prepareAhead='),b=app.indexOf('// A craft\'s or a vehicle\'s class as the design screen names it',a);assert.ok(a>0&&b>a);
const make=phone=>{const asked=[],cx={YardEngineClient:{request:(t,p)=>{asked.push([t,p.trial,p.prepareOnly]);return Promise.resolve();}},...(phone==null?{}:{matchMedia:q=>({matches:phone&&/pointer: coarse/.test(q)})})};return {asked,...vm.runInNewContext('(()=>{'+app.slice(a,b)+'return {save:prepareSavedCombat,ahead:prepareAhead};})()',cx)};};
test('a save makes the battle\'s and the trial\'s models ahead, but not on a phone',()=>{
 for(const [phone,n] of [[true,0],[false,2],[null,2]]){const q=make(phone);assert.equal(q.ahead(),n>0);assert.equal(q.save({hull:{L:1400}}).length,n);assert.equal(q.asked.length,n);}
});
test('the title starts no preparation on a phone, and still where it did',()=>{
 const at=app.indexOf("if(mode==='worker'&&!ended&&boot?.createBackgroundWorker&&prepareAhead()&&window.KSAssetCache){"),made=app.indexOf('KSAssetCache.createPreloader(');assert.ok(at>0&&made>at&&made-at<1500);assert.equal(app.split('KSAssetCache.createPreloader(').length,2,'one place');
});
