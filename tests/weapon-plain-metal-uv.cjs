const drawAsset=k=>G.turretRenderAsset(C.FITS[k]?.asset||k).asset;
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx),fit=k=>({id:1,k,p:[60,50,0],a:k==='quad70Side'?4:2,ped:0,base:0,low:0,float:false}),familyKeys=[...C.TURRET_FAMILY_KEYS,...C.LIGHT_TURRET_KEYS,...(C.CAPITAL_TURRET_KEYS||[])].filter(k=>C.REFERENCE_ASSETS[C.FITS[k].asset]?.plainMetal);
const paintUV=[.046142578125,.153564453125],paintColor=[143,150,155];
function r24Skin(g,label){assert.ok(g.n>0,label);for(let i=0;i<g.n;i++)assert.ok([247,249].includes(g.col[i*4+3]),label+' structure skin (247) or its own fixed colour (249)');}/* 2026-12-17 R24 (user「白いところは構造物と同じスキンでそのまま色も変えられるように。黒いところや色がついてるとこは実際にその色で実装して」): the R24 models no longer take the ISD roof paint (sharedPaint below stays for the procedural craft turret) */
function sharedPaint(g,label){for(let i=0;i<g.n;i++){assert.deepEqual(Array.from(g.uv.slice(i*2,i*2+2)),paintUV,label+' uses the ISD roof paint');assert.deepEqual(Array.from(g.col.slice(i*4,i*4+4)),[...paintColor,255],label+' uses ISD reference color scaling');}}

test('the procedural craft turret shares the reference paint without adding a second body',()=>{
 assert.equal(C.FITS.cturret.asset,undefined,'this fixture uses the current procedural craft turret');const f=fit('cturret'),mesh=G.meshReferenceFits({fits:[f]});assert.equal(G.meshFits({fits:[f]}).ni,0);assert.ok(mesh.ni>0&&mesh.ni<3000);sharedPaint(mesh,'procedural craft turret');const cached=G.meshReferenceFits({fits:[f]});sharedPaint(cached,'cached procedural craft turret');assert.deepEqual(Array.from(cached.uv.slice(0,cached.n*2)),Array.from(mesh.uv.slice(0,mesh.n*2)));
});

test('original ISD UVs stay unchanged while the DBY draw copy receives ISD paint',()=>{
 for(const k of ['refVen','oct40']){const a=C.REFERENCE_ASSETS[C.FITS[k].asset],decoded=C.decodeReference(C.FITS[k].asset),raw=Array.from(decoded.uv),mesh=G.meshFits({fits:[fit(k)]})/* 2026-12-17 R24 turret swap (user「白いところは構造物と同じスキンでそのまま色も変えられるように。黒いところや色がついてるとこは実際にその色で実装して」, regression review): an R24 model keeps its own skin and colours, so it is drawn once in the fittings mesh (G.meshFits) and not in the shared reference paint (G.meshReferenceFits, now 0); was the reverse */;assert.equal(a.plainMetal,true)/* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」「モンカラマリの砲と40TTの８連装は何故変わってないのか」): refVen and now also oct40 (R24 group 15) are the user's plain-metal R24 meshes with no source atlas (UVs all 0); was plainMetal false and oct40 kept the original ISD atlas, so oct40 now takes the shared ISD paint like every other R24 model */;assert.equal(mesh.ni,drawAsset(k).faces*3,k+' draws every triangle once');r24Skin(mesh,k)/* was sharedPaint (ISD roof texel and colour) */;assert.deepEqual(Array.from(decoded.uv),raw,k+' keeps immutable decoded source UVs');}
});

