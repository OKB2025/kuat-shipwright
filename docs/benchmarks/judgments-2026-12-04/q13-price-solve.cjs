// Q-13 price: the ISD I's price fell 45,857 with the model volume of its sensors; the hull-and-armour factor alone (COST_HULL_ARMOR, as on 2026-12-04
// before) is solved so that it is 150,000,000 again (build + crew); the X-wing and the TIE/ln are checked. Run: node solve1.cjs <root>
const fs=require('fs'),path=require('path'),vm=require('vm');const root=process.argv[2];
const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8');const RE1=/COST_SCALE=([0-9.]+),COST_HULL_ARMOR=([0-9.]+);/;const [,S0,HA0]=core.match(RE1);
function run(ha,keys){const src=core.replace(RE1,`COST_SCALE=${S0},COST_HULL_ARMOR=${ha};`);const ctx=vm.createContext({console:{log(){},warn(){},error(){}},performance});
 for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),ctx);vm.runInContext(src,ctx);
 const C=vm.runInContext('Core',ctx);const out={};for(const k of keys){const st=C.computeStats(C.buildDesign(k));const S=C.designCost(st);out[k]={build:S.build,crew:S.crew,raw:st.cost};}return out;}
const ha0=+HA0,a=run(ha0,['imperial']).imperial,b=run(ha0*1.001,['imperial']).imperial,slope=(b.raw-a.raw)/(ha0*.001),target=150000000-a.crew,ha=ha0+(target-a.raw)/slope;
console.log('COST_HULL_ARMOR',ha0,'->',ha.toFixed(10),'raw',a.raw,'target',target,'slope',slope);
const ha1=+ha.toFixed(10),c=run(ha1,['imperial','craft_xwing','craft_tie_ln']);console.log('check',JSON.stringify(c),'imperial total',c.imperial.build+c.imperial.crew);
