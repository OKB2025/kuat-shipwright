// 2026-12-26 (user「地上車両などを作る上で足りない装置などは新しく追加していい」): a small vehicle on four wheels for the tests of the drive on wheels: a body 8 m long, wheels of 1.6 m across at x 1.5 and 6.5 and z ±1.9, on the ground at y 0. Each wheel has a tyre 2 m across round it
// and an arm to the body in its edit group (a group for each axle, as made with symmetry on). wheels: which of the four are there; low: how far the body hangs down.
module.exports=function smallCar(C,{wheels=[0,1,2,3],low=.9,tyre=2,cls='vehicle'}={}){
 const s=C.newShip({...C.HULLS.block,L:8,W:3,H:2.4},'小さな装輪車',cls);s.zoning='parts';s.zoningVersion=1;C.ensurePrimaryHull(s,{newDesign:true}).c=[4,low+1.2,0];let id=s.nextId;const add=p=>{s.parts.push({id:id++,...p});return id-1;},y=tyre/2;
 add({k:'chargeStore',c:[3,low+1.2,0],d:1,room:[1,1,1]});add({k:'cockpit',c:[6,low+1.2,0],d:1.2,room:[1.2,1.2,1.2]});
 const made=[[6.5,1],[6.5,-1],[1.5,1],[1.5,-1]].filter((_,i)=>wheels.includes(i)).map(([x,z])=>{const n=[0,0,z],round=(k,d,w,at)=>({k,c:[x,y,z*at],s:[d,d,w],form:'cylinder',taper:0,exterior:true,surfaceNormal:n});return {x,z,wheel:add(round('wheel',tyre*.8,.5,1.9)),tyre:add({k:'struct',c:[x,y,z*1.9],s:[tyre,.6,tyre],form:'box',taper:0,exterior:true}),arm:add({k:'struct',c:[x+.6,y+.2,z*1.55],s:[1.4,.3,.3],form:'box',taper:0,exterior:true})};});
 s.groups=[6.5,1.5].map(x=>({id:id++,parts:made.filter(m=>m.x===x).flatMap(m=>[m.wheel,m.tyre,m.arm]),fits:[],groups:[]})).filter(g=>g.parts.length);s.nextId=id;return {s,made};
};
// A body hung between two rings 8 m across at z ±2.5, each with a plate on its side and (drive) two wheels .8 m across that run on its inside at the bottom. up, ahead: where the middle of the body lies from the axle.
module.exports.hoopCar=function hoopCar(C,{up=-1,ahead=0,drive=true}={}){
 const s=C.newShip({...C.HULLS.block,L:3,W:2,H:1.6},'小さな二輪車','vehicle');s.zoning='parts';s.zoningVersion=1;C.ensurePrimaryHull(s,{newDesign:true}).c=[4+ahead,4+up,0];let id=s.nextId;const add=p=>{s.parts.push({id:id++,...p});return id-1;},disc=(k,d,w,x,y,z)=>({k,c:[x,y,z],s:[d,d,w],form:'cylinder',taper:0,exterior:true,surfaceNormal:[0,0,Math.sign(z)]});
 add({k:'chargeStore',c:[3.4+ahead,4+up,0],d:1,room:[1,1,1]});add({k:'cockpit',c:[4.8+ahead,4+up,0],d:1,room:[1,1,1]});
 const rings=[1,-1].map(z=>add(disc('struct',8,.6,4,4,z*2.5))),plates=[1,-1].map(z=>add(disc('struct',6,.1,4,4,z*2.85))),inner=[1,-1].map(z=>drive?[3.4,4.6].map(x=>add(disc('wheel',.8,.4,x,.9,z*2.5))):[]),arm=add({k:'struct',c:[4,1.6,1.7],s:[1.2,.6,1.6],form:'box',taper:0,exterior:true});
 s.groups=drive?[{id:id++,parts:[...inner.flat(),arm],fits:[],groups:[]}]:[];s.nextId=id;return {s,rings,plates,inner,arm};
};
