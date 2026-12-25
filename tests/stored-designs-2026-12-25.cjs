// 2026-12-25 #225: a new mission was never kept: every squadron row carried its craft's whole design, 40 MB in all, and a browser keeps about 5 MB. For storage a craft bundled with the
// game goes by its key and name, any other design is written once (Rts.storedDesignsOut), and both come back when it is read (storedDesignsIn).
// Run: node --test tests/stored-designs-2026-12-25.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),plain=x=>JSON.parse(JSON.stringify(x));
const {C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),KEY=R.exampleCraftKeys;
const own=name=>{const d=plain(R.CRAFT[KEY.x_wing_remodel].snapshot);d.name=name;d.ref='save:'+name;const key=R.registerDesignCraft(d);return {key,design:R.CRAFT[key].snapshot};};
const row=(craft,design,more)=>({craft,n:12,name:'A',groupNo:1,wingNo:2,design,...more}),order=air=>({ctgs:[{id:'c',tgs:[{id:'t',ships:[{id:'s',src:'venator',key:'venator',air}]}]}],next:9}),airOf=ob=>ob.ctgs[0].tgs[0].ships[0].air;

test('a mission of many squadrons is small, and comes back with the same rows and the shared records',()=>{
 const a=own('Mine'),b=own('Other'),rows=Object.values(KEY).flatMap(k=>Array.from({length:20},()=>row(k,R.CRAFT[k].snapshot))).concat(Array.from({length:30},(_,i)=>row(i%2?a.key:b.key,i%2?a.design:b.design,{craftRefOf:i})));
 const st={v:1,t:5,ob:order(rows),log:[{t:0,text:'x'}],yard:{q:[{craft:KEY.tie_d,n:3}]}},before=JSON.stringify(st),out=R.storedDesignsOut(st),text=JSON.stringify(out);
 assert.equal(JSON.stringify(st),before,'the state in use is not touched');assert.equal(out.storedDesigns.length,2,'each design of the player once');
 assert.ok(before.length>10e6&&text.length<before.length/40,before.length+' -> '+text.length);for(const q of airOf(out.ob))assert.equal(q.design,undefined);
 const back=R.storedDesignsIn(JSON.parse(text));assert.deepEqual(plain(back),plain(st));assert.equal(back.storedDesigns,undefined);
 for(const q of airOf(back.ob).slice(0,360))assert.equal(q.design,R.CRAFT[q.craft].snapshot);assert.equal(airOf(back.ob).at(-1).design,airOf(back.ob).at(-3).design,'one record for all the rows of a design');
});
test('data saved before, with the designs in the rows, reads as it did; odd values are left alone',()=>{
 const a=own('Mine'),old=JSON.parse(JSON.stringify({ob:order([row(KEY.tie_d,R.CRAFT[KEY.tie_d].snapshot),row(a.key,a.design),{craft:'dsn_nobody',n:3}])})),copy=plain(old);
 assert.deepEqual(plain(R.storedDesignsIn(old)),copy);
 // read back from an old save the designs are separate objects: equal ones are still written once, a copy of a bundled craft's record goes by the name, an older record of it is kept as it is
 const twice=R.storedDesignsOut(JSON.parse(JSON.stringify({air:[row(a.key,a.design),row(a.key,a.design),row(KEY.tie_d,R.CRAFT[KEY.tie_d].snapshot),row(KEY.tie_d,{...R.CRAFT[KEY.tie_d].snapshot,mass:1})]})));assert.equal(twice.storedDesigns.length,2);assert.deepEqual(twice.air.map(q=>q.storedDesign),[0,0,undefined,1]);assert.deepEqual(twice.air.map(q=>q.craftRef),[undefined,undefined,'tie_d',undefined]);
 for(const v of [null,undefined,3,'x'])assert.equal(R.storedDesignsIn(R.storedDesignsOut(v)),v);for(const v of [[],{}])assert.deepEqual(plain(R.storedDesignsIn(R.storedDesignsOut(v))),v);
 const odd=R.storedDesignsIn({air:[{craft:'dsnx',storedDesign:7},{craft:'dsnx',storedDesign:'__proto__'},{craft:'constructor',craftRef:'constructor'}],storedDesigns:'x'});assert.deepEqual(plain(odd),{air:[{craft:'dsnx'},{craft:'dsnx'},{craft:'constructor',craftRef:'constructor'}]});
 // a made faction's definition has lists under the same names
 const def={craft:[KEY.tie_d],craftRef:['tie_d']};assert.deepEqual(plain(R.storedDesignsIn(R.storedDesignsOut({factionDefs:[def]}))),{factionDefs:[def]});
});
test('a bundled craft saved by another version flies as today’s design of the same name',()=>{
 const back=R.storedDesignsIn({air:[{craft:'dsnlater_1',craftRef:'tie_d',n:4},{craft:'dsn17sf4cj_1kn52xe',craftRef:'tie_d',n:4}]});
 for(const q of back.air){assert.equal(q.craft,KEY.tie_d);assert.equal(q.design,R.CRAFT[KEY.tie_d].snapshot);assert.equal(q.craftRef,undefined);}
});
test('a bundled craft that this version does not have keeps its name through reading and saving, for a version that has it',()=>{
 const text=JSON.stringify({air:[{craft:'dsnnew_1',craftRef:'new_craft',n:4}]}),back=R.storedDesignsIn(JSON.parse(text));assert.equal(back.air[0].design,undefined);assert.equal(JSON.stringify(R.storedDesignsOut(back)),text);
 // a row that has a design goes by that, whatever name was left on it
 const a=own('Mine'),out=R.storedDesignsOut({air:[row(a.key,a.design,{craftRef:'new_craft'})]});assert.equal(out.air[0].craftRef,undefined);assert.equal(out.air[0].storedDesign,0);
 // rows inside a design are the design's own: written and read as they stand
 const inside={name:'S',design:{loadPreset:{air:[row(KEY.tie_d,R.CRAFT[KEY.tie_d].snapshot)]}}};assert.deepEqual(plain(R.storedDesignsIn(plain(R.storedDesignsOut(inside)))),plain(inside));
});
test('the order of battle keeps a bundled craft by its name and a design of the player once',()=>{
 const a=app.indexOf('function voyOrbatJSON('),b=app.indexOf('// 2026-12-23 (additional review) A mission keeps',a);assert.ok(a>0&&b>a);const cx=vm.createContext({C,R,console});vm.runInContext(app.slice(a,b)+';globalThis.out=voyOrbatJSON;globalThis.into=voyRestoreEmbarked;',cx);
 const mine=own('Mine'),data={version:1,factions:{empire:order([row(KEY.tie_d,R.CRAFT[KEY.tie_d].snapshot),row(mine.key,mine.design),row(mine.key,mine.design)])}},text=cx.out(data),disk=JSON.parse(text);
 assert.deepEqual(Object.keys(disk.embarkedDesigns),[mine.key]);assert.equal(airOf(disk.factions.empire)[0].craftRef,'tie_d');
 const back=cx.into(JSON.parse(text)),air=airOf(back.factions.empire);assert.deepEqual(air.map(q=>q.craft),[KEY.tie_d,mine.key,mine.key]);assert.ok(air.every(q=>q.design===R.CRAFT[q.craft].snapshot&&q.craftRef===undefined&&q.designRef===undefined));
 // a craft bundled later keeps its name here; a design of the player's own put in its place goes by itself, also in a version that knows the name
 const left=cx.out({version:1,factions:{empire:order([{craft:'dsnnew_1',craftRef:'new_craft',n:4},row(mine.key,mine.design,{craftRef:'tie_d'})])}}),rows=airOf(JSON.parse(left).factions.empire);assert.equal(rows[0].craftRef,'new_craft');assert.equal(rows[1].craftRef,undefined);
 const again=airOf(cx.into(JSON.parse(left)).factions.empire);assert.equal(again[0].craftRef,'new_craft');assert.equal(again[1].craft,mine.key);assert.equal(again[1].design,R.CRAFT[mine.key].snapshot);
});
test('a scenario written out and read back has the same sides; the file of an earlier version, with the designs in the rows, reads the same',()=>{
 const mine=own('Mine'),sc=R.normalizeScenario({name:'N',seed:5,sides:[{faction:'empire',fleet:order([row(KEY.tie_d,R.CRAFT[KEY.tie_d].snapshot),row(mine.key,mine.design),row(mine.key,mine.design)])},{faction:'rebel'}]});
 const text=R.scenarioJSON(sc),former=JSON.stringify(sc,null,1);assert.ok(text.length<former.length*.6);assert.equal(JSON.parse(text).storedDesigns.length,1);
 assert.deepEqual(plain(R.scenarioFromJSON(text)),plain(sc));assert.deepEqual(plain(R.scenarioFromJSON(former)),plain(sc));
});
test('every place that keeps an order of battle in the browser goes through it',()=>{
 for(const s of ['pack(R.storedDesignsOut(obj))','pack(R.storedDesignsOut(st))','JSON.stringify(R.storedDesignsOut(MS))','pack(R.storedDesignsOut(MS))'])assert.equal(app.split(s).length,2,s);
 assert.equal(/ pack\((?:MS|st|obj)\)(?! \{)/.exec(app),null);
});
