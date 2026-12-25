// 2026-12-04 X-7 (user「古い判定、誤った判定を全て作り直して」「シールドに限らず全て」; docs/judgment-audit-2026-12-04.md): a trial gun held its fire for a
// friend anywhere along its line out to its full reach, so a friend beyond the locked target held it. The battle (Core fireBlocker) looks
// along the line to the target only, and a friend near the target takes a share of the misses. trialGunnery now ends the line at the
// locked target; with nothing locked it is the gun's reach, as before.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),app=fs.readFileSync(path.join(root,'js/app.js'),'utf8');
const line=start=>{const l=app.split('\n').find(x=>x.startsWith(start));assert.ok(l,start);return l;};
const cut=name=>{const i=app.indexOf('function '+name+'(');assert.ok(i>=0,name);const j=app.indexOf('\nfunction ',i+1);return app.slice(i,j);};
const cx=vm.createContext({trial:null});vm.runInContext(line('const tv=')+'\n'+line('const trialApplyT=')+'\n'+cut('trialBoxOnLine')+'\n'+cut('trialAllyOnLine')+'\nthis.f={tv,trialAllyOnLine};',cx);
const {trialAllyOnLine}=cx.f,I=[1,0,0,0,1,0,0,0,1];
const friend=x=>({pos:[x,0,0],R:I,p:{len:150,height:30,width:80}});
// the reach the gun's line ran to, and what trialGunnery gives now: min(reach, distance to the locked target)
const reach=10000,lineTo=lock=>lock==null?reach:Math.min(reach,lock);
test('a friend beyond the locked target does not hold the gun; one between does; with no lock the reach decides',()=>{
 cx.trial={targets:[],escorts:[friend(6000)]};
 assert.ok(trialAllyOnLine([0,0,0],[1,0,0],lineTo(null)),'no lock: a friend at 6 km within the 10 km reach holds it (as before)');
 assert.equal(trialAllyOnLine([0,0,0],[1,0,0],lineTo(4000)),null,'locked at 4 km: the friend 2 km beyond it does not');
 cx.trial={targets:[],escorts:[friend(2000)]};assert.ok(trialAllyOnLine([0,0,0],[1,0,0],lineTo(4000)),'a friend at 2 km, between: it holds');
 cx.trial={targets:[],escorts:[friend(4050)]};assert.ok(trialAllyOnLine([0,0,0],[1,0,0],lineTo(4000)),'a friend whose hull reaches over the target\'s centre still counts (the battle\'s line runs to the centre, its hull judged)');
});
test('trialGunnery ends the line at the locked target',()=>{
 /* 2026-12-25 expectation changed (user「主砲管制枠の機能を無くす。今実装されてる「兵装を選べる」機能により同じTTごとに選んで射撃をする(それ以外は自動射撃)」, docs/main-gun-choice-2026-12-25.md): a gun that fires by itself
    ends its line at the enemy it is on; the trigger's guns end theirs at the locked target, as before. */
 assert.ok(/toLock=t\.autoFoe\?tv\.len\(tv\.sub\(tv\.sub\(t\.autoFoe\.pos,trial\.P\),t\.oW\)\):lock&&lockRel\?tv\.len\(tv\.sub\(lockRel,t\.oW\)\):null;t\.held=!!trialAllyOnLine\(tv\.add\(trial\.P,t\.oW\),trialApply\(R,t\.bd\),toLock!=null\?Math\.min\(reachLine,toLock\):reachLine\)/.test(app));
 assert.ok(/reachLine=Math\.max\(t\.reach\|\|TRIAL_GUN\.range,trial\.p\.len\*2\)/.test(app),'the reach line as before');
});
