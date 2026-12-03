// The same pair (hammerhead ordered onto a cr90 that holds, 15 km ahead) in the fleet battle (fleetTick) and on the strategic map (R.tick):
// the speed on the passes and how far it runs out before it comes in again. usage: node measure7.cjs <root>
const fs=require('fs'),path=require('path'),vm=require('vm');const [root]=process.argv.slice(2),cx=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
function stats(step,get,secs=300){let ph=null,rows=[],cur=null,min=Infinity;for(let s=0;s<secs;s+=.25){step();const {u,t}=get();if(!u||!t)break;const d=C.len(C.sub(t.pos,u.pos)),v=C.len(u.velocity),p=u.pass?.phase||null;min=Math.min(min,d);
  if(p!==ph){if(cur)rows.push(cur);cur={phase:p,t0:s,d0:Math.round(d),vMin:v,vMax:v,vSum:0,n:0};ph=p;}cur.vMin=Math.min(cur.vMin,v);cur.vMax=Math.max(cur.vMax,v);cur.vSum+=v;cur.n++;cur.d1=Math.round(d);}
 if(cur)rows.push(cur);return {nearest:Math.round(min),legs:rows.slice(0,7).map(r=>`${r.phase}@${r.t0}s d ${r.d0}→${r.d1} v ${r.vMin.toFixed(0)}–${r.vMax.toFixed(0)} (mean ${(r.vSum/r.n).toFixed(0)})`)};}
{const a=C.fleetUnit('a','hammerhead',D.hammerhead.p,0),b=C.fleetUnit('b','cr90',D.cr90.p,1);a.pos=[0,0,0];a.yaw=0;b.pos=[15000,0,0];b.yaw=Math.PI;a.order={type:'attack',target:'b'};b.order={type:'hold'};
 const B=C.fleetBattle([a,b],true);console.log('fleetTick',JSON.stringify(stats(()=>C.fleetTick(B,.25,{collide:false,rules:{...C.FLEET_RULES,damage:0}}),()=>({u:B.units.find(x=>x.id==='a'&&!x.dead),t:B.units.find(x=>x.id==='b'&&!x.dead)})),null,1));}
{const da=plain(D.hammerhead),db=plain(D.cr90);da.key='A';db.key='B';
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'c',tgs:[{name:'g',ships:[{design:'A'}]}]}]},[{design:'B'}]]});
 const g=[...w.groups.values()].find(g=>g.side===0),fg=[...w.groups.values()].find(g=>g.side===1),u=w.units.get(g.flag),t=w.units.get(fg.flag);
 fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul([Math.cos(u.yaw),0,Math.sin(u.yaw)],15000));t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];R.orderGroup(w,fg.id,{type:'hold'});R.orderGroup(w,g.id,{type:'attack',target:t.id});
 console.log('R.tick',JSON.stringify(stats(()=>R.tick(w,.25),()=>({u:R.alive(u)?u:null,t:R.alive(t)?t:null})),null,1));}
