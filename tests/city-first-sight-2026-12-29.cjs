// 2026-12-29 (user「あとコルサントの都市の読み込みが遅すぎる。何故？」「下に降りても都市が作られない」; docs/city-first-sight-2026-12-29.md) What draws a city is asked for ahead of its first sight (js/gfx.js prepareWorld, aheadStep), and a program that cannot be made is said on the screen.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),x={console,performance};x.globalThis=x;x.window=x;vm.createContext(x);
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),x,{filename:f});const G=vm.runInContext('Gfx',x),R=G.Renderer.prototype;
// A context that only makes programs. bad: a text with this in it does not compile; ready: what it answers about being done.
function context({bad=null,parallel=true}={}){
 const g={log:[],ready:false,programs:new Set(),VERTEX_SHADER:1,FRAGMENT_SHADER:2,COMPILE_STATUS:3,LINK_STATUS:4,ACTIVE_UNIFORMS:5,ACTIVE_ATTRIBUTES:6,isContextLost:()=>false,createShader:t=>({t}),shaderSource:(s,t)=>{s.text=t;},compileShader(){},attachShader:(p,s)=>{p.all.push(s);},linkProgram(){g.log.push('made');},
  createProgram(){const p={all:[]};g.programs.add(p);return p;},isProgram:p=>g.programs.has(p),deleteProgram:p=>g.programs.delete(p),getShaderInfoLog:()=>'refused',getProgramInfoLog:()=>'refused',getShaderParameter(s){g.log.push('asked');return !(bad&&s.text.includes(bad));},
  getProgramParameter(p,k){if(k===37297)return g.ready;if(k===4)return true;return 0;},getExtension:n=>n==='ANGLE_instanced_arrays'?{}:n==='KHR_parallel_shader_compile'&&parallel?{COMPLETION_STATUS_KHR:37297}:null};return g;}
const view=(o={})=>Object.assign(Object.create(R),{gl:context(o),armorDerivatives:true,said:[],onProgramLost(w){this.said.push(w);}});

test('the city\'s programs are begun when its world is first seen, without asking how they went, and taken over when they are ready',()=>{
 const v=view();v.prepareWorld({kind:0});assert.equal(v.gl.log.filter(k=>k==='made').length,4,'planet, ground, city, traffic');assert.ok(!v.gl.log.includes('asked'));v.prepareWorld({kind:0});assert.equal(v.gl.log.length,4,'once');
 for(let i=0;i<5;i++)v.aheadStep();assert.ok(!v.gl.log.includes('asked'),'the page does not wait for them');assert.equal(v.pcity,undefined);
 v.gl.ready=true;v.aheadStep();assert.equal([v.pground,v.pcity,v.pcars].filter(Boolean).length,1,'one at a time');for(let i=0;i<5;i++)v.aheadStep();assert.ok(v.pground.p&&v.pcity.p&&v.pcars.p);assert.equal(v.gl.programs.size,4,'none is made twice');assert.equal(v.ahead.length,0);
});
test('a browser that cannot say when they are ready is asked some pictures later',()=>{
 const v=view({parallel:false});v.prepareWorld({kind:0});for(let i=0;i<40;i++)v.aheadStep();assert.ok(!v.gl.log.includes('asked'));for(let i=0;i<6;i++)v.aheadStep();assert.ok(v.pground&&v.pcity&&v.pcars);
});
test('a world without a city or towns asks for nothing ahead; one with towns asks for the buildings',()=>{
 const towns=Object.keys(G.LAND.kinds).map(Number).filter(k=>G.LAND.kinds[k]?.towns),none=Object.keys(G.LAND.kinds).map(Number).filter(k=>G.LAND.kinds[k]&&!G.LAND.kinds[k].towns);assert.ok(towns.length&&none.length);
 const a=view();a.prepareWorld({kind:none[0]});assert.equal(a.gl.log.length,0);const b=view();b.prepareWorld({kind:towns[0]});assert.equal(b.gl.log.length,2,'ground, buildings');a.prepareWorld(null);
});
test('a program that cannot be made is said once, and the rest is still there',t=>{
 t.mock.method(console,'error',()=>{});const v=view({bad:'attribute vec4 aJ'});v.gl.ready=true;v.prepareWorld({kind:0});for(let i=0;i<9;i++)v.aheadStep();assert.equal(v.pcity,null);assert.deepEqual(v.said,['city']);assert.ok(v.pground&&v.pcars);
});
test('every loss the view can report has its words on the screen, in both languages',()=>{
 const gfx=fs.readFileSync(path.join(root,'js/gfx.js'),'utf8'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),en=fs.readFileSync(path.join(root,'js/lang-en.js'),'utf8'),names=new Set([...gfx.matchAll(/programLost\('(\w+)'/g)].map(m=>m[1])),words=vm.runInNewContext('('+app.match(/const LOST_SIGHTS=(\{.*?\});/)[1]+')');
 for(const k of [...names,'city','cars','ground']){assert.ok(words[k],k);assert.ok(en.includes(`"${words[k]}": "`),words[k]);}assert.match(app,/view\.onProgramLost=viewProgramLost/);
 // Not under the loading screen, each once, all in one notice.
 const said=[],timers=[],load={hidden:false},y=vm.createContext({$:()=>load,trial:{busy:true},toast:t=>said.push(t),setTimeout:f=>timers.push(f)});vm.runInContext(app.slice(app.indexOf('const LOST_SIGHTS='),app.indexOf('function restoreRenderer('))+';lose=viewProgramLost;',y);
 y.lose('city');y.lose('cars');y.lose('city');for(let i=0;i<3;i++)timers.shift()();assert.equal(said.length,0);y.trial.busy=false;timers.shift()();assert.equal(said.length,0);load.hidden=true;timers.shift()();assert.deepEqual(said,[words.city+'<br>'+words.cars]);assert.equal(timers.length,0);y.lose('city');assert.equal(timers.length,0);
});