test('textured static gunhouses and moving barrels receive the same reference material shading',()=>{
 for(const k of ['refVen','oct40',...familyKeys]){const s=C.newShip({assembly:true,L:200,W:160,H:50},'Reference material groups');s.parts=[];s.fits=[fit(k)];s.detail=0;const data=G.fleetGeometry(s,{trial:true}),t=data.turrets[0],values=[],r=Object.create(G.Renderer.prototype);
  Object.assign(r,{gl:new Proxy({},{get:(_t,key)=>key==='uniform1f'?(name,value)=>{if(name==='uReference')values.push(value);}:()=>{}}),meshes:{},pm:{p:{},u:new Proxy({},{get:(_t,key)=>key}),a:{aPos:0,aNor:1,aUv:2,aCol:3}},tex:new Proxy({},{get:()=>({a:{},e:{}})}),canvas:{width:100,height:100},cam:{fov:.72,r:100},off:[0,0,0],upload(name,geo){this.meshes[name]={count:geo.ni};}});
  r.meshes=r.loadFleet(k,data).meshes;/* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): an R24 model draws up to three groups, its fixed base (refTurBase_, [0, traverseIndexStart)), its traversing body ([traverseIndexStart, elevationIndexStart), absent when empty, e.g. the balls) and its elevating group; every one drawn must use the reference color scale. Was: body [0, elevationIndexStart) and moving only */const A=C.REFERENCE_ASSETS[C.FITS[k].asset],T=A.traverseIndexStart||0,groups=[[t.baseMesh,T],[t.bodyMesh,A.elevationIndexStart-T],[t.mesh,A.faces*3-A.elevationIndexStart]];for(const [name,count]of groups){if(count>0){assert.ok(name&&r.meshes[name]?.count===count,k+' draws its group '+name);r.drawMesh(name,{VP:[],eye:[0,0,100]},1);}else assert.ok(!name||!r.meshes[name]?.count);}assert.deepEqual(values,groups.filter(([,count])=>count>0).map(()=>0),k+' every visible mechanical group is drawn in the fittings material')/* 2026-12-17 R24 (user「白いところは構造物と同じスキンでそのまま色も変えられるように。黒いところや色がついてるとこは実際にその色で実装して」): the R24 groups draw in the fittings material with uReference 0; was 1 (the reference atlas colour scale) */;
 }
});

// Paint is chosen by the renderer, including source machinery and generated
// armor. Archive UVs remain available for geometry edits and future materials.
test('every derived family draw copy uses the same ISD paint and preserves archived UVs',()=>{
 for(const k of familyKeys){const f=fit(k),a=C.REFERENCE_ASSETS[C.FITS[k].asset],d=C.decodeReference(C.FITS[k].asset),raw=Array.from(d.uv),g=G.meshFits({fits:[f]})/* 2026-12-17 R24 turret swap (user「白いところは構造物と同じスキンでそのまま色も変えられるように。黒いところや色がついてるとこは実際にその色で実装して」, regression review): an R24 model keeps its own skin and colours, so it is drawn once in the fittings mesh (G.meshFits) and not in the shared reference paint (G.meshReferenceFits, now 0); was the reverse */;
  assert.equal(G.meshReferenceFits({fits:[f]}).ni,0,k+' has no duplicate copy');assert.equal(g.ni,drawAsset(k).faces*3);r24Skin(g,k);assert.deepEqual(Array.from(d.uv),raw,k+' decoded source stays immutable');
 }
});

test('derived family bodies and moving assemblies use one reference draw material without extra static copies',()=>{
 for(const k of familyKeys){const s=C.newShip({assembly:true,L:200,W:160,H:50},'Matched reference paint');s.parts=[];s.fits=[fit(k)];s.detail=0;const geometry=G.fleetGeometry(s,{trial:true}),t=geometry.turrets[0],body=t.bodyMesh?geometry.meshes[t.bodyMesh]:null,base=t.baseMesh?geometry.meshes[t.baseMesh]:null,moving=geometry.meshes[t.mesh];
  /* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): R24 models add a fixed-base mesh (refTurBase_) to the one copy of every triangle, and a model with no traversing layer (the balls quad40Ion, single500, ball175*, ball720) has no body mesh at all rather than an empty one. Was: body + moving = all, body present but empty for quad40Ion and single500 */
  assert.ok(t.mesh.startsWith('tur_'));if(body){assert.ok(t.bodyMesh.startsWith('turBody_'));assert.equal(body.tex,'fits');}if(base){assert.ok(t.baseMesh.startsWith('turBase_'));assert.equal(base.tex,'fits');}assert.equal(moving.tex,'fits')/* 2026-12-17 R24 (user「白いところは構造物と同じスキンでそのまま色も変えられるように。黒いところや色がついてるとこは実際にその色で実装して」): the R24 meshes are tur_/turBody_/turBase_ in the fittings material; was refTur_/refTurBody_/refTurBase_ in the reference material */;assert.equal(geometry.meshes.fits.geo.ni,0);assert.equal(geometry.meshes.refFits.geo.ni,0);assert.equal((base?.geo.ni||0)+(body?.geo.ni||0)+moving.geo.ni,drawAsset(k).faces*3);assert.equal(base?.geo.ni||0,drawAsset(k).traverseIndexStart||0);if(['quad40Ion','single500'].includes(k))assert.equal(body?.geo.ni||0,0);
 }
});

