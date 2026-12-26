'use strict';
/* 2026-12-26 a hangar's new opening on a hull-form structure (an ordinary new ship's hull) has the size of its deck, as it has on a plain structure.
   setAviationSurfaceMode makes the hatch with a placeholder width of 4 m; adoptAviationHullHatch measured the right cut and syncHullHatches then took the
   difference between the two widths for an edit of the handle, so every new mouth was 4 m high whatever the deck (a 10 m deck let nothing taller than 3.5 m out).
   A saved opening keeps the size it was saved with, a 4 m one too: those designs are the user's own. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),zlib=require('zlib');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b,m,e=1e-3)=>assert.ok(Math.abs(a-b)<=e,`${m}: ${a} differs from ${b}`);
const nearAll=(a,b,m)=>{assert.equal(a?.length,b?.length,m+': length');for(let i=0;i<a.length;i++)near(a[i],b[i],m+' ['+i+']');};
const FACES=['fore','aft','port','stbd','top'],HULL=[60,30,30],ROOM=[30,20,20];
// The same block as a hull-form structure and as a plain box structure.
function block([L,W,H],box){let s;
 if(box){s=C.newShip({L,W,H,assembly:true},'Plain');C.placePart(s,'struct',[L/2,H/2,0],[L,W,H],{form:'box'},false);}
 else{s=C.newShip({...C.HULLS.block,bowW:1,bowH:1,stern:1,L,W,H},'Hull form');C.ensurePrimaryHull(s,{newDesign:true});assert.ok(C.isHullStructure(s.parts[0]));}
 s.armor={hull:.02,cit:0};return s;}
const seat=(face,[L,W,H],[l,w,h])=>({fore:[L-l/2,H/2,0],aft:[l/2,H/2,0],stbd:[L/2,H/2,(W-w)/2],port:[L/2,H/2,(w-W)/2],top:[L/2,H-h/2,0]})[face];
function made(box,face,{hull=HULL,room=ROOM,kind='open',opt={},mirror=false}={}){const s=block(hull,box),d=C.placePart(s,'hangar',seat(face,hull,room),6,{room,...opt},mirror),h=C.setAviationSurfaceMode(s,d,face,kind);C.syncCompartments(s);return {s,d,h};}
const local=(s,h)=>s.parts.find(p=>p.id===h.hullOwner)?.hullData.hatches.find(a=>a.id===h.hullHatch);
const size=(s,h)=>plain(C.hatchOpening(s,h));

test('every face and kind opens on a hull-form structure exactly as on a plain structure, at the deck’s own size',()=>{
 for(const face of FACES)for(const kind of ['open','ray']){const a=made(false,face,{kind}),b=made(true,face,{kind}),name=face+' '+kind;
  assert.ok(a.h.hullOwner,name+': the hull owns the opening');assert.equal(b.h.hullOwner,undefined);assert.equal(local(a.s,a.h).k,kind);
  assert.deepEqual(size(a.s,a.h),face==='fore'||face==='aft'?[19,17]:[28.5,17],name);/* 85 % of the 20 m across, the rim off the length */
  assert.deepEqual(size(a.s,a.h),size(b.s,b.h),name);nearAll(plain(C.openingBounds(a.s,a.h)),plain(C.openingBounds(b.s,b.h)),name);
  near(a.h.w,17,name+' handle');near(local(a.s,a.h).w,17,name+' cut');near(local(a.s,a.h).openArea,b.h._surfaceArea,name+' area',.01);}
});

test('the opening follows the deck’s size, from a small craft to a cruiser',()=>{
 for(const [hull,room,want]of [[[24,10,8],[10,6,4],[9.5,3.4]],[[60,30,30],[12,8,3],[11.4,2.6]],[[600,200,100],[100,80,40],[96,34]]])
  for(const box of [false,true]){const {s,h}=made(box,'stbd',{hull,room});assert.deepEqual(size(s,h),want,JSON.stringify(room)+(box?' plain':' hull form'));}
 const {s,h}=made(false,'stbd');assert.equal(C.stowPasses([20,14,10],C.hatchOpening(s,h)),true,'a craft 10 m high leaves a deck 20 m high');
});

