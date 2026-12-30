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

// how far p is from the triangle a b c, and how many of the closed bodies of these triangles it lies in (the angle they fill, seen from it)
const apart=(p,a,b,c)=>{const s=C.sub,d=C.dot,ab=s(b,a),ac=s(c,a),ap=s(p,a),bp=s(p,b),cp=s(p,c),d1=d(ab,ap),d2=d(ac,ap),d3=d(ab,bp),d4=d(ac,bp),d5=d(ab,cp),d6=d(ac,cp),on=(o,e,t)=>C.len(s(s(p,o),C.mul(e,Math.min(1,Math.max(0,t))))),vc=d1*d4-d3*d2,vb=d5*d2-d1*d6,va=d3*d6-d5*d4;
 if(va>0&&vb>0&&vc>0){const n=C.cross(ab,ac);return Math.abs(d(n,ap))/C.len(n);}return Math.min(on(a,ab,d1/d(ab,ab)),on(a,ac,d2/d(ac,ac)),on(b,s(c,b),d(s(c,b),bp)/d(s(c,b),s(c,b))));};
const within=(p,T)=>{let w=0;for(const t of T){const [a,b,c]=t.map(q=>C.sub(q,p)),x=C.len(a),y=C.len(b),z=C.len(c);w+=2*Math.atan2(C.dot(a,C.cross(b,c)),x*y*z+C.dot(a,b)*z+C.dot(b,c)*x+C.dot(c,a)*y);}return w/(4*Math.PI);};
test('each part of a coarse gun that turns by itself stands no farther from its own part of the model than is stated',()=>{
 let seen=0;for(const [id,a]of Object.entries(C.REFERENCE_ASSETS)){if(!a.lod||!a.paletteCodes)continue;const l=C.referenceCoarse(id),near=C.decodeReference(id),span=Math.max(...a.size),lim=l.errorM*1.001;
  const parts=(g,q,n)=>{const cut=[0,q.traverseIndexStart||0,q.elevationIndexStart||0,n];return [0,1,2].map(k=>Array.from({length:Math.max(0,(cut[k+1]-cut[k])/3)},(_,t)=>[0,1,2].map(j=>{const v=g.idx[cut[k]+t*3+j]*3;return [0,1,2].map(i=>g.pos[v+i]*a.size[i]);})));};
  const full=parts(near,a,a.faces*3),few=parts(l.mesh,l,l.faces*3);for(let k=0;k<3;k++){if(!full[k].length){assert.equal(few[k].length,0,id);continue;}assert.ok(few[k].length,`${id}: part ${k} has no body`);
   const points=T=>[...new Map(T.flat().map(p=>[p.map(v=>Math.round(v/span*2e3)).join(),p])).values()],far=(p,T)=>{for(const t of T)if(apart(p,...t)<=lim)return false;return true;};
   for(const p of points(full[k])){seen++;if(far(p,few[k]))assert.ok(within(p,few[k])>.5,`${id}: part ${k} of the model reaches more than ${l.errorM} m out of its bodies`);}
   for(const t of few[k]){const p=C.mul(C.add(C.add(t[0],t[1]),t[2]),1/3);if(far(p,full[k]))assert.ok(within(p,few[k])>1.25||within(p,full[k])>.5,`${id}: a body of part ${k} stands more than ${l.errorM} m off the model`);}}}
 assert.ok(seen>2e4,seen+' points');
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

test('the hologram is made and let go on a device that draws many guns at once and on one that does not',()=>{
 const X={vertexAttribDivisorANGLE(){},drawArraysInstancedANGLE(){},drawElementsInstancedANGLE(){}},atts=['aPos','aNor','aP','aUv','aCol','aI0','aI1','aI2','aI3','aI4','aI5'];
 for(const can of [true,false]){let made=0,gone=0;const gl=new Proxy({getExtension:n=>can&&n==='ANGLE_instanced_arrays'?X:null,getParameter:()=>16,getShaderParameter:()=>true,getProgramParameter:(p,k)=>k==='attributes'?atts.length:k==='uniforms'?0:true,ACTIVE_ATTRIBUTES:'attributes',ACTIVE_UNIFORMS:'uniforms',getActiveAttrib:(p,i)=>({name:atts[i]}),getAttribLocation:(p,n)=>atts.indexOf(n),isContextLost:()=>false,createProgram:()=>{made++;return {program:made};},deleteProgram:p=>{assert.ok(p?.program);gone++;}},{get:(o,k)=>k in o?o[k]:typeof k==='string'&&/^[A-Z0-9_]+$/.test(k)?k:()=>({})});
  const r=Object.assign(Object.create(G.Renderer.prototype),{gl,cam:{ortho:false},meshes:{},holoBox:()=>null,holoDrop(){},postDrop(){},dropWorld(){}});assert.equal(r.drawHolo({},{}),false,'nothing to stand there');assert.equal(r.pholo.length,can?3:2);assert.ok(r.pholo.every(p=>p?.p));
  r.dispose();assert.equal(gone,made,'every program of it is given back');}
});

// ---------- guns that stand still on a ship that breaks ----------
// a renderer that writes down what it is told to draw: [mesh, the piece of a wreck it is torn to, or null, the renderer's stretch]
const board=(assets,more={})=>{const calls=[],gl=new Proxy({},{get:(o,k)=>typeof k==='string'&&/^[A-Z0-9_]+$/.test(k)?k:()=>({})});
 const r=Object.assign(Object.create(G.Renderer.prototype),{gl,canvas:{width:1400,height:1000},cam:{fov:.72,target:[0,0,0],r:900,th:.6,ph:1.1},meshes:{},lines:{},points:{},fleetCache:new Map(Object.entries(assets)),gunBatch:()=>null,setLights(){},drawRays(){},drawDistricts(){},wreckProgram:()=>null,drawMesh(n){calls.push([n,this.piece?this.piece.i:null,this.unitScl]);}},more);
 return units=>{calls.length=0;G.Renderer.prototype.drawFleet.call(r,{VP:new Float32Array(16),eye:[0,0,0]},{fleet:units});return calls.slice();};};
const row=()=>{const s=hull();for(let i=0;i<7;i++)for(const z of [-60,0,60])place(s,i%2?'pdQuad01':'quad500',40+i*52,z);return s;};
test('a gun that stands still breaks as the hull under it does: the plan is the one it was while the guns lay in the mesh of the other fittings',()=>{
 const F=G.fleetGeometry(row()),guns=F.guns.map(g=>g.mesh);assert.equal(guns.length,21);
 // the same ship with its guns in that mesh
 const from={},spans={},all=[...guns.map(n=>[n,G.standingGeo(F.meshes[n])]),['fits',F.meshes.fits.geo]],pos=[],idx=[];for(const [n,g]of all){from[n]=idx.length;const at=pos.length/3;pos.push(...g.pos.subarray(0,g.n*3));for(let i=0;i<g.ni;i++)idx.push(g.idx[i]+at);}
 for(const g of F.guns)spans[g.id]=[[from[g.mesh],F.meshes[g.mesh].geo.ni]];const meshes={},one={geo:{n:pos.length/3,ni:idx.length,pos:Float32Array.from(pos),idx:Uint32Array.from(idx)}};let put=false;
 for(const [n,m]of Object.entries(F.meshes)){if(/^gun/.test(n)||n==='fits'){if(!put)meshes.fits=one;put=true;}else meshes[n]=m;}
 const parts=F.parts.map(p=>({...p,spans:Object.fromEntries(Object.entries(p.spans).map(([n,rows])=>[n,n==='fits'?rows.map(([s,c])=>[s+from.fits,c]):rows]))}));for(const id in spans){const p=parts.find(q=>q.id===+id);if(p)p.spans.fits=[...spans[id],...(p.spans.fits||[])];else parts.push({id:+id,spans:{fits:spans[id]}});}
 const old={...F,meshes,parts,guns:undefined},a=G.wreckParts(old),b=G.wreckParts(F),A=G.breakUp(old,a),B=G.breakUp(F,b);
 for(const k of ['seeds','more','slabs','way','hold','bend','skin','out','roots','count','tur','up','joint'])assert.deepEqual(plain(b[k]??null),plain(a[k]??null),k);assert.deepEqual(plain(B.pieces),plain(A.pieces),'its pieces: where they lie, how large they are');
 // which piece draws which of a gun's faces, whole and torn
 const drawn=(l,s,n)=>l.runs.map(r=>[[r[0],r[1]],[r[2],r[3]]].map(([f,c])=>{const o=[];for(let i=f;i<f+c;i+=3)o.push(l.idx[i]);return o.length&&s!=null?null:o.length;}));let whole=0,torn=0;
 const key=(I,i)=>I[i]+','+I[i+1]+','+I[i+2],at={};A.lists.fits.runs.forEach((r,p)=>{for(const [f,c,h]of [[r[0],r[1],'whole'],[r[2],r[3],'torn']])for(let i=f;i<f+c;i+=3)(at[key(A.lists.fits.idx,i)]||(at[key(A.lists.fits.idx,i)]=[])).push(p+h);});
 for(const n of guns){const g=F.meshes[n].geo,shift=one.geo.idx[from[n]]-g.idx[0],now={},l=B.lists[n],add=(i,v)=>(now[key(l?l.idx:g.idx,i)]||(now[key(l?l.idx:g.idx,i)]=[])).push(v);assert.notEqual(!!l,n in B.guns,n+' goes whole or is torn');
  if(l){torn++;l.runs.forEach((r,p)=>{for(const [f,c,h]of [[r[0],r[1],'whole'],[r[2],r[3],'torn']])for(let i=f;i<f+c;i+=3)add(i,p+h);});}else{whole++;for(let i=0;i<g.ni;i+=3)add(i,B.guns[n]+'whole');}
  for(let i=0;i<g.ni;i+=3){const k=[0,1,2].map(j=>g.idx[i+j]);assert.deepEqual([...new Set(now[k.join()])].sort(),[...new Set(at[k.map(v=>v+shift).join()])].sort(),`${n}: face ${i/3}`);}}
 assert.ok(whole>4&&torn>1,`${whole} whole, ${torn} at a tear`);
 // the fragments that are left of it hold what lies about their places, guns as well
 const bits=(g,P)=>{const it=G.chunkSteps(g,P);let r;do r=it.next();while(!r.done);return r.value;},x=bits(old,A),y=bits(F,B);assert.deepEqual(plain(y.pieces),plain(x.pieces));assert.deepEqual(plain(y.keep),plain(x.keep));
 const count=(P,names)=>P.pieces.map((_,i)=>names.reduce((n,k)=>n+(P.lists[k]?.runs[i][1]||0)+(P.lists[k]?.runs[i][3]||0),0));assert.deepEqual(count(y,['fits',...guns]),count(x,['fits']));assert.ok(count(y,guns).some(n=>n>0));
});
test('the pieces of a broken ship are drawn with its guns: a whole one with its piece alone, one at a tear with every piece that has a share of it',()=>{
 const F=G.fleetGeometry(row()),B=G.breakUp(F,G.wreckParts(F)),draw=board({a:F}),name=n=>n.replace(/^gun(Far|Min)?_/,'gun_'),guns=calls=>calls.filter(q=>/^gun/.test(q[0])),unit={key:'a',pos:[0,0,-300],rot:null,wreck:true};
 const by={};B.pieces.forEach((q,i)=>{if(!q)return;for(const [n,p]of guns(draw([{...unit,piece:{B,i,heat:.5}}]))){assert.ok(p===null||p===i);(by[name(n)]||(by[name(n)]=[])).push([i,p!==null]);}});assert.equal(Object.keys(by).length,F.guns.length,'every gun is there');
 for(const g of F.guns){const l=B.lists[g.mesh],want=l?l.runs.flatMap((r,i)=>[[i,true]]):[[B.guns[g.mesh],false]];assert.deepEqual(plain(by[g.mesh]),plain(want),g.mesh+(l?' at a tear':' whole'));if(!l)assert.equal(B.cellOf(g.pivot).i,B.guns[g.mesh],'with the piece it stands on');}
 // whole, lost or not, and what hangs on it by joints alone
 for(const [u,n]of [[unit,21],[{...unit,only:[-1,0]},21],[{...unit,only:[0]},0],[{...unit,wreck:false},21],[{...unit,turrets:[]},21],[{...unit,wreck:false,turrets:[]}/* a ship that dies, as the game draws it before it parts */,21],[{...unit,wreck:false,turrets:[],only:[0]},0]])assert.equal(guns(draw([u])).length,n,JSON.stringify(u));
 // where the fire eats a piece away, and where the air heats it, its guns are drawn as its hull is: each with its own piece still, and all of them
 const melt=board({a:F},{wreckProgram:()=>({})});
 for(const more of [{piece:{gone:.4}},{piece:{},hot:{d:[1,0,0],k:.6}}]){const got={};B.pieces.forEach((q,i)=>{if(!q)return;for(const [n,p]of guns(melt([{...unit,...more,piece:{B,i,heat:.5,...more.piece}}]))){assert.equal(p,i,n);(got[name(n)]||(got[name(n)]=new Set())).add(i);}});for(const g of F.guns)assert.deepEqual([...got[g.mesh]],B.lists[g.mesh]?plain(B.pieces).flatMap((q,i)=>q?[i]:[]):[B.guns[g.mesh]],g.mesh);}
 {const how=[],hull=board({a:F},{wreckProgram:()=>({}),drawMesh(n){if(/^gun/.test(n))how.push(!!this.hurt);}}),at=u=>{how.length=0;hull([u]);return how.slice();},near={...unit,pos:[0,0,-20]};assert.deepEqual(at(near),Array(21).fill(false),'a hull that lies still');assert.deepEqual(at({...near,hot:{d:[1,0,0],k:.6}}),Array(21).fill(true),'one that comes down through the air');}
 // the renderer without WebGL shares them out in the same way
 const seen=[],r=new G.CompatRenderer({width:80,height:60,getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){},drawImage(){},clearRect(){},fillRect(){},save(){},restore(){}}),style:{},clientWidth:80,clientHeight:60});
 r.loadFleet('a',F);const whole=new Map(F.guns.map(g=>[r.fleetCache.get('a').meshes[g.mesh].geo,g.mesh])),part=new Map([...whole].map(([g,n])=>[g.pos,n]));r.rasterMesh=(g,name)=>{const n=g&&part.get(g.pos);if(n)seen.push([n,whole.has(g)]);};r.cam={...r.cam,target:[0,0,0],r:900};
 const all={};B.pieces.forEach((q,i)=>{if(!q)return;seen.length=0;r.draw({fleet:[{...unit,rot:[1,0,0,0,1,0,0,0,1],piece:{B,i,heat:.5}}]});for(const [n,w]of seen)(all[n]||(all[n]=new Set())).add(i+(w?' whole':''));});
 for(const g of F.guns){const l=B.lists[g.mesh];assert.deepEqual([...all[g.mesh]],l?plain(l.runs).flatMap((r,i)=>r[1]||r[3]?[String(i)]:[]):[B.guns[g.mesh]+' whole'],g.mesh);}
});
test('a gun that never turns looks as the hull under it does: the program of wrecks draws those that it cuts, eats or heats, the rest are drawn many at a time with its soot',()=>{
 const F=G.fleetGeometry(row()),B=G.breakUp(F,G.wreckParts(F)),A={...F,shared:true,meshes:Object.fromEntries(Object.entries(F.meshes).map(([n,m])=>[n,m.stand?{...m,shape:m.geo.shape,count:m.geo.ni,bb:m.stand.box}:m]))},all=F.guns.map(g=>g.mesh);
 // → for each gun: who draws it ('hull': the program of wrecks, 'many', 'one': the plain program) and with whose soot
 const look=(u,more={})=>{const got={},put=(r,n,by)=>{const k=n.replace(/^gun(Far|Min)?_/,'gun_');if(!/^(gun|tur)/.test(n))return;assert.equal(got[k],undefined,k+' is drawn once');got[k]=by+(r.soot?' '+plain(r.soot).join():'');};let r=null;
  const many={sets:[],put(mm,n){put(r,n,'many');},run(){}};board({a:A},{gunBatch:()=>many,wreckProgram:()=>({}),drawMesh(n){r=this;put(this,n,this.piece||this.hurt?'hull':'one');},setLights(){r=this;},...more})([{key:'a',pos:[0,0,-20],rot:null,char:.4,...u}]);return got;};
 const each=f=>Object.fromEntries(all.map(n=>[n,f(n)])),hole=(g,open)=>({p:g.pivot,r:1.5,open,k:1,heat:0,n:[0,1,0]}),b=F.bounds,own=[0,1,2].map(i=>(b[i]+b[i+3])/2).concat(2/Math.max(b[3]-b[0],b[4]-b[1],b[5]-b[2])).join();
 assert.deepEqual(look({}),each(()=>'many'),'a ship with nothing wrong');assert.deepEqual(look({burns:[hole(F.guns[4],0)]}),each(()=>'many'),'one with a black mark and no hole');
 // a hole opens under one of them: it is cut as the plating is and not lost as a whole, whether or not the ship has parted from its engines yet
 for(const more of [{},{wreck:true},{turrets:[]}]){const got=look({burns:[hole(F.guns[4],1)],...more});assert.deepEqual(got,each(n=>n===F.guns[4].mesh?'hull':'many '+own),JSON.stringify(more));}
 assert.deepEqual(look({burns:[hole(F.guns[4],1)],pos:[0,0,-20000]}).constructor,Object);assert.ok(!Object.values(look({burns:[hole(F.guns[4],1)],pos:[0,0,-9000]})).some(v=>v.startsWith('hull')),'from where no hole can be seen');
 // the pieces; and what turns on them has the plain look, as ever
 const turning=[{mesh:'tur_x',pivot:[0,0,0],rot:[1,0,0,0,1,0,0,0,1]}];let torn=0,whole=0;
 B.pieces.forEach((q,i)=>{if(!q)return;const u={wreck:true,piece:{B,i,heat:.5},turrets:turning},here=all.filter(n=>B.lists[n]||B.guns[n]===i),want=f=>({...Object.fromEntries(here.map(n=>[n,f(n)])),tur_x:'one'}),cut=want(n=>B.lists[n]?'hull':'many '+plain(B.O).join());torn+=here.filter(n=>B.lists[n]).length;whole+=here.filter(n=>!B.lists[n]).length;
  assert.deepEqual(look(u),cut);for(const more of [{piece:{...u.piece,gone:.2}},{hot:{d:[1,0,0],k:.5}}])assert.deepEqual(look({...u,...more}),want(()=>'hull'),'eaten or heated');
  assert.deepEqual(look(u,{gunBatch:()=>null}),want(()=>'hull'),'a device that draws them one by one');
  const plainly=look(u,{wreckProgram:()=>null});assert.deepEqual(plainly,want(n=>B.lists[n]?'hull':'many'),'no program of wrecks: no soot of it');assert.deepEqual(look({...u,piece:{...u.piece,gone:.6}},{wreckProgram:()=>null}),want(()=>'hull'),'and a piece that is gone at once takes its guns with it');});
 assert.ok(torn>0&&whole>0);
});
test('on a ship drawn out by its jump a gun keeps the model until what the coarser one is off by, drawn out as well, cannot be seen',()=>{
 const F=G.fleetGeometry(guns()),draw=board({a:F},{cam:{fov:.72,target:[0,0,0],r:1e-3,th:.6,ph:1.1}}),focal=1000/(2*Math.tan(.36)),g=F.guns[0],d=Math.sqrt(g.lod.errorM*g.lod.min.errorM)*focal/.5/* between the two coarser levels */;
 // the ship stands so that the gun, as it is drawn, is so many metres from the eye
 const kinds=(sx,dist)=>{const at=[sx*g.pivot[0]-F.center[0]-F.bounds[3]*(sx-1),g.pivot[1]-F.center[1],g.pivot[2]-F.center[2]],calls=draw([{key:'a',pos:[-at[0],-at[1],-at[2]-dist],rot:null,stretch:sx}]).filter(q=>q[0].endsWith('_'+g.id));assert.equal(calls.length,1);assert.deepEqual(plain(calls[0][2]),sx===1?null:[sx,1,1]);return calls[0][0];};
 assert.equal(kinds(1,d),'gunFar_'+g.id);assert.equal(kinds(6,d),g.mesh);assert.equal(kinds(6,d*6),'gunFar_'+g.id);assert.equal(kinds(1,d*6),'gunMin_'+g.id);
});

