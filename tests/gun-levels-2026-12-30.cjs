// 2026-12-30 (user「1. 同型砲座の形状データを共通化 2. 不要な頂点と面分割を削減 3. 座標の小数精度を適正化 4. 武装モデルの遠距離表示を簡略化 で更に軽量化を進めて」, docs/memory-2026-12-30.md):
// guns of one type share one shape, each is drawn at the level that cannot be told from the model at its distance, and a leaner mesh is the same surface.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),cp=require('node:child_process'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance,structuredClone,setTimeout,clearTimeout});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js','js/engine.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,G,E,data}=vm.runInContext('({C:Core,G:Gfx,E:YardEngine,data:YardFleetData})',cx),plain=v=>JSON.parse(JSON.stringify(v));
const hull=()=>{const s=C.newShip({L:400,W:200,H:160,plan:'rect',sec:'rect',bowW:1,bowH:1,stern:1},'共通の砲');s.parts=[];s.fits=[];s.nextId=1;return s;};
const place=(s,k,x,z,extra)=>{const r=C.placeFit(s,k,[x,160,z],[0,1,0],0,false);assert.ok(r.fit,k+' '+r.err);return Object.assign(r.fit,extra);};
// three of one type, one of them painted, and three of another at two bearings
const guns=()=>{const s=hull();place(s,'pdQuad01',60,-60);place(s,'pdQuad01',60,0);place(s,'pdQuad01',60,60,{paint:'#aa3322'});place(s,'quad500',150,-40);place(s,'quad500',250,40);place(s,'quad500',330,0,{yaw:90,assetYaw:90});return s;};
// the triangles of a mesh from its face number `from` on, each corner as its numbers
const corners=(g,from=0,n=g.ni)=>Array.from({length:n},(_,i)=>{const v=g.idx[from+i];return {p:[0,1,2].map(k=>g.pos[v*3+k]),n:[0,1,2].map(k=>g.nor[v*3+k]),u:[g.uv[v*2],g.uv[v*2+1]],c:[0,1,2,3].map(k=>g.col[v*4+k])};});
const alike=(a,b,what)=>{assert.equal(a.length,b.length,what+': as many corners');for(let i=0;i<a.length;i++){const x=a[i],y=b[i];assert.deepEqual(x.p,y.p,what+': point '+i);assert.deepEqual(x.c,y.c,what+': colour '+i);
 for(let k=0;k<3;k++)assert.ok(Math.abs(x.n[k]-y.n[k])<=2,`${what}: normal ${i} ${x.n} ${y.n}`);for(let k=0;k<2;k++)assert.ok(Math.abs(x.u[k]-y.u[k])<1e-6,what+': texture '+i);}};
const area=(g,i)=>{const [a,b,c]=[0,1,2].map(k=>Array.from(g.pos.subarray(g.idx[i+k]*3,g.idx[i+k]*3+3))),u=C.sub(b,a),v=C.sub(c,a);return C.len(C.cross(u,v))/2;};

test('guns of one type hold their points once, and each stands exactly where its own copy stood',()=>{
 const s=guns(),F=G.fleetGeometry(s),old={},whole=G.meshFits(s,null,old);assert.equal(F.turrets,null);assert.equal(F.guns.length,6);
 for(const g of F.guns){const m=F.meshes[g.mesh],row=old[g.id].at(-1);assert.ok(m.stand&&m.geo.shape,'the mesh has a place of its own');alike(corners(whole,row[1]+row[2]-m.geo.ni,m.geo.ni),corners(G.standingGeo(m,true)),'gun '+g.id);
  const P=G.standingGeo(m).pos;for(let k=0;k<3;k++){let lo=Infinity,hi=-Infinity;for(let i=k;i<P.length;i+=3){lo=Math.min(lo,P[i]);hi=Math.max(hi,P[i]);}assert.equal(m.stand.box[k],lo);assert.equal(m.stand.box[k+3],hi);}}
 const near=F.guns.map(g=>F.meshes[g.mesh].geo);assert.equal(near[0],near[1],'one shape');assert.notEqual(near[0],near[2],'the painted one is another');assert.equal(near[3],near[4]);assert.equal(near[3],near[5]);
 // the rest of the guns' mesh holds their supports alone, and no point of a gun twice
 assert.equal(F.meshes.fits.geo.ni,whole.ni-near.reduce((n,g)=>n+g.ni,0));
 // another ship: the same names stand for the same points
 const t=hull();place(t,'quad500',200,0);const H=G.fleetGeometry(t),q=H.meshes[H.guns[0].mesh].geo;assert.equal(q.shape,near[3].shape);assert.deepEqual(plain([...q.pos]),plain([...near[3].pos]));
});

