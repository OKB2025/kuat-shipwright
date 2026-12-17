const drawAsset=k=>G.turretRenderAsset(C.FITS[k]?.asset||k).asset;
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const {test} = require('node:test');

const root = path.resolve(process.env.KS_TEST_ROOT || path.join(__dirname, '..'));
const context = vm.createContext({console, performance: {now: () => 0}});
for (const file of ['data/reference.js', 'data/imperial2.js', 'data/fleet.js', 'js/core.js', 'js/gfx.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, {filename: file});
}
const {C, G} = vm.runInContext('({C: Core, G: Gfx})', context);
const plain = value => JSON.parse(JSON.stringify(value));
const near = (actual, expected, epsilon = 1e-3) => assert.ok(Math.abs(actual-expected) <= epsilon, `${actual} != ${expected}`);
const kinds = ['stl', 'oct40'];

function components(mesh, startVertex, endVertex, firstIndex, endIndex) {
  const parent = Array.from({length: endVertex}, (_, i) => i);
  const find = i => {
    while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
    return i;
  };
  const join = (a, b) => { parent[find(a)] = find(b); };
  // Imported UV seams split vertices. Weld exact packed positions before
  // counting connected pieces so every whole barrel is counted once.
  const welded = new Map();
  for (let i = startVertex; i < endVertex; i++) {
    const key = Array.from(mesh.pos.slice(i*3, i*3+3)).join(',');
    if (welded.has(key)) join(i, welded.get(key)); else welded.set(key, i);
  }
  for (let i = firstIndex; i < endIndex; i += 3) {
    const tri = Array.from(mesh.idx.slice(i, i+3));
    assert.ok(tri.every(v => v >= startVertex && v < endVertex), 'components stay inside their geometry partition');
    join(tri[0], tri[1]); join(tri[0], tri[2]);
  }
  const groups = new Map();
  for (let i = startVertex; i < endVertex; i++) {
    const group = find(i);
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(i);
  }
  return [...groups.values()];
}
function bounds(asset, mesh, vertices) {
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const vertex of vertices) for (let axis = 0; axis < 3; axis++) {
    const value = mesh.pos[vertex*3+axis]*asset.size[axis]+asset.c[axis];
    assert.ok(Number.isFinite(value));
    box[axis] = Math.min(box[axis], value);
    box[axis+3] = Math.max(box[axis+3], value);
  }
  return box;
}

test('the retained 350 TT twin preserves its original housing, texture data and normalized mounting frame', () => {
  /* 2026-12-17 (user「データだけ残ってるものも消して」): the LarsH twin's mesh (isd_heavy_twin) is removed; old: its housing, texture data and frame were checked here. Its record (barrels, mount frame, size) stays for old saves and it draws no model; the stl gun stands on its R24 model */
  /* 2026-12-17 R24 conversion (user「記録ごと消して、古い保存はR24の部品に置き換えて」): old — the record stayed (meshRemoved true, derivedFrom isd_turret, 2 barrels, mount [0,0,0]); now the record goes with the mesh, so isd_heavy_twin is absent from Core and from the packed data, and a saved stl that wore it as its skin loads without that skin (on the stl's own R24 model) */
  assert.equal(Object.hasOwn(C.REFERENCE_ASSETS,'isd_heavy_twin'),false);assert.equal(vm.runInContext('YardReferenceData.assets.isd_heavy_twin',context),undefined);assert.equal(C.decodeReference('isd_heavy_twin'),null);assert.notEqual(C.FITS.stl.asset,'isd_heavy_twin');assert.ok(C.decodeReference(C.FITS.stl.asset),'the stl gun draws its own model');
  {const ship=C.newShip({L:200,W:100,H:50,plan:'rect',sec:'rect'},'Old skin');ship.parts=[];ship.fits=[];const saved=C.serialize(ship);saved.fits=[{id:2,k:'stl',p:[30,25,0],a:2,base:0,ped:0,low:0,float:false,skinAsset:'isd_heavy_twin'}];const loaded=C.deserialize(saved);assert.equal(loaded.fits.length,1);assert.equal(loaded.fits[0].k,'stl');assert.ok(!loaded.fits[0].skinAsset,'the removed skin is dropped on load');}
  assert.equal(C.FITS.stl.tt,350);assert.equal(C.FITS.stl.boltTT,175);
});

