// 2026-12-17 (user「距離で切り替えと隠れた面の削除で進めて」「砲のサイズにより距離を変えないと不自然なことになる」):
// an R24 gun in a fleet scene switches to its far mesh when the far mesh's measured error (errorM, the larger of
// near→far and far→near distances) projects to under half a pixel. A bigger gun has a bigger error, so it keeps
// its full mesh to a greater distance; the switch is per gun, not one distance for all.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance:{now:()=>0}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const G=vm.runInContext('Gfx',cx);
function scene(dist){
 const length=1000,drawn=[],gl=new Proxy({}, {get:(_,k)=>/^[A-Z_]+$/.test(String(k))?0:()=>{}}),
  turret=(id,errorM,x)=>({mesh:'refTur_'+id,bodyMesh:'turBody_'+id,bodyPivot:[x,10,0],pivot:[x,12,0],lod:{mesh:'turFar_'+id,bodyMesh:'turFarBody_'+id,errorM}}),
  asset={length,center:[0,0,0],bounds:[-500,-50,-100,500,50,100],surfaceTurrets:true,turrets:[turret(1,.5,-100),turret(2,2,100)],meshes:{},foils:[],glow:[]};
 for(const n of ['hull','refTur_1','turBody_1','turFar_1','turFarBody_1','refTur_2','turBody_2','turFar_2','turFarBody_2'])asset.meshes[n]={};
 const renderer={gl,meshes:{},off:[0,0,0],cam:{target:[0,0,0],fov:.72,r:60,far:900000},canvas:{width:1200,height:850},eye:()=>[0,0,60],fleetCache:new Map([['s',asset]]),look:{shadow:false},drawMesh:name=>drawn.push(name),drawLines:()=>{},drawRays:()=>{},setLights:()=>{},setPoints:()=>{},drawPoints:()=>{}};
 G.Renderer.prototype.drawFleet.call(renderer,{},{fleet:[{key:'s',pos:[0,0,60-dist]}],lod:true,mode:'trial'});
 return drawn;
}
const focal=850/(2*Math.tan(.36));
test('each gun keeps its full mesh near and switches to its far mesh where its own error is under half a pixel',()=>{
 const near=scene(300);for(const n of ['refTur_1','turBody_1','refTur_2','turBody_2'])assert.ok(near.includes(n),'near: '+near.join(','));assert.ok(!near.some(n=>/^turFar/.test(n)));
 const d=.5*focal/.5*1.5/* past the small gun's switch (0.5 m error), before the big gun's (2 m) */,mid=scene(d);
 assert.ok(mid.includes('turFar_1')&&mid.includes('turFarBody_1'),`small gun far at ${d|0} m: `+mid.join(','));assert.ok(mid.includes('refTur_2')&&mid.includes('turBody_2'),'big gun still full');
 const far=scene(2*focal/.5*1.2);assert.ok(far.includes('turFar_1')&&far.includes('turFar_2'),'both far: '+far.join(','));
});
test('every R24 gun asset with a far mesh is lighter and has a positive measured error',()=>{
 const C=vm.runInContext('Core',cx);let n=0;
 for(const [id,a] of Object.entries(C.REFERENCE_ASSETS))if(a.paletteCodes&&a.lod){n++;assert.ok(a.lod.errorM>0,id);assert.ok(a.lod.faces<a.faces,id);}
 assert.ok(n>10,'far meshes: '+n);
});
test('an R24 model under an old key keeps its skin and fixed colours (regression review 2026-12-17: the family paint had set one tone, alpha 255, so windows came back)',()=>{
 const C=vm.runInContext('Core',cx);
 for(const k of ['single40','quad200','oct40','twin40Dome','stl']){
  const a=C.REFERENCE_ASSETS[C.FITS[k].asset];assert.ok(a?.paletteCodes,k);
  const s=C.newShip({L:400,W:160,H:80,plan:'rect',bowW:1,bowH:1,stern:1},'t');const r=C.placeFit(s,k,[200,80,0],[0,1,0],0,false);assert.ok(!r.err,k+' '+r.err);
  const seen=new Map();for(const g of [G.meshFits(s,null,null),G.meshReferenceFits(s,null)])for(let i=0;g&&i<g.n;i++){const v=g.col[i*4+3];seen.set(v,(seen.get(v)||0)+1);}
  assert.ok(seen.get(247)>0,`${k}: skin vertices (alpha 247); alphas ${[...seen].map(x=>x.join(':')).join(' ')}`);
  if(a.palette?.length)assert.ok(seen.get(249)>0,k+': fixed-colour vertices (alpha 249)');
 }
});
test('the fleet geometry builds each R24 gun its far meshes under the record key lod (regression review 2026-12-17: the record builder was not exercised)',()=>{
 const C=vm.runInContext('Core',cx);
 for(const k of ['single40','quad200']){
  const s=C.newShip({L:400,W:160,H:80,plan:'rect',bowW:1,bowH:1,stern:1},'t');const r=C.placeFit(s,k,[200,80,0],[0,1,0],0,false);assert.ok(!r.err,k+' '+r.err);
  const g=G.fleetGeometry(s,{trial:true}),t=(g.turrets||[]).find(x=>x.k===k);assert.ok(t,k+': turret record');
  assert.equal(t.lod?.mesh,'turFar_'+t.id,k);assert.ok(g.meshes[t.lod.mesh],k+': far mesh built');assert.ok(t.lod.errorM>0,k);
  for(const n of [t.lod.bodyMesh,t.lod.baseMesh])if(n)assert.ok(g.meshes[n],k+': '+n);
  t.far=false;assert.equal(t.lod.mesh,'turFar_'+t.id,k+': the trial view flag far does not touch lod');
 }
});

