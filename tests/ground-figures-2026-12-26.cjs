'use strict';
/* 2026-12-26 (user「抽象的な地上作戦を実際の地上での動きに繋げて、AT-ATとAT-STを使い、兵員は軽く描写」): the light figures of the ground battle (Gfx.FIGURES, view.setFigures) and a flap door that swings with its
   opening in the fleet view (until then it jumped between four set angles). What they look like was checked in pictures; here are the solids, the packing, the draws and the turn of the leaf. */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),x=vm.createContext({console,performance});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',x),F=G.FIGURES,N=G.FIGURE_STRIDE,W=G.FIGURE_VERTEX,near=(a,b,e=1e-6,m='')=>assert.ok(Math.abs(a-b)<=e,`${m}: ${a} vs ${b}`);
const BUDGET={trooper:[60,140],droid:[60,140],walker4:[120,260],walker6:[120,260],walker2:[120,260],tank:[60,260],carrier:[110,260],wheeled:[60,350],speeder:[60,260],fort:[60,260],keep:[60,320],orbitgun:[200,700],shielddish:[200,700],battery:[60,260],flak:[60,320],shuttle:[60,260],mast:[12,80],tree:[40,120],rock:[30,90],block:[40,120],rope:[10,40]/* 2026-12-30 men go down it */,aat:[110,260],mtt:[110,260],hoop:[110,260],orb4:[110,260],crab:[110,260],tridroid:[110,260],tx130:[110,260],scout2:[110,260],bike:[110,260],atte:[110,260],atap:[110,260],gun4:[110,260],spha:[110,260]},LEGS={trooper:2,droid:2,walker4:4,walker6:6,walker2:2,orb4:4,crab:4,tridroid:3,scout2:2,atte:6,atap:3,gun4:4,spha:12},FLOATS=['tank','carrier','speeder','aat','mtt','tx130','bike'];

test('every figure is a low solid in its unit box with its normals outward, within its budget of triangles',()=>{
 assert.deepEqual([...Object.keys(F)].sort(),Object.keys(BUDGET).sort());assert.equal(N,20);assert.equal(W,12);
 for(const [k,[lo,hi]] of Object.entries(BUDGET)){const m=F[k];assert.equal(F[k],m,'made once');assert.ok(m.tris>=lo&&m.tris<=hi,`${k}: ${m.tris} triangles`);assert.equal(m.data.length,m.n*W);assert.equal(m.n,m.tris*3);assert.equal(m.size.length,3);assert.ok(m.size.every(v=>v>.4&&v<30));
  const min=[9,9,9],max=[-9,-9,-9];let area=0;const sum=[0,0,0];
  for(let i=0;i<m.data.length;i+=W*3){const P=[0,1,2].map(j=>[...m.data.subarray(i+j*W,i+j*W+3)]),M=P.map(p=>p.map((v,q)=>v*m.size[q])),c=C.cross(C.sub(M[1],M[0]),C.sub(M[2],M[0])),l=C.len(c);area+=l;c.forEach((v,q)=>{sum[q]+=v;});
   for(let j=0;j<3;j++){const v=m.data.subarray(i+j*W,i+j*W+W);assert.ok(v.every(Number.isFinite));for(let q=0;q<3;q++){min[q]=Math.min(min[q],v[q]);max[q]=Math.max(max[q],v[q]);}assert.ok(v[3]>0&&v[3]<=1&&v[7]>=0&&v[7]<=1,'shade and share of the colour');near(Math.hypot(v[4],v[5],v[6]),1,1e-5,k+' normal');
    // The normal is the unit box's: taken to the figure's own size it stands on the side the corners go round.
    const n=C.norm([v[4]/m.size[0],v[5]/m.size[1],v[6]/m.size[2]]);assert.ok(C.dot(n,c)/l>.9999,k+' winding');}}
  if(FLOATS.includes(k))assert.ok(min[1]>.05&&min[1]<.3,k+' floats close over the ground');else near(min[1],0,k==='wheeled'?.02:1e-6,k+' stands on the ground');near(max[1],1,1e-6,k+' top');for(const q of [0,2]){assert.ok(min[q]>=-.5-1e-6&&max[q]<=.5+1e-6,k);assert.ok(max[q]-min[q]>.5,k+' fills its box');}
  // Only sides that nobody sees are left out (soles, joints inside another part): the rest closes.
  assert.ok(C.len(sum)/area<.16,`${k}: open by ${(C.len(sum)/area).toFixed(3)}`);assert.ok(m.lo.length===24&&m.hi.length===24&&m.away.length===32);}
 // Of the sizes that they stand in for.
 near(F.trooper.size[1],1.85,.01);near(F.walker4.size[0],27.4,.1);near(F.walker4.size[1],22.7,.1);near(F.walker4.size[2],10.7,.1);near(F.walker2.size[1],9.1,.05);
 // The Clone Wars machines: length, height, width of their designs (the two longest at half of them).
 for(const [k,S] of Object.entries({aat:[9.76,5.13,7.79],mtt:[15.52,6.17,5.32],hoop:[8.95,8.35,10.66],crab:[3.33,2,4.47],tx130:[8.36,3.28,6.04],scout2:[2.53,3.79,1.48],bike:[4.08,1.5,1.26],atte:[22.1,10.2,12.95],atap:[15.27,11.3,10.27],gun4:[15.64,7.48,8.11],spha:[29.73,12.46,12.59]}))S.forEach((v,q)=>near(F[k].size[q]/v,1,.1,k+' size'));
});