// Exercise the metadata contract without relying on vertex sharing: generated
// curved faces have duplicated vertices, and the dome cap needs a sharp rim.
/* 2026-12-17 R24 turret swap (user「砲塔のモデル入れ替え」): twin40Dome, quad40Ion and single500 were generated models with a marked round-house component (normalMode 'sphere',
   normalCenterM, floorYM); their R24 replacements are the user's meshes with no components, so nothing in them is marked and the
   radial-normal comparison has no marked part to act on. Checked now: none of the three carries a marked round part, and the drawn
   normals are the model's own (finite, non-zero on every indexed vertex, unchanged between two draws), i.e. no radial override. */
test('only marked generated round houses receive radial normals and a hemisphere keeps its flat floor',()=>{
 /* 2026-12-17 (user「見ていて不自然なレベルで砲が丸められてるので角は取らずに外見上構造物とほぼ同じに」, regression review): the R24 round houses are flat-faceted, so every drawn vertex normal is its own triangle's face normal (no radial smoothing) */
 for(const k of ['twin40Dome','quad40Ion','single500']){const g=G.meshFits({fits:[fit(k)]});let n=0;for(let j=0;j<g.ni;j+=3){const ids=[g.idx[j],g.idx[j+1],g.idx[j+2]],P=ids.map(i=>Array.from(g.pos.slice(i*3,i*3+3))),c=C.cross(C.sub(P[1],P[0]),C.sub(P[2],P[0]));if(C.len(c)<1e-9)continue;const fn=C.norm(c);for(const i of ids){const v=C.norm(Array.from(g.nor.slice(i*3,i*3+3)));assert.ok(Math.abs(C.dot(v,fn))>.999,`${k} vertex normal is its face normal (${C.dot(v,fn)})`);}n++;}assert.ok(n>100,k);}
 for(const k of ['twin40Dome','quad40Ion','single500']){
  const a=C.REFERENCE_ASSETS[C.FITS[k].asset],draw=G.turretRenderAsset(C.FITS[k].asset);assert.match(a.source,/R24/);assert.equal(a.components.length,0);assert.ok(!draw.asset.components?.some(p=>p.normalMode),k+' has no marked round part');
  for(const frame of [...Array.from({length:6},(_,a)=>({a})),{a:2,tilt:C.norm([.2,.95,.3])}]){const f={...fit(k),...frame,assetYaw:31},g=G.meshFits({fits:[{...f}]}),h=G.meshFits({fits:[{...f}]})/* 2026-12-17 R24 turret swap (user「白いところは構造物と同じスキンでそのまま色も変えられるように。黒いところや色がついてるとこは実際にその色で実装して」, regression review): an R24 model keeps its own skin and colours, so it is drawn once in the fittings mesh (G.meshFits) and not in the shared reference paint (G.meshReferenceFits, now 0); was the reverse */;assert.equal(g.ni,drawAsset(k).faces*3);assert.deepEqual(Array.from(h.nor.slice(0,h.n*3)),Array.from(g.nor.slice(0,g.n*3)));for(const i of new Set(g.idx.subarray(0,g.ni))){const n=Array.from(g.nor.slice(i*3,i*3+3));assert.ok(n.every(Number.isFinite)&&n.some(v=>v!==0),k+' indexed vertex has a lighting normal');}}
 }
});
