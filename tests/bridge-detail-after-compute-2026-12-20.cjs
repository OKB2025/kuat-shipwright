// 2026-12-20 user「大型統合艦橋は配置した当初細かく出てくるけど計算が終わるとディティールが無くなる」
// (Imperial I R34, top-surface detail). The full model drew a plain-metal reference model through the
// opening-clipping path whenever the ship had any portal hatch, even one far away. That path splits every
// triangle apart, so the shared smooth normals of the placement preview were lost and engraved lines and
// soft relief vanished once the ship was computed. Only openings that reach the model may clip it.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(__dirname,'..');
function runtime(){const ctx=vm.createContext({console,performance});for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),ctx,{filename:file});return vm.runInContext('({C:Core,G:Gfx})',ctx);}
function ship(C,hatchBox){
 const s=C.newShip({L:1200,W:600,H:600});
 s.parts=[{id:1,k:'struct',form:'reference',skinAsset:'isd_bridge'/* 2026-12-24 #209 (user「統合艦橋も廃止。」): the bridge is an ordinary structure of this look now (was equipment isdBridge); nothing expected here changed */,c:[0,0,0],s:[146.9,268.4,81.05],skin:'plain',paint:'#9ba7af'}];
 s.fits=[];s.hatches=hatchBox?[{id:9,k:'ray',a:[hatchBox[0],hatchBox[1],0],b:[hatchBox[3],hatchBox[1],0],n:[0,1,0],w:10,portal:true,face:'top',open:1,aperture:.85,cut:hatchBox}]:[];
 // A bare opening box (a legacy cut) stays as given: skip the aviation-surface migration that would
 // re-home it onto a hangar face.
 s._aviationMigrated=true;s.nextId=10;
 return s;
}
const structOf=(G,s)=>G.meshParts(s,{coded:false}).g.struct;
const bounds=(C,s)=>s.hatches.map(h=>C.openingBounds(s,h));

test('a portal hatch far from a plain-metal reference model leaves the model indexed as at placement',()=>{
 const {C,G}=runtime(),farShip=ship(C,[400,-20,-20,440,20,20]),n=C.REFERENCE_ASSETS?.isd_bridge?.n??4897;
 const alone=structOf(G,ship(C,null));
 const far=structOf(G,farShip);
 assert.equal(alone.n,n,'the bridge alone keeps its shared vertices');
 assert.deepEqual(bounds(C,farShip),[[400,-20,-20,440,20,20]],'the fixture opening is live');
 assert.equal(far.n,alone.n,'an opening 400 m away does not split the bridge into separate triangles');
 assert.deepEqual(Array.from(far.nor.subarray(0,alone.n*3)),Array.from(alone.nor.subarray(0,alone.n*3)),'the smooth normals match the placement view');
});

test('an opening that reaches the model still clips it',()=>{
 const {C,G}=runtime(),alone=structOf(G,ship(C,null)),cut=structOf(G,ship(C,[-20,-200,-20,20,200,20]));
 assert.notEqual(cut.n,alone.n,'the overlapping opening goes through the clipping path');
});

test('a solid cut elsewhere on the ship leaves the plain-metal model as modelled; one that reaches it uses the cut solid',()=>{
 const {C,G}=runtime(),alone=structOf(G,ship(C,null));
 const far=ship(C,null);far.solidCuts=[{id:50,shape:'box',c:[450,0,0],s:[40,40,40],structures:true}];
 assert.equal(structOf(G,far).n,alone.n,'a cut 450 m away does not swap the bridge for its coarse solid');
 const near=ship(C,null);near.solidCuts=[{id:50,shape:'box',c:[0,0,0],s:[20,400,20],structures:true}];
 assert.notEqual(structOf(G,near).n,alone.n,'a cut through the bridge still draws the cut solid');
});
