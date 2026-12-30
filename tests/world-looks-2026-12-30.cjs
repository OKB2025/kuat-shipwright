'use strict';
// 2026-12-30 (user「各星の地形や惑星、衛星など確認して入れ込んで」, 「ボウサイはガス惑星にして」; docs/world-looks-2026-12-30.md): the worlds as they are told of: moons and rings of rock in the sky, Bothawui a gas giant, and nothing of it in the way of the ships. The pictures themselves need a real WebGL.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(read(f),cx,{filename:f});
const app=read('js/app.js'),gfx=read('js/gfx.js'),run=s=>vm.runInContext(s,cx),plain=v=>JSON.parse(JSON.stringify(v)),G=run('Galaxy'),R=run('Rts'),W=run('World');
run('const C=Core,tv={scale:Core.mul,add:(a,b,k=1)=>a.map((x,i)=>x+b[i]*k),sub:Core.sub,dot:Core.dot,norm:Core.norm,len:Core.len},R=Rts,trial={sysKey:"kuat",P:[0,6000000,0]};');
{const a=app.indexOf('const SYSTEMS={};'),b=app.indexOf('function trialDust()',a);assert.ok(a>=0&&b>a);run(app.slice(a,b));}
{const a=app.indexOf('const GROUND_MOONS='),b=app.indexOf('// ---------- opening and closing ----------',a);run(app.slice(a,b));}
const at=k=>{run(`trial.sysKey=${JSON.stringify(k)};trial.P=[0,trialSys().planet.radius+trialSys().altitude,0]`);return plain(run('trialSceneBodies()'));};
const planet=k=>{const v=G.BY[k].v;return W.planetOf({name:k,planet:{gal:k,kind:v.k,look:v.look||null,ring:v.ring||null,radius:v.r}});};