test('its legs hang from its hips, step in turn and carry it on without sliding',()=>{
 for(const [k,m] of Object.entries(F)){assert.equal(m.legs.length,LEGS[k]||0,k);const seen=new Set();
  for(let i=0;i<m.data.length;i+=W){const [px,py]=m.data.subarray(i,i+3),[off,amp,hip,bend]=m.data.subarray(i+8,i+12);if(!(amp>0)){near(hip,m.hip,1e-6,k+' body');assert.ok(bend===0);continue;}
   const l=m.legs.findIndex(q=>Math.abs(q.off-off)<1e-5&&Math.abs(q.amp-amp)<1e-6);assert.ok(l>=0,k+' leg');near(hip,m.legs[l].hip,1e-6,k+' hip');seen.add(l);assert.ok(py<=hip+.1,`${k}: a leg ends at its hip (${py} under ${hip})`);assert.ok(Math.abs(px)<=.5);}
  assert.equal(seen.size,new Set(m.legs.map(q=>q.off)).size,k+': every leg is drawn');if(!m.legs.length){assert.equal(G.figureStep(k),0);continue;}
  const c=m.legs.map(q=>Math.cos(q.off)),s=m.legs.map(q=>Math.sin(q.off));near(c.reduce((a,b)=>a+b),0,1e-9,k+' steps in turn');near(s.reduce((a,b)=>a+b),0,1e-9);near(m.legs.reduce((a,q)=>a+q.z,0),0,1e-6,k+' left and right');
  // The foot on the ground goes back by 2 × hip × tan(amp) in half a round, the other foot in the other half.
  for(const [H,w] of [[m.size[1],1],[m.size[1]*2,.5]])near(G.figureStep(k,H,w),4*m.hip*H*Math.tan(m.legs[0].amp*w),1e-9,k);near(G.figureStep(k),G.figureStep(k,m.size[1],1),1e-12);}
 assert.deepEqual([...F.walker4.legs.map(l=>Math.round(l.off/Math.PI*2))].sort(),[0,1,2,3],'the heavy walker lifts one foot after the other');assert.ok(F.walker4.legs.every(l=>l.hip===F.walker4.hip));
 assert.equal(G.figureStep('nothing'),0);
});

