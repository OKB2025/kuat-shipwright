'use strict';
/* 2026-12-24 #209 (user「作例はこれを使って、統合艦橋も廃止。」): the 大型統合艦橋 (the Imperial-class bridge body, equipment isdBridge) is retired. A bridge is
   built of structures and commands by the 指揮区画 inside. How a saved one loads follows the user's answer for the other three bridges (2026-12-07
   「構造物＋指揮所に置換」): it becomes an ordinary structure where it stands, of the same size, name and look, filled with command zone. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),plain=x=>JSON.parse(JSON.stringify(x));
const A=C.REFERENCE_ASSETS.isd_bridge.size,SIZE=[A[0],A[2],A[1]];
const body=x=>({id:5,k:'struct',form:'reference',skinAsset:'isd_bridge',equipmentId:'isdBridge',label:'大型統合艦橋',c:[500,280,0],s:SIZE.slice(),taper:0,...x});
const saved=(parts,x={})=>({format:'starship-yard',v:3,name:'saved',hull:{plan:'rect',sec:'rect',L:1600,W:400,H:200},cuts:[],trenches:[],solidCuts:[],subs:[],hatches:[],armor:{hull:.5,cit:0},parts:[{id:3,k:'gen',c:[600,100,0],d:60},{id:4,k:'fuel',c:[800,100,0],d:40},...parts],fits:[],groups:[],nextId:20,...x});
const load=(parts,x)=>C.deserialize(plain(saved(parts,x))),again=s=>C.deserialize(plain(C.serialize(s)));
const bridge=s=>s.parts.find(p=>p.id===5);

test('the integrated bridge is in no list and commands nothing by its shape',()=>{
 assert.equal(Object.hasOwn(C.EQUIPMENT,'isdBridge'),false);assert.equal(Object.values(C.EQUIPMENT).some(d=>d.group==='bridge'),false,'no equipment of the bridge group is left');
 for(const name of ['intrinsicCommandFits','bridgeBodyRole','BRIDGE_BODY_COMMAND'])assert.equal(C[name],undefined,name);
 assert.throws(()=>C.equipmentOptions('isdBridge'));
 assert.equal(C.structureZoneFill({id:5,k:'struct',form:'reference',skinAsset:'isd_bridge'}),null,'its look alone gives no command zone');
 for(const text of ['bridgePanel','data-cmdsub','data-bridgetool','data-bodyrole','data-bodycommand'])assert.equal(app.includes(text),false,'the editor has no '+text);
});

test('a saved one loads as a structure in its place, of its size, name and look, filled with command zone; once',()=>{
 const s=load([body()]),p=bridge(s);
 assert.equal(p.k,'struct');assert.equal(p.form,'reference');assert.equal(p.skinAsset,'isd_bridge');assert.equal(p.label,'大型統合艦橋');assert.equal(p.zoneFill,'command');
 assert.deepEqual(plain(p.c),[500,280,0]);assert.deepEqual(plain(p.s).map(v=>+v.toFixed(4)),SIZE.map(v=>+v.toFixed(4)));
 for(const key of ['equipmentId','customEquipment','commandRole','commandEnabled','placement'])assert.equal(p[key],undefined,key);
 assert.equal(s.consolidatedParts.integratedBridge,1,'the load note counts it');
 const t=again(s),q=bridge(t);assert.equal(t.consolidatedParts?.integratedBridge,undefined,'saved and loaded again it is an ordinary structure');
 assert.deepEqual([q.zoneFill,plain(q.c),plain(q.s),q.label],[p.zoneFill,plain(p.c),plain(p.s),p.label]);
});

test('its own settings stay: a zone chosen for it, no command, a name; the older Imperial-class bodies go the same way',()=>{
 assert.equal(bridge(load([body({zoneFill:'storage'})])).zoneFill,'storage');assert.equal(bridge(load([body({zoneFill:'none'})])).zoneFill,'none');
 const off=load([body({commandEnabled:false})]);assert.equal(bridge(off).zoneFill,'none','set not to command: it follows the partition');assert.equal(bridge(again(off)).zoneFill,'none');
 assert.equal(bridge(load([body({commandRole:'air'})])).zoneFill,'command');assert.equal(bridge(load([body({label:'私の艦橋'})])).label,'私の艦橋');
 const custom=bridge(load([body({equipmentId:undefined,customEquipment:true})]));assert.equal(custom.zoneFill,'command','one made ordinary by the player');assert.equal(custom.customEquipment,undefined);
 for(const [asset,id]of [['exe_bridge','exeBridge'],['isdh_bridge','isdhBridge']]){const p=bridge(load([body({skinAsset:asset,equipmentId:id,s:[200,300,100],label:'旧部品'})]));
  assert.equal(p.skinAsset,'isd_bridge',asset);assert.equal(p.zoneFill,'command');assert.deepEqual(plain(p.s),SIZE);assert.equal(p.label,'大型統合艦橋');}
});

test('the structure it became keeps the size and zone it is given afterwards',()=>{
 const s=load([body()]),p=bridge(s);p.s=[200,300,90];p.zoneFill='empty';const t=again(s),q=bridge(t);
 assert.deepEqual(plain(q.s),[200,300,90],'not set back to the size of the model');assert.equal(q.zoneFill,'empty');assert.equal(t.consolidatedParts?.integratedBridge,undefined);
});

test('one mounted by the design window opens too: the fixed mounting of an equipment is no way to place a structure',()=>{
 const requested={...body({c:[500,280,0]})};
 const s=load([{id:2,k:'struct',form:'box',c:[800,100,0],s:[1600,400,200]},body({placement:{modelVersion:C.PLACEMENT_MODEL_VERSION,mode:'direct',geometryRevision:1,parentStructureId:2,parentGeometryRevision:0,parentLocalAnchor:[-300,180,0],rigidPose:{offset:[0,40,0],forward:[1,0,0],up:[0,1,0]},requestedGeometry:requested}})]);
 const p=bridge(s);assert.equal(p.placement,undefined);assert.deepEqual(plain(p.c),[500,280,0]);assert.equal(p.zoneFill,'command');assert.doesNotThrow(()=>again(s));
});

// The record named the structure it was mounted on. Nothing followed from it before either (user 2026-11-20「今でも配置規則に親子が存在する？完全に無くすように」): the published code
// left such a bridge where it stood when that structure was moved, turned or deleted, and so does the structure it becomes.
test('the structure it was mounted on neither carries nor takes it: moved, turned or deleted, the bridge stays where it stands',()=>{
 const c=[500,220,0],open=()=>load([{id:2,k:'struct',form:'box',c:[800,100,0],s:[1600,400,200]},body({c,placement:{modelVersion:C.PLACEMENT_MODEL_VERSION,mode:'direct',geometryRevision:1,parentStructureId:2,parentGeometryRevision:0,parentLocalAnchor:[-300,100,0],rigidPose:{offset:[0,20,0],forward:[1,0,0],up:[0,1,0]},requestedGeometry:body({c})}})]);
 for(const change of [p=>{p.c=[800,140,0];},p=>{p.c=[800,100,90];},p=>{p.yaw=15;}]){const s=open();change(s.parts.find(p=>p.id===2));C.updatePlacementChildren(s,2);assert.deepEqual(plain(bridge(s).c),c);assert.ok(!bridge(s).yaw);}
 const s=open();s.parts.push({id:9,k:'struct',form:'box',c:[800,-60,0],s:[1600,400,100]});C.removeParts(s,[2]);assert.equal(s.parts.some(p=>p.id===2),false);assert.deepEqual(plain(bridge(s).c),c,'it neither goes with it nor drops on the body below');
});

test('it commands as a structure of command zone does: one bridge, its room, no post of its own beside it',()=>{
 const S=C.computeStats(load([body()])),box=C.computeStats(load([{id:5,k:'struct',form:'reference',skinAsset:'isd_bridge',c:[500,280,0],s:SIZE.slice(),zoneFill:'command'}]));
 assert.equal(S.bridges,1);assert.ok(S.commandVolume>1e6);assert.deepEqual(plain([S.bridges,S.commandVolume,S.bridgeVolume,S.sensor,S.mass]),plain([box.bridges,box.commandVolume,box.bridgeVolume,box.sensor,box.mass]));
 assert.equal(Object.keys(S.commandInfo).length,0,'no window post');
 const none=C.computeStats(load([body({commandEnabled:false})]));assert.equal(none.bridges,0);
});

test('a user part and a pasted group that hold one are read the same way',()=>{
 const t=C.normalizeAssemblyTemplate({format:'starship-yard-part',v:1,name:'艦橋',size:[150,270,90],parts:[body({id:1,c:[0,0,0]})],fits:[],groups:[]}),p=t.parts[0];
 assert.equal(p.equipmentId,undefined);assert.equal(p.zoneFill,'command');assert.equal(p.skinAsset,'isd_bridge');
});

test('the load note names it, in both languages',()=>{
 const a=app.indexOf('function consolidationNotice('),b=app.indexOf('\n',a),shown=vm.runInNewContext('('+app.slice(a,b).replace('function consolidationNotice','function')+')',{T:x=>x,Object});assert.ok(a>0);
 assert.match(String(shown({integratedBridge:2})),/大型統合艦橋→同じ形の構造物（中は指揮区画）/);
 const g={};vm.runInNewContext(fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8'),{window:g,globalThis:g});const E=g.KS_EN,has=k=>Object.hasOwn(E.messages,k)||Object.hasOwn(E.terms,k);
 for(const k of ['大型統合艦橋→同じ形の構造物（中は指揮区画）','艦橋を置く','中を指揮区画にする'])assert.ok(has(k),k);
});

test('the bridge view stands just ahead of the highest structure filled with command zone, and elsewhere as before without one',()=>{
 const cx=vm.createContext({console,performance,navigator:{},window:{}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
 const {C:D,G}=vm.runInContext('({C:Core,G:Gfx})',cx);
 const eye=(...towers)=>{const s=D.newShip({L:400,W:200,H:200,assembly:true},'View');s.parts=[{id:1,k:'struct',form:'box',c:[200,50,0],s:[400,100,100]},...towers];s.fits=[];s.hatches=[];s.nextId=20;s._building=false;return G.fleetGeometry(s,{trial:true}).eyes;};
 const tower=(id,x,h,fill,z=0)=>({id,k:'struct',form:'box',c:[x,100+h/2,z],s:[40,30,h],...(fill?{zoneFill:fill}:{})});
 const one=eye(tower(2,80,60,'command'),tower(3,300,20));assert.equal(one.bridge.kind,'bridge');assert.ok(one.bridge.pos[0]>100&&one.bridge.pos[0]<105,'just ahead of its front: '+one.bridge.pos[0]);assert.ok(one.bridge.pos[1]>100&&one.bridge.pos[1]<160);assert.equal(one.bridge.pos[2],0);
 const two=eye(tower(2,80,60,'command'),tower(3,200,90,'command',30));assert.equal(two.bridge.kind,'bridge');assert.ok(two.bridge.pos[0]>220&&two.bridge.pos[2]===30,'the higher one');
 const clad=eye(tower(2,80,60,'command'),{id:4,k:'struct',form:'box',c:[105,130,0],s:[10,30,60]});assert.ok(clad.bridge.pos[0]>110&&clad.bridge.pos[0]<115,'ahead of the plating on its face: '+clad.bridge.pos[0]);
 const masked=eye(tower(2,80,20,'command'),tower(3,300,90));assert.equal(masked.bridge.kind,'top','a room that sees only another tower is not used');
 assert.equal(eye(tower(2,80,60)).bridge.kind,'top','no command zone: the highest place of the fore half, as before');
});

test('the design lesson puts a structure up and fills it with command zone',()=>{
 const a=app.indexOf("{title:'艦橋を置く'"),b=app.indexOf('\n tutPartStep(',a),step=app.slice(a,b);assert.ok(a>0&&b>a);
 assert.match(step,/st\.group='shape';st\.part='struct'/);assert.match(step,/tutCommand\(\)/);assert.doesNotMatch(step,/isdBridge|isd_bridge/);
 assert.match(app,/function tutCommand\(\)\{[^\n]*p\.zoneFill='command'/);
});