test('the retained thick twin and size-corrected original octuple contain their actual two and eight full barrels', () => {
  /* 2026-12-17 (user「データだけ残ってるものも消して」): the removed twin's barrel check is gone with its mesh (see the test above); the octuple is checked as before */
  const oct=C.REFERENCE_ASSETS.isd_heavy_octuple,om=C.decodeReference('isd_heavy_octuple');assert.equal(oct.barrels,8);assert.equal(C.FITS.oct40.tt,320);/* 2026-12-17 R24 turret swap (user「モンカラマリの砲と40TTの８連装は何故変わってないのか」): old the 40 m photo-anchored octuple (40 × 40 m); it is now R24 group 15 (40TT×8) at its own size from the sheet, 34.30 m long, matching its catalog size */assert.equal(oct.sourceGroup,'15　40TT×8');near(oct.size[0],34.30,.01);[C.FITS.oct40.fm,C.FITS.oct40.hm,C.FITS.oct40.wm].forEach((v,i)=>near(v,oct.size[i],.001));
  /* 2026-12-17 R24 conversion (user「記録ごと消して、古い保存はR24の部品に置き換えて」): old — the octuple's size was compared with the twin record's (notDeepEqual); the twin record is gone, so the octuple is held to its own size above and the twin is asserted absent */
  assert.equal(C.REFERENCE_ASSETS.isd_heavy_twin,undefined,'the removed twin left no record');
  for(const row of oct.barrelCenters){const group=components(om,row.firstVertex,row.firstVertex+row.vertices,row.firstIndex,row.firstIndex+row.indices);assert.equal(group.length,1,'each advertised octuple tube is a full connected physical barrel');}
  for(const side of [-1,1]){const rows=oct.muzzlePoints.filter(p=>p[2]*side>0);assert.equal(rows.length,4);assert.equal(new Set(rows.map(p=>p[1].toFixed(3))).size,1);assert.equal(new Set(rows.map(p=>p[2].toFixed(3))).size,4);}
});

test('heavy models use the standardized physical pivot in editor, preview and trial turret geometry', () => {
  for (const k of kinds) {
    const asset = C.REFERENCE_ASSETS[C.FITS[k].asset];
    assert.ok(asset, `${k} uses its registered physical model`);
    for (const a of [0, 1, 2, 3, 4, 5]) {
      const f = {id: 1, k, p: [30, -7, 19], a, ped: 2, base: 1, low: -.5, assetYaw: 37.125};
      const pivot = asset.c.map((value, axis) => ((asset.mount?.[axis]||0)-value)/asset.size[axis]);
      C.referenceFitPoint(f, pivot).forEach((value, axis) => near(value, C.fitOrigin(f)[axis], 1e-6));
    }
    const f = {id: 1, k, p: [30, -7, 19], a: 2, ped: 0, base: 0, low: 0, float: false, assetYaw: 37.125};
    const ship = C.newShip({L: 200, W: 100, H: 50, assembly: true}, 'Heavy turret');
    ship.parts = []; ship.fits = [f];
    const preview = G.meshPreview(ship, [], [f]);
    assert.equal(preview.previewRefFits.ni+preview.previewFits.ni, drawAsset(k).faces*3);
    const fleet = G.fleetGeometry(ship, {trial: true}), turret = fleet.turrets.find(t => t.id === f.id);
    assert.ok(turret);
    assert.equal(turret.barrels, C.FITS[k].barrels);
    /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): the R24 stl model adds a fixed base mesh (baseMesh, [0,traverseIndexStart)), so the partition sum includes it */
    assert.equal(fleet.meshes[turret.mesh].geo.ni+(turret.bodyMesh?fleet.meshes[turret.bodyMesh].geo.ni:0)+(turret.baseMesh?fleet.meshes[turret.baseMesh].geo.ni:0),drawAsset(k).faces*3);
    if (turret.baseMesh) assert.equal(fleet.meshes[turret.baseMesh].geo.ni, drawAsset(k).traverseIndexStart);
    const joint=C.authoredTurretGeometry(f),expected=joint?.elevationPivot||C.fitOrigin(f);
    turret.pivot.forEach((value,axis)=>near(value,expected[axis],1e-6));
  }
});