test('seen without perspective a gun goes by the measure of the picture, however far below the middle of it its ship lies',()=>{
 const F=G.fleetGeometry(guns()),B=G.breakUp(F,G.wreckParts(F)),focal=1000/(2*Math.tan(.36)),g=F.guns[0],r=Math.sqrt(g.lod.errorM*g.lod.min.errorM)*focal/.5/* between the two coarser levels */;
 const names=(cam,down,more={},unit={})=>board({a:F},{cam:{fov:.72,target:[0,0,0],th:Math.PI/2,ph:.0006,...cam},...more})([{key:'a',pos:[0,-down,0],rot:null,...unit}]).map(q=>q[0]).filter(n=>n.endsWith('_'+g.id));
 for(const down of [0,3*r,30*r])assert.deepEqual(names({r,ortho:true},down),['gunFar_'+g.id],down+' m below');assert.deepEqual(names({r:r/1e3,ortho:true},3*r),[g.mesh],'a close look at a ship far below');
 assert.deepEqual(names({r,ortho:false},3*r),['gunMin_'+g.id],'with perspective it is as small as it is far');
 // the same for a gun that the program of wrecks draws (on a piece that the fire eats): there or not
 const burnt=(cam,down)=>names(cam,down,{wreckProgram:()=>({})},{wreck:true,piece:{B,i:B.guns[g.mesh]??B.lists[g.mesh].runs.findIndex(q=>q[1]||q[3]),heat:.5,gone:.4}}).length,far=2*g.lod.size*focal/.5;
 assert.equal(burnt({r,ortho:true},far),1);assert.equal(burnt({r,ortho:false},far),0);assert.equal(burnt({r:far,ortho:true},0),0);
});