// A graphics context that only keeps what it is asked: buffers, uploads, draws; compiled programs know every name that their text declares.
function stub({instancing=true,lost=false}={}){
 const log={made:0,gone:0,up:[],draws:[],div:new Map(),src:[],programs:0,on:new Set()},live=new Set();let bound=null,prog=null;
 const base={getExtension:n=>n==='ANGLE_instanced_arrays'&&instancing?{vertexAttribDivisorANGLE:(l,d)=>log.div.set(l,d),drawArraysInstancedANGLE:(t,first,n,count)=>log.draws.push({n,count,attribs:log.on.size,shade:/uDark/.test(prog.src)})}:null,isContextLost:()=>lost,
  createBuffer:()=>{log.made++;const b={id:log.made};live.add(b);return b;},deleteBuffer:b=>{assert.ok(live.delete(b),'a buffer is given back once');log.gone++;},bindBuffer:(t,b)=>{bound=b;},bufferData:(t,d)=>{assert.ok(live.has(bound));log.up.push({b:bound,n:d.length,d});},
  createShader:()=>({}),shaderSource:(s,t)=>{s.t=t;},createProgram:()=>({src:''}),attachShader:(p,s)=>{p.src+=s.t;},deleteProgram:()=>{log.programs--;},useProgram:p=>{prog=p;},
  linkProgram:p=>{log.programs++;log.src.push(p.src);const names=k=>[...p.src.matchAll(new RegExp(`${k} (?:float|vec\\d|mat\\d|sampler2D) (\\w+)`,'g'))].map(m=>({name:m[1]}));p.A=names('attribute').filter((a,i,l)=>l.findIndex(q=>q.name===a.name)===i);p.U=names('uniform').filter((a,i,l)=>l.findIndex(q=>q.name===a.name)===i);},
  getShaderParameter:()=>true,getProgramParameter:(p,k)=>k===gl.ACTIVE_UNIFORMS?p.U.length:k===gl.ACTIVE_ATTRIBUTES?p.A.length:true,getActiveUniform:(p,i)=>p.U[i],getActiveAttrib:(p,i)=>p.A[i],getUniformLocation:(p,n)=>({p,n}),getAttribLocation:(p,n)=>p.A.findIndex(a=>a.name===n),
  enableVertexAttribArray:l=>{assert.ok(l>=0,'an attribute that the program has');log.on.add(l);},disableVertexAttribArray:l=>log.on.delete(l)};
 const gl=new Proxy(base,{get:(o,k)=>k in o?o[k]:typeof k==='string'&&/^[A-Z_0-9]+$/.test(k)?k.split('').reduce((a,c)=>(a*31+c.charCodeAt(0))%1e9,7):()=>({})}),r=Object.create(G.Renderer.prototype);
 Object.assign(r,{gl,canvas:{width:800,height:400},cam:{fov:.7}});return {r,log,live};
}
const batch=(m,n,size=n)=>({m,n,d:new Float32Array(size*N).fill(.5)}),frame={VP:new Float32Array(16),eye:[0,3,9]},R=6.2e6,ground=(sun,kind=4)=>({ground:{P:[0,R,0],R,sun,kind,a:[1,0,0],b:[0,0,1],uv:[0,0],air:1}});

