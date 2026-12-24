// Shield redesign (docs/shield-redesign-spec-2026-11-29.md, 2026-11-30): the fleet order card shows the shield choice (自動 / 張り直さない;
// 今すぐ再充填 left the card on 2026-12-22, #185) for ships with a field, marks the selection's common choice and shows a refill's progress (regression review 2026-11-30 asked for the card's evidence). The card's code is read from js/app.js.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),cx=vm.createContext({}),run=c=>vm.runInContext(c,cx);
const line=start=>{const a=app.indexOf(start);assert.ok(a>=0,start);return app.slice(a,app.indexOf('\n',a));};
run('const C={TT:4.184e21};');/* 2026-12-22: this context defined a `clamp` that js/app.js does not have there, which hid a ReferenceError that stopped the card for a refilling ship */
run(line('const voyCommon = '));const a=app.indexOf('const VOY_GUN_SWITCH='),b=app.indexOf('function voyPowerAimHTML(list) {');assert.ok(a>=0&&b>a);run(app.slice(a,b));
const ship=(extra={},order={})=>({p:{surface:{mounts:[]}},shieldMax:100,shield:50,order,...extra});
test('no shield choice for a ship without a field',()=>{assert.doesNotMatch(run('voyGunSwitchHTML')([ship({shieldMax:0})]),/data-vshield/);});
test('the shield choice, auto when unset, hold marked when ordered',()=>{
 const h=run('voyGunSwitchHTML')([ship()]);assert.match(h,/class="btn sm on" data-vshield="auto"/);assert.match(h,/data-vshield="hold"/);assert.doesNotMatch(h,/data-vshield="refill"|今すぐ再充填/);/* 2026-12-22 #185 (expectation changed; user「シールド収納、展開ボタンがあるので再展開ボタンは要らない」) */assert.doesNotMatch(h,/再充填中/);
 assert.match(run('voyGunSwitchHTML')([ship({},{shield:'hold'})]),/class="btn sm on" data-vshield="hold"/);
 const mixed=run('voyGunSwitchHTML')([ship({},{shield:'hold'}),ship()]);assert.doesNotMatch(mixed,/class="btn sm on" data-vshield/);
});
test('a refill shows its progress for one ship and the count for several',()=>{
 const one=run('voyGunSwitchHTML')([ship({shieldRefill:{J:25*4.184e21}})]);assert.match(one,/再充填中（25%）/);
 const two=run('voyGunSwitchHTML')([ship({shieldRefill:{J:0}}),ship({shieldRefill:{J:0}})]);assert.match(two,/再充填中（2 隻）/);
 const part=run('voyGunSwitchHTML')([ship({shieldRefill:{J:0}}),ship()]);assert.match(part,/再充填中（0%）/);
});
test('the card\'s clicks send the shield order',()=>{assert.ok(/if \(d\.vshield\) \{ voyApply\(\{shield: d\.vshield\}\); voyRenderSide\(\); return; \}/.test(app));});
