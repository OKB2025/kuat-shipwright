// 2026-12-23 #178 A new part kind changes nothing in a design made without it, so the figures stored with the bundled designs (data/fleet.js, the prepared files) stay in use
// when one is added: their model key and cost signature are worked out over the part kinds they were made with (Core.storedKinds). A row or file that names no kinds was made
// before the actuator and the wheel (docs/vehicle-design-2026-12-22.md). A part kind that was there and is not what it was, or is gone, ends them, as before.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),load=()=>require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),{C,data}=load(),rows=Object.entries(data.designs);

test('the bundled rows and prepared files stay the present model\'s with the actuator and the wheel there',()=>{
 assert.ok(rows.length>=8);const before=C.storedKinds({}).split(',');/* 2026-12-24 was -2 (actuator, wheel): the gun mount 旋回台 (traverse; user「もしくは砲旋回用のパーツを作って」) is the third kind made since; 2026-12-27 was -3: the shell magazine (shellMag; docs/railcannon-shells-2026-12-27.md) and the two gravity well projectors, then the landing strut, the shield gate's three devices and the mooring device; 2026-12-31 was -11: the slave circuit (docs/slave-circuit-2026-12-31.md) */assert.equal(before.length,Object.keys(C.PARTS).length-12);for(const k of ['actuator','wheel','traverse','strut','shellMag','gravityWell','gravityWellNew','gateProj','planetProj','gateControl','mooring','slaveCircuit']){assert.ok(C.PARTS[k],k);assert.ok(!before.includes(k),k);}
 for(const [key,row] of rows){const kinds=C.storedKinds(row.model);assert.equal(row.model.modelKey,C.profileModelKey(kinds),key);assert.equal(row.model.costSignature,C.costModelSignature(kinds),key);
  const file=path.join(root,'data/examples',key,'prepared.json.gz');if(!fs.existsSync(file))continue;const f=JSON.parse(zlib.gunzipSync(fs.readFileSync(file)));assert.equal(f.modelKey,C.profileModelKey(C.storedKinds(f)),key+' prepared');}
 assert.notEqual(C.profileModelKey(),C.profileModelKey(C.storedKinds({})),'what is worked out now has a key of its own');
});
test('a row made now names every kind; a kind added later leaves it in use, a changed or a missing one does not',()=>{
 const {C}=load(),kinds=C.modelKinds(),mark=C.profileModelKey(),cost=C.costModelSignature(),old=C.profileModelKey(C.storedKinds({}));assert.equal(C.storedKinds({kinds}),kinds);assert.ok(kinds.split(',').includes('wheel'));
 C.PARTS.laterPart={...C.PARTS.struct,name:'後から加えた部品'};
 assert.notEqual(C.modelKinds(),kinds);assert.equal(C.profileModelKey(kinds),mark);assert.equal(C.costModelSignature(kinds),cost);assert.notEqual(C.costModelSignature(),cost);
 const struct=C.PARTS.struct;C.PARTS.struct={...struct,dens:struct.dens*1.01};assert.notEqual(C.profileModelKey(kinds),mark,'a changed kind');assert.notEqual(C.profileModelKey(C.storedKinds({})),old);C.PARTS.struct=struct;assert.equal(C.profileModelKey(kinds),mark);
 assert.equal(C.profileModelKey(kinds+',gonePart'),null,'a missing kind');
});
test('the strategic map and the Worker read a stored row over its own kinds',()=>{
 const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),engine=fs.readFileSync(path.join(root,'js/engine.js'),'utf8'),a=app.indexOf('const VOY_COST_SIGNATURE='),b=app.indexOf('\n}\n',a);assert.ok(a>0&&b>a);
 const cx=vm.createContext({C});vm.runInContext(app.slice(a,b+3)+';this.stale=voyCostStale;',cx);
 // 2026-12-23 #194: the two Imperials' rows were worked out again and name every kind; "other kinds" are the ones the row does not name.
 for(const [key,row] of rows){const other=C.storedKinds(row.model)===C.modelKinds()?C.storedKinds({}):C.modelKinds();assert.equal(cx.stale({...row,src:'example'}),false,key);assert.equal(cx.stale({...row,src:'example',model:{...row.model,costSignature:'other'}}),true,key);assert.equal(cx.stale({...row,src:'example',model:{...row.model,kinds:other}}),true,key+': the signature of other kinds');}
 assert.equal((engine.match(/C\.profileModelKey\(C\.storedKinds\(/g)||[]).length,2,'the prepared file, and the row of either kind');/* 2026-12-28 #440: exampleFigures asks once for a row with surfaces or without, was 3 */
});
