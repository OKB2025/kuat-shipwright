'use strict';
/* 2026-12-23 #203 (user「車両に窓は作られないようにして」): the renderer draws windows on hull walls by itself (lit ports and dark slots) and light points on faces of .3 m of armor or less. A ground
   vehicle gets none of them, whatever its file says; a ship and a craft keep theirs. docs/vehicle-design-2026-12-22.md */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const cx=vm.createContext({console,navigator:{language:'en-US'},window:{},document:undefined,performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(read(f),cx,{filename:f});
const text=vm.createContext({console,navigator:{language:'en-US'}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),text,{filename:f});const en=s=>vm.runInContext('KSI18n.t('+JSON.stringify(s)+')',text);
const C=vm.runInContext('Core',cx),G=vm.runInContext('Gfx',cx),plain=v=>JSON.parse(JSON.stringify(v)),app=read('js/app.js'),gfx=read('js/gfx.js');
const box=(cls,L=20,o={})=>{const s=C.newShip({...C.HULLS.block,L,W:7.3,H:6},'Box',cls);s.armor={hull:.1,cit:0};C.ensurePrimaryHull(s,{newDesign:true});C.enableSurfaceMode(s,true,{report:false});Object.assign(s,o);s._cache=null;return s;};

test('a vehicle has no lights, whatever its file says; a ship and a craft have the ones chosen for them',()=>{
 for(const lights of [undefined,'white','blue','warm','off'])for(const L of [6.4,20,140]){const v=box('vehicle',L,lights?{lights}:{});assert.equal(C.shipClassOf(v).id,'vehicle');assert.equal(C.hullLights(v),'off',L+' m '+lights);
  const saved=C.deserialize(plain(C.serialize(v)));assert.equal(C.hullLights(saved),'off');assert.equal(saved.lights,v.lights,'the file keeps what was chosen, should the design become a ship');}
 for(const [cls,L] of [['corvette',140],['starfighter',12]])for(const lights of [undefined,'blue','off'])assert.equal(C.hullLights(box(cls,L,lights?{lights}:{})),lights,cls);
 assert.equal(C.hullLights(box('vehicle',301,{lights:'warm'})),'warm','over 300 m it counts as a ship everywhere');assert.equal(C.hullLights(null),undefined);
});
test('thinly plated faces of a vehicle carry no light points; the same body as a craft does',()=>{
 const craft=box('starfighter'),v=box('vehicle');assert.ok(G.thinArmorLights(craft).length>0,'the check sees lights on the craft');assert.equal(G.thinArmorLights(v).length,0);
 // the drawn surfaces are kept by a key: the class is in it, or a vehicle would be drawn with the craft's points
 const ports=s=>{const g=G.meshSurfaceLayers(s).surfaceDevices;let n=0;for(let i=0;i<g.n;i++)if(g.col[i*4+3]===253)n++;return n;};
 const same=box('starfighter');assert.ok(ports(same)>0);same.shipClass='vehicle';assert.equal(ports(same),0,'the same design made a vehicle');same.shipClass='starfighter';assert.ok(ports(same)>0,'and back');
});
test('a vehicle goes into the trial and the battles without lights',()=>{
 const of=cls=>{const s=box(cls,20,{lights:'blue'});const S=C.computeStats(s);return G.fleetGeometry(s,{stats:S}).lights;};assert.equal(of('vehicle'),'off');assert.equal(of('starfighter'),'blue');
});
test('every drawing takes the lights from the one rule, and a vehicle’s screens do not offer them',()=>{
 for(const [name,t] of [['app.js',app],['gfx.js',gfx]])assert.doesNotMatch(t.replace(/seg\('yardlights',\[.*?\],ship\.lights\|\|'white'\)/g,'').replace(/ship\.lights=d\.yardlights/g,''),/\bship\.lights\b/,name+' reads the setting only in the choice itself');
 assert.equal((app.match(/lights:C\.hullLights\(ship\)/g)||[]).length,2);assert.match(app,/shipClassOf\(ship\)\.id==='vehicle'\?''[^`]*`<p class="field-label">窓明かり/);
 const note=app.match(/<p class="note">スキンと形状は変わりません。[^<]*<\/p>/)[0],shown=v=>vm.runInNewContext('`'+note+'`',{C:{shipClassOf:()=>({id:v})},ship:{}}).replace(/<[^>]*>/g,'');
 assert.match(shown('corvette'),/光点/);assert.doesNotMatch(shown('vehicle'),/光点/);for(const v of ['corvette','vehicle'])assert.doesNotMatch(en(shown(v)),/[\u3040-\u30ff\u3400-\u9fff]/);
});
