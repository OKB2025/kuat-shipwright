'use strict';
// scripts/ci-tests.cjs: how a full run on GitHub is compared with the ledger of known failures (docs/ci-all-tests.md).
const test=require('node:test'),assert=require('node:assert/strict'),{compare,toBaseline,toLedger,render,plan,join}=require('../scripts/ci-tests.cjs');
const ok=name=>({name,ms:1}),bad=(name,err='boom')=>({name,ms:1,err}),skip=name=>({name,ms:1,skip:1}),R=tests=>Object.fromEntries(Object.entries(tests).map(([f,t])=>[f,{ms:1,tests:t}]));
const go=(results,ledger,more={})=>compare({files:Object.keys(results),results:R(results),ledger,...more});

test('a failure in the ledger is listed but does not turn the run red',()=>{
 const c=go({'a.cjs':[ok('x'),bad('y')]},{'a.cjs':{y:'boom'}});
 assert.equal(c.red,false);assert.deepEqual(c.known,['a.cjs › y']);assert.deepEqual(c.fresh,[]);assert.match(render(c).md,/a\.cjs › y/);
});
test('a failure outside the ledger turns it red, also when the same name is known in another file',()=>{
 const c=go({'a.cjs':[bad('y')],'b.cjs':[bad('y')]},{'a.cjs':{y:'boom'}});
 assert.equal(c.red,true);assert.deepEqual(c.fresh,['b.cjs › y']);assert.equal(render(c).notes[0][0],'error');
});
test('a file without a result turns it red instead of counting as passed',()=>{
 const c=compare({files:['a.cjs','b.cjs'],results:R({'a.cjs':[ok('x')]}),ledger:{'b.cjs':{y:'boom'}}});
 assert.equal(c.red,true);assert.deepEqual(c.missing,['b.cjs']);assert.deepEqual(c.absent,[]);
});
test('a known failure that passes, or no longer runs, is shown so it can leave the ledger',()=>{
 const c=go({'a.cjs':[ok('y'),skip('z')]},{'a.cjs':{y:'boom',z:'boom',gone:'boom'}});
 assert.equal(c.red,false);assert.deepEqual(c.fixed,['a.cjs › y']);assert.deepEqual(c.absent,['a.cjs › z','a.cjs › gone']);
});
test('a known failure that main already passes is a new failure once the branch contains main',()=>{
 const baseline=toBaseline(R({'a.cjs':[ok('y'),ok('lost')]}),'abc',{'a.cjs':{y:'boom'}}),r={'a.cjs':[bad('y')]},l={'a.cjs':{y:'boom'}};
 const c=go(r,l,{baseline,contains:true});assert.equal(c.red,true);assert.deepEqual(c.broken,['a.cjs › y']);assert.deepEqual(c.gone,['a.cjs › lost']);
 const old=go(r,l,{baseline,contains:false});assert.equal(old.red,false);assert.deepEqual(old.behind,['a.cjs › y']);assert.deepEqual(old.gone,[]);
});
test('a failure main has outside the ledger is red on main and a warning on a branch',()=>{
 const baseline=toBaseline(R({'a.cjs':[bad('y')]}),'abc'),r={'a.cjs':[bad('y')]};
 const c=go(r,{},{baseline});assert.equal(c.red,false);assert.deepEqual(c.onMainToo,['a.cjs › y']);
 assert.equal(go(r,{},{baseline,onMain:true}).red,true);
});
test('failures a branch adds to the ledger are shown, so that they do not enter it unseen',()=>{
 const r={'a.cjs':[bad('y'),bad('z')]},baseline=toBaseline(R({'a.cjs':[bad('y'),ok('z')]}),'abc',{'a.cjs':{y:'boom'}});
 const c=go(r,{'a.cjs':{y:'boom',z:'boom'}},{baseline,contains:true});assert.deepEqual(c.added,['a.cjs › z']);assert.deepEqual(c.broken,[]);assert.equal(c.red,false);
});
test('a changed reason is shown, but numbers alone are not a change',()=>{
 const l={'a.cjs':{y:'was 1.5 m',z:'was 2'}},c=go({'a.cjs':[bad('y','was 1.62 m'),bad('z','not a function')]},l);
 assert.equal(c.red,false);assert.deepEqual(c.changed,['a.cjs › z']);
});
test('the ledger written from the failures reads back as the same failures',()=>{
 const c=go({'a.cjs':[bad('p › q'),ok('x')],'b.cjs':[bad('(file)')]},{}),again=go({'a.cjs':[bad('p › q'),ok('x')],'b.cjs':[bad('(file)')]},toLedger(c.reason));
 assert.equal(again.red,false);assert.equal(again.known.length,2);
});
test('every test file is planned exactly once and the longest one comes first',()=>{
 const files=['a','b','c','d','e'],p=plan(files,{a:1,b:9,c:2,d:3},2);
 assert.deepEqual(p.flatMap(b=>b.items.map(x=>x.file)).sort(),files);assert.equal(p[0].items[0].file,'b');
});
test('a long file is cut so that each known test runs in one piece and an unknown one in every piece',()=>{
 const items=plan(['a.cjs'],{'a.cjs':{p:200,q:150,r:150}},4).flatMap(b=>b.items);
 assert.equal(items.length,3);for(const n of ['p','q','r'])assert.equal(items.filter(x=>!x.skip.includes(n)).length,1,n);assert.ok(items.every(x=>!x.skip.includes('new')));
 assert.equal(plan(['a.cjs'],{'a.cjs':500},4).flatMap(b=>b.items).length,1,'a file listed as one number stays whole');
 assert.equal(plan(['a.cjs'],{'a.cjs':{p:200,q:150}},4,{'a.cjs':{ms:20e3,top:{p:10e3,q:10e3}}}).flatMap(b=>b.items).length,1,'main\'s latest timings win');
 const top={p:9,q:9};assert.ok(toBaseline({'a.cjs':{ms:1,top,tests:[ok('p'),ok('q › r')]}}).files['a.cjs'].top);assert.equal(toBaseline({'a.cjs':{ms:1,top,tests:[ok('p'),ok('p › q')]}}).files['a.cjs'].top,undefined,'a subtest with the name of a top-level test keeps the file whole');
});
test('the pieces of a file are joined, and a missing piece leaves the file without a result',()=>{
 const raw={'a.cjs#1/2':{ms:1,top:{p:1},tests:[bad('p'),ok('new')]},'a.cjs#2/2':{ms:2,top:{q:2},tests:[ok('q'),bad('new'),ok('(file)')]},'b.cjs#1/2':{ms:1,top:{},tests:[ok('x')]},'c.cjs':{ms:1,top:{},tests:[ok('y')]}},j=join(raw);
 assert.deepEqual(Object.keys(j).sort(),['a.cjs','c.cjs']);assert.deepEqual(j['a.cjs'].tests.map(t=>[t.name,!!t.err]),[['p',true],['new',true],['q',false]]);assert.equal(j['a.cjs'].ms,3);
});
