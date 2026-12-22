// 2026-12-11 user「シールドハッチのシールドが無いのと運用甲板内に外壁が入り込んで甲板が見えない」 (the Dreadnought example).
// The operations deck (part 601) lies inside the mesh structure 111. Its aft ray hatch opens on a step in the belly, with
// 160 m of hull and structures standing aft of the mouth.
// 1. The ray field was never drawn: the mouth was looked for from outside the whole ship, the first skin met was aft of
//    the mouth, and no point of it was found. For drawing (openingFieldPoint) the mouth is now also looked for from just
//    in front of the opening; the launch mouths and the hull's inside test keep openingSurfacePoint.
// 2. Core pierces the structure only by the opening box (mouth to sill) and closes the cut with walls on that box's faces.
//    Drawn, those walls stood inside the deck and hid it. They are no longer drawn where the deck is on both sides of them;
//    the structure's material and the opening are unchanged.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),box=vm.createContext({console,performance});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),box,{filename:file});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',box);
const load=()=>{const raw=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'fixtures/dreadnought-2026-12-10.json.gz')/* 2026-12-21 #168 (fixture changed): the bundled Dreadnaught is the user's R37 design now, whose deck mouth does not cut structure 111; the user's 12-10 file has the deck and the structure of the report */)).toString('utf8'));const s=C.deserialize(raw.design||raw);s._client=true;C.computeStats(s);return s;};
const ship=load(),hatch=ship.hatches.find(h=>h.k==='ray'&&h.bay===601),deck=ship.parts.find(p=>p.id===601),wall=ship.parts.find(p=>p.id===111);

test('the fixture is the deck mouth of the report',()=>{
 assert.ok(hatch&&deck&&wall,'ray hatch on deck 601 and structure 111');assert.equal(deck.k,'hangar');assert.equal(hatch.face,'aft');assert.ok(hatch.surface&&hatch.portal);
 const b=C.openingBounds(ship,hatch);assert.ok(b,'the hatch has an opening');assert.ok(wall._apertures?.length,'structure 111 is pierced by the mouth');
});

test('the ray field has points across the whole mouth, on its face (drawing only)',()=>{
 const b=C.openingBounds(ship,hatch),{axis,longAxis:l,widthAxis:u}=C.hatchAxes(hatch);
 for(let i=0;i<=4;i++)for(let j=0;j<=4;j++){const x=b[l]+(b[l+3]-b[l])*(.02+.96*i/4),v=b[u]+(b[u+3]-b[u])*(.02+.96*j/4),p=C.openingFieldPoint(ship,hatch,x,v);
  assert.ok(p,`field point at ${x.toFixed(1)}, ${v.toFixed(1)}`);assert.ok(Math.abs(p[axis]-(b[axis]-.9))<.2,`on the mouth's face (x ${p[axis]}), not aft of it`);assert.equal(p[l],x);assert.equal(p[u],v);}
 const mid=[(b[0]+b[3])/2,(b[1]+b[4])/2,(b[2]+b[5])/2];assert.equal(C.openingSurfacePoint(ship,hatch,mid[l],mid[u]),null,'the launch mouths and the hull inside test keep openingSurfacePoint as before');
 const open={...hatch,open:1},mesh=G.meshHatches({...ship,hatches:[open]});assert.ok(mesh.ray.ni>0,'the opened ray hatch draws its field');
});

function triangles(g){const out=[];for(let i=0;i<g.ni;i+=3){const t=[];for(let k=0;k<3;k++)t.push(...g.pos.subarray(g.idx[i+k]*3,g.idx[i+k]*3+3));out.push(t);}return out;}
const inRoom=q=>C.inPart(deck,q);
test('no wall of the pierced structure is drawn inside the deck; its walls outside the deck stay',()=>{
 const b=C.openingBounds(ship,hatch),parts=G.meshParts(ship,{coded:false}),drawn=triangles(parts.g.struct),material=C.structTriangles(wall);
 const onBoxFaceInDeck=t=>{const c=[0,1,2].map(a=>(t[a]+t[a+3]+t[a+6])/3);if(!c.every((v,a)=>v>=b[a]-.001&&v<=b[a+3]+.001))return false;
  return [0,1,2].some(a=>[b[a],b[a+3]].some(plane=>[0,1,2].every(k=>Math.abs(t[k*3+a]-plane)<.001)&&inRoom(c.map((v,k)=>k===a?v+.05:v))&&inRoom(c.map((v,k)=>k===a?v-.05:v))));};
 let cut=0;for(let i=0;i<material.length;i+=9)if(onBoxFaceInDeck(Array.from(material.subarray(i,i+9))))cut++;
 assert.ok(cut>0,'Core still closes the pierced structure on the opening box (its material is unchanged)');
 assert.equal(drawn.filter(onBoxFaceInDeck).length,0,'none of those walls is drawn');
 /* the walls not drawn are all Core's: the user's own mesh, unpierced, has none of them (fidelity review 2026-12-11) */
 const own=C.structTriangles({...wall,_apertures:null,_pierced:null});let ownOn=0;for(let i=0;i<own.length;i+=9)if(onBoxFaceInDeck(Array.from(own.subarray(i,i+9))))ownOn++;
 assert.ok(own.length>0);assert.equal(ownOn,0,"no face of the user's mesh 111 lies where walls are left out");
 const deckSeen=triangles(parts.g.hangar).filter(t=>[0,1,2].every(k=>Math.abs(t[k*3+1]-19.5)<.2)).length;assert.ok(deckSeen>0,'the deck floor is drawn');
 const far=drawn.filter(t=>[0,1,2].every(k=>t[k*3]>345)).length;assert.ok(far>0,'the structure is still drawn beyond the deck');
});