test('two ships whose guns share a shape: it stays while one of them is there, and nothing is left when both have gone',()=>{
 const own=new Set(),r=Object.assign(Object.create(G.Renderer.prototype),{u32:true,meshes:{},ownedTextures:new Set(),gunBatch:()=>null,gl:new Proxy({createBuffer:()=>{const b={};own.add(b);return b;},deleteBuffer:b=>{if(b)assert.ok(own.delete(b),'a buffer given back twice');}},{get:(o,k)=>k in o?o[k]:typeof k==='string'&&/^[A-Z0-9_]+$/.test(k)?k:()=>({})})});
 const b=hull();place(b,'quad500',200,0);const A=G.fleetGeometry(guns()),D=structuredClone(plainGeo(G.fleetGeometry(b)));const count=x=>{const o={};for(const m of Object.values(x.meshes))if(m.stand)o[m.geo.shape]=(o[m.geo.shape]||0)+1;return o;},users=()=>Object.fromEntries([...r.gunShapes].map(([k,e])=>[k,e.users])),ca=count(A),cb=count(D);
 r.loadFleet('a',A);assert.deepEqual(users(),ca);const before=own.size;r.loadFleet('b',D);for(const k of Object.keys(cb)){assert.ok(ca[k],'the same shape');assert.equal(users()[k],ca[k]+cb[k]);}
 const m=r.fleetCache.get('b').meshes[D.guns[0].mesh],twin=r.fleetCache.get('a').meshes[A.guns.find(g=>A.meshes[g.mesh].geo.shape===m.shape).mesh];assert.equal(m.pos,twin.pos,'one set of buffers');assert.equal(D.meshes[D.guns[0].mesh].geo,A.meshes[A.guns.find(g=>A.meshes[g.mesh].geo.shape===m.shape).mesh].geo,'and one of the points on the page');
 r.pruneFleet(new Set(['b']));assert.deepEqual(users(),cb);assert.ok(own.has(m.pos)&&own.size<before);r.loadFleet('a',A);assert.deepEqual(users(),{...ca,...Object.fromEntries(Object.keys(cb).map(k=>[k,ca[k]+cb[k]]))});
 r.pruneFleet(new Set());assert.equal(r.gunShapes.size,0);assert.equal(own.size,0,own.size+' buffers left');
 function plainGeo(g){return {...g,rig:null};}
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

test('a triangle that is there twice goes once, but not where the two are of different parts',()=>{
 const g=new G.Geo(8);for(const p of [[0,0,0],[0,0,4],[4,0,0]])g.v(...p,0,1,0,0,0,[90,90,90],255);g.tri(0,1,2);g.tri(1,2,0);
 for(const [label,left]of [[null,1],[[1,1],1],[[1,2],2]])assert.equal(G.leanGeo(g,{label}).geo.ni/3,left,JSON.stringify(label));
});

test('a mesh that goes under two names becomes leaner once, and the parts that lie in it by either name keep their own faces',()=>{
 const g=new G.Geo(256),wall=(z,n)=>{for(let i=0;i<n;i++)for(let j=0;j<4;j++){const s=g.n;for(const p of [[i,z,j],[i,z,j+1],[i+1,z,j+1],[i+1,z,j]])g.v(...p,0,1,0,p[0]/48,p[2]/48,[90,90,90],255);g.tri(s,s+1,s+2);g.tri(s,s+2,s+3);}};
 wall(0,6);const first=g.ni;wall(9,10);const geo={n:g.n,ni:g.ni,pos:g.pos.slice(0,g.n*3),nor:g.nor.slice(0,g.n*3),uv:g.uv.slice(0,g.n*2),col:g.col.slice(0,g.n*4),idx:g.idx.slice(0,g.ni),bounds:null};
 const model={bounds:[0,0,0,10,9,4],meshes:{plate:{geo,tex:'hull'},refStruct:{geo,tex:'none'}},parts:[{id:1,spans:{plate:[[0,first]]}},{id:2,spans:{refStruct:[[first,g.ni-first]]}}],links:null};G.leanModel(model);
 const now=model.meshes.plate.geo;assert.equal(model.meshes.refStruct.geo,now,'still one mesh');assert.ok(now.ni<geo.ni/8,`${now.ni/3} of ${geo.ni/3} faces`);
 for(const [part,name,height,size]of [[model.parts[0],'plate',0,24],[model.parts[1],'refStruct',9,40]]){let m2=0;assert.deepEqual(Object.keys(part.spans),[name]);for(const [from,n]of part.spans[name])for(let i=from;i<from+n;i+=3){m2+=area(now,i);for(let k=0;k<3;k++)assert.equal(now.pos[now.idx[i+k]*3+1],height);}assert.ok(Math.abs(m2-size)<1e-6,`part ${part.id}: ${m2} m²`);}
 assert.equal(model.parts.reduce((n,p)=>n+Object.values(p.spans)[0].reduce((k,q)=>k+q[1],0),0),now.ni,'every face is of one of the two');
});

test('a model that is only looked at comes without figures and without a map of its hull, with the guns that share their shape',async()=>{
 const got=[],scope={postMessage:m=>{if(m.type!=='ready')got.push(structuredClone(m));}};E.listenWorker(scope);const design=plain(C.serialize(guns()));
 for(const [id,picture]of [[901,true],[902,false]]){scope.onmessage({data:{type:'fleet',id,design,picture}});let m;for(let i=0;i<6000&&!m;i++){m=got.find(q=>q.id===id&&(q.type==='fleet'||q.type==='error'));if(!m)await new Promise(r=>setTimeout(r,10));}assert.equal(m?.type,'fleet',m?.message);
  const still=m.geometry.guns.map(g=>m.geometry.meshes[g.mesh]);assert.equal(still.length,6);assert.equal(new Set(still.map(q=>q.geo)).size,3,'three shapes: one of them painted');for(const q of still)assert.ok(q.stand&&q.geo.shape);
  assert.equal(m.geometry.radial,undefined);assert.equal(!!m.radial,!picture,'the map of the hull');assert.equal(!!m.profile,!picture,'its figures in a battle');}
});

test('what a battle measures on a ship is measured on all of its points: its map, what it stands on, how it falls and breaks',async()=>{
 const got=[],scope={postMessage:m=>{if(m.type!=='ready')got.push(structuredClone(m));}};E.listenWorker(scope);let id=100;
 for(const key of ['x_wing_remodel','at_st']){
  const d=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,data.blueprints[key].url)))));C.remount(d,{keepFitPose:true});C.syncCompartments(d);
  const design=plain(C.serialize(d)),ask=async trial=>{const n=++id;scope.onmessage({data:{type:'fleet',id:n,design,trial,statsKnown:true}});for(let i=0;i<9000;i++){const m=got.find(q=>q.id===n&&(q.type==='fleet'||q.type==='error'));if(m){assert.equal(m.type,'fleet',m.message);return m;}await new Promise(r=>setTimeout(r,10));}throw Error('no answer');};
  const model=await ask(false),flown=await ask(true);
  // the same model before a point of it has gone
  const F=G.fleetGeometry(d,d.surfaces?{variants:true,center:model.geometry.center}:{center:model.geometry.center}),whole=d.surfaces?F.model:F,T=[];
  for(const [n,m]of Object.entries(whole.meshes)){if(/^(gen|shield|hyper|hangar|hatchOpen|hatchRay|trialTarget)$|^(turMin|gunFar|gunMin)/.test(n)||!m.geo?.ni)continue;const g=G.standingGeo(m);for(let i=0;i<g.ni;i++)for(let k=0;k<3;k++)T.push(g.pos[g.idx[i]*3+k]);}
  const map=C.hullRadialMap(T,whole.center,model.profile.len),bits=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64');
  for(const m of [model,flown]){assert.equal(m.geometry.radial,undefined,'the page has it once');assert.ok(bits(m.radial.r)===bits(map.r),key+': its map');assert.deepEqual(plain(m.geometry._bodyBox),plain(G.bodyBox(whole)),key+': the box of its body');if(whole.links?.length)assert.deepEqual(plain(m.geometry._bodyKeel),plain(G.bodyKeel(whole)),key+': its underside as it falls');}
  const faces=g=>Object.values(g.meshes).reduce((n,m)=>n+(m.geo?.ni||0)/3,0);assert.ok(faces(model.geometry)<faces(whole),'the model itself is a leaner one');
  // a ship with legs stands on a grid of its lowest points
  const legs={...whole,rig:{...whole.rig,gear:{legs:[{}]}},_bodyUnder:undefined},under=plain(G.bodyUnder({meshes:whole.meshes,links:whole.links}));assert.ok(under.length>20);G.leanModel(legs);assert.deepEqual(plain(G.bodyUnder(legs)),under);
 }
});

