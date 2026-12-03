const fs=require('fs'),path=require('path'),vm=require('vm');const [root]=process.argv.slice(2),cx=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R}=vm.runInContext('({C:Core,R:Rts})',cx);
for(const k of Object.keys(R.CRAFT)){const c=R.CRAFT[k],p=R.craftPowerOf?R.craftPowerOf(c):c.powerProfile;console.log(k.padEnd(9),'table speed',c.speed,'turnK',c.systems?.turnK,'| profile',p?('maxSpeed '+Math.round(p.maxSpeed)+' turnRate '+(p.turnRate??'-')+' acc '+(p.propulsion?.ratedAccelMps2||0).toFixed(0)+' terminal '+Math.round(C.propulsionTerminalSpeed(p))+(p.estimated?' est':'')):'none');}
