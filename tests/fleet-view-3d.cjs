// 2026-12-02 The watched battle as the main screen (handoff 2026-11-20 §10; docs/benchmarks/fleet-view-2026-12-02/): what the 3D view
// may show of the enemy, and the tap in the view that places a move. The functions are taken out of js/app.js and run on stand-ins.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
function fn(name){const m=new RegExp('function '+name+'\\s*\\(').exec(app);assert.ok(m,name);for(let i=app.indexOf('}',m.index);i>=0;i=app.indexOf('}',i+1)){const s=app.slice(m.index,i+1);try{new vm.Script(s);return s;}catch{}}assert.fail(name);}
test('the 3D view shows the player\'s own ships and the enemies it holds a fix on; a contact without a fix is marked where the sensors put it; an unfound enemy not at all',()=>{
 const cx=vm.createContext({voy:{w:{}},fixed:new Set(['e1'])});vm.runInContext('const voyContactFix=u=>fixed.has(u.id);'+fn('voy3DSeen'),cx);
 const seen=u=>vm.runInContext('voy3DSeen('+JSON.stringify(u)+')',cx);
 assert.equal(seen({id:'a',side:0}),true);assert.equal(seen({id:'e1',side:1}),true);assert.equal(seen({id:'e2',side:1}),false);
 const draw=fn('spaceDrawUnits'),marks=fn('trialMarkers');
 assert.match(draw,/if\(B\.rts&&!voy3DSeen\(u\)\)continue;/,'the ships drawn pass through it');
 assert.match(marks,/if\(B\.rts&&!voy3DSeen\(u\)\)\{const est=voyContactPos\(u\);if\(est\)items\.push\(\{id:'u'\+u\.id,pos:spaceWorldPos\(est\)/,'a mark without a fix stands at the estimate');
});
test('a tap in the view with a move in hand: the point of the battle plane under the finger; near the horizon it is refused',()=>{
 const src=fn('voy3DTap'),calls=[];
 const tv={sub:(a,b)=>a.map((x,i)=>x-b[i]),add:(a,b)=>a.map((x,i)=>x+b[i])};
 const mk=dir=>{const cx=vm.createContext({tv,calls,toast:t=>calls.push(['toast',t]),trial:{battle:{spectate:true,E:null,O:[0,-1000,0]},P:[0,0,0]},view:{project:()=>[0,0,5],ray:()=>({o:[100,0,50],d:dir})},
   voy:{w:{},screen:'tac',tac:{sys:0},cmd:{type:'move'},sel:{units:[],wing:null}},R:{systemUnits:()=>[],alive:()=>true,pendingWarp:()=>false},trialApplyT:(E,v)=>v,trialApply:(E,v)=>v,spaceWorld:u=>u.pos,voyContactPos:()=>null,
   voy3DTapUnit:()=>false,voyApplyMove:p=>calls.push(['move',p]),voyRenderSide:()=>{}});vm.runInContext(src,cx);vm.runInContext('voy3DTap(10,10)',cx);return cx;};
 const a=mk([0,-1,0]);assert.equal(JSON.stringify(calls.pop()),JSON.stringify(['move',[100,0,50]]),'straight down: the point under the eye, on the plane y = 0 of the battle (the eye is 1,000 m over it)');assert.equal(a.voy.cmd,null);
 const b=mk([1,-.01,0]);assert.equal(calls.pop()[0],'toast');assert.equal(b.voy.cmd.type,'move','the order stays in hand');
 mk([.6,-.8,0]);const p=calls.pop()[1];assert.ok(Math.abs(p[0]-(100+750))<1e-6&&p[1]===0&&Math.abs(p[2]-50)<1e-6,'a slanted ray: '+p);
});
