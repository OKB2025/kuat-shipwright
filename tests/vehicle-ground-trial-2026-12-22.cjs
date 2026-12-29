// 2026-12-22 #181 (user「車両の試験は地上で行って。」; docs/vehicle-design-2026-12-22.md「公試」): the trial of a design begun as a vehicle takes
// place on the ground. Where the vehicle and its marks stand, what the ground does to the vehicle, to the rounds and to the practice craft,
// which controls stay, and the ground the renderer draws under them.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),gfx=read('js/gfx.js'),page=read('index.html');
const core=vm.createContext({console,navigator:{language:'en-US'}});for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/lang-en.js','js/i18n.js'])vm.runInContext(read(file),core,{filename:file});
const C=vm.runInContext('Core',core),en=s=>vm.runInContext('KSI18n.t('+JSON.stringify(s)+')',core),JA=/[\u3040-\u30ff\u3400-\u9fff]/;
function section(text,start,end){const a=text.indexOf(start),b=text.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,start);return text.slice(a,b);}
const line=start=>section(app,start,'\n')+'\n',near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,`${m||''} ${a} vs ${b}`),len=a=>Math.hypot(...a);
const R=6.12e6;
// The vehicle's model: 20 m long, 3 m from its centre down to its lowest point.
function ground(extra={}){
 const x=vm.createContext({console,C,Math,setTimeout});vm.runInContext(`let ship=C.newShip({L:20,W:8,H:7,prof:'box'},'v','vehicle'),S={power:1e12},struck=[];const num=v=>String(v),spaceImpact=(p,v,k,s)=>struck.push([p,s]),spaceWorld=u=>u.at,trialSys=()=>({planet:{radius:${R}},sun:[.787,.407,.463]}),trialProfile=()=>trial.p;`,x);
 for(const l of ['const tv={','function trialRot(','function trialFrame(','const trialCol=','const trialApplyT='])vm.runInContext(line(l),x);
 vm.runInContext('const TRIAL_PD={drones:4,speed:300,turn:.7};var trial='+JSON.stringify({on:true,ground:true,still:false,grounded:false,mode:'trial',V:[0,0,0],throttle:.6,turrets:[],launchers:[],fx:[],p:{len:20,width:8,grid:{P:1e12}},asset:{geometry:{center:[1,2,0],bounds:[-9,-1,-4,11,4,4]}},...extra})+';',x);
 vm.runInContext(section(app,"const TRIAL_GROUND_SYS=",'// Target buoys sit ahead'),x);vm.runInContext(section(app,'const trialDroneRise=','// Weapons fire from stored energy'),x);vm.runInContext(section(app,'function trialInitialPose(','function trialDust('),x);
 const run=code=>vm.runInContext(code,x);run('{const pose=trial.ground?trialInitialPose(trialSys()):null;if(pose){trial.P=pose.P;trial.R=pose.R;}}');return run;
}
const get=v=>JSON.parse(JSON.stringify(v));