test('the mounts that turn share their three parts in the same way, at three levels',()=>{
 const F=G.fleetGeometry(guns(),{trial:true}),turrets=F.turrets.filter(t=>t.mesh);assert.equal(turrets.length,6);
 for(const t of turrets){const own=turrets.filter(q=>q.k===t.k&&!!s_paint(F,q)===!!s_paint(F,t));for(const q of own)for(const k of ['mesh','bodyMesh','baseMesh'])if(t[k]){assert.equal(F.meshes[q[k]].geo,F.meshes[t[k]].geo,t.k+' '+k);assert.equal(F.meshes[q.lod[k]].geo,F.meshes[t.lod[k]].geo);assert.equal(F.meshes[q.lod.min[k]].geo,F.meshes[t.lod.min[k]].geo);}
  const faces=l=>['mesh','bodyMesh','baseMesh'].reduce((n,k)=>n+(l[k]?F.meshes[l[k]].geo.ni/3:0),0);assert.ok(faces(t)>faces(t.lod)&&faces(t.lod)>faces(t.lod.min)&&faces(t.lod.min)>0,`${t.k}: ${faces(t)} ${faces(t.lod)} ${faces(t.lod.min)} faces`);}
 function s_paint(F,t){return F.meshes[t.mesh].geo.shape.includes('aa3322');}
});

test('a gun goes to its next level where that is less than half a pixel from the model, and to nothing where all of it is',()=>{
 const F=G.fleetGeometry(guns(),{trial:true}),still=G.fleetGeometry(guns()),focal=700,level=(name,d)=>G.turretFarMesh(F,name,d,focal);let seen=0;
 for(const t of F.turrets.filter(t=>t.mesh))for(const k of ['mesh','bodyMesh','baseMesh']){if(!t[k])continue;const at=e=>e*focal/.5,far=t.lod.errorM,min=t.lod.min.errorM,all=t.lod.size;assert.ok(far<min&&min<all,`${t.k}: ${far} < ${min} < ${all} m`);
  assert.equal(level(t[k],at(far)*.99),t[k],'near');assert.equal(level(t[k],at(far)*1.01),t.lod[k],'its distant view');assert.equal(level(t[k],at(min)*.99),t.lod[k]);assert.equal(level(t[k],at(min)*1.01),t.lod.min[k],'the coarse one');assert.equal(level(t[k],at(all)*.99),t.lod.min[k]);assert.equal(level(t[k],at(all)*1.01),null,'smaller than half a pixel');seen++;}
 assert.ok(seen>=12);
 // the guns of a ship whose mounts do not turn go by the same rule
 for(const g of still.guns){assert.equal(G.turretFarMesh(still,g.mesh,1,focal),g.mesh);assert.equal(G.turretFarMesh(still,g.mesh,1e6,focal),null);assert.ok(G.stillTurrets(still).some(t=>t.mesh===g.mesh&&t.still));}
});

test('the coarse models belong to the gun models that are there now: every one with a distant view has one, less in faces and within its stated distance',()=>{
 const p=cp.spawnSync(process.execPath,[path.join(root,'scripts/build-turret-coarse.cjs'),'--check'],{encoding:'utf8'});assert.equal(p.status,0,p.stdout+p.stderr);
 let n=0;for(const [id,a]of Object.entries(C.REFERENCE_ASSETS)){if(!a.lod||!a.paletteCodes)continue;const l=C.referenceCoarse(id);assert.ok(l,id);n++;const span=Math.max(...a.size);assert.ok(l.faces<a.lod.faces,`${id}: ${l.faces} of ${a.lod.faces} faces`);assert.ok(l.errorM>=a.lod.errorM&&l.errorM>=.08*span*.999&&l.errorM<.25*span,`${id}: ${l.errorM} m of ${span}`);
  const g=C.decodeReference(id),box=[0,1,2].map(k=>{let lo=Infinity,hi=-Infinity;for(let i=k;i<g.pos.length;i+=3){lo=Math.min(lo,g.pos[i]);hi=Math.max(hi,g.pos[i]);}return [lo*a.size[k],hi*a.size[k]];});
  for(let i=0;i<l.mesh.pos.length;i++){const v=l.mesh.pos[i]*a.size[i%3],[lo,hi]=box[i%3];assert.ok(v>=lo-l.errorM&&v<=hi+l.errorM,id+': a point outside of the model');}}
 assert.ok(n>=82,n+' models');
});

