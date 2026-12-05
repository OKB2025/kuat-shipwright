// Q-19: an ISD (the fleet profile) takes ion E kt at its bridge, then nothing more; the drain (20 kt/s) and the recovery run each second.
// For each E: parts stopped, the longest stop given at the hit, and when the last part and the bridge came back. Run: node ion-hold.cjs <root>
const fs=require('fs'),vm=require('vm'),path=require('path');const root=process.argv[2];
const cx=vm.createContext({console:{log(){},warn(){},error(){}}});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx);
const {C,F}=vm.runInContext('({C:Core,F:YardFleetData})',cx),KT=C.ION_KT,plain=d=>JSON.parse(JSON.stringify(d));
const torp=C.airRound('itorp').tt*C.TT/KT,shot=C.craftIonShotTT(1)*C.TT/KT,out=[];
for(const [name,E] of [['craft ion shot',shot],['ion torpedo',torp],['10 ion torpedoes',10*torp],['1e6 kt',1e6],['1e7 kt',1e7]]){
 const u=C.fleetUnit('i','imperial',plain(F.designs.imperial.p),0),mods=u.p.modules,bridge=mods.findIndex(m=>m.k==='bridge');let ev=[];const ctx=t=>({time:t,rand:()=>.5,ev:(_u,x)=>ev.push({t,x})});
 C.ionOverloadJ(u,E*KT,{i:bridge},ctx(0));const stopped=(u.ionOff||[]).length,given=Math.max(0,...(u.ionOff||[]).map(x=>x.until)),bGiven=(u.ionOff||[]).find(x=>x.i===bridge)?.until??null;
 let t=0,bBack=null,lastBack=null;const heat=u.ht?{...u.ht}:null;
 while((u.ionOff||[]).length&&t<5e6){const step=t<3600?1:60;C.ionDrain(u,step,null);t+=step;const before=new Set(u.ionOff.map(x=>x.i));C.ionRecover(u,ctx(t));const after=new Set(u.ionOff.map(x=>x.i));for(const i of before)if(!after.has(i)){lastBack=t;if(i===bridge)bBack=t;}}
 out.push({name,crewFrac:C.shipHeatCrewFraction?+C.shipHeatCrewFraction(u).toFixed(3):null,E:Math.round(E),stopped,longestGiven:Math.round(given),bridgeGiven:bGiven==null?null:Math.round(bGiven),bridgeBack:bBack,lastBack,leftAt:(u.ionOff||[]).length?t:0,bridgeAllowKt:+(C.ionAllowJ(mods[bridge])/KT).toFixed(1)});}
console.log(JSON.stringify(out,null,1));
