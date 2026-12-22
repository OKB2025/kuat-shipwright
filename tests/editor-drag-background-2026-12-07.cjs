// 2026-12-07 (user「パーツの動かしでの再計算ですごいカクカクするのでバックグラウンドで計算されるようにして」): what the designer worked out
// on the interface thread while a part was dragged and right after it was let go.
// - A drag's moves after its first one change only where the moved items stand. requestedPart keeps the authored copies of the parts
//   that stayed on their pose check instead of comparing every part's whole data again (touch(what, poseOnly)); any other edit, and
//   any other raise of editorPartsRevision, compares them all again as before.
// - The aviation status of the panel is the Worker's (S.aviation); worked out on the page it measured the zones after every edit.
// - A structure's armour faces are surveyed on that structure alone (structureArmorFaces), not on the whole ship.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),source=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),core=vm.createContext({console,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),core,{filename:f});
const C=vm.runInContext('Core',core),plain=x=>JSON.parse(JSON.stringify(x));
/* 2026-12-08: the Dreadnought-class the user rebuilt (tests/helpers/user-dreadnought.cjs), in place of the old example (user「旧作例を使った試験はやめて」) */const design=key=>require('./helpers/user-dreadnought.cjs').ship(C);
function cut(a,b){const i=source.indexOf(a),j=source.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return source.slice(i,j);}
function fixture(){
 const ship=design('nebulonb');ship._client=true;
 const eng={gen:1,adoptedGen:0,geoGen:0,statsGen:0,designGen:1,ready:true,what:new Set()},cx=vm.createContext({console,C,ship,eng,S:null,view:{},meshStore:{dims:null},dirty:{overlay:false,draw:false},live:{active:false},requestDraw(){},editorPartsRevision:0,syncHullEditor(){},kickEngine(){},engineStatus(){}});
 vm.runInContext('function enginePending(){return eng.adoptedGen<eng.gen;}',cx);
 vm.runInContext(cut('function touch(what','function kickEngine('),cx);
 vm.runInContext(cut('const requestedParts =','function enginePickParts('),cx);
 // Count the whole-data comparisons requestedPart makes (editorPublicKey, once for the part and once for its geometry key).
 vm.runInContext('var keyCalls=0;const countedKey=editorPublicKey;editorPublicKey=v=>{keyCalls++;return countedKey(v);};',cx);
 return {ship,eng,cx,run:code=>vm.runInContext(code,cx)};
}
const copies=f=>f.run('ship.parts.map(p=>requestedPart(p))');
test('after a drag\'s first move only the moved part is compared again; the others keep their copies (pose check)',()=>{
 const f=fixture(),n=f.ship.parts.length;assert.ok(n>50,n);
 const before=copies(f);f.run('touch("parts")')/* the drag's first touch: an ordinary one */;f.run('keyCalls=0');const first=copies(f);
 assert.ok(f.run('keyCalls')>=n,'an ordinary edit compares every part again (as before): '+f.run('keyCalls'));
 first.forEach((q,i)=>assert.equal(q,before[i],'unchanged parts keep their copies'));
 const moved=f.ship.parts.find(p=>C.isShapePart(p)&&!C.isHullStructure?.(p)),i=f.ship.parts.indexOf(moved);f.cx.moved=moved;
 for(let step=1;step<=3;step++){
  f.run('moved.c=[moved.c[0]+5,moved.c[1],moved.c[2]];touch("parts",true)');f.run('keyCalls=0');const now=copies(f);
  assert.ok(f.run('keyCalls')<=2,'only the moved part\'s data is compared: '+f.run('keyCalls')+' comparisons');
  now.forEach((q,j)=>{if(j!==i)assert.equal(q,first[j],'part '+f.ship.parts[j].id+' keeps its copy');});
  assert.deepEqual(plain(now[i].c),plain(moved.c),'the moved part\'s copy follows it');assert.notEqual(now[i].c,moved.c,'detached from the editor\'s object');
 }
 assert.equal(f.run('requestedParts.poseOnly.to'),f.run('editorPartsRevision'));
});
test('any other edit, or any other raise of the revision, compares every part again (a change that is not a move is seen)',()=>{
 const f=fixture();copies(f);f.run('touch("parts")');copies(f);
 const other=f.ship.parts.find(p=>C.isShapePart(p)&&!C.isHullStructure?.(p)),moved=f.ship.parts.find(p=>p!==other&&C.isShapePart(p));f.cx.other=other;f.cx.moved=moved;
 f.run('moved.c=[moved.c[0]+5,moved.c[1],moved.c[2]];touch("parts",true)');copies(f);
 // An ordinary edit of another part's data after the moves: seen.
 f.run('other.label="drag-test";touch("parts")');assert.equal(f.run('requestedParts.poseOnly'),null);assert.equal(f.run('requestedPart(other).label'),'drag-test');
 // Moves again, then a raise that is not a touch (the Worker's adoption raises the revision itself): seen too.
 f.run('moved.c=[moved.c[0]+5,moved.c[1],moved.c[2]];touch("parts",true)');copies(f);
 f.run('other.label="after-adoption";editorPartsRevision++');assert.equal(f.run('requestedPart(other).label'),'after-adoption');
 // A fittings-only touch raises no revision and leaves the record of moves as it is.
 const P=f.run('JSON.stringify(requestedParts.poseOnly)');f.run('touch("fits")');assert.equal(f.run('JSON.stringify(requestedParts.poseOnly)'),P);
});
test('the drag passes poseOnly from its second touch on (single and whole-selection drags)',()=>{
 const move=cut('function dragItemMove(','// Seat a fitting at a point with a face normal');
 assert.ok(/touch\('all', !!D\.touched\); D\.touched = true;/.test(move),'whole selection');
 assert.ok(/touch\(D\.list, !!D\.touched\)\/\*[^*]*\*\/; D\.touched = true;/.test(move),'one item');
 assert.ok(/itemDrag = D; return true;/.test(cut('function dragItemStart(','function dragSupportY(')),'a drag starts with no touch recorded (D.touched undefined)');
});
// 2026-12-22 (user「あとタイトル画面から動かなくなったので確認」): before the first figures it was worked out on the page (the last lines below expected that), and a
// large ship opened from the title then stopped the screen for over 30 s (imperial, munificent). It is now never worked out there: null until the Worker's arrive.
test('the aviation status is the Worker\'s; the page never works it out, also before any figures',()=>{
 const fn=source.match(/^function aviationNumbers\(\)\{.*\}$/m)[0];
 const worker={capacity:23,wings:[],bays:[]},cx=vm.createContext({S:{aviation:worker,info:{}},ship:{parts:[],hatches:[]},eng:{gen:2,statsGen:1},C:{aviationStatus(){throw Error('worked out on the page');}}});
 vm.runInContext(fn,cx);assert.equal(vm.runInContext('aviationNumbers()',cx),worker,'the Worker\'s, also while the figures of the latest edit are coming (statsGen < gen)');
 cx.S=null;assert.equal(vm.runInContext('aviationNumbers()',cx),null,'before any figures: nothing yet, and nothing worked out');
 for(const name of ['updateAviationUI','specCarryHTML','referenceAircraftSettingHTML']){
  const body=source.slice(source.indexOf(`function ${name}(`)).split('\n}')[0];assert.match(body,/a=aviationNumbers\(\);if\(!a\)return/,name+' waits for them');}
});
test('a structure\'s armour faces are its own patches of the whole-ship survey, surveyed on it alone',()=>{
 for(const key of ['nebulonb','gr75']){
  const ship=design(key),parts=ship.parts.filter(C.isStructuralPart).slice(0,12);assert.ok(parts.length,key);
  for(const p of parts){
   const own=C.structureArmorFaces(ship,p);C.surfaceArmorOnly(ship);const all=C.surfacePatches(ship,false,true).filter(q=>q.host==='p'+p.id);
   const row=q=>[q.id,q.face,+q.area.toFixed(9),q.depth,JSON.stringify(q.config),JSON.stringify(q.polygon)];
   assert.deepEqual(own.map(row),all.map(row),key+' part '+p.id);assert.ok(own.every(q=>Number.isFinite(q.thickness)),'each face has its thickness');
  }
 }
 assert.ok(/function structureArmorFaces\(ship,part\)\{\n[^\n]*\n return surfacePatches\(ship,false,true,new Set\(\['p'\+p\.id\]\)/.test(fs.readFileSync(path.join(root,'js/core.js'),'utf8')),'the survey is limited to the part');
});