test('one call for many guns puts every point where a call for each gun puts it',()=>{
 const sent=[],X={vertexAttribDivisorANGLE(){},drawArraysInstancedANGLE(){},drawElementsInstancedANGLE(...a){sent.push(['draw',...a]);}};let atts=['aPos','aNor','aUv','aCol','aI0','aI1','aI2','aI3','aI4','aI5'];
 const gl=new Proxy({UNSIGNED_INT:5125,getExtension:n=>n==='ANGLE_instanced_arrays'?X:null,getParameter:()=>16,getShaderParameter:()=>true,getProgramParameter:(p,k)=>k==='attributes'?atts.length:k==='link'||0,ACTIVE_ATTRIBUTES:'attributes',LINK_STATUS:'link',ACTIVE_UNIFORMS:'uniforms',getActiveAttrib:(p,i)=>({name:atts[i]}),getAttribLocation:(p,n)=>atts.indexOf(n),bufferData:(t,a)=>{if(a?.length)sent.push(['data',Array.from(a)]);}},{get:(o,k)=>k in o?o[k]:typeof k==='string'&&/^[A-Z0-9_]+$/.test(k)?k:()=>({})});
 const r=Object.assign(Object.create(G.Renderer.prototype),{gl});const many=r.gunBatch();assert.ok(many,'the device can');
 const F=G.fleetGeometry(guns(),{trial:true}),list=F.turrets.filter(t=>t.mesh&&t.k==='quad500'),turn=(y,p)=>{const c=Math.cos(y),s=Math.sin(y),d=Math.cos(p),t=Math.sin(p);return [c*d,t,-s*d,-c*t,d,s*t,s,0,c];},buffer={};
 const mm=t=>({...F.meshes[t.mesh],pos:buffer,count:F.meshes[t.mesh].geo.ni,type:5125}),R=turn(.7,.2),off=[1000,-200,3000],mul=(m,v)=>[0,1,2].map(i=>m[i]*v[0]+m[i+3]*v[1]+m[i+6]*v[2]),center=[200,80,0];
 list.forEach((t,i)=>many.put(mm(t),t.mesh,null,turn(.5+i,.1*i),t.pivot,C.sub(t.pivot,center)));many.run(r.pguns,s=>many.call(s.mm,s.n));
 const rows=sent.find(q=>q[0]==='data')[1],draws=sent.filter(q=>q[0]==='draw');assert.equal(draws.length,1,'one shape, one call');assert.equal(draws[0].at(-1),list.length);assert.equal(rows.length,24*list.length);
 list.forEach((t,i)=>{const g=F.meshes[t.mesh],P=G.standingGeo(g).pos,Q=turn(.5+i,.1*i);for(let v=0;v<g.geo.n;v+=37){const q=[g.geo.pos[v*3],g.geo.pos[v*3+1],g.geo.pos[v*3+2],1],row=k=>rows.slice(i*24+k*4,i*24+k*4+4).reduce((n,x,j)=>n+x*q[j],0),stands=[row(0),row(1),row(2)],turned=C.add(off,mul(R,[row(3),row(4),row(5)]));
   // drawn alone: about its pivot, which stands turned with the ship
   const p=[P[v*3],P[v*3+1],P[v*3+2]],one=C.add(C.add(off,mul(R,C.sub(t.pivot,center))),mul(R,mul(Q,C.sub(p,t.pivot))));assert.ok(C.len(C.sub(stands,p))<1e-3&&C.len(C.sub(turned,one))<1e-3,`gun ${i} point ${v}: ${C.len(C.sub(turned,one))} m`);}});
});

