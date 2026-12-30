// 2026-12-30 (user「自作設計も編集で作った場合の元になった艦の系列扱い」「ワンオフのタイプ、ホームワンなども区別できるように」「系列は名前に入れなくていい」) docs/design-families-2026-12-30.md: a design made from another
// stands beside it in the lists. Checked: every bundled key is there and in one family, saving, copying, opening and writing out keep the family, a one-off is one alone, and no name or figure changes.
const assert=require('node:assert/strict'),{test}=require('node:test'),{run}=require('./helpers/trial-page.cjs')();
const json=s=>JSON.parse(run(`JSON.stringify(${s})`)),saves=l=>run(`listedSaves=${JSON.stringify(l)};savesSeen=true`),row=(id,name,more={})=>({id,kind:'ship',name,cls:'デストロイヤー',len:900,faction:'empire',here:true,savedAt:1,...more});
test('the bundled families name designs that are there, each once, of one kind',()=>{
 const F=json('C.EXAMPLE_FAMILIES'),kind=Object.fromEntries(json('EXAMPLES.map(e=>[e.key,e.kind])')),by={};
 for(const [k,f] of Object.entries(F)){assert.ok(kind[k],k);(by[f]||=[]).push(k);}
 for(const [f,l] of Object.entries(by)){assert.ok(l.length>1,f);assert.equal(new Set(l.map(k=>kind[k])).size,1,f);assert.ok(!kind[f.slice(3)]||l.includes(f.slice(3)),f+' is also the key of another design');}
 for(const k of json('[...C.EXAMPLE_ONE_OFFS]'))assert.ok(kind[k],k);
 assert.deepEqual(json("C.exampleFamily('tector')"),json("C.exampleFamily('mon_mothma')"));assert.equal(run("C.exampleOneOff('mon_mothma')"),false,'the user: it has sister ships');assert.equal(run("C.exampleOneOff('mc80home')"),true);assert.equal(run("C.exampleOneOff('chimaera')"),true);
});
test('a design keeps its family and its mark when it is written and read; damaged ones are left out',()=>{
 run("var g=globalThis;g.a=C.newShip(Object.assign({},C.HULLS.wedge),'試し');a.family='ex:isd';a.oneOff=true;g.b=C.deserialize(JSON.parse(JSON.stringify(C.serialize(a))));");
 assert.deepEqual(json('[b.family,b.oneOff]'),['ex:isd',true]);run("a.family='<b>';a.oneOff='yes';b=C.deserialize({...JSON.parse(JSON.stringify(C.serialize(a))),family:{x:1},oneOff:1})");assert.deepEqual(json("[b.family??null,b.oneOff??null,C.serialize(a).family??null]"),[null,null,null]);
 assert.equal(run("draftDesignKey({name:'x',family:'ex:isd',oneOff:true})"),run("draftDesignKey({name:'x'})"),'no figure is worked out again for it');
});
test('a copy goes with what it was made of, and a one-off is copied as an ordinary ship',async()=>{
 run("globalThis.kept=[];Store.find=async id=>({id,kind:'ship',name:'私の艦',data:'x',oneOff:true});Store.save=async r=>{kept.push(r);return 'local';};unpack=async()=>({});prepareSavedCombat=()=>[]");
 await run("copyDesign('save:mine')");let c=json('kept.at(-1)');assert.equal(c.family,'own:mine');assert.equal(c.oneOff,undefined);assert.notEqual(c.id,'mine');
 run("Store.find=async id=>({id,kind:'ship',name:'改',data:'x',family:'ex:isd'})");await run("copyDesign('save:two')");assert.equal(json('kept.at(-1)').family,'ex:isd');
 assert.equal(run("saveFamily({id:'z',example:'tector'})"),'ex:isd','an untouched copy from before');assert.equal(run("saveFamily({id:'z'})"),'own:z','one whose first is not known is not guessed at');
});
test('relatives stand together in one frame, where the first of them stood, and the others keep their order',()=>{
 saves([row('a','新しい',{savedAt:9}),row('b','元',{savedAt:1}),row('c','別',{savedAt:5}),row('d','元の改',{savedAt:7,family:'own:b',oneOff:true})]);
 assert.deepEqual(json("familyBlocks(designItems(listedSaves,[])).map(b=>b.items.map(d=>d.id))"),[['a'],['d','b'],['c']]);
 run("Object.assign(filesState,{tab:'own',fam:null,kind:'all',q:''})");const h=run('filesHTML()');assert.equal(h.match(/class="gal-fam"/g).length,1);assert.equal(h.match(/class="one-off"/g).length,1);assert.ok(!/ISD|own:/.test(h.replace(/data-[\w-]+="[^"]*"/g,'')),'a family has no name on the page');
 run("filesState.kind='one'");assert.deepEqual([...run('filesHTML()').matchAll(/data-file-pick="([^"]*)"/g)].map(m=>m[1]),['save:d']);run("filesState.kind='all'");
});
test('from a design to all of its family, the saved ones and the examples together',()=>{
 saves([row('m','私のインペリアル',{family:'ex:isd'})]);run("Object.assign(filesState,{tab:'own',fam:null,pick:'save:m'})");assert.match(run('filesActsHTML()'),/data-file-fam="ex:isd">同じ系列 10</);
 run("filesState.fam='ex:isd'");const at=[...run('filesHTML()').matchAll(/data-file-pick="([^"]*)"/g)].map(m=>m[1]);assert.equal(at.length,10);for(const k of ['save:m','chimaera','imperial','tector','dominator','mon_mothma'])assert.ok(at.includes(k),k);assert.ok(!/data-file-fam="ex/.test(run('filesActsHTML()')));run("Object.assign(filesState,{fam:null,pick:null})");
});
test('in 艦の設定 a design is put beside another, or taken out, and what stands beside it is said',()=>{
 saves([row('m','私のインペリアル',{family:'ex:isd'}),row('n','一人')]);run("var s=C.newShip(Object.assign({},C.HULLS.wedge),'試し');s.saveId='m';s.family='ex:isd';ship=s;");
 let h=run('familyEditorHTML()');assert.match(h,/data-yardfamilyout/);assert.match(h,/＋7</);assert.ok(!/value="imperial"/.test(h),'not offered again');assert.ok(/value="save:n"/.test(h)&&/value="venator"/.test(h)&&!/value="tie_sa"/.test(h));assert.match(h,/data-yardoneoff="0" aria-pressed="true"/);
 run("ship.family='f:1';ship.oneOff=true");h=run('familyEditorHTML()');assert.ok(!/yardfamilyout/.test(h));assert.match(h,/data-yardoneoff="1" aria-pressed="true"/);
});
