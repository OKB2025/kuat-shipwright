'use strict';
// 2026-12-30 The sun (docs/sun-look-2026-12-30.md): how many there are and where, what stands before them, what the air makes of their light, and what is drawn for them when. The pictures themselves need a real WebGL.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(read(f),cx,{filename:f});
const G=vm.runInContext('Gfx',cx),app=read('js/app.js'),gfx=read('js/gfx.js'),plain=v=>JSON.parse(JSON.stringify(v)),near=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<=e,`${a} vs ${b}`);
const run=s=>vm.runInContext(s,cx);run('const C=Core,tv={scale:Core.mul},trial={sysKey:"rts",P:[0,6000000,0]};');{const a=app.indexOf('const SYSTEMS={};'),b=app.indexOf('function trialDust()',a);assert.ok(a>=0&&b>a);run(app.slice(a,b));}
{const a=app.indexOf('function voySysDesc('),b=app.indexOf('\nfunction voyWorldLook',a);run(app.slice(a,b)+'\nfunction voyWorldLook(sy){return World.lookOf(sy);}');}

test('a system has as many suns as the table of the scenes names, and only the first gives the light',()=>{
 const n=k=>1+(run(`SYSTEMS[${JSON.stringify(k)}].twins`)?.length||0);
 for(const [k,want] of [['tatooine',2],['endor',2],['toydaria',2],['moncala',2],['ahchto',2],['ruusan',2],['batuu',3],['kuat',1],['coruscant',1],['hoth',1],['bespin',1]])assert.equal(n(k),want,k);
 for(const g of plain(run('Galaxy.SYSTEMS.map(g=>g.key)')))assert.equal(n(g),Math.max(1,run(`Rts.sceneForKey(${JSON.stringify(g)},1).background.filter(b=>b.type==="star").length`)),g);
 const all=plain(G.sunsOf(run('trial.sysKey="tatooine",trialPlanet()'))),sun=plain(run('SYSTEMS.tatooine.sun'));assert.equal(all.length,2);all[0].dir.forEach((v,i)=>near(v,sun[i]));assert.ok(!all[0].twin&&all[1].twin);
 const apart=Math.acos(all[0].dir.reduce((s,v,i)=>s+v*all[1].dir[i],0));assert.ok(apart>all[0].ang+all[1].ang+.01&&apart<.2,'they stand clear of one another: '+apart);assert.ok(all[1].color[2]<all[1].color[0]);
});
test('a star of its own keeps its size and colour; where nothing is said it is as large as it was',()=>{
 const anza=plain(G.sunsOf(run('trial.sysKey="abregado",trialPlanet()')))[0];assert.equal(anza.ang,.13);assert.deepEqual(anza.color,[1,.16,.05]);
 const kuat=plain(G.sunsOf(run('trial.sysKey="kuat",trialPlanet()')))[0];assert.equal(kuat.ang,.0118);assert.deepEqual(kuat.color,[1,1,1]);
});
test('the kinds of star the strategic map names are the ones the sky knows; a named world keeps its own sun',()=>{
 const w=run('__w={sector:Rts.makeSector("kuat",13)},__w'),kinds=run('Object.keys(STAR_KINDS)');let seen=0;
 for(const s of w.sector.systems){assert.ok(kinds.includes(s.star),s.star);cx.__id=s.id;const d=run('voySysDesc(__w,__id)');if(s.planet?.gal&&run(`!!SYSTEMS[${JSON.stringify(s.planet.gal)}]`)){assert.deepEqual(plain(d.star??null),plain(run(`SYSTEMS[${JSON.stringify(s.planet.gal)}].star`)));continue;}
  const k=plain(run(`STAR_KINDS[${JSON.stringify(s.star)}]`));if(!k)assert.equal(d.star,null);else{assert.deepEqual([d.star.ang,plain(d.star.color)],[k.ang,k.color]);seen++;}}
 assert.ok(seen>3);const a=k=>run(`STAR_KINDS[${JSON.stringify(k)}].ang`);assert.ok(a('赤色矮星')>a('橙色矮星')&&a('橙色矮星')>.0118&&a('白色星')<.0118&&a('青色巨星')<a('白色星'),'the cooler, the larger in the sky');
});
test('a planet or a moon before the sun takes its light away, and the air at the edge reddens it',()=>{
 const R=6e6,ball={center:[0,0,-2*R],radius:R,airy:1},lim=Math.asin(.5),at=a=>plain(G.sunClear([Math.sin(a),0,-Math.cos(a)],.0118,[0,0,0],[ball]));
 assert.equal(at(0).clear,0);assert.equal(at(lim-.02).clear,0);near(at(lim).clear,.5,1e-6);assert.equal(at(lim+.02).clear,1);
 const edge=at(lim+.003).tint,far=at(lim+.3).tint;assert.ok(edge[0]>edge[1]&&edge[1]>edge[2]&&edge[2]<.6);far.forEach(v=>near(v,1,1e-3));
 assert.equal(plain(G.sunClear([0,0,1],.0118,[0,0,0],[ball])).clear,1);
});
test('a low sun lights the ground and what stands on it orange, a high one as before, by one rule in the page and in the shaders',()=>{
 for(const s of [.25,.4,1])assert.deepEqual(plain(G.sunLow(s)),[1,1,1].map(Math.exp.bind(null)).map(()=>1));const l=G.sunLow(0);assert.ok(l[0]>.85&&l[1]<l[0]*.7&&l[2]<l[1]*.5);
 assert.match(gfx,/vec3 lowSun\(vec3 up,vec3 sun\)\{float t=clamp\(1\.0-dot\(up,sun\)\/0\.25,0\.0,1\.0\);return exp\(-vec3\(0\.10,0\.67,1\.70\)\*t\*t\);\}/);assert.match(gfx,/\[\.10, \.67, 1\.70\]\.map\(k => Math\.exp\(-k \* t \* t\)\)/);
 assert.equal((gfx.match(/uSunCol\*vec3\((1\.72,1\.62,1\.46|2\.05,1\.86,1\.58)\)/g)||[]).length,0,'every light on the ground goes by it');
 const look=(s,air)=>plain(G.Renderer.prototype.pickLook.call({},{fleet:[],planet:{sun:[Math.sqrt(1-s*s),s,0]},ground:{P:[0,6e6,0],R:6e6,air}}).C1);
 const high=look(.5,1),low=look(.02,1),space=look(.02,0);assert.ok(low[2]/low[0]<high[2]/high[0]*.5);assert.deepEqual(space,look(.5,0));
});
// a renderer without a picture: what is drawn, in order
function rig({post=true,seen=true,scale=1}={}){
 const log=[],u=new Proxy({},{get:(_,k)=>k}),vals={},P=n=>({p:n,u,a:{aP:0}}),gl=new Proxy({},{get:(_,k)=>k==='drawArrays'?()=>log.push({p:gl0.prog,...JSON.parse(JSON.stringify(vals))}):k==='useProgram'?p=>{gl0.prog=p;}:/^uniform/.test(k)?(n,...v)=>{vals[n]=v.length===1&&v[0]?.length?Array.from(v[0]):v;}:k==='createBuffer'?()=>({}):/^[a-z]/.test(k)?()=>{}:k}),gl0={prog:null};
 const r=Object.create(G.Renderer.prototype);Object.assign(r,{gl,canvas:{width:1280,height:720},cam:{fov:.72,r:100},renderScale:scale,rayTime:7,psun:{disc:P('disc'),seen:P('seen')},_sunSeen:seen,_post:post?{t:1,w:1280,h:720}:null});
 const f=1/Math.tan(.36),V=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],VP=[f*720/1280,0,0,0,0,f,0,0,0,0,-1,-1,0,0,-2,0];return {r,log,m:{V,VP,eye:[0,0,0]}};
}
test('one square for each sun in view, none for one behind the eye, and the glare after the last pass where it can ask the picture',()=>{
 const q={sun:[.1,0,-1],star:null,twins:[{off:[.08,0],ang:.0085,color:null}]};let a=rig();a.r.drawSuns(a.m,q,[]);assert.deepEqual(a.log.map(x=>x.p),['disc','disc']);assert.ok(a.log.every(x=>x.uHalo[3]===0),'no glare yet');a.r.drawGlare(a.m,a.r._post);assert.deepEqual(a.log.map(x=>x.p),['disc','disc','seen','seen']);assert.ok(a.log[2].uHalo[3]>.5);
 a=rig({post:false});a.r.drawSuns(a.m,q,[]);assert.equal(a.log.length,2);assert.ok(a.log[0].uHalo[3]>.5,'without the picture beside the canvas the glare goes with the sun, behind the ships');assert.equal(a.r._suns,null);
 a=rig({seen:false});a.r.drawSuns(a.m,q,[]);assert.ok(a.log[0].uHalo[3]>.5);
 a=rig();a.r.drawSuns(a.m,{sun:[0,0,1]},[]);a.r.drawGlare(a.m,a.r._post);assert.equal(a.log.length,0);
 a=rig();a.r.drawSuns(a.m,{sun:[0,0,-1]},[{center:[0,0,-100],radius:40}]);a.r.drawGlare(a.m,a.r._post);assert.equal(a.log.length,0,'behind a planet: neither the sun nor its glare');
});
test('a device that is short of time draws no grain and a smaller glare; the zoom shows the surface',()=>{
 const q={sun:[0,0,-1]},one=o=>{const a=rig(o);if(o.fov)a.r.cam.fov=o.fov;a.r.drawSuns(a.m,q,[]);a.r.drawGlare(a.m,a.r._post);return a.log;},full=one({}),poor=one({scale:.55}),zoom=one({fov:.247});
 assert.equal(poor[0].uPx[3],0);assert.ok(full[0].uPx[3]>.3);assert.ok(poor[1].uSize[0]<full[1].uSize[0]*.6);assert.ok(Math.max(...zoom[0].uC)<Math.max(...full[0].uC)*.75,'the eye closes down');assert.ok(zoom[0].uPx[0]>30);
});
test('near the horizon the sun is flatter, redder and cut by it',()=>{
 const at=s=>{const a=rig({}),d=[0,0,-1],up=[0,Math.sqrt(1-s*s),-s];a.r.drawSuns(a.m,{sun:d},[],{up,h:10,R:6e6,air:1});return a.log[0];},hi=at(.5),lo=at(.01);
 assert.ok(lo.uC[2]/lo.uC[0]<.3&&hi.uC[2]/hi.uC[0]>.95);assert.ok(lo.uFlat[2]>.12&&hi.uFlat[2]<.001);near(lo.uHor[2],.01,1e-9);assert.ok(lo.uHor[3]<0&&lo.uHor[3]>-.01);
});
test('the planets and the ground no longer paint a sun of their own',()=>{
 const fs=(a,b)=>{const i=gfx.indexOf(a);return gfx.slice(i,gfx.indexOf(b,i));},P=fs('const FS_PLANET','const GROUND_SHADOWS'),Q=fs('const FS_GROUND','const FS_HYPER');for(const s of [P,Q])assert.doesNotMatch(s,/0\.99990|sd\)?,900|uStar/);
 assert.equal((gfx.match(/this\.drawSuns\(/g)||[]).length,2);
});