test('how far the folded wings of a ship on the ground reach under it is measured on all of their points and kept with both variants',async()=>{
 // a hull with a wing on either side that stands up and folds down past the keel, with a foot at its tip
 const make=turn=>{const s=C.newShip({...C.HULLS.block,L:40,W:12,H:8},'畳む翼','smallcraft');C.ensurePrimaryHull(s,{newDesign:true});const [cx,cy]=s.parts[0].c;for(const z of [1,-1]){const id=s.nextId++,foot=s.nextId++,box={taper:0,form:'box',yaw:0,offsetX:0,offsetZ:0};
   s.parts.push({id:foot,k:'struct',label:'足',c:[cx,cy+14,z*7.5],s:[1,1,1],...box},{id,k:'wing',c:[cx,cy+8,z*7.2],s:[10,.4,14],...box,wing:{thermal:'low',feed:0,reinf:0,foil:true,land:true,axis:'x',stow:turn,open:0,T:4,pivot:[cx,cy+1,z*7.2],members:{parts:[foot],fits:[]}}});}return C.deserialize(plain(C.serialize(s)));};
 const got=[],scope={postMessage:m=>got.push(m)};E.listenWorker(scope);let id=0;const ask=async(d,trial)=>{const n=++id;scope.onmessage({data:{type:'fleet',id:n,design:plain(C.serialize(d)),trial,statsKnown:true}});for(;;){const m=got.find(q=>q.id===n&&(q.type==='fleet'||q.type==='error'));if(m){assert.equal(m.type,'fleet',m.message);return m.geometry;}await new Promise(r=>setTimeout(r,10));}};
 for(const [turn,under]of [[150,true],[20,false]]){const d=make(turn),whole=G.fleetGeometry(d),low=G.foldLow({...whole});assert.equal(whole.landRise.y[8],0);assert.ok(under?low<-3:Math.abs(low)<1e-6,turn+'°: '+low+' m');for(const trial of [false,true])assert.equal((await ask(d,trial))._foldLow,low,turn+'°, '+(trial?'in a trial':'in a battle'));}
});

