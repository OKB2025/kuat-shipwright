'use strict';
// 2026-12-30 (user「そもそも区画を箱ではなく構造物に指定で作らせて」「移して、入口も案内に替える」「ルクレハルクの運用甲板もハッチに並行になるように作り直して」): docs/zone-by-structure-2026-12-30.md
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,`${m||''} ${a} / ${b}`);
const fn=name=>{const a=app.indexOf('function '+name+'(');assert.ok(a>=0,name);return app.slice(a,app.indexOf('\n}',a)+2);},line=start=>{const a=app.indexOf(start);assert.ok(a>=0,start);return app.slice(a,app.indexOf('\n',a));};
function screen(ship,sel=null){
 const log=[],box={scrollIntoView(){log.push('scroll');},focus(){log.push('focus');}},sb=vm.createContext({C,ship,esc:String,rgb:()=>'',T:s=>s,st:{sel,palQuery:'x',part:'hangar'},designUI:{parentId:null},log,$:q=>q==='#panel [data-structzone]'?box:null,LS:{set(){}}});
 vm.runInContext(['craftDesign'].map(n=>`function ${n}(){return false;}`).join('')+line('const PART_KEYS =')+'\n'+line('const partOffered =')+'\n'+fn('structureZoneFillHTML')+fn('zoneGuide')+fn('partCard')+line('function paletteParts(')+`
 function selItem(){return st.sel?ship[st.sel.list].find(p=>p.id===st.sel.id):null;}function designUISpace(s){log.push(s);}function designUIOpen(w){log.push('open:'+w);}function designUIClose(){log.push('close');st.sel=null;}function toast(m){log.push(m);}`,sb);return {sb,log,run:c=>vm.runInContext(c,sb)};
}
const hull=()=>({hull:{L:300,W:100,H:40},zoning:'decks',zoningVersion:1,parts:[{id:7,k:'struct',form:'box',c:[150,20,0],s:[300,100,40],taper:0}],fits:[],hatches:[]});
test('the zone boxes\' entries stay in the list of a design with decks, named after the zone, and lead to the structure\'s own zone; nothing is placed by them',()=>{
 for(const [k,kind] of Object.entries(C.ZONE_BOX_PARTS)){const {run,log,sb}=screen(hull(),{list:'parts',id:7});assert.equal(run(`partOffered('${k}')`),true);const h=run(`partCard('${k}',false)`);assert.ok(h.includes(`>${C.ZONE_KINDS[kind].name}<`)&&h.includes('構造物の区画')&&!h.includes('（箱）'),h);
  assert.equal(run(`zoneGuide('${k}')`),7);assert.deepEqual([...log].slice(0,4),['exterior','open:edit','scroll','focus']);assert.ok(log[4].includes(C.ZONE_KINDS[kind].name));assert.equal(sb.st.part,'hangar','no part to place');}
});
test('with no structure selected the entry leads to the ship and says what to do; the one a part was to be added to counts as selected',()=>{
 {const {run,log}=screen(hull());assert.equal(run("zoneGuide('zoneStorage')"),null);assert.equal(log[0],'close');assert.ok(log.at(-1).includes('タップ')&&log.at(-1).includes(C.ZONE_KINDS.storage.name));}
 {const {run,sb}=screen(hull());sb.designUI.parentId=7;assert.equal(run("zoneGuide('zoneStorage')"),7);assert.equal(sb.st.sel.id,7);}
 {const s=hull();s.parts.push({id:8,k:'gen',c:[150,20,0],d:20});const {run}=screen(s,{list:'parts',id:8});assert.equal(run("zoneGuide('zoneHangar')"),null,'a reactor has no zone');}
});
test('every way that picks a part goes by the guide',()=>{
 assert.match(fn('palettePick'),/zoneEntry\(key\)\)\{zoneGuide\(key\);return;/);assert.match(app,/if\(zoneEntry\(d\.part\)\)zoneGuide\(d\.part\);else selectPaletteDefinition\('part',d\.part\)/);assert.match(fn('craftPaletteGuard'),/\|\|zoneEntry\(st\.part\)/);assert.match(fn('rememberPick'),/zoneEntry\(key\)\)return/);
});
test('a box in a saved design is opened and counted as before',()=>{
 const s=C.newShip({L:300,W:100,H:40,assembly:true},'Zone box');s.parts=[hull().parts[0],{id:9,k:'zoneStorage',c:[150,20,0],d:20,room:[20,20,10]}];s.fits=[];s.hatches=[];s.nextId=10;const d=C.deserialize({...JSON.parse(C.publicJSON(s)),format:'starship-yard',v:3});assert.ok(d.parts.some(p=>p.k==='zoneStorage'));near(C.zoneMeasure(d).rows.find(r=>r.id===50000009).volume,4000,80,'its room');
});
test('no bundled example holds a zone box any more',()=>{
 const zlib=require('node:zlib'),dir=path.join(root,'data/examples'),left=[];for(const k of fs.readdirSync(dir)){const f=path.join(dir,k,'design.json.gz');if(!fs.existsSync(f))continue;const d=JSON.parse(zlib.gunzipSync(fs.readFileSync(f)));if(d.parts.some(p=>Object.hasOwn(C.ZONE_BOX_PARTS,p.k)))left.push(k);}assert.deepEqual(left,[]);
});
test('a hold takes the place of nothing beside it: the boarder keeps its seats, the gunship all its torpedoes',()=>{
 const zlib=require('node:zlib');for(const k of ['droch_boarder','hmp_gunship']){const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',k,'design.json.gz')))));C.remount(s,{keepFitPose:true});C.syncCompartments(s);assert.ok(s.parts.some(p=>p.zoneFill==='storage'),k);assert.equal(s.fits.filter(f=>f.float).length,0,k);assert.equal((C.computeStats(s).warnings||[]).filter(w=>w.code==='zone-held').length,0,k);}
});
// ---- decks turned about the vertical ----
const deg=Math.PI/180;
test('the places on a turned deck lie along its own sides, inside it, and the way out leads straight out of its opening',()=>{
 for(const yaw of [-52.5,-24,12.5,32.5,47.5,156]){const L=60,W=100,c=[40,5,-300],a=yaw*deg,ex=[Math.cos(a),0,Math.sin(a)],ez=[-Math.sin(a),0,Math.cos(a)],m={p:C.add(c,C.mul(ez,W/2)),n:ez,ax:ex,o:[56,20],in:c,bs:[L,30,W],yw:yaw,r:1,d:W/2,sl:0},b=C.deckBays({deckFloors:[{length:L,width:W,height:30,area:L*W}]},[m])[0];
  assert.equal(b.yw,yaw);assert.equal(b.L,L);assert.equal(b.W,W);const f=C.deckDir(b);near(C.dot(f,ez),1,1e-9,'the way out');
  const dims=[9,6,4],o=C.deckRows(b,dims);assert.equal(o.n,C.deckRows({...b,yw:0},dims).n,'as many as the same deck along the ship');const seen=[];
  for(let r=0;r<o.rows;r++)for(let k=0;k<o.across;k++){const q=C.deckPlace(b,o,r*(o.deep+C.STOW_GAP),k),v=C.sub(q,c),l=[C.dot(v,ex),C.dot(v,ez)];assert.ok(Math.abs(l[0])<=L/2+1e-6&&Math.abs(l[1])<=W/2+1e-6,'inside');for(const s of seen)assert.ok(Math.abs(s[0]-l[0])>=Math.min(o.wide,o.deep)-1e-6||Math.abs(s[1]-l[1])>=Math.min(o.wide,o.deep)-1e-6,'apart');seen.push(l);
   if(Math.abs(l[0])<20){const w=C.deckWay(b,m,q,dims),d=C.sub(w.out,w.via);near(C.dot([d[0],0,d[2]],ex),0,1e-6,'not across the deck');}}}
});
test('a deck along the ship has the places it had: no turn, no change',()=>{
 const m={p:[0,0,50],n:[0,0,1],ax:[1,0,0],o:[56,20],in:[0,0,0],bs:[60,30,100],r:1,d:50,sl:0},b=C.deckBays({deckFloors:[{length:60,width:100,height:30,area:6000}]},[m])[0];assert.equal(b.yw,undefined);assert.deepEqual([b.ax,b.s],[2,1]);const o=C.deckRows(b,[9,6,4]),q=C.deckPlace(b,o,0,0);near(q[2],50-o.deep/2,1e-9);near(q[0],-(o.across-1)/2*(o.wide+C.STOW_GAP),1e-9);assert.deepEqual([0,90,-90,180,360].map(yaw=>C.bayTurn({yaw})),[0,0,0,0,0]);assert.equal(C.bayTurn({yaw:32.5}),32.5);
});
test('a vehicle standing behind a turned opening takes only the places it stands on',()=>{
 const yaw=32.5,a=yaw*deg,ex=[Math.cos(a),0,Math.sin(a)],ez=[-Math.sin(a),0,Math.cos(a)],c=[0,0,0],m={p:C.mul(ez,50),n:ez,ax:ex,o:[56,20],in:c,bs:[60,30,100],yw:yaw,r:1,d:50,sl:0},h=C.hatchBay(m);near(h.depth,100,1e-6);near(h.wide,60,1e-6);const f=C.hatchFoot(h,[20,8,5],0,1,{yw:yaw});near(f[1]-f[0],8,1e-6);near(f[3]-f[2],20,1e-6);near(f[3],49,1e-6);
});
test('a ship is in the bay of a turned deck where it is on that deck\'s floor, and nowhere else',()=>{
 const yaw=60,a=yaw*deg,ex=[Math.cos(a),0,Math.sin(a)],ez=[-Math.sin(a),0,Math.cos(a)],m={hatchId:1,p:C.mul(ez,20),n:ez,ax:ex,o:[190,30],in:[0,0,0],bs:[200,40,40],yw:yaw,r:1,d:20,sl:0},host={pos:[0,0,0],yaw:0,att:null,p:{mouths:[m]}},at=(x,z)=>C.dockState(host,{pos:C.add(C.mul(ex,x),C.mul(ez,z)),p:{len:15,width:8,height:5}})?.inside;
 assert.equal(at(0,0),true);assert.equal(at(95,0),true,'at its far end');assert.equal(at(-95,15),true);assert.equal(at(0,30),false,'past its side');assert.equal(at(110,0),false);
});
test('a box that is selected is no pattern for a new part, and a pick on the shelf keeps the structure selected',()=>{
 assert.match(fn('designNewCopySource'),/zoneEntry\(it\.k\)\)return null/);const d=fn('dsPick');assert.ok(d.indexOf('zoneGuide(key)')>0&&d.indexOf('zoneGuide(key)')<d.indexOf('selClear()'));
});
