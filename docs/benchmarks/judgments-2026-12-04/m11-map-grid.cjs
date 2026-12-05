// M-11 grid: the clearance fixture's launcher (tests/missile-launcher-clearance.cjs) and its target placed behind / beside / ahead at
// several distances; one round each; struck or not, time, closest approach after clearing. argv[2] = root.
const fs=require('fs'),path=require('path'),vm=require('vm'),root=process.argv[2]||'/home/user/kuat-shipwright',cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),cx,{filename:file});
const {C,R}=vm.runInContext('({C:Core,R:Rts})',cx);
const src=fs.readFileSync(path.join(root,'tests/missile-launcher-clearance.cjs'),'utf8');eval(src.slice(src.indexOf('function profile'),src.indexOf('\ntest(')));
let hits=0,n=0;const rows=[];
for(const [dx,dz] of [[-200,0],[-600,0],[-1000,0],[-2000,0],[-4000,0],[0,500],[0,1500],[0,3000],[500,300],[1500,200],[3000,0],[6000,400],[-1500,1500]]){const {w,u,t}=battle();t.pos=[dx,1000,dz];const hp=t.hp;R.battleTick(w,u.sys,.1);u.order.fire=false;let m=w.missiles.find(x=>x.from===u.id),time=.1,minD=Infinity,ext=0;const m0=m;
 while(m&&time<60&&!u.dmgDone){R.battleTick(w,u.sys,.1);time+=.1;m=w.missiles.find(x=>x.from===u.id);if(m){if(!(m.launchClearance>0))minD=Math.min(minD,C.len(C.sub(m.pos,t.pos)));if(m.extend)ext++;}}
 n++;if(u.dmgDone>0)hits++;rows.push(`target ${dx},${dz}: ${u.dmgDone>0?'STRUCK':'missed'} at ${time.toFixed(1)} s, closest ${Math.round(minD)} m, extend steps ${ext}, flown ${Math.round(m0?.traveled??NaN)} of ${Math.round(m0?.range??NaN)} m`);}
rows.push(`struck ${hits}/${n}`);console.log(rows.join('\n'));
