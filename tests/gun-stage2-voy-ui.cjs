// Gun stage 2 (2026-11-29): the fleet order card shows the ion-gun and switched-gun choices only for ships that have them, marks the
// common choice of the selection, and leaves no choice marked for a mixed one (regression review 2026-11-29 asked for the card).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cx=vm.createContext({}),run=c=>vm.runInContext(c,cx);
const line=start=>{const a=app.indexOf(start);assert.ok(a>=0,start);return app.slice(a,app.indexOf('\n',a));};
run(line('const voyCommon = '));const a=app.indexOf('const VOY_GUN_SWITCH='),b=app.indexOf('function voyPowerAimHTML(list) {');assert.ok(a>=0&&b>a);run(app.slice(a,b));
const ship=(mounts,order={})=>({p:{surface:{mounts}},order});
const ion={gun:0,ion:1},gun={gun:1,ion:0},bow={gun:1,ion:0,manualFire:true};
test('no choice for a ship without ion guns or switched guns',()=>{assert.equal(run('voyGunSwitchHTML')([ship([gun])]),'');});
test('the ion choice for a ship with ion guns, its order marked',()=>{const h=run('voyGunSwitchHTML')([ship([gun,ion],{ion:'off'})]);assert.match(h,/data-vion="auto"/);assert.match(h,/class="btn sm on" data-vion="off"/);assert.doesNotMatch(h,/data-vheavy/);});
test('the switched-gun choice, auto when unset; a mixed selection marks none',()=>{const one=run('voyGunSwitchHTML')([ship([bow])]);assert.match(one,/class="btn sm on" data-vheavy="auto"/);
 const mixed=run('voyGunSwitchHTML')([ship([bow],{heavy:'on'}),ship([bow],{heavy:'off'})]);assert.match(mixed,/data-vheavy="on"/);assert.doesNotMatch(mixed,/class="btn sm on" data-vheavy/);});
