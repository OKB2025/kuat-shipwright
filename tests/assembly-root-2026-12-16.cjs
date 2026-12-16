// 2026-12-16 (user「接地バグがまだ続く」with the ターパン級陸上戦艦 design): an assembled ship whose hull structure is small (46 m at the bow
// of a 400 m ship) lost its root to a larger reactor sphere. groundingStats rooted an assembled ship at its largest unplaced part, no
// structure can stand on a reactor, so every part read as ungrounded and the placement refresh marked the structures contact-zero
// (thrust 0). The root is now the one the contact graph uses (structuralConnectivity): the hull structures and explicit root structures.
// The test rebuilds the shape from scratch (no user file).
const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
const {C}=require('../scripts/update-ship-examples.cjs').loadRuntime(process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'));
const reload=s=>C.deserialize(JSON.parse(C.publicJSON(C.serialize(s))));
const grounding=s=>{const S={warnings:[]};C.groundingStats(s,S);return S;};
function build(){
 const ship=C.newShip({L:46,W:20,H:10,plan:'wedge',sec:'warship'},'small hull, big reactor');ship.fits=[];C.ensurePrimaryHull(ship);const hull=ship.parts[0];
 const ray=C.rayPart([hull.c[0],500,0],[0,-1,0],hull),hit={p:ray.p,n:C.norm(ray.n)},deck=hit.p[1];
 // A long structure seated on the small hull structure and running far aft of it.
 const d=C.preparePlacementDraft(ship,{id:ship.nextId,k:'struct',form:'box',c:[hull.c[0]-60,deck+10,0],s:[160,20,24],yaw:0,pitch:0,roll:0,offsetX:0,offsetZ:0},{mode:'horizontal',parentStructureId:hull.id,hostId:hull.id,hit,contactFit:'cut',position:[hull.c[0]-60,deck+10,0],placementModelVersion:C.PLACEMENT_MODEL_VERSION,geometryRevision:1});
 assert.equal(d.ok,true,d.error);ship.parts.push(d.part);const A=ship.nextId++;
 // A reactor inside that structure, far aft of the hull, larger than the whole hull structure.
 const gen={id:ship.nextId++,k:'gen',c:[hull.c[0]-110,deck+10,0],d:17};ship.parts.push(gen);
 ship._cache=null;C.refreshPlacementGeometry(ship);return {ship,hull:hull.id,A,gen:gen.id};
}
test('an assembled ship is rooted at its hull structure, not at a reactor larger than it',()=>{
 const {ship,hull,A,gen}=build();
 assert.equal(ship.hull.assembly,true,'an assembled ship');
 assert.ok(C.partVolume(ship.parts.find(p=>p.id===gen))>C.partVolume(ship.parts.find(p=>p.id===hull)),'the reactor is the larger part');
 for(const s of [ship,reload(ship)]){
  if(s!==ship)C.refreshPlacementGeometry(s);
  assert.equal(s.parts.find(p=>p.id===A)._placementError,undefined,'the structure keeps no contact-zero');
  assert.deepEqual([...grounding(s).ungrounded.parts],[],'nothing ungrounded');
 }
});