test('a list is one upload for each batch and one draw for each batch, with a second one for the shadows while the sun is up',()=>{
 const {r,log}=stub();r.look=null;r.setFigures([batch('trooper',600),batch('droid',300,400),batch('nobody',5),batch('tank',0),batch('fort',9,3),{m:'mast',n:2}]);
 assert.deepEqual(log.up.map(q=>q.n),[600*N,300*N,3*N],'as many as there are, never more than there is room for');assert.equal(log.up[0].d.buffer===undefined,false);assert.equal(r.figs.n,3);
 r.drawFigures(frame,ground([0,.6,.8]));const own=log.draws.filter(d=>!d.shade),shade=log.draws.filter(d=>d.shade);assert.deepEqual(own.map(d=>[d.n,d.count]),[[F.trooper.n,600],[F.droid.n,300],[F.fort.n,3]]);assert.deepEqual(shade.map(d=>[d.n,d.count]),[[6,600],[6,300],[6,3]]);assert.ok(log.draws.indexOf(shade[2])<log.draws.indexOf(own[0]),'the shadows lie under the figures');
 assert.ok(log.draws.every(d=>d.attribs<=8),'no more attributes than every WebGL has');assert.equal(log.on.size,0,'what it switched on is off again');assert.ok([...log.div.values()].every(v=>v===0),'no divisor stays behind for the next mesh');assert.equal(r.figsDrawn,600*F.trooper.tris+300*F.droid.tris+3*F.fort.tris);
 const made=log.made;log.draws.length=0;r.setFigures([batch('trooper',20)]);r.drawFigures(frame,ground([0,.6,.8]));assert.equal(log.made,made,'the buffers are used again');assert.equal(log.draws.length,2);
 log.draws.length=0;r.drawFigures(frame,ground([.8,-.6,0]));assert.deepEqual(log.draws.map(d=>d.shade),[false],'no shadow when the sun is down');log.draws.length=0;r.drawFigures(frame,{});assert.deepEqual(log.draws.map(d=>d.shade),[false],'nor away from a ground');
 const n=log.up.length;for(const none of [[],null,undefined]){r.setFigures(none);r.drawFigures(frame,ground([0,1,0]));}assert.equal(log.draws.length,1);assert.equal(log.up.length,n);
});
test('they are given back with the world, and nothing goes wrong without instancing or without a context',()=>{
 {const {r,log,live}=stub();r.setFigures([batch('trooper',2),batch('walker4',1)]);r.drawFigures(frame,ground([0,1,0]));assert.equal(live.size,5,'two lists, two models, a square');r.dropFigures();assert.equal(live.size,0);assert.equal(r.figs,null);r.dropFigures();r.setFigures([batch('trooper',2)]);r.drawFigures(frame,ground([0,1,0]));assert.equal(live.size,3,'they come back when asked for');assert.equal(log.programs,2);}
 {const text=String(G.Renderer.prototype.dropWorld);assert.match(text,/this\.dropFigures\(\)/);assert.match(String(G.Renderer.prototype.dispose),/this\.dropWorld\(\);for\(const p of \[this\.pfig,this\.pfigShade\]\)/);}
 {const {r,log}=stub({instancing:false});r.setFigures([batch('trooper',2)]);r.drawFigures(frame,ground([0,1,0]));assert.equal(log.made+log.draws.length,0);}
 {const {r,log}=stub({lost:true});r.setFigures([batch('trooper',2)]);r.drawFigures(frame,{});assert.equal(log.made,0);}
 {const r=Object.create(G.CompatRenderer.prototype);r.setFigures([batch('trooper',2)]);}
});

const flapShip=()=>{const s=C.newShip({L:400,W:200,H:200,assembly:true},'Flap');s.parts=[{id:1,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c:[0,0,0],s:[200,80,40]}];s.fits=[];s.hatches=[];s.nextId=2;C.placePart(s,'hangar',[0,14,20],30,{room:[60,40,12]},false);const p=s.parts.find(q=>q.k==='hangar');
 for(const f of ['top','stbd'])assert.ok(C.setAviationSurfaceMode(s,p,f,'open'),f);C.computeStats(s);for(const h of s.hatches){h.motion='slide';h.open=0;h.door=h.face==='stbd'?'flap':'lr';}return s;};