test('Bothawui is a gas giant with a ring of rock: a fleet fights there, nobody lands, by the rule of the other gas giants',()=>{
 const v=G.BY.bothawui.v;assert.equal(v.k,3);assert.equal(v.ring,undefined,'no shipyard');assert.ok(G.beltOf('bothawui'));assert.equal(W.of(planet('bothawui')),null,'no ground');
 const w=R.createWorld({mode:'test',region:'bothawui',seed:13,sides:[{faction:'republic',ai:false},{faction:'cis',ai:false}],fleets:[],siege:{sys:0,fort:1}}),s=w.sector.systems.find(s=>s.gal==='bothawui');assert.ok(s&&s.planet.kind===3&&s.pop>0);assert.notEqual(w.siege?.sys,s.id,'a siege goes to a planet with ground');
 const b=R.sceneForKey('bothawui',v.r),q=G.beltOf('bothawui');assert.ok(q[0]*v.r>b.bodyRadius&&q[1]*v.r<b.radius,'the ring lies inside the space of the system');
});
test('the rocks of a ring are the same whoever asks, and lie in it',()=>{
 for(const k of Object.keys(G.SKIES).filter(k=>G.beltOf(k))){const b=G.beltOf(k),r=G.BY[k].v.r,p=plain(G.beltSpot(k)),list=plain(G.beltRocks(k,p,45000)),again=plain(G.beltRocks(k,[p[0]+20000,0,p[2]],45000));assert.ok(list.length>1200&&list.length<2400,`${k} ${list.length}`);
  for(const q of list){const l=Math.hypot(q.pos[0],q.pos[2])/r;assert.ok(l>b[0]-.01&&l<b[1]+.01&&Math.abs(q.pos[1])<=4200&&q.r>=130&&q.r<=2300);}
  const by=new Map(again.map(q=>[q.id,q])),both=list.filter(q=>by.has(q.id));assert.ok(both.length>300);for(const q of both)assert.deepEqual(q,by.get(q.id));assert.equal(new Set(list.map(q=>q.id)).size,list.length);}
 assert.equal(G.beltRocks('kuat',[0,0,0],1e5).length,0);assert.equal(G.beltSpot('kuat'),null);
 const a=plain(G.BY.bothawui.v.axis),s=plain(G.beltSpot('bothawui'));assert.ok(Math.abs(a[2])<1e-9&&s[0]===0&&s[1]===0,'its first place lies in the plane the fleets fight in');
});
test('the sky holds the moons that are told of; those far off are only looked at',()=>{
 for(const k of Object.keys(G.SKIES)){assert.ok(G.BY[k],k);const S=G.SKIES[k],ids=R.sceneForKey(k,6e6).moons.map(m=>m.id);for(const id of Object.keys(S.look||{}))assert.ok(ids.includes(id),`${k} ${id}`);
  const b=at(k)||[],far=b.filter(q=>q.far),near=b.filter(q=>!q.far&&!q.parent);assert.equal(far.length,Math.min(6,(S.more||[]).length)+(S.near||[]).length,k);assert.equal(near.length,ids.length,k);
  const sun=plain(run('trialSys().sun')),dir=q=>{const l=Math.hypot(...q.center);return q.center.map(x=>x/l);};for(const q of far){const a=Math.acos(dir(q).reduce((s,x,i)=>s+x*sun[i],0));assert.ok(a>.6,`${k}: seen lit`);for(const p of far)if(p!==q)assert.ok(Math.acos(Math.min(1,dir(q).reduce((s,x,i)=>s+x*dir(p)[i],0)))>q.radius/4e9+p.radius/4e9,`${k}: clear of one another`);}}
 const count=k=>(at(k)||[]).filter(q=>!q.parent).length;for(const [k,n] of [['coruscant',4],['naboo',3],['kashyyyk',3],['dathomir',4],['jakku',2],['tatooine',3],['hoth',3],['kamino',3],['alderaan',0],['takodana',0]])assert.equal(count(k),n,k);
 const look=(k,i)=>at(k)[i].moon;assert.equal(look('nalhutta',0),'city');assert.equal(at('geonosis').find(q=>q.moon==='ice')!=null,true);assert.ok(at('onderon').some(q=>q.moon==='jungle'));assert.ok(at('endor').some(q=>q.moon==='ocean'));
 assert.equal(at('yavin').find(q=>q.parent).look[1],1,'orange');assert.deepEqual(at('mustafar').map(q=>q.kind),[3,3]);assert.equal(at('rishi').find(q=>q.parent).kind,2);assert.deepEqual(plain(R.sceneForKey('kuat',5e6).moons),[],'nothing new where the ships fly');
});
test('a battle on the ground has up to four of them over it by day, above the land and off the sun',()=>{
 for(const k of ['naboo','geonosis','endor','coruscant','mustafar']){const sun=[.6,.6,.529],b=plain(run(`groundParent(${JSON.stringify(k)},[.2,.3,.93],[.6,.6,.529])`));assert.ok(b.length>=2&&b.length<=5,k);for(const q of b){const l=Math.hypot(...q.center);assert.ok(q.center[1]/l>.12,k);if(!q.parent)assert.ok(q.center.reduce((s,x,i)=>s+x*sun[i],0)/l<.9,k);}}
 assert.equal(run('groundParent("alderaan",[0,1,0],[0,1,0])'),null);
});
test('the renderer knows every look, and draws a body only where it stands',()=>{
 const X=run('Gfx'),looks=new Set(Object.values(G.SKIES).flatMap(S=>[...Object.values(S.look||{}),...[...(S.more||[]),...(S.near||[])].map(q=>q[0]),S.parent].filter(Boolean)));for(const l of looks)assert.ok(/^gas[0-3]$/.test(l)||new RegExp(`\\b${l}: \\[\\[\\[`).test(gfx),l);
 const V={cam:{},ballSquare:X.Renderer.prototype.ballSquare},I=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],P=[1,0,0,0,0,2,0,0,0,0,-1,-1,0,0,-1,0],m={V:I,P},sq=(c,r)=>plain(V.ballSquare(m,c,r));
 const a=sq([0,0,-100],1);assert.ok(a.every((x,i)=>Math.abs(Math.abs(x)-[.01,.02,.01,.02][i])<1e-4));assert.equal(sq([0,0,100],1),null,'behind the eye');assert.equal(sq([300,0,-100],1),null,'beside the picture');assert.deepEqual(sq([0,-10,0],9.99999),[-1,-1,1,1],'over its ground: all of it');assert.deepEqual(sq([0,0,0],5),[-1,-1,1,1],'inside');
 const e=sq([1.02,0,-1],.1);assert.ok(e[0]>.85&&e[0]<.95&&e[2]===1,'cut at the edge');V.cam.ortho=true;assert.deepEqual(sq([0,0,-100],1),[-1,-1,1,1]);
});
test('the countries are what is told of the worlds, with as much plain land as before',()=>{
 const share=k=>plain(W.of(planet(k)).share);assert.ok(Math.abs(share('quell').sea-.8)<.02);assert.ok(Math.abs(share('corellia').sea-.7)<.02);assert.ok(share('byss').grass>.3&&share('byss').sea>.35);assert.ok(share('dathomir').forest>.08&&share('dathomir').swamp>.08);assert.ok(share('lianna').city>.6);assert.ok(share('kessel').forest>.15);assert.equal(G.BY.yagdhul.v.k,5);
 const red=W.of(planet('anaxes')).zones.find(z=>z.k==='forest');assert.ok(red.tree[0][0]>red.tree[0][1]*3&&red.c[0][0]>red.c[0][1]*3,'red woods');assert.ok(W.BIOMES.forest.tree[0][1]>W.BIOMES.forest.tree[0][0],'those of the other worlds stay green');
 let n=0,flat=0;for(const s of G.SYSTEMS){const w=W.of(planet(s.key));if(!w)continue;for(let i=0;i<20;i++){const q=W.pick(w,()=>((i*7919+13)%997)/997);n++;flat+=(q.lie||W.at(w,q.n).lie)==='flat'?1:0;}}assert.ok(flat/n>.5,'plains: '+flat/n);
});