test('the linkages keep the skin of their drawing in a battle’s model, triangle by triangle, while the walls about them lose their cuts',async()=>{
 const s=C.newShip({L:900,W:300,H:120,plan:'rect',sec:'rect',bowW:1,bowH:1,stern:1},'連接装置');s.parts=[];s.fits=[];s.nextId=1;
 for(const [k,x]of [['linkage26',160],['linkage27',400]]){const e=C.EQUIPMENT[k],size=C.REFERENCE_ASSETS[e.assets[0]].size,top=C.rayEnv(s,[x,1e4,0],[0,-1,0],{}).p[1],r=C.placePart(s,e.k,[x,top+size[1]/2,0],e.s,{...C.equipmentOptions(k)},true);assert.ok(!r.err,r.err);}
 const got=[],scope={postMessage:m=>{if(m.type!=='ready')got.push(structuredClone(m));}};design=plain(C.serialize(s));E.listenWorker(scope);scope.onmessage({data:{type:'fleet',id:900,design,trial:false,statsKnown:true}});
 let model;for(let i=0;i<6000&&!model;i++){const m=got.find(q=>q.id===900&&(q.type==='fleet'||q.type==='error'));if(m){assert.equal(m.type,'fleet',m.message);model=m.geometry;}else await new Promise(r=>setTimeout(r,10));}assert.ok(model,'no answer');
 const F=G.fleetGeometry(C.deserialize(plain(design)),{center:model.center}),face=(g,i)=>{const c=[0,1,2].map(k=>{const v=g.idx[i+k];return [g.pos[v*3],g.pos[v*3+1],g.pos[v*3+2],g.col[v*4],g.col[v*4+1],g.col[v*4+2],g.col[v*4+3]].join();}),o=c.indexOf(c.slice().sort()[0]);return [c[o],c[(o+1)%3],c[(o+2)%3]].join('|');},all=g=>{const m=new Map();for(const x of Object.values(g.meshes)){const q=x.geo;if(!q?.ni||x.stand)continue;for(let i=0;i<q.ni;i+=3){const k=face(q,i);m.set(k,(m.get(k)||0)+1);}}return m;},now=all(model);
 let n=0;for(const p of s.parts){const row=F.parts.find(q=>q.id===p.id);let mine=0;for(const [name,spans]of Object.entries(row.spans)){const g=F.meshes[name].geo;for(const [a,c]of spans)for(let i=a;i<a+c;i+=3){assert.ok(now.get(face(g,i))>0,`${p.skinAsset}: triangle ${i/3} of ${name}`);mine++;}}assert.ok(mine>=1292,p.skinAsset+' '+mine);n+=mine;}
 const count=g=>Object.values(g.meshes).reduce((n,m)=>n+(m.geo?.ni||0)/3,0);assert.ok(n>=2584&&count(model)<count(F),`${count(model)} of ${count(F)} faces`);
});