test('a flap door has one leaf, built shut, that turns about its hinge as Core turns its points, normals and all',()=>{
 const s=flapShip(),geo=G.fleetGeometry(s),side=s.hatches.find(h=>h.face==='stbd'),own=geo.doors.filter(d=>d.hatchId===side.id),flap=C.slidingHatchPanels(s,side)[0].flap;assert.equal(own.length,1);const door=own[0];assert.equal(door.travel,0);assert.deepEqual({...door.flap},{...flap});
 assert.equal(Object.keys(geo.meshes).filter(k=>k.startsWith('slideDoor_'+side.id)).length,1);assert.ok(geo.doors.filter(d=>!d.flap).length===2,'the other door slides as before');
 const yaw=.6,rot=[Math.cos(yaw),0,Math.sin(yaw),0,1,0,-Math.sin(yaw),0,Math.cos(yaw)],turn=(m,v)=>[0,1,2].map(i=>m[i]*v[0]+m[i+3]*v[1]+m[i+6]*v[2]),center=[...geo.center],off=[50,-20,8],b=C.openingBounds(s,side);
 for(const hinge of [flap,{...flap,sign:-1},{u:0,ax:1,u0:3,ax0:-7,sign:1}])for(const o of [0,.13,.5,.77,1]){const q=G.flapPose({rot,off,center},hinge,o);
  for(const p of [[b[0],b[1],b[2]],[b[3],b[4],b[5]],[1,2,3],[0,0,0]]){const want=C.add(off,turn(rot,C.sub(C.flapPoint(p,hinge,o),center))),is=C.add(q.off,turn(q.rot,C.sub(p,q.center)));for(let i=0;i<3;i++)near(is[i],want[i],1e-6,'place');
   const t=[0,1,2].map(i=>q.T[i]*p[0]+q.T[i+4]*p[1]+q.T[i+8]*p[2]+q.T[i+12]),f=C.flapPoint(p,hinge,o);for(let i=0;i<3;i++)near(t[i],f[i],1e-6,'in the model, for the shadows');}
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)near(C.dot(q.rot.slice(i*3,i*3+3),q.rot.slice(j*3,j*3+3)),i===j?1:0,1e-9,'a turn, no stretch');}
});
test('the fleet view turns the leaf with the hatch, step for step, and leaves the next mesh as it was',()=>{
 const s=flapShip(),geo=G.fleetGeometry(s),side=s.hatches.find(h=>h.face==='stbd'),door=geo.doors.find(d=>d.flap),noop=()=>{},gl=new Proxy({},{get:(o,k)=>k in o?o[k]:noop}),r=Object.create(G.Renderer.prototype),drawn=[];
 Object.assign(r,{gl,fleetCache:new Map(),meshes:{},cam:{th:.7,ph:1.2,r:900,target:[0,0,0],fov:.7,near:1,far:9e4},canvas:{width:800,height:400},look:{shadow:false},off:[0,0,0],shTile:null});r.loadFleet('x',geo);const names=Object.keys(geo.meshes).filter(k=>k.startsWith('slideDoor_'+side.id));assert.deepEqual(names,[door.name]);
 r.drawMesh=name=>{if(String(name).startsWith('slideDoor_')||String(name).includes('slideDoor_'))drawn.push({name,off:[...r.off],center:[...(r.modelCenter||[0,0,0])],rot:r.modelRot&&[...r.modelRot]});};for(const k of ['drawLines','drawPoints','drawFaces','drawBars','drawPuffs','setPoints','setLines'])r[k]=noop;
 const seen=[];for(let i=0;i<=20;i++){drawn.length=0;r.drawFleet({VP:new Float32Array(16),eye:[0,0,900]},{fleet:[{key:'x',pos:[7,8,9],rot:null,hatchOpen:.2,hatchOpenById:{[side.id]:i/20}}],mode:'normal'});const leaf=drawn.filter(q=>q.name.includes(door.name));assert.equal(leaf.length,1,'one leaf at '+i/20);
  const q=leaf[0],R3=q.rot||[1,0,0,0,1,0,0,0,1],b=C.openingBounds(s,side),p=[b[0],b[4],door.flap.ax0],v=C.sub(p,q.center),is=C.add(q.off,[0,1,2].map(k=>R3[k]*v[0]+R3[k+3]*v[1]+R3[k+6]*v[2])),want=C.add([7,8,9],C.sub(C.flapPoint(p,door.flap,i/20),geo.center));for(let k=0;k<3;k++)near(is[k],want[k],1e-5,'the free edge');seen.push(is);
  const rest=drawn.filter(q=>q!==leaf[0]);assert.equal(rest.length,2);for(const d of rest){assert.deepEqual(d.center,[...geo.center]);assert.equal(d.rot,null);}assert.ok(!r.modelRot&&!r.modelCenter);r.fleetCache.get('x').doors.reverse();/* the leaf comes first, then last */}
 const step=seen.slice(1).map((p,i)=>C.len(C.sub(p,seen[i])));assert.ok(Math.max(...step)<Math.min(...step)*1.01,'it swings evenly');
});