test('the vehicle stands with its lowest point on the surface, by day, level and facing along it',()=>{
 const run=ground(),P=get(run('trial.P'));near(run('trialGroundClear()'),3,1e-9);near(len(P),R+3,1e-6);near(run('trialGroundHeight()'),0,1e-6);
 const up=P.map(v=>v/len(P)),fwd=get(run('trialCol(trial.R,0)'));near(up[0]*fwd[0]+up[1]*fwd[1]+up[2]*fwd[2],0,1e-12);
 const sun=[.787,.407,.463];assert.ok((up[0]*sun[0]+up[1]*sun[1]+up[2]*sun[2])/len(sun)>.3,'the sun is up');
});
test('the clearance follows the attitude: the vehicle on its nose stands higher',()=>{
 const run=ground();assert.ok(run('trialGroundClear(trialFrame([0,-1,0],[0,0,1]),[0,1,0])')>9.9);near(run('trialGroundClear(trialFrame([0,0,-1],[0,-1,0]),[0,1,0])'),2,1e-9,'on its back its top is lowest');
});
test('the ground takes the speed downward and leaves the speed along it; a fallen hull lies still',()=>{
 const run=ground();run(`trial.P=[0,${R}+1,0];trial.V=[30,-12,5];trialGroundHold(false)`);let V=get(run('trial.V'));near(run('trialGroundHeight()'),0,1e-6);assert.equal(run('trial.grounded'),true);near(V[1],0,1e-9);assert.deepEqual([V[0],V[2]],[30,5]);
 run('trial.V=[3,8,0];trialGroundHold(false)');assert.equal(get(run('trial.V'))[1],8,'it may rise');
 run(`trial.P=[0,${R}+20,0];trialGroundHold(false)`);assert.equal(run('trial.grounded'),false);near(run('trialGroundHeight()'),17,1e-6);
 run(`trial.P=[0,${R}-1,0];trial.V=[3,-8,0];trialGroundHold(true)`);assert.deepEqual(get(run('trial.V')),[0,0,0]);
});
test('a line meets the surface where the sphere has it, and only within the range',()=>{
 const run=ground();near(run(`trialSurfaceHit([0,${R}+5,0],[0,-1,0],100)`),5,1e-3);assert.equal(run(`trialSurfaceHit([0,${R}+500,0],[0,-1,0],100)`),null);assert.equal(run(`trialSurfaceHit([0,${R}+5,0],[0,1,0],1e9)`),null);
 const a=-.01,t=run(`trialSurfaceHit([0,${R}+5,0],[Math.cos(${a}),Math.sin(${a}),0],2000)`);near(Math.hypot(t*Math.cos(a),R+5+t*Math.sin(a)),R,1e-2);
});
test('a round ends on the ground, where it struck it, and not in a trial over a planet',()=>{
 const run=ground();run(`var b={prev:[0,${R}+4,0],pos:[300,${R}-96,0],life:1};trialGroundCut(b);`);let b=get(run('b'));near(b.pos[0],12,.01);near(b.pos[1],R,.01);assert.equal(b.life,1,'it may still strike what stands before that point');run('trialGroundStrike(b)');assert.equal(run('b.life'),0);assert.equal(run('struck.length'),1);
 run(`b={prev:[0,${R}+4,0],pos:[300,${R}+4,0],life:1};trialGroundCut(b);trialGroundStrike(b)`);assert.equal(run('b.life'),1);
 const orbit=ground({ground:false});orbit(`trial.P=[0,${R}+3,0];var b={prev:[0,${R}+4,0],pos:[300,${R}-96,0],life:1};trialGroundCut(b);trialGroundStrike(b)`);assert.equal(orbit('b.life'),1);
});
// 2026-12-23: a vehicle that drives finds the way straight ahead free (it ran into the first mark at full throttle); one that stands has the first straight ahead.
test('the four marks stand on the ground within the reach of the guns, apart from each other and from the vehicle, the first straight ahead of one that stands, none in the way of one that drives',()=>{
 for(const [L,reach] of [[20,860],[300,2800],[2,194]])for(const still of [true,false]){
  const run=ground({still,p:{len:L,width:L*.4,grid:{P:1}},turrets:[{reach,pd:false},{reach:9e4,pd:true}],battle:{b:{units:[]}}});assert.equal(run('trialGroundReach()'),reach);const at=[];
  for(let i=0;i<4;i++){const pos=get(run(`(()=>{const p=trialGroundMark(${i},true);trial.battle.b.units.push({trialTarget:${i},at:p});return p;})()`));near(len(pos),R+3,1e-6,'on the ground');at.push(pos);}
  const P=get(run('trial.P')),d=at.map(p=>len(p.map((v,k)=>v-P[k])));[9,14,20,27].forEach((k,i)=>near(d[i],reach*k/40+L*.6,.01)/* along the ground; the straight line is a few mm off */);assert.ok(d.at(-1)-L*.6<reach);
  for(let i=0;i<4;i++)for(let j=0;j<i;j++)assert.ok(len(at[i].map((v,k)=>v-at[j][k]))>L*1.2-1e-6,`${L} m: ${i} and ${j}`);
  const f=get(run('trialCol(trial.R,0)')),beside=at.map(p=>{const to=p.map((v,k)=>v-P[k]),x=to[0]*f[0]+to[1]*f[1]+to[2]*f[2];return {x,off:len(to.map((v,k)=>v-x*f[k]))};});
  if(still){assert.ok(beside[0].x>0);near(beside[0].off/d[0],0,1e-3,'the first is straight ahead');}
  else{for(const b of beside)assert.ok(b.off>(L+L*.4)*.5,`${L} m: ${b.off} m off the way`);assert.ok(beside[0].off<(Math.max(10,L)+Math.max(8,L*.4))*.6&&beside[0].x>d[0]*.7,'the first stands just beside it');}
 }
 assert.equal(ground()('trialGroundReach()'),C.FITS.claser.gunRule.rangeM,'without a gun or a missile: the reach of a fighter\'s laser');
});
test('the practice craft keep above the ground there, and fly as they did over a planet',()=>{
 const run=ground();run('trialDronesStep(.05)');for(let k=0;k<2400;k++)run('trialDronesStep(.05)');
 let low=Infinity;for(let k=0;k<1200;k++){run('trialDronesStep(.05)');for(const d of get(run('trial.drones.map(d=>d.pos)')))low=Math.min(low,len(d)-R);}assert.ok(low>=60-1e-6,String(low));
 const orbit=ground({ground:false});assert.equal(orbit('trialDroneRise(-700)'),-700);assert.equal(run('trialDroneRise(-700)'),850);
});
test('a design begun as a vehicle, and no other, is tried on the ground; without reactor output nothing is tried',()=>{
 const start=section(app,'async function trialStart(','\n}\n');assert.match(start,/const ground=!opts\.design&&!opts\.battle&&!opts\.rts&&!opts\.patrol&&trialVehicle\(\)/);
 const run=ground();assert.equal(run('trialVehicle()'),true);run("ship=C.newShip({L:20,W:8,H:7,prof:'box'},'f','fighter')");assert.equal(run('trialVehicle()'),false);
 assert.equal(run('trialReactorOn()'),true);run('trial.p.grid.P=0');assert.equal(run('trialReactorOn()'),false);
 assert.match(start,/if\(ground\)\{if\(!trialReactorOn\(\)\)\{toast\([^)]*\);return;\}\}/);
});
test('a standing vehicle answers no throttle, and the star map, jumps, start places and other craft stay out of the ground trial',()=>{
 const run=ground();run(line('function trialThrottleCommand('));assert.equal(run('trialThrottleCommand()'),.6);run('trial.still=true');assert.equal(run('trialThrottleCommand()'),0);
 for(const l of ['const trialCanSpawn=','const trialStartFree='])assert.match(line(l),/!trial\.ground/);
 assert.match(app,/if\(trial\.ground&&\(cmd==='map'\|\|cmd==='start'\|\|cmd\.startsWith\('jump:'\)\|\|\/\^\(spawn\|wing\)\/\.test\(cmd\)\)\)\{toast\(/);
});
test('every new line of the ground trial has its English',()=>{
 for(const s of ['設計した車両を地上から走らせ、速度・加速・旋回と武装の射界を確かめます。ノズルで進み、動き方は航空機と同じです。','設計した車両を地上に置き、停止したまま、砲塔の旋回・射界・射撃を確かめます。','電源がないため公試に出られません。充電区画を作るか、反応炉と燃料の供給を確認してください。','電源がないため公試を行えません。充電区画を作るか、反応炉と燃料の供給を確認してください。',/* 2026-12-23 #192 (user「反応炉は基本車両には搭載しない方針で」): a vehicle runs on its charging zones, so the refusal speaks of its power, not of a reactor alone *//* 2026-12-24 these three were 「車輪・脚での走行はまだ…」; legs walk now (user「実際にこうやって動かされるAT-ATとできるように各パーツを実装して」), and why some do not is said in lines of its own *//* 2026-12-26 the three lines that said wheels are not worked out yet are gone: vehicles drive on them */'アクセル','ブレーキ','ハンドル','停止中に押すと後退','後退中','制動','後退','左右に動かすと曲がり、離すと直進に戻る。','ノズルがないため動けません。','加速度が 0 G のため動けません。推進・慣性補償・構造の上限を確認してください。','地上の公試では使いません','接地','自車','左いっぱい','直進','右いっぱい',/* 2026-12-26 the button 「水平・直進」 went with the stick *//* 2026-12-28 (user「地上兵器や艦船、航空機の操作UIも…作り直して」, docs/control-ui-2026-12-28.md): why the guns are silent is said under the sight, in the present words */'射界の外です','射界の外：車体の向きを変える','コルサント 地上','車両の公試']){assert.ok(app.includes(s)||page.includes(s),s);assert.doesNotMatch(en(s),JA,s);}
 for(const s of ['車輪で走るには、地面に届く車輪が 3 つ以上（前後と左右に離す）か、左右に 1 つずつ必要です。構造物で組んだ輪は車輪に数えません。中心の空いた輪は、部品「車輪」の「フープ・ホイール」で作ってください。 停止したまま試験します','左右の 2 輪で立つには、車体の中心を車軸の近くに、低く置いてください。 停止したまま試験します','推力 45%','左 60%','右 5%','公試記録　最高速度 24 m/s · 0→全速 — · 旋回径 — · 射撃 6 発 / 命中 4 / 撃破 1','公試記録　射撃 23 発 / 命中 4 / 撃破 1','W アクセル · S ブレーキ（止まってから押すと後退） · A/D ハンドル · R/F 上げ下げ · Q/E ロール · Space 射撃 · C 斉射/連続 · M ミサイル · L ミサイル照準 · G 主砲照準 · H スクリーンショット · Z 水平復帰 · V 視点 · ドラッグで照準 · ホイールで距離','Space 射撃 · C 斉射/連続 · M ミサイル · L ミサイル照準 · G 主砲照準 · H スクリーンショット · V 視点 · ドラッグで照準 · ホイールで距離'])assert.doesNotMatch(en(s),JA,s);
 const help=page.match(/<dt>車両の公試<\/dt><dd>([^<]*)<\/dd>/);assert.ok(help);assert.doesNotMatch(en(help[1]),JA);
});
test('the ground is drawn where the sphere is: the distance worked out from the eye\'s height agrees with the exact one',()=>{
 // the lines of FS_GROUND, in doubles: c = the look against the vertical, q = height / radius
 assert.match(gfx,/B=\(1\.0\+q\)\*c,Q=q\*\(2\.0\+q\),D=B\*B-Q/);assert.match(gfx,/float t=uR\*Q\/\(-B\+sqrt\(D\)\)/);
 for(const h of [.5,5,400,3e4])for(const c of [-1,-.3,-.02,-.004]){const q=h/R,B=(1+q)*c,Q=q*(2+q),D=B*B-Q;if(D<0)continue;const t=R*Q/(-B+Math.sqrt(D));near(Math.hypot(t*Math.sqrt(1-c*c),R+h+t*c),R,1e-3,`h ${h} c ${c}`);
  const f=Math.fround,qf=f(f(h)/f(R)),Bf=f(f(1+qf)*f(c)),Qf=f(qf*f(2+qf)),Df=f(f(Bf*Bf)-Qf);if(Df>0)near(f(f(f(R)*Qf)/f(-Bf+f(Math.sqrt(Df)))),t,t*2e-2,'in the 32 bits the card has');}
});
// 2026-12-24 (regression review): the ground's program was left out of the list the 3D view gives back when it is closed.
test('the 3D view gives back every program it made, the ground\'s too',()=>{
 const made=[...new Set([...gfx.matchAll(/this\.(p[a-z]+)\s*=\s*compile\(/g)].map(m=>m[1]))],back=section(gfx,'  dispose() {\n    this.disposed=true;const gl=this.gl;','WEBGL_lose_context');
 assert.ok(made.includes('pground')&&made.length>=8,made.join(' '));for(const k of made)assert.match(back,new RegExp('this\\.'+k+'[,\\]]'),k);
});
test('a unit\'s shadow is read at the same place of its map from the eye as in the unit\'s own frame',()=>{
 const x=vm.createContext({Math,Float32Array});vm.runInContext(section(gfx,'function groundShadowMatrix(','const LOOKS = {'),x);
 const rnd=k=>Math.sin(k*12.9898)*.5,M=Float32Array.from({length:16},(_,i)=>rnd(i+1)),a=.7,b=.4,Rm=[Math.cos(a),0,-Math.sin(a), Math.sin(a)*Math.sin(b),Math.cos(b),Math.cos(a)*Math.sin(b), Math.sin(a)*Math.cos(b),-Math.sin(b),Math.cos(a)*Math.cos(b)],c=[1,2,-3],pos=[40,-6,9];
 const E=x.groundShadowMatrix(M,Rm,pos,c),mul=(m,v)=>[0,1,2,3].map(i=>m[i]*v[0]+m[4+i]*v[1]+m[8+i]*v[2]+m[12+i]);
 for(const p of [[0,0,0],[5,2,1],[-3,8,30]]){const w=[0,1,2].map(i=>Rm[i]*(p[0]-c[0])+Rm[3+i]*(p[1]-c[1])+Rm[6+i]*(p[2]-c[2])+pos[i]);mul(M,p).forEach((v,i)=>near(mul(E,w)[i],v,2e-5));}
});
test('the light of the ground is the space light plus the sky\'s, and goes out with the air as the vehicle climbs',()=>{
 const LOOKS=vm.runInNewContext('const L1=[0,1,0],L2=[0,-1,0];'+section(gfx,'const LOOKS = {','// Meshes that cast')+';LOOKS',{C});
 const x=vm.createContext({C,Math,LOOKS});vm.runInContext('function Renderer(){}'+section(gfx,'function stellarLightColor(','// The shadow map:'),x);x.LOOKS=LOOKS;
 const look=h=>get(vm.runInContext(`new Renderer().pickLook({fleet:[],planet:{sun:[.787,.407,.463]},ground:${h==null?'null':`{P:[0,${R+h},0],R:${R}}`}})`,x));
 const space=look(null),low=look(3),high=look(4e5);assert.deepEqual(space.sky,get(LOOKS.space.sky));assert.deepEqual(low.sky,get(LOOKS.ground.sky));assert.deepEqual(low.C1,get(LOOKS.space.C1));assert.ok(low.sky[0]>space.sky[0]*3);near(high.sky[0],space.sky[0],1e-3);assert.notEqual(low.key,space.key);
});