test('a mirrored pair of decks has the same opening on both sides',()=>{
 const room=[20,8,12],{s,d,h}=made(false,'stbd',{room,mirror:true}),twin=s.parts.find(p=>p.id===d.tw);assert.ok(twin);const g=C.setAviationSurfaceMode(s,twin,'port','open');C.syncCompartments(s);
 assert.deepEqual(size(s,h),[19,10.2]);assert.deepEqual(size(s,g),[19,10.2]);const a=C.openingBounds(s,h),b=C.openingBounds(s,g);nearAll([b[0],b[1],-b[5],b[3],b[4],-b[2]],plain(a),'mirrored cut');
});

test('the armoured doors are as high as the opening: a flap covers it whole, a split door its half',()=>{
 for(const [door,travel]of [['flap',17],['ud',8.5],['lr',14.25]]){const {s,h}=made(false,'stbd');h.motion='slide';h.door=door;h.open=0;C.syncCompartments(s);
  assert.equal(C.hatchDoorStyle(s,h),door);near(C.slidingHatchSpec(s,h).travel,travel,door);assert.equal(local(s,h).door,door);}
});

test('a tapered deck keeps its taper in the opening of its top on a hull-form structure too',()=>{
 const opt={aftWidth:1,foreWidth:.6},a=made(false,'top',{opt}),b=made(true,'top',{opt}),cut=C.openingBounds(a.s,a.h);
 nearAll(plain(cut),plain(C.openingBounds(b.s,b.h)),'tapered cut');assert.equal(cut.length,8);assert.ok(cut[7]<cut[6]*.7,'narrow at the bow');near(cut[7],20*.85/2*(.6+.4*.75/30),'bow half width',.02);
});

test('changing the kind, syncing again, taking away and making again, saving and loading keep the size',()=>{
 const {s,d,h}=made(false,'stbd'),want=[28.5,17];for(let i=0;i<4;i++)C.syncCompartments(s);assert.deepEqual(size(s,h),want,'synced again');
 assert.equal(C.setAviationSurfaceMode(s,d,'stbd','ray'),h);C.syncCompartments(s);assert.deepEqual(size(s,h),want,'as a shield');
 C.setAviationSurfaceMode(s,d,'stbd','none');C.syncCompartments(s);assert.equal(s.hatches.length,0);assert.equal(s.parts[0].hullData.hatches.length,0);
 const again=C.setAviationSurfaceMode(s,d,'stbd','open');C.syncCompartments(s);assert.deepEqual(size(s,again),want,'made again');
 const loaded=C.deserialize(plain(C.serialize(s)));C.syncCompartments(loaded);assert.deepEqual(size(loaded,loaded.hatches[0]),want,'loaded');nearAll(plain(local(loaded,loaded.hatches[0]).cut),plain(local(s,again).cut),'cut as saved');
});

test('an edit of the handle still reaches the cut: a wider aperture and a set width',()=>{
 const {s,h}=made(false,'stbd');h.aperture=.95;C.syncCompartments(s);assert.deepEqual(size(s,h),[28.5,19]);h.aperture=.85;C.syncCompartments(s);assert.deepEqual(size(s,h),[28.5,17]);
 h.w=8.5;C.syncCompartments(s);assert.deepEqual(size(s,h),[28.5,8.5]);near(local(s,h).openArea,484.5/2,'its area',.01);
});

test('a design saved with a 4 m opening keeps it',()=>{
 const {s,h}=made(false,'stbd');h.w=4;C.syncCompartments(s);assert.deepEqual(size(s,h),[28.5,4]);const saved=plain(C.serialize(s)),loaded=C.deserialize(plain(saved));C.syncCompartments(loaded);C.remount(loaded,{keepFitPose:true});C.syncCompartments(loaded);
 assert.deepEqual(size(loaded,loaded.hatches[0]),[28.5,4]);
 // The user's own U-wing was saved with one (a 1.51 m deck, a 4 m mouth). Its opening is read as it is in the file.
 const file=path.join(root,'data/examples/u_wing/design.json.gz'),raw=JSON.parse(zlib.gunzipSync(fs.readFileSync(file))),ship=C.deserialize(plain(raw));C.syncCompartments(ship);
 for(const q of raw.hatches){const now=ship.hatches.find(x=>x.id===q.id),own=raw.parts.find(p=>p.id===q.hullOwner)?.hullData.hatches.find(a=>a.id===q.hullHatch);assert.equal(now.w,q.w);if(own)assert.deepEqual(plain(local(ship,now).cut),own.cut);}
});
