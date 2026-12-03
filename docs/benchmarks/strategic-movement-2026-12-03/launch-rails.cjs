const fs=require('fs'),path=require('path'),vm=require('vm');const root=process.argv[2],cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
// 3: profiles, fleet battle against strategic squadron
for(const k of ['xwing','tie_ln','ywing']){const xs=C.buildDesign('craft_'+k),p=C.fleetProfile(C.computeStats(xs),xs.name,xs);
 const da=plain(D.venator);da.key='A';const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[da],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[[{design:'A',air:[{craft:k,n:12,wingNo:1}]}],[{design:'A'}]]});
 const s=[...w.squads.values()][0];R.tick(w,.25);const d=s.drive,acc0=d?C.propulsionMotion(d).acc0:null,term=d?C.propulsionTerminalSpeed(d.p):null,tr=d?d.p.turnRate:null;
 console.log(JSON.stringify({craft:k,fleet:{maxSpeed:+p.maxSpeed.toFixed(1),accel:+p.accel.toFixed(2),turnRate:+p.turnRate.toFixed(3),corner:+(p.accel/p.turnRate).toFixed(1)},squad:{terminal:term&&+term.toFixed(1),acc0:acc0&&+acc0.toFixed(2),turnRate:tr&&+tr.toFixed(3),corner:acc0&&+(acc0/Math.min(1,tr)).toFixed(1)}}));}
// 6: every mouth
const M=R.RULES.hullM*.5;let rows=[],n=0;for(const [k,d] of Object.entries(D)){const p=d.p,ms=p?.mouths||[];if(!ms.length)continue;const sh=C.hullShape(p);ms.forEach((m,i)=>{n++;const r=R.launchRail({p},m),e=C.add(m.p,C.mul(m.n,R.RULES.exitD)),tb0=C.hullTB(sh,e,0),in0=!!tb0&&e[1]<=tb0[0]&&e[1]>=tb0[1];if(r.exit!==R.RULES.exitD||r.off!==0||in0)rows.push({k,i,exit:r.exit,off:+r.off.toFixed(1),railM:+Math.hypot(r.exit,r.off).toFixed(0),insideAtMargin0:in0});});}
console.log(JSON.stringify({mouths:n,changedOrInside:rows}));
