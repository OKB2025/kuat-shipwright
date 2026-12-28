'use strict';
/* 2026-12-23 #203 (user「車両に窓は作られないようにして」): the renderer draws windows on hull walls by itself (lit ports and dark slots) and light points on faces of .3 m of armor or less. A ground
   vehicle gets none of them, whatever its file says; a ship and a craft keep theirs. docs/vehicle-design-2026-12-22.md
   2026-12-26 (user, from the filming: the arms of the TIE/D were lit 「スターファイター級も、車両と同じ扱いにする。設計ファイルの設定にかかわらず、窓明かりは常に消灯」): a starfighter goes the vehicle's way. What this
   file expected of one (its lights as chosen, points on its thin plates) is changed to that, on the user's word; the part of the craft that keeps its lights is now a small craft's. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const cx=vm.createContext({console,navigator:{language:'en-US'},window:{},document:undefined,performance});for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(read(f),cx,{filename:f});
const text=vm.createContext({console,navigator:{language:'en-US'}});for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),text,{filename:f});const en=s=>vm.runInContext('KSI18n.t('+JSON.stringify(s)+')',text);
const C=vm.runInContext('Core',cx),G=vm.runInContext('Gfx',cx),plain=v=>JSON.parse(JSON.stringify(v)),app=read('js/app.js'),gfx=read('js/gfx.js');
const box=(cls,L=20,o={})=>{const s=C.newShip({...C.HULLS.block,L,W:7.3,H:6},'Box',cls);s.armor={hull:.1,cit:0};C.ensurePrimaryHull(s,{newDesign:true});C.enableSurfaceMode(s,true,{report:false});Object.assign(s,o);s._cache=null;return s;};

test('a vehicle and a starfighter have no lights, whatever their files say; a ship and a small craft have the ones chosen for them',()=>{
 for(const lights of [undefined,'white','blue','warm','off'])for(const L of [6.4,20,140]){const v=box('vehicle',L,lights?{lights}:{});assert.equal(C.shipClassOf(v).id,'vehicle');assert.equal(C.hullLights(v),'off',L+' m '+lights);
  const saved=C.deserialize(plain(C.serialize(v)));assert.equal(C.hullLights(saved),'off');assert.equal(saved.lights,v.lights,'the file keeps what was chosen, should the design become a ship');}
 for(const lights of [undefined,'white','blue','warm','off']){const x=box('starfighter',12,lights?{lights}:{});assert.equal(C.shipClassOf(x).id,'starfighter');assert.equal(C.hullLights(x),'off','starfighter '+lights);const saved=C.deserialize(plain(C.serialize(x)));assert.equal(C.hullLights(saved),'off');assert.equal(saved.lights,x.lights,'its file is left as it was');}
 for(const [cls,L] of [['corvette',140],['cruiser',500],['smallcraft',20]])for(const lights of [undefined,'blue','off'])assert.equal(C.hullLights(box(cls,L,lights?{lights}:{})),lights,cls);
 assert.equal(C.hullLights(box('vehicle',601,{lights:'warm'})),'warm','over 600 m (2026-12-27; it was 300) it counts as a ship everywhere');
 // The class is the one every screen goes by: a file without one falls to the class of its length, and one drawn out past the fighters is what its length makes it.
 const bare=L=>{const s=box('starfighter',L,{lights:'blue'});delete s.shipClass;return [C.shipClassOf(s).id,C.hullLights(s)];};assert.deepEqual(bare(8),['starfighter','off']);assert.deepEqual(bare(12),['smallcraft','blue']);const long=box('starfighter',90,{lights:'blue'});assert.notEqual(C.shipClassOf(long).id,'starfighter');assert.equal(C.hullLights(long),'blue');assert.equal(C.hullLights(null),undefined);
});
test('thinly plated faces of a vehicle carry no light points; the same body as a small craft does',()=>{
 const craft=box('smallcraft'),v=box('vehicle');assert.ok(G.thinArmorLights(craft).length>0,'the check sees lights on the craft');assert.equal(G.thinArmorLights(v).length,0);assert.equal(G.thinArmorLights(box('starfighter')).length,0,'nor do those of a starfighter');
 // the drawn surfaces are kept by a key: the class is in it, or a vehicle would be drawn with the craft's points
 const ports=s=>{const g=G.meshSurfaceLayers(s).surfaceDevices;let n=0;for(let i=0;i<g.n;i++)if(g.col[i*4+3]===253)n++;return n;};
 const same=box('smallcraft');assert.ok(ports(same)>0);same.shipClass='vehicle';assert.equal(ports(same),0,'the same design made a vehicle');same.shipClass='starfighter';assert.equal(ports(same),0,'made a starfighter');same.shipClass='smallcraft';assert.ok(ports(same)>0,'and back');
});
test('a vehicle and a starfighter go into the trial and the battles without lights',()=>{
 const of=cls=>{const s=box(cls,20,{lights:'blue'});const S=C.computeStats(s);return G.fleetGeometry(s,{stats:S}).lights;};assert.equal(of('vehicle'),'off');assert.equal(of('starfighter'),'off');assert.equal(of('smallcraft'),'blue');
});
test('the TIE/D of the examples is dark, arms and all; the Imperial ships keep their windows; what the files say is not touched',()=>{
 const x=C.buildDesign('tie_d'),was=x.lights;assert.equal(C.shipClassOf(x).id,'starfighter');assert.notEqual(was,'off','its file does not ask for it');assert.equal(C.hullLights(x),'off');assert.equal(G.thinArmorLights(x).length,0);const g=G.meshSurfaceLayers(x).surfaceDevices;let n=0;for(let i=0;i<g.n;i++)if(g.col[i*4+3]===253)n++;assert.equal(n,0,'no light point on it');
 assert.equal(x.lights,was);assert.equal(C.serialize(x).lights,was===undefined?C.serialize(C.buildDesign('tie_d')).lights:was);
 // The rule is what keeps them off: with the file's own setting, as before, its thin plates are lit.
 const rule=C.hullLights;try{C.hullLights=q=>q?.lights;assert.ok(G.thinArmorLights(x).length>0);}finally{C.hullLights=rule;}
 const ship=C.newShip({...C.HULLS.wedge},'ISD','destroyer');for(const lights of ['white','blue','warm','off'])assert.equal(C.hullLights({...ship,lights}),lights);
});
test('the engine glow of a starfighter is as before',()=>{const s=box('starfighter',12,{engineGlow:'red'});assert.equal(G.fleetGeometry(s,{stats:C.computeStats(s)}).engine,'red');});
test('every drawing takes the lights from the one rule, and the screens of a vehicle or a starfighter do not offer them',()=>{
 for(const [name,t] of [['app.js',app],['gfx.js',gfx]])assert.doesNotMatch(t.replace(/seg\('yardlights',\[.*?\],ship\.lights\|\|'white'\)/g,'').replace(/ship\.lights=d\.yardlights/g,''),/\bship\.lights\b/,name+' reads the setting only in the choice itself');
 assert.equal((app.match(/lights:C\.hullLights\(ship\)/g)||[]).length,3/* the ship, the catalogue's picture and, since 2026-12-28, the shelf's pictures */);assert.match(app,/C\.windowless\(ship\)\?''[^`]*`<p class="field-label">窓明かり/);
 const note=app.match(/<p class="note">スキンと形状は変わりません。[^<]*<\/p>/)[0],shown=v=>vm.runInNewContext('`'+note+'`',{C,ship:box(v)}).replace(/<[^>]*>/g,'');
 assert.match(shown('corvette'),/光点/);assert.match(shown('smallcraft'),/光点/);for(const v of ['vehicle','starfighter'])assert.doesNotMatch(shown(v),/光点/);for(const v of ['corvette','vehicle','starfighter'])assert.doesNotMatch(en(shown(v)),/[\u3040-\u30ff\u3400-\u9fff]/);
});
