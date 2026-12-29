const path=require('path'),root=process.env.ROOT||'/home/claude/fm',{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v));
function world({A,B,fa='empire',fb='republic',d=80,seed=3,ai=[true,true],strategy=[],extra={}}){
 const all=[...new Set([...A,...B].flat())],designs=all.map(k=>({...J(data.designs[k]),key:k}));
 const force=(f,gs)=>({ctgs:[{name:f,tgs:gs.map((l,j)=>({name:(f==fa?'A':'B')+(j+1),deploy:{sys:5},ships:l.map((x,i)=>({design:x,name:x+j+i,air:R.defaultAir(data.designs[x].info,f)}))}))}]});
 const w=R.createWorld({seed,region:'kuat',designs,convoyMode:false,sides:[{faction:fa,ai:ai[0],strategy:strategy[0],...(extra.s0||{})},{faction:fb,ai:ai[1],strategy:strategy[1],...(extra.s1||{})}],fleets:[force(fa,A),force(fb,B)],...(extra.w||{})});
 const gs=[...w.groups.values()];for(const side of [0,1]){const mine=gs.filter(g=>g.side===side);mine.forEach((g,j)=>g.units.forEach((id,i)=>{const u=w.units.get(id);delete u.warp;const s=side?1:-1;u.pos=[s*(d*500),0,(j-(mine.length-1)/2)*16000+3000*i];u.yaw=s>0?Math.PI:0;u.velocity=[0,0,0];}));for(const g of mine){g.tf=null;g.holdPos=null;}}
 return w;}
const G=(w,s)=>[...w.groups.values()].filter(g=>g.side===s);
const st=(w,s)=>[...w.units.values()].filter(u=>u.side===s&&!u.dead&&!u.out&&u.status!=='carried').reduce((n,u)=>n+R.unitStrength(u),0);
const c=(w,g)=>{const l=g.units.map(i=>w.units.get(i)).filter(u=>u&&!u.dead);return l.length?l.reduce((a,u)=>a.map((v,i)=>v+u.pos[i]/l.length),[0,0,0]):null;};
module.exports={C,R,data,world,G,st,c};
