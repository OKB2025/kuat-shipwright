// 搭載: the units of the 編成 menu aboard a design (2026-12-30): docs/shelf-pages-2026-12-30.md
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),{run}=require('./helpers/trial-page.cjs')(root),J=s=>JSON.parse(run(`JSON.stringify(${s})`));
run(`voy.store[CADRE_KEY]={version:1,list:[]};voyStoreSave=(k,o)=>{voy.store[k]=o;return Promise.resolve(true);};voyEnsureExamples();globalThis.was={ship,plannedEdit};plannedEdit=(l,f)=>{undoLog.push(l);f();ship.plannedAir=C.normalizeAirWings(ship.plannedAir);ship.plannedGround=C.normalizeGroundForces(ship.plannedGround);};globalThis.undoLog=[];renderPanel=()=>{};1`);
const NAVIES=['empire','republic','cis','rebel'],fresh=(air='[]',ground='[]')=>run(`ship={faction:'empire',plannedAir:${air},plannedGround:${ground}};undoLog.length=0;Object.assign(dsPages.load,{tab:'units',view:'main',sel:null,swap:null});1`);
test('every standard air wing and ground force goes aboard whole, craft by craft and vehicle by vehicle',()=>{
 for(const f of NAVIES)for(const [id,kind,want,got] of J(`['air','ground'].flatMap(k=>voyCadresOf('${f}',k)).map(u=>{const rows=dsmRowsOf(u,3),again=u.kind==='air'?C.normalizeAirWings(rows):C.normalizeGroundForces(rows),t=u.kind==='ground'?u.body.map(R.regimentTotals):[];return [u.id,u.kind,u.kind==='air'?u.body.reduce((n,q)=>n+q.n,0):[t.reduce((n,x)=>n+x.troops,0),t.reduce((n,x)=>n+Object.values(x.vehicles).reduce((a,b)=>a+b,0),0)],u.kind==='air'?again.reduce((n,r)=>n+r.count,0):[again.reduce((n,r)=>n+r.count,0),again.reduce((n,r)=>n+(r.heavy||[]).reduce((a,h)=>a+h.count,0),0)],again.every(r=>r.cadre.id===u.id&&r.cadre.slot===3)]})`))assert.deepEqual(got,want,id+kind);
});
test('a unit is put aboard, another beside it, one in its place, and taken off; what the design had before stays',()=>{
 fresh(`[{id:'air-1',name:'TIE/LN 戦闘機隊',dims:[7,6,8],count:48}]`);run(`dsmPress('put:std:empire:air:cap');dsmPress('put:std:empire:ground:empire')`);
 assert.deepEqual(J('dsmUnits().map(e=>[e.key,!!e.unit])'),[['air:air-1',false],['air:u1',true],['ground:u2',true]]);
 run(`dsmPress('at:air:u1');dsmPress('swap')`);assert.equal(run('dsPages.load.view'),'pick');run(`dsmPress('put:std:empire:air:strike')`);assert.deepEqual(J(`dsmUnits().filter(e=>e.unit).map(e=>e.unit.id)`),['std:empire:air:strike','std:empire:ground:empire']);
 run(`dsmPress('at:air:air-1');dsmPress('off')`);assert.deepEqual(J('dsmUnits().map(e=>e.key)'),['air:u1','ground:u2']);assert.equal(run('undoLog.length'),4,'one step back for each');
});
test('a unit changed in the menu is said so, and taken as it is now only when asked',()=>{
 fresh();run(`globalThis.u1=voyCadreSave({...cadreCopyOf(voyCadreGet('std:empire:air:cap')),id:'u1',name:'第1航空団'}).unit;dsmPress('put:u1')`);assert.equal(run('!!dsmChanged(dsmUnits()[0])'),false);const n=run('ship.plannedAir.reduce((n,r)=>n+r.count,0)');
 run(`{const u=R.cadreCopy(u1);u.body.pop();voyCadreSave(u);}`);assert.equal(run('!!dsmChanged(dsmUnits()[0])'),true);assert.equal(run('ship.plannedAir.reduce((n,r)=>n+r.count,0)'),n,'the design does not change by itself');run(`dsmPress('at:air:u1');dsmPress('renew')`);assert.equal(run('ship.plannedAir.reduce((n,r)=>n+r.count,0)'),n-12);assert.equal(run('!!dsmChanged(dsmUnits()[0])'),false);
});
test('in the battle the design starts with those very units, the vehicles another navy made too',()=>{
 fresh();run(`dsmPress('put:std:empire:ground:empireEarly')`);const g=`voyPlannedUnits(C.designPlannedLoad(ship).ground,1e6)`;assert.deepEqual(J(`R.regimentTotals(${g}[0])`),J(`R.regimentTotals(voyCadreGet('std:empire:ground:empireEarly').body[0])`));assert.equal(run('voyPlannedUnits(C.designPlannedLoad(ship).ground,0)'),null,'no room: as before, cut to what fits');
 fresh('[]',`[{id:'g',name:'歩兵',kind:'troops',count:300}]`);assert.equal(run('voyPlannedUnits(C.designPlannedLoad(ship).ground,1e6)'),null);
});
test('no number is typed for a craft, a vehicle or a man',()=>{
 fresh();run(`dsmPress('put:std:empire:air:cap');dsmPress('put:std:empire:ground:empire')`);for(const v of ["dsmPress('back')","dsmPress('at:ground:u2')","dsmPress('pick')"]){run(v);assert.doesNotMatch(run('dsmHTML()'),/<input|<select/);}
});
