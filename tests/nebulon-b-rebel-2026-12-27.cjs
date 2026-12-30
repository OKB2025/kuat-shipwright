// 2026-12-27 (user「ネピュロンBのJSONを出して、こっちで引き算する」, then with the design attached「これをベースに読み込めるサイズにして」): the New Republic's
// Nebulon-B, the user's own design worked out of the Imperial one, with fewer sides on round things and without the least visible small pieces
// (docs/nebulon-b-rebel-2026-12-27.md).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console:{log(){},warn(){},error:console.error},performance});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,R,F}=vm.runInContext('({C:Core,R:Rts,F:YardFleetData})',cx),near=(a,b,e,what)=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`),copy=v=>JSON.parse(JSON.stringify(v));
const SHIPS={nebulon_b:{faction:'rebel',foe:'empire'}},KEYS=Object.keys(SHIPS),file={},ship={};
for(const k of KEYS){file[k]=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples/'+k+'.json.gz'))));ship[k]=C.deserialize(copy(file[k]));}

test('the design is parts and structures of its own and guns of the weapon list: seven turrets',()=>{
 const line=read('js/app.js').split('\n').find(l=>l.startsWith('const WEAPONS = ['));
 for(const k of KEYS){const d=file[k];assert.equal(d.faction,SHIPS[k].faction);assert.equal(F.designs[k].faction,SHIPS[k].faction);
  const n={};for(const f of d.fits){n[f.k]=(n[f.k]||0)+1;assert.equal(!!C.FITS[f.k].catalogHidden,false,f.k);assert.ok(line.includes("'"+f.k+"'")||C.STRUCTURE_GUN_KEYS.includes(f.k),f.k+' is in the weapon list');}
  assert.deepEqual(n,{twinL500MT:3,pd:4});assert.ok(d.parts.every(p=>!p.skinAsset&&p.form!=='reference'),'no part shows a model of another work');}
});

test('size, speed, hyperdrive and crew of the documentation',()=>{
 const {p,info}=F.designs.nebulon_b;near(p.len,300,.5,'length');near(p.width,59,.5,'width');near(p.height,147,.5,'height');near(info.mass/2.83e6,1,.05,'mass');near(info.hyper,2,.1,'hyperdrive class');near(info.crew,432,25,'crew');near(p.mglt,101.3,1.5,'MGLT');near(p.accel/9.80665*100,1306,40,'acceleration in battle, G');
});

test('it loads: under the 2 MB a design file may have, lighter than the Imperial one, every mesh closed, the bridge windows all there',()=>{
 const d=file.nebulon_b,tris=q=>q.parts.reduce((n,p)=>n+(p.mesh?p.mesh.f.reduce((m,f)=>m+f.length-2,0):0),0),imp=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples/nebulon_b_imperial.json.gz'))));
 assert.ok(JSON.stringify(d).length<1.2e6);assert.ok(tris(d)<50000&&tris(d)<tris(imp),tris(d)+' triangles');
 for(const p of d.parts){if(!p.mesh)continue;const e=new Set();for(const f of p.mesh.f)f.forEach((a,i)=>e.add(a+'_'+f[(i+1)%f.length]));for(const k of e){const [a,b]=k.split('_');assert.ok(e.has(b+'_'+a),p.label+' is closed');}}
 const boxes=l=>d.parts.filter(p=>p.label===l).reduce((n,p)=>n+p.mesh.v.length/8,0);assert.deepEqual(['艦橋・窓','連結部・通路の窓','医療区画の窓','砂色の区画の窓'].map(boxes),[14,0,0,0]/* 2026-12-28 expectation changed (user「窓をパーツとしてつけてる可能性があるので直して。」, docs/ship-windows-2026-12-28.md): the window parts but the bridge's are off, the game draws the windows; it was [14,21,24,12] */);
});

const setup=(k,foe,km)=>{const w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[k,foe].map(q=>({...copy(F.designs[q]),key:q,name:q})),sides:[{faction:SHIPS[k].faction,ai:false},{faction:SHIPS[k].foe,ai:false}],
  fleets:[[{design:k,air:[],ground:[],troops:0}],[{design:foe,air:[],ground:[],troops:0}]]}),U=[...w.units.values()],home=w.sector.systems.findIndex(s=>s.gal==='kuat');
 for(const u of U){const g=[...w.groups.values()].find(q=>q.units.includes(u.id));Object.assign(g,{sys:home,transit:null,inbound:null,order:{type:'hold'}});Object.assign(u,{sys:home,pos:[(u.side?1:-1)*km*500,0,0],velocity:[0,0,0],yaw:u.side?Math.PI:0,warp:null,jump:null});}
 return {w,a:U.find(u=>u.side===0),b:U.find(u=>u.side===1)};};

test('in the menu\'s fleet battle its main guns fire and hit',()=>{
 for(const k of KEYS){const {w,a,b}=setup(k,'gozanti',6);let fired=0;for(let t=0;t<120&&!b.dead;t+=.25){a.order={...a.order,type:'attack',target:b.id,fire:true};R.tick(w,.25);fired+=a.gunFiredTT||0;}assert.ok(fired>0,k+' fired');assert.ok(a.dmgDone>0,k+' hit');}
});