test('the coarse meshes of the guns count in nothing that is measured on a ship',()=>{
 for(const trial of [true,false]){const F=G.fleetGeometry(guns(),{trial}),less={...F,meshes:Object.fromEntries(Object.entries(F.meshes).filter(([n])=>!/^(turMin|gunFar|gunMin)/.test(n)))};assert.ok(Object.keys(less.meshes).length<Object.keys(F.meshes).length);
  for(const f of ['bodyBox','bodyKeel','bodyUnder'])assert.deepEqual(plain(G[f]({...F})),plain(G[f]({...less})),f);assert.deepEqual(plain(G.wreckParts(F)),plain(G.wreckParts(less)));}
});

test('a finished ship: no point without a place in its texture, faces in 16 bits where they fit, and every part’s surface as it was',()=>{
 const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,data.blueprints.x_wing_remodel.url)))));C.remount(s,{keepFitPose:true});C.syncCompartments(s);const F=G.fleetGeometry(s,{variants:true}).model,per=()=>F.parts.map(p=>Object.entries(p.spans).reduce((o,[n,rows])=>{const g=F.meshes[n]?.stand?null:F.meshes[n]?.geo;if(g)for(const [a,c]of rows)for(let i=a;i<a+c;i+=3)o+=area(g,i);return o;},0));
 const before=per(),faces=()=>Object.values(F.meshes).reduce((n,m)=>n+(m.geo?.ni||0)/3,0),n0=faces();for(const [n,m]of Object.entries(F.meshes))if(m.geo?.uv)for(let i=0;i<m.geo.n*2;i++)assert.ok(Number.isFinite(m.geo.uv[i]),n+': a texture place that is no number');
 G.leanModel(F);const after=per();assert.ok(faces()<n0,`${faces()} of ${n0} faces`);before.forEach((a,i)=>assert.ok(Math.abs(a-after[i])<=1e-4*Math.max(1,a),`part ${F.parts[i].id}: ${after[i]} m², was ${a}`));
 for(const [n,m]of Object.entries(F.meshes))if(m.geo?.ni&&!m.stand&&m.geo.n<65535)assert.equal(m.geo.idx.BYTES_PER_ELEMENT,2,n);
});
