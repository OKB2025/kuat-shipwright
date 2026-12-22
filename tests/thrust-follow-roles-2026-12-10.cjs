// 2026-12-10 #97 a (user「推力に合わせて変える」, regression review): the rules of thumb that now read today's G (THRUST_SCALE 2),
// checked by number — the ship role 高速 (3,000 G), the craft role 迎撃機 (4,000 G), and the trial craft's turn as designTurnRate's G formula.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance}),run=s=>vm.runInContext(s,cx);
for(const f of['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])run(fs.readFileSync(path.join(root,f),'utf8'));
const C=run('Core'),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
function fn(name,src=app){const m=new RegExp('function '+name+'\\s*\\(').exec(src);assert.ok(m,name);for(let i=src.indexOf('}',m.index);i>=0;i=src.indexOf('}',i+1)){const s=src.slice(m.index,i+1);try{new vm.Script(s);return s;}catch{}}assert.fail(name);}
// classify and craftCrew live inside Core's closure: taken from core.js as written (CLASSES with classify; craftCrew with its helpers stubbed — they set the ground status and the class name and read the loads, not the role of these unloaded craft).
const classesDecl=/const CLASSES = \[[\s\S]*?\]\];/.exec(core);assert.ok(classesDecl,'CLASSES');
const classify=vm.runInContext('(function(){'+classesDecl[0]+fn('classify',core)+';return classify;})()',cx),craftCrew=vm.runInContext('(function(){const groundStatus=()=>null,shipClassFor=()=>({name:"x"}),craftLoadout=()=>null/* 2026-12-20 #163: craftCrew reads the bombs a design loads (craftLoadout); these test craft load none */;'+fn('craftCrew',core)+';return craftCrew;})()',cx);
const shipRole=G=>classify({alphaTot:100,ionTot:0,hullVolume:1,Vacc:0,accelG:G,armorAvg:.5}).role;
test('a ship is 高速 from 3,000 G of today (1,500 G before the doubling), and 砲戦 below it',()=>{
 assert.equal(C.THRUST_SCALE,37.717196)/* 2026-12-21 #170 (expectation changed; user「インペリアル級の加速度は2300Gでは？」「機関の推力の式を全艦共通で」): was 6.1184 *//* 2026-12-10 #102 (expectation changed): was 2; the thresholds stay in today's G (3,000 G 高速, 4,000 G 迎撃機), which is what this file tests */;
 assert.equal(shipRole(2999),'砲戦');assert.equal(shipRole(3000),'高速');
 assert.equal(shipRole(1500*C.THRUST_SCALE),'高速','a ship of 1,500 G before the doubling is 高速 now');
});
test('a single-seat craft is 迎撃機 from 4,000 G of today (2,000 G before the doubling)',()=>{
 const role=(G,seats=1)=>{const ship={parts:[],fits:[{k:'claser'}],hull:{L:8},shipClass:'starfighter'},S={seats,crew:seats,alphaTot:.1,ionTot:0,accelG:G,warnings:[],info:{}};craftCrew(ship,S);return S.cls.role;};
 assert.equal(role(3999),'戦闘機');assert.equal(role(4000),'迎撃機');assert.equal(role(2000*C.THRUST_SCALE),'迎撃機');assert.equal(role(8000,2),'重戦闘機','two seats stay 重戦闘機');
});
test('the trial craft turns by designTurnRate\'s G formula at today\'s G (no /THRUST_SCALE)',()=>{
 const trialRateBase=vm.runInContext('(function(C){'+fn('trialRateBase')+';return trialRateBase;})',cx)(C);
 for(const [G,len] of [[3402*2,6.3],[1386*2,16],[627*2,20]]){
  const p={accel:G*9.80665*C.FLEET_RULES.accelScale,len,turnRate:.1},q=trialRateBase(p,true).pitch;
  const direct=C.clamp(.11*Math.sqrt(Math.max(1,G)/3000)*Math.sqrt(1600/Math.max(4,len)),.35,2.2);
  assert.ok(Math.abs(q-direct)<1e-12,`${G} G, ${len} m: ${q} != ${direct}`);
 }
});
test('a craft\'s air rating follows (G/3,700)^0.8: twice the G gives 2^0.8 of it below the 1.8 cap, and the record carries today\'s G',()=>{
 /* regression review 2026-12-10: the air rating checked by number through craftCombat. There are no stock craft to build (the examples
    are empty), so a small armed fighter is made here and its planned acceleration set on its stats (craftCombat reads
    min(ratedAccelMps2, accelerationLimitMps2) of its propulsion). A power law has no scale of its own, so which G it reads (today's, not
    G/THRUST_SCALE) is held by the source check of the 'D/a' test in traffic-control-2026-12-09; this one holds the exponent and the cap. */
 const ship=C.newShip({L:20,W:12,H:6},'Air fighter');ship.shipClass='starfighter';ship.fits=[{id:1,k:'claser',p:[5,3,0],a:0,ped:0,base:0,low:0,float:false}];ship.nextId=2;
 const S=C.computeStats(ship),at=G=>{const a=G*C.G0;return C.craftCombat(ship,{...S,propulsion:{...(S.propulsion||{}),ratedAccelMps2:a,accelerationLimitMps2:a}},{summaryOnly:true});};
 const lo=at(10000),hi=at(20000);assert.ok(lo.aa>.3&&hi.aa<1.8,`${lo.aa} ${hi.aa}`);
 assert.ok(Math.abs(hi.aa/lo.aa-2**.8)<=.01/lo.aa*2+.01,`20,000 G / 10,000 G: ${hi.aa}/${lo.aa} != ${2**.8}`);/* the rating is rounded to 0.01 */
 assert.equal(at(3e6).aa,1.8,'the cap');assert.equal(hi.accelG,20000,'the record\'s accelG is today\'s G');
});
