// 2026-12-31 (docs/survey-handover-2026-12-31.md) A phone opens a design with several Workers in turn, and each goes on with the survey of the skin where the one before it stopped. What the main hull's faces were found to
// show was lost on the way: on a slow machine every Worker began at the same faces, and the design never opened. Run: node --test tests/survey-handover-2026-12-31.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const open=key=>{const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))));C.syncCompartments(s);return s;};
// the least that a turn does: eight new faces
const turn=s=>C.withDesignHeld(s,()=>C.surveySkin(s,0)),noted=held=>new Map(held.faces.rows.filter(r=>r[4]&&r[0]===0&&r[1][0]==='p').map(r=>[r[1],r[4].size])),sum=m=>[...m.values()].reduce((a,n)=>a+n,0);
const turns=(key,most)=>{let s=open(key),held=null,whole=false;const got=[];for(let n=0;n<most&&!whole;n++){if(held){s=open(key);C.shipHold(s,held);}whole=turn(s);held=C.shipHeld(s);got.push(noted(held));}return {s,whole,got};};
test('a design opened in the shortest turns comes to its end, with the skin that one Worker finds',()=>{
 const key='vcx100',{s,whole,got}=turns(key,40);assert.ok(whole,'the end');assert.ok(got.length>3,'more than one turn');for(let n=1;n<got.length-1;n++)assert.equal(sum(got[n]),sum(got[n-1])+8,'turn '+(n+1));
 const a=C.surfacePatches(open(key)),b=C.surfacePatches(s);assert.equal(b.length,a.length);a.forEach((p,i)=>{assert.equal(b[i].id,p.id);assert.ok(Math.abs(b[i].exposedArea-p.exposedArea)<=1e-6*Math.max(1,p.area),p.id);});
});
test('the main hull hands its notes on too: it is looked at first, and has hatches of its own',()=>{
 const {got}=turns('gladiator',2);assert.deepEqual(got.map(m=>m.get('p1')),[8,16]);
});
