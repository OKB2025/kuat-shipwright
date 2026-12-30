// 2026-12-30 (user「エリアドゥはクローン戦争では共和国側では？」): whose each world is in the two eras (docs/world-allegiance-2026-12-30.md), the ground it stands on on the map, and that the fleets of every area still start where they did.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({console,performance});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const {G,R}=vm.runInContext('({G:Galaxy,R:Rts})',context);
const WANT={
 cw:{republic:['coruscant','chandrila','alderaan','kuat','corellia','naboo','kashyyyk','kamino','malastare','rodia','anaxes','onderon','eriadu','dantooine','lianna','moncala','ferrix'],
  cis:['geonosis','raxus','serenno','muunilinst','mygeeto','mustafar','umbara','sullust','yagdhul','hypori','ruusan'],contested:['christophsis','ryloth','mimban','ringovinda','quell','jabiim'],
  neutral:['mandalore','toydaria','dathomir','takodana','bakura','jakku','lothal','dagobah','yavin','crait','ajankloss','hoth','bespin'],hutt:['nalhutta','teth','tatooine']},
 gcw:{empire:['coruscant','kuat','corellia','eriadu','kashyyyk','scarif','endor','moncala','ryloth'],rebel:['lothal'],neutral:['bespin','takodana','hoth','dagobah','crait','dqar','ajankloss'],hutt:['nalhutta']}};
test('each world is on the side it was on',()=>{for(const [era,sides] of Object.entries(WANT))for(const [side,keys] of Object.entries(sides))for(const k of keys)assert.equal(G.allegiance(era,k),side,`${era} ${k}`);});
test('Eriadu, Dantooine and Lianna stand on Republic ground on the map of the Clone Wars, Sullust beside it does not',()=>{for(const k of ['eriadu','dantooine','lianna'])assert.equal(G.territoryAt('cw',G.BY[k].at),'republic',k);assert.equal(G.territoryAt('cw',G.BY.sullust.at),'cis');
 const inside=(p,q)=>{let c=false;for(let i=0,j=q.length-1;i<q.length;j=i++)if((q[i][1]>p[1])!==(q[j][1]>p[1])&&p[0]<(q[j][0]-q[i][0])*(p[1]-q[i][1])/(q[j][1]-q[i][1])+q[i][0])c=!c;return c;};
 const red=G.territoryLoops('cw').find(p=>p.power==='cis').loops,blue=G.territoryLoops('cw').find(p=>p.power==='republic').loops,on=(loops,p)=>loops.filter(q=>inside(p,q)).length%2===1;
 for(const k of ['eriadu','dantooine','lianna']){assert.ok(on(blue,G.BY[k].at),k+' blue');assert.ok(!on(red,G.BY[k].at),k+' not red');}});
test('the fleets of the theatre that holds Eriadu come from where they came',()=>{const w=R.createWorld({mode:'test',region:'th_outerrim',seed:13,sides:[{faction:'republic',ai:false},{faction:'cis',ai:false}],fleets:[]}),name=i=>w.sector.systems[w.sides[i].start].name;assert.equal(name(1),'ウータパウ');assert.notEqual(name(0),name(1));});