test('the edit screen has the same fittings from one shape for each type, and hides and moves a gun by its number',()=>{
 for(const s of [guns(),C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,data.blueprints.imperial.url)))))]){
  const old={},now={},whole=G.meshFits(s,null,old),m=G.fitMeshes(s,now),one=G.gunsStanding(m.guns);assert.ok(m.guns.sets.length>1);assert.equal(one.each.length-1,m.guns.sets.reduce((n,q)=>n+q.at.length/12,0));assert.equal(m.fits.ni+one.ni,whole.ni);
  let shared=0;for(const f of s.fits){const rows=(q,name)=>(q[f.id]||[]).filter(r=>r[0]===name),a=rows(old,'fits'),w=rows(now,'fits'),g=rows(now,'fitGuns');if(!a.length)continue;const own=a.flatMap(r=>corners(whole,r[1],r[2]));
   const got=w.flatMap(r=>corners(m.fits,r[1],r[2]));if(g.length){assert.equal(g.length,1);assert.equal(g[0][2],1,'counted in guns');shared++;got.push(...corners(one,one.each[g[0][1]],one.each[g[0][1]+1]-one.each[g[0][1]]));}alike(own,got,f.k+' '+f.id);}
  assert.equal(shared,one.each.length-1);const bytes=g=>g.n*24+g.ni*(g.n<65535?2:4);assert.ok(bytes(m.guns)+bytes(m.fits)<bytes(whole)*.6,`${bytes(m.guns)+bytes(m.fits)} of ${bytes(whole)} bytes`);
  // where the device cannot draw them so (or the answer is for the renderer without WebGL) they stay in the one mesh
  const r2={},plainly=G.fitMeshes(s,r2,false);assert.deepEqual(plain(r2),plain(old));assert.equal(plainly.fits.ni,whole.ni);assert.equal(plainly.guns.sets.length,0);
  const r=new G.CompatRenderer({getContext:()=>({}),style:{}});r.upload('fitGuns',m.guns);assert.equal(r.meshes.fitGuns.count,one.ni);assert.equal(r.meshes.fitGuns.units,shared,'what a joint carries counts them too');
 }
});

test('the engine sends the shared guns to a screen that asks for them, and one mesh to all others',async()=>{
 const got=[],scope={postMessage:m=>{if(m.type!=='ready')got.push(structuredClone(m));}};E.listenWorker(scope);const s=guns(),state=C.publicJSON(s);let gen=0;
 const ask=async view=>{const n=++gen;scope.onmessage({data:{type:'update',designId:'d',gen:n,reset:n===1,state,what:['all'],view:{coded:false,plates:false,...view}}});for(let i=0;i<2000;i++){const m=got.find(q=>q.gen===n&&(q.type==='geometry'||q.type==='error'));if(m)return m;await new Promise(r=>setTimeout(r,10));}throw Error('no answer');};
 const old=await ask({}),yes=await ask({guns:true}),no=await ask({guns:false});for(const m of [old,yes,no])assert.notEqual(m.type,'error',m.message);
 assert.equal(old.geos.fitGuns,undefined);assert.equal(yes.geos.fitGuns.sets.reduce((n,q)=>n+q.at.length/12,0),6);assert.ok(yes.geos.fits.ni<old.geos.fits.ni);assert.equal(no.geos.fitGuns.sets.length,0,'an earlier answer’s guns are taken away again');assert.equal(no.geos.fits.ni,old.geos.fits.ni);
 assert.equal(Object.values(yes.fitRanges).flat().filter(r=>r[0]==='fitGuns').length,6);
});

