// 2026-12-27 A ball gun's size, and the single ball ion cannon (docs/ball-gun-size-2026-12-27.md).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),near=(a,b,r=1e-9)=>assert.ok(Math.abs(a-b)<=Math.abs(b)*r+1e-9,a+' != '+b),spec=(k,scale)=>C.fitSpec({k,p:[0,0,0],a:2,...(scale?{scale}:{})});
test('the single ball ion cannon: the ball of the quad as it is, one barrel with the mouth of four',()=>{
 const A=C.REFERENCE_ASSETS,q=A.capital_ball175_quad_ion,a=A.capital_ball960_single_ion,d=spec('ball960Ion');assert.equal(d.ion,960);assert.equal(d.barrels,1);assert.ok(C.isBallTurret('ball960Ion'));
 near(a.sphereRadiusM,q.sphereRadiusM);assert.equal(a.barrelCenters.length,1);near(a.barrelCenters[0].boreRadiusM**2,4*q.barrelCenters[0].boreRadiusM**2);
 const m=C.decodeReference('capital_ball960_single_ion'),b=a.barrelCenters[0],x=i=>a.c[0]+m.pos[i*3]*a.size[0];assert.equal(m.idx.length,a.faces*3);assert.ok(m.idx.every(i=>i<a.n));
 let front=0,ball=0;for(let i=0;i<a.n;i++){if(i>=b.firstVertex&&i<b.firstVertex+b.vertices)front=Math.max(front,x(i));else ball=Math.max(ball,x(i));}near(front,b.muzzle[0],1e-3);assert.ok(ball<b.muzzle[0]-20,'nothing of the four barrels is left ahead of the ball: '+ball);
 const l=C.decodeReferenceLod('capital_ball960_single_ion');assert.equal(l.idx.length,a.lod.faces*3);assert.ok(l.idx.every(i=>i<a.lod.n));
});
test('which guns take a size, and what goes with it',()=>{
 for(const k of ['ball960Ion','ball175QuadIon','ball175Quad','ball720','quad40Ion','monCal150Ion'])assert.equal(C.gunSizable(k),true,k);for(const k of ['oct40','stl','monCalPD','pd','claser'])assert.equal(C.gunSizable(k),false,k);
 assert.equal(C.gunSizeOf({k:'ball720',scale:99}),C.GUN_SIZE.max);assert.equal(C.gunSizeOf({k:'oct40',scale:3}),1);
 const a=spec('ball960Ion'),b=spec('ball960Ion',3.5),k=3.5**3;near(b.ion,960*k);near(b.boltTT,960*k);near(b.mass,a.mass*k);near(b.power,a.power*k);near(b.fm,a.fm*3.5);near(b.cycle,a.cycle);near(b.gunRule.shotKt,a.gunRule.shotKt*k);assert.ok(b.gunRule.rangeM>a.gunRule.rangeM&&b.traverseDegS<a.traverseDegS);assert.equal(spec('ball960Ion',1),C.FITS.ball960Ion);
});
test('it is placed, saved and loaded at its size, and a gun without one loses it',()=>{
 const s=C.newShip({L:900,W:600,H:200,plan:'rect',sec:'rect'},'x'),h=C.rayEnv(s,[0,900,0],[0,-1,0],{structOnly:true}),r=C.placeFit(s,'ball960Ion',h.p,h.n,false,0,{scale:3.5});assert.ok(!r.err,r.err);const box=C.fitAABB(s.fits[0]);assert.ok(box[5]-box[2]>125&&box[5]-box[2]<135,'130 m across');
 const t=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s)))),q=(t.ship||t).fits[0];assert.equal(q.scale,3.5);q.k='oct40';C.syncCompartments(t.ship||t);assert.equal(q.scale,undefined);
 const S=C.computeStats(s),p=C.fleetProfile(S,'x',s),u=C.fleetUnit('a','x',p,0);near(C.fleetIonShotTT(u),41160,1e-4);
});
test('at 3.5 times it neutralizes an Imperial Star Destroyer under a full field at 400 km with one shot, and at 1,000 km it does not',()=>{
 const g=spec('ball960Ion',3.5),R=144*(1+Math.sqrt(g.gunRule.r24BarrelM/20))*4/* km, the sheet's own speed × 4 s */,hit=km=>{const u=C.fleetUnit('t','imperial2',JSON.parse(fs.readFileSync(path.join(root,'data/examples/imperial2/combat.json'))).p,1),J=g.ion*.7/* Rts.RULES.damage */*C.TT/(1+(km/R)**2);C.shieldReceive(u,{ionJ:J,energyJ:J,hit:{}},{time:0,rand:()=>.5,ev(){},out(){},sunk(){}});
  const live=k=>u.p.modules.reduce((n,m,i)=>n+(m.k===k&&!(k==='weapon'&&m.pd)?u.mods[i]:0),0);return {guns:live('weapon'),engines:live('engine'),out:u.out};};
 const a=hit(400),b=hit(1000);assert.equal(a.guns,0);assert.equal(a.engines,0);assert.equal(a.out,null,'its power stays on');assert.ok(b.engines>0&&b.guns>0);
});
test('the size control and its English',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');assert.match(app,/function gunSizeControls\(/);assert.equal(app.split('C.gunSizable?.(k)?{scale:st.gunSize}').length,4,'the ghost, the check and the placement');
 const w=vm.createContext({navigator:{language:'en-US'}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),w,{filename:f});const T=x=>{w.x=x;return vm.runInContext('KSI18n.t(x)',w);};
 for(const x of ['960TT 単装ボールイオン砲','砲の大きさ','3.5 倍 · 砲室の幅 130 m · 1 斉射 41,160 TT',C.FITS.ball960Ion.desc])assert.doesNotMatch(T(x),/[ぁ-んァ-ヶ一-龠]/,T(x));
});
