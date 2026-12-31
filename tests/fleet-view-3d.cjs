// 2026-12-02 The watched battle as the main screen (handoff 2026-11-20 §10; docs/benchmarks/fleet-view-2026-12-02/): what the 3D view
// may show of the enemy, and the tap in the view that places a move. The functions are taken out of js/app.js and run on stand-ins.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
function fn(name){const m=new RegExp('function '+name+'\\s*\\(').exec(app);assert.ok(m,name);for(let i=app.indexOf('}',m.index);i>=0;i=app.indexOf('}',i+1)){const s=app.slice(m.index,i+1);try{new vm.Script(s);return s;}catch{}}assert.fail(name);}
test('the 3D view shows the player\'s own ships and the enemies it holds a fix on; a contact without a fix is marked where the sensors put it; an unfound enemy not at all',()=>{
 const cx=vm.createContext({voy:{w:{}},fixed:new Set(['e1']),trial:{battle:{spectate:true,follow:'e3'}},own:{0:true,1:false},R:{alive:()=>true,systemUnits:(w,sys)=>cx.own[sys]?[{side:0}]:[{side:1}]}});vm.runInContext('const voyContactFix=u=>fixed.has(u.id);'+fn('voy3DSeen'),cx);
 const seen=u=>vm.runInContext('voy3DSeen('+JSON.stringify(u)+')',cx);
 assert.equal(seen({id:'a',side:0,sys:0}),true);assert.equal(seen({id:'e1',side:1,sys:0}),true);assert.equal(seen({id:'e2',side:1,sys:0}),false);
 assert.equal(seen({id:'e3',side:1,sys:0}),true,'the ship the view is on is drawn (regression review)');assert.equal(seen({id:'e4',side:1,sys:1}),true,'a battle the player has no ship in is watched as it is');
 // whom the view may be put on (high-effort review): not an enemy without a fix, while the player has a ship there
 vm.runInContext(fn('voySpecCan'),cx);const can=u=>vm.runInContext('voySpecCan('+JSON.stringify(u)+')',cx);
 assert.equal(can({id:'a',side:0,sys:0}),true);assert.equal(can({id:'e1',side:1,sys:0}),true);assert.equal(can({id:'e2',side:1,sys:0}),false);assert.equal(can({id:'e4',side:1,sys:1}),true);
 assert.match(fn('voySpectateNext'),/&& voySpecCan\(u\) &&/);assert.match(fn('voySpectateCmd'),/R\.alive\(u\) && voySpecCan\(u\)\) \{ B\.followSq = null; voySpectateFollow\(u, true\); \}/);
 const draw=fn('spaceDrawUnits'),marks=fn('trialMarkers');
 assert.match(draw,/if\(B\.rts&&B\.spectate&&!voy3DSeen\(u\)&&!voyInSight\(u\)\)continue;/,'the ships drawn pass through it; 2026-12-31 (user「敵が突然出現してるように見える」) but one near enough to be seen by eye is there, without mark or name');
 // 2026-12-07 Q-4 (user: カーソルが出てきてなく単に目を凝らせば見えるという話ならそのままで): the estimate mark now also stands in the
 // flown ship's view (B.spectate dropped from the condition; tests/trial-unseen-foe-no-lock-2026-12-07.cjs); the drawn models above keep it.
 assert.match(marks,/if\(B\.rts&&!voy3DSeen\(u\)\/\*[^*]*\*\/\)\{const est=voyContactPos\(u\);if\(est\)items\.push\(\{id:'u'\+u\.id,pos:spaceWorldPos\(est\)/,'a mark without a fix stands at the estimate');
});
test('a tap in the view with a move in hand: the point of the battle plane under the finger; near the horizon it is refused',()=>{
 const src=fn('voy3DTap'),calls=[];
 const tv={sub:(a,b)=>a.map((x,i)=>x-b[i]),add:(a,b)=>a.map((x,i)=>x+b[i])};
 const mk=(dir,JUMP=null,sys=0)=>{const cx=vm.createContext({JUMP,tv,calls,toast:t=>calls.push(['toast',t]),trial:{battle:{spectate:true,E:null,O:[0,-1000,0]},P:[0,0,0],rts:{sys:0},jump:JUMP},view:{project:()=>[0,0,5],ray:()=>({o:[100,0,50],d:dir})},
   voy:{w:{},screen:'tac',tac:{sys},cmd:{type:'move'},sel:{units:[],wing:null}},R:{systemUnits:()=>[],alive:()=>true,pendingWarp:()=>false},trialApplyT:(E,v)=>v,trialApply:(E,v)=>v,spaceWorld:u=>u.pos,voyContactPos:()=>null,
   voy3DTapUnit:()=>false,voy3DSeen:()=>true,spaceWorldPos:p=>p,voyApplyMove:p=>calls.push(['move',p]),voyRenderSide:()=>{},deck:{c0:null,off:[0,0]},voyHeightRef:()=>0});vm.runInContext(fn('deckPoint')+'\n'+src,cx);vm.runInContext('voy3DTap(10,10)',cx);return cx;};
 const a=mk([0,-1,0]);assert.equal(JSON.stringify(calls.pop()),JSON.stringify(['move',[100,0,50]]),'straight down: the point under the eye, on the plane y = 0 of the battle (the eye is 1,000 m over it)');assert.equal(a.voy.cmd,null);
 const b=mk([1,-.01,0]);assert.equal(calls.pop()[0],'toast');assert.equal(b.voy.cmd.type,'move','the order stays in hand');
 {const n=calls.length;mk([0,-1,0],{follow:true});mk([0,-1,0],null,7);assert.equal(calls.length,n,'nothing is placed while the followed ship rides through hyperspace, or when the panel is another system\'s (regression review)');}
 mk([.6,-.8,0]);const p=calls.pop()[1];assert.ok(Math.abs(p[0]-(100+750))<1e-6&&p[1]===0&&Math.abs(p[2]-50)<1e-6,'a slanted ray: '+p);
});