test('a leaner mesh is the same surface: walls lose the cuts inside them, edges, colours, windows and curves stay',()=>{
 const g=new G.Geo(2048),N=12,put=(a,b,c,d,n,col,uv)=>{const s=g.n;[a,b,c,d].forEach(p=>g.v(...p,...n,...uv(p),col,255));g.tri(s,s+1,s+2);g.tri(s,s+2,s+3);},flat=p=>[p[0]/48,p[2]/48];
 // a wall of 12 × 12 fields (one of them of another colour, one missing), over the edge a second wall, and a tube
 for(let i=0;i<N;i++)for(let j=0;j<N;j++){if(i===7&&j===3)continue;put([i,0,j],[i,0,j+1],[i+1,0,j+1],[i+1,0,j],[0,1,0],i===2&&j===8?[200,40,40]:[90,90,90],flat);}
 for(let i=0;i<N;i++)put([i,0,0],[i+1,0,0],[i+1,-5,0],[i,-5,0],[0,0,-1],[90,90,90],p=>[p[0]/48,p[1]/48]);
 const first=g.ni;for(let i=0;i<24;i++){const a=i/12*Math.PI,b=(i+1)/12*Math.PI,at=(q,x)=>[x,3*Math.cos(q)+20,3*Math.sin(q)],s=g.n;for(const [q,x]of [[a,0],[b,0],[b,9],[a,9]])g.v(...at(q,x),0,Math.cos(q),Math.sin(q),x/48,q,[90,90,90],255);g.tri(s,s+1,s+2);g.tri(s,s+2,s+3);}
 // and what covers nothing: a triangle of no width, one that is there twice
 const s0=g.n;for(const p of [[0,0,20],[4,0,20],[8,0,20],[4,0,24]])g.v(...p,0,1,0,...flat(p),[90,90,90],255);g.tri(s0,s0+1,s0+2);g.tri(s0,s0+2,s0+3);g.tri(s0,s0+2,s0+3);
 const mesh={geo:{n:g.n,ni:g.ni,pos:g.pos.slice(0,g.n*3),nor:g.nor.slice(0,g.n*3),uv:g.uv.slice(0,g.n*2),col:g.col.slice(0,g.n*4),idx:g.idx.slice(0,g.ni),bounds:null},tex:'hull'},was=mesh.geo,wall=N*N*6-6,spans=[{struct:[[0,wall]]},{struct:[[wall,first-wall]]},{struct:[[first,g.ni-first]]}];
 const model={bounds:[0,-5,-3,12,23,24],meshes:{struct:mesh},parts:spans.map((q,i)=>({id:i+1,spans:q})),links:null};G.leanModel(model);const now=model.meshes.struct.geo;
 assert.ok(now.ni<was.ni*.45,`${now.ni/3} of ${was.ni/3} triangles`);assert.ok(now.n<was.n*.45,`${now.n} of ${was.n} points`);assert.equal(now.idx.BYTES_PER_ELEMENT,2);
 const share=(g,rows)=>{const o={};for(const [s,n]of rows)for(let i=s;i<s+n;i+=3){const v=g.idx[i],k=[...g.nor.subarray(v*3,v*3+3)].join()+'|'+[...g.col.subarray(v*4,v*4+4)].join();o[k]=(o[k]||0)+area(g,i);}return o;};
 const before=[[[0,wall]],[[wall,first-wall]],[[first,144],[first+147,3]]].map(r=>share(was,r)),after=model.parts.map(p=>share(now,p.spans.struct));
 before.forEach((b,i)=>{assert.deepEqual(Object.keys(after[i]).sort(),Object.keys(b).sort(),'part '+(i+1)+': its colours and normals');for(const k in b)assert.ok(Math.abs(after[i][k]-b[k])<1e-4,`part ${i+1} ${k}: ${after[i][k]} m², was ${b[k]}`);});
 // the tube keeps its rounds: no point of it is gone
 const tube=new Set();for(const [s,n]of model.parts[2].spans.struct)for(let i=s;i<s+n;i++){const v=now.idx[i]*3;if(now.pos[v+1]>10)tube.add([0,1,2].map(k=>Math.round(now.pos[v+k]*1e3)+0).join());}assert.equal(tube.size,48);
 // where a point lies, there the picture is what it was: u = x/48, v = z/48 on the wall
 for(const [s,n]of model.parts[0].spans.struct)for(let i=s;i<s+n;i++){const v=now.idx[i];assert.ok(Math.abs(now.uv[v*2]-now.pos[v*3]/48)<1e-6&&Math.abs(now.uv[v*2+1]-now.pos[v*3+2]/48)<1e-6);}
});

test('a finished ship: no point without a place in its texture, faces in 16 bits where they fit, and every part’s surface as it was',()=>{
 const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,data.blueprints.x_wing_remodel.url)))));C.remount(s,{keepFitPose:true});C.syncCompartments(s);const F=G.fleetGeometry(s,{variants:true}).model,per=()=>F.parts.map(p=>Object.entries(p.spans).reduce((o,[n,rows])=>{const g=F.meshes[n]?.stand?null:F.meshes[n]?.geo;if(g)for(const [a,c]of rows)for(let i=a;i<a+c;i+=3)o+=area(g,i);return o;},0));
 const before=per(),faces=()=>Object.values(F.meshes).reduce((n,m)=>n+(m.geo?.ni||0)/3,0),n0=faces();for(const [n,m]of Object.entries(F.meshes))if(m.geo?.uv)for(let i=0;i<m.geo.n*2;i++)assert.ok(Number.isFinite(m.geo.uv[i]),n+': a texture place that is no number');
 G.leanModel(F);const after=per();assert.ok(faces()<n0,`${faces()} of ${n0} faces`);before.forEach((a,i)=>assert.ok(Math.abs(a-after[i])<=1e-4*Math.max(1,a),`part ${F.parts[i].id}: ${after[i]} m², was ${a}`));
 for(const [n,m]of Object.entries(F.meshes))if(m.geo?.ni&&!m.stand&&m.geo.n<65535)assert.equal(m.geo.idx.BYTES_PER_ELEMENT,2,n);
});
