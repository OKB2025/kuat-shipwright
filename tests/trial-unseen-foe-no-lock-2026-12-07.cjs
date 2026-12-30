// 2026-12-07 Q-4 (docs/judgment-audit-2026-12-04.md; user: カーソルが出てきてなく単に目を凝らせば見えるという話ならそのままで): flying a
// ship in a strategic-map battle, an enemy ship the side holds no fix on is drawn where it is (the eye may find it) but gets no bracket
// of its own, no lock and is no target to choose; the guns still fire where the player aims and bolts still strike it. Before, only the
// watched view (spectate) did this, and the flown ship's view bracketed, locked and chose such a ship at its true place.
// The functions are taken out of js/app.js and run on stand-ins, as tests/fleet-view-3d.cjs does.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
function fn(name){const m=new RegExp('function '+name+'\\s*\\(').exec(app);assert.ok(m,name);for(let i=app.indexOf('}',m.index);i>=0;i=app.indexOf('}',i+1)){const s=app.slice(m.index,i+1);try{new vm.Script(s);return s;}catch{}}assert.fail(name);}
const line=start=>{const i=app.indexOf(start);assert.ok(i>=0,start);return app.slice(i,app.indexOf('\n',i));};
const plain=v=>JSON.parse(JSON.stringify(v));
// One flown ship at the origin looking down +x; three enemy ships and one of the player's own: e1 (fixed) and e2 (no fix) dead ahead,
// e3 (no fix) nearer but off the sight line, a1 (own side) ahead. The sight locks the ship nearest the sight line by angle, so e2 (on the
// line) would win over e1 (30 m off it) if both counted.
function world({rts=true,spectate=false}={}){
 const unit=(id,side)=>({id,side,sys:0}),ship=(id,side,pos)=>({id,ship:true,unit:unit(id,side),alive:true,ally:side===0,pos,vel:[0,0,0],radius:50,name:id});
 const targets=[ship('e1',1,[9000,30,0]),ship('e2',1,[6000,0,0]),ship('e3',1,[0,3000,0]),ship('a1',0,[4000,0,0])];
 const cx=vm.createContext({voy:{w:{}},fixed:new Set(['e1']),notices:[],commands:[],
  trial:{battle:rts||spectate?{rts:rts?{sys:0}:null,spectate,b:{units:targets.map(t=>t.unit)}}:null,P:[0,0,0],p:{len:100},asset:{geometry:{targetRadius:60}},craft:false,turrets:[],launchers:[],targets,gunMode:'free',gunTarget:null},
  view:{eye:()=>[0,0,0],cam:{target:[1,0,0]}},C:{clamp:(x,a,b)=>Math.min(b,Math.max(a,x)),missileRange:()=>0},
  R:{alive:()=>true,systemUnits:()=>[{side:0}]/* the player has a ship in the system */},trialPilotThreats:()=>[],
  toast:s=>cx.notices.push(s),trialCommand:c=>{cx.commands.push(c);cx.trial.gunMode=c.split(':')[1];},T:s=>s,esc:s=>s,num:(x,d)=>x.toFixed(d)});
 vm.runInContext([line('const tv='),line('const TRIAL_GUN='),line('const TRIAL_PILOT_HIT='),'const voyContactFix=u=>fixed.has(u.id);',fn('voy3DSeen'),fn('trialUnseenFoe'),fn('trialAim'),fn('trialGunTarget'),fn('padTarget')].join('\n'),cx);
 return {cx,run:s=>vm.runInContext(s,cx),byId:id=>targets.find(t=>t.id===id)};
}
test('the sight takes no lock on an enemy ship without a fix; it locks the fixed one behind it (Q-4)',()=>{
 const {run}=world();
 assert.equal(run('trialUnseenFoe(trial.targets[1])'),true,'e2: no fix');assert.equal(run('trialUnseenFoe(trial.targets[0])'),false,'e1: fixed');assert.equal(run('trialUnseenFoe(trial.targets[3])'),false,'own ship');
 assert.equal(run('trialAim().lock?.id'),'e1','e2 lies on the sight line but has no fix; e1, just off it, is locked');
 run('fixed.delete("e1")');assert.equal(run('trialAim().lock'),null,'nothing to lock: no cursor on what the side has not found');
 assert.deepEqual(plain(run('trialAim().point')),[20000,0,0],'the sight line still reaches out (the guns fire where the player aims)');
});
test('unchanged where the side sees everything: a battle that is not on the strategic map, and the side\'s fix once it has one',()=>{
 const {run}=world({rts:false,spectate:false});assert.equal(run('trial.battle'),null);assert.equal(run('trialAim().lock?.id'),'e2','no fog: the ship on the line');
 const w2=world();w2.run('fixed.add("e2")');assert.equal(w2.run('trialAim().lock?.id'),'e2','with a fix it is locked as before');
});
test('the fixed battery (敵方固定) lets go of a ship the side loses its fix on and does not pick one without a fix as the nearest (Q-4)',()=>{
 const {run}=world();run('fixed.add("e2")');assert.equal(run('trialGunTarget(trial.targets[1])?.id'),'e2','held while fixed');
 run('fixed.delete("e2")');assert.equal(run('trialGunTarget(null)?.id'),'e1','the fix is lost: the nearest ship with a fix instead (e3 and e2 are nearer, without one)');
 run('fixed.delete("e1")');assert.equal(run('trialGunTarget(null)'),null,'none with a fix: no target');
});
test('the pad\'s target step lists only ships with a fix (Q-4)',()=>{
 const {cx,run}=world();run('fixed.add("e3")');run('padTarget(0)');assert.equal(run('trial.gunTarget.id'),'e3','the nearest with a fix (e2, nearer on the line, has none)');
 run('padTarget(1)');assert.equal(run('trial.gunTarget.id'),'e1');run('padTarget(1)');assert.equal(run('trial.gunTarget.id'),'e3','only e3 and e1 to step through');
 run('fixed.clear()');run('trial.gunTarget=null');run('padTarget(0)');assert.equal(run('trial.gunTarget'),null);assert.equal(cx.notices.at(-1),'目標がありません');
});
test('the flown view brackets such a ship only where the side holds it to be; its model is still drawn; bolts still strike it (Q-4)',()=>{
 const marks=fn('trialMarkers');
 assert.match(marks,/if\(B\.rts&&!voy3DSeen\(u\)\/\*[^*]*\*\/\)\{const est=voyContactPos\(u\);if\(est\)items\.push\(\{id:'u'\+u\.id,pos:spaceWorldPos\(est\),cls:'foe',lab:/,'flying as well as watching: the estimate, no t (so no lock bracket)');
 assert.doesNotMatch(marks,/B\.rts&&B\.spectate&&!voy3DSeen/);
 assert.match(fn('spaceDrawUnits'),/if\(B\.rts&&B\.spectate&&!voy3DSeen\(u\)&&!voyInSight\(u\)\)continue;/,'the model is hidden only when watching (user: 目を凝らせば見えるならそのままで)');
 assert.doesNotMatch(fn('spaceRefresh'),/voy3DSeen|trialUnseenFoe/,'trial.targets (what bolts and missiles strike) keeps every ship');
});
