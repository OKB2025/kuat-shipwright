'use strict';
// 2026-12-30: a ship going into hyperspace beside 24 ships or more must not stop the battle. The grid of who is near whom was made as wide as that ship's way in one step (thousands of km, millions of cells a ship), and the step never ended.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,R,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),J=v=>JSON.parse(JSON.stringify(v)),S='munificent';
const N=26,d=J(data.designs[S]);d.key=S;
test('the step ends, and the ships beside it are as they are without the grid',()=>{
 const go=min=>{const was=C.HULL_GRID.min;C.HULL_GRID.min=min;try{const w=R.createWorld({region:'kuat',seed:5,designs:[d],sides:[{faction:'cis',ai:false,start:0},{faction:'cis',ai:false,start:14}],fleets:[N,1].map((n,s)=>({ctgs:[{name:'c'+s,tgs:[{name:'g'+s,deploy:{sys:8},ships:Array.from({length:n},()=>({design:S}))}]}]}))});
  const us=[...w.units.values()].filter(u=>u.side===0),f=us[N-1];R.step(w,.25);for(let i=0;i<3;i++){f.velocity=[15e6,0,0];R.step(w,.25);}return us.slice(0,-1).map(u=>u.pos.map(x=>Math.round(x*100)/100));}finally{C.HULL_GRID.min=was;}};
 assert.deepEqual(J(go(24)),J(go(1e9)));
});