// 2026-12-17 (user「白いところは構造物と同じスキンでそのまま色も変えられるように。黒いところや色がついてるとこは実際にその色で実装して」; regression review):
// a painted R24 gun repaints only its skin vertices (α 247); its fixed-colour vertices (α 249) keep their own colour, in the editor and in the fleet groups.
test('a painted R24 gun recolours its skin and keeps its fixed colours',()=>{
 const C=vm.runInContext('Core',cx);
 const build=paint=>{const s=C.newShip({L:200,W:100,H:40,assembly:true},'paint');s.parts=[];s.fits=[];s.nextId=1;s.armor={hull:0,cit:0};C.placePart(s,'struct',[100,0,0],[200,100,20],{form:'box'},false);const r=C.placeFit(s,'stl',[100,10,0],[0,1,0],0,false);assert.ok(r.fit,r.err);if(paint)r.fit.paint=paint;return s;};
 const verts=g=>{const out=new Map();for(let i=0;i<g.ni;i++){const v=g.idx[i];out.set(v,Array.from(g.col.subarray(v*4,v*4+4)));}return [...out.values()];};
 const plain=verts(G.meshFits(build())),red=verts(G.meshFits(build('#ff0000')));
 assert.equal(plain.length,red.length);let skin=0,fixed=0;
 for(let i=0;i<plain.length;i++){const [a,b]=[plain[i],red[i]];assert.equal(a[3],b[3]);
  if(a[3]===247){skin++;assert.equal(b[1],0,'skin turns red (no green)');assert.equal(b[2],0,'skin turns red (no blue)');}
  else if(a[3]===249){fixed++;assert.deepEqual(b,a,'a fixed colour is not repainted');}}
 assert.ok(skin>0&&fixed>0,`skin ${skin} fixed ${fixed}`);
 const trial=G.fleetGeometry(build('#ff0000'),{trial:true}),t=trial.turrets[0];let groupSkin=0;
 for(const name of [t.mesh,t.bodyMesh,t.baseMesh].filter(Boolean))for(const c of verts(trial.meshes[name].geo))if(c[3]===247){groupSkin++;assert.equal(c[1],0);assert.equal(c[2],0);}
 assert.ok(groupSkin>0,'the fleet groups carry the repainted skin');
});
