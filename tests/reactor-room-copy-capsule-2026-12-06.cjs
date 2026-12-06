// 2026-12-06 (user「なんで反応炉が四角になってる？」「プレビューだけでなく実際の配置でも四角」): a reactor saved before the capsule
// (2026-12-05) as a reactor room (room: a box) handed its box on to every reactor placed from it — 新規配置 with it selected copies
// its settings (carryToPlace → templateFor). A new reactor is a capsule: the copy takes the room's diameter, not its box.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
function fn(name){const start=new RegExp('function '+name+'\\s*\\(').exec(app);assert.ok(start,name);for(let i=app.indexOf('}',start.index);i>=0;i=app.indexOf('}',i+1)){const source=app.slice(start.index,i+1);try{new vm.Script(source);return source;}catch{}}assert.fail('complete '+name);}
function setup(){const context=vm.createContext({C});const run=code=>vm.runInContext(code,context);
 run(`const st={template:null,capsuleRatio:undefined,capsuleAxis:undefined};const activeEquipment=()=>null;`);run(app.split('\n').find(line=>line.startsWith('const TEMPLATE_SKIP')));
 for(const name of ['templateFor','activeTemplate','capsuleChoice','capsulePreviewShape'])run(fn(name));return run;}
test('a reactor room copied for a new placement gives a capsule of the default length, not its box',()=>{
 const run=setup();run(`st.template=templateFor({id:7,k:'gen',c:[1,2,3],d:40,room:[60,32,32]},'parts')`);
 assert.equal(run('st.template.data.room'),undefined,'the box is not carried');
 const cap=JSON.parse(run('JSON.stringify(capsulePreviewShape("gen",40))'));assert.equal(cap.length,40*C.CAPSULE_DEFAULT_RATIO);assert.deepEqual(cap.dir,[1,0,0]);
 assert.equal(C.capsulePart({k:'gen',c:[0,0,0],d:40,...cap}),true,'it is drawn and judged as a capsule');
});
test('a capsule, and a sphere or a room placed again on purpose, keep their own shape',()=>{
 const run=setup();run(`st.template=templateFor({id:7,k:'gen',c:[0,0,0],d:40,length:100,dir:[0,1,0]},'parts')`);assert.deepEqual(JSON.parse(run('JSON.stringify(capsulePreviewShape("gen",40))')),{length:100,dir:[0,1,0]});
 run(`st.template=templateFor({id:7,k:'gen',c:[0,0,0],d:40},'parts')`);assert.deepEqual(JSON.parse(run('JSON.stringify(capsulePreviewShape("gen",40))')),{},'an old sphere stays a sphere (re-review 2026-12-05)');
 run(`st.template=templateFor({id:7,k:'struct',c:[0,0,0],s:[1,1,1],room:[2,2,2]},'parts')`);assert.deepEqual(JSON.parse(run('JSON.stringify(st.template.data.room)')),[2,2,2],'other kinds keep their room');
});
