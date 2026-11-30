const fs=require('fs'),vm=require('vm');const cx=vm.createContext({console});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(f,'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx),F=vm.runInContext('YardFleetData',cx).designs;const key=process.argv[2]||'mandator2';
const u=C.fleetUnit('i',key,JSON.parse(JSON.stringify(F[key].p)),0),s=C.fleetSystems(u);const ctx={sunk:()=>{},ev:()=>{},time:0,rand:Math.random};const H=C.heatProfile(u.p);
console.log('dis',H?.dis?.length,'dis cap sum',(H?.dis||[]).reduce((n,d)=>n+(d.cap||0),0).toExponential(2),'src',H?.src?.length,'links',H?.ln?.length);
for(let i=0;i<24;i++){C.allocateShipPower(u,s,{throttle:1},.25);C.heatTick(ctx,u,.25);if(i%4===3)console.log('engines full t',(i+1)/4,'P',u.pw.P.toExponential(2),'eng',u.pw.eng.toExponential(2),'cool',(u.pw.cooling||0).toExponential(2),'q',C.heatOf(u).qJ.toExponential(2),'online',C.heatOf(u).online);}
