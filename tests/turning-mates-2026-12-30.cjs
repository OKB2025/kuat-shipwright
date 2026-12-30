// 2026-12-30 Two ships of one side abreast that come about together: the bow of the one swings into the side of the other. How they will lie is looked at with their turning (hullTurnMeet), not along straight
// ways only; before, they passed 2 m apart. docs/side-thrust-2026-12-28.md. Run on js/core.js.
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C,data}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root),p=data.designs.imperial2.p,deg=Math.PI/180;
const ship=(id,pos,speed,turn)=>{const yaw=152*deg;return {id,p,team:0,side:0,pos,yaw,yawRate:turn*deg,velocity:[Math.cos(yaw)*speed,0,Math.sin(yaw)*speed]};};
const pair=turn=>[ship('A',[34429,-587,25496],201,turn),ship('B',[32521,-668,25166],156,turn)],rise=(u,l)=>C.hullAvoid(u,l,u.velocity.slice())[1];
test('turning together, the higher goes up and the lower down in good time',()=>{const l=pair(1.15);assert.ok(rise(l[0],l)>80,'up '+rise(l[0],l));assert.ok(rise(l[1],l)<-80,'down '+rise(l[1],l));});
test('turning the other way, or not at all, they only ease apart as before',()=>{for(const turn of [0,-1.15]){const l=pair(turn);assert.ok(Math.abs(rise(l[0],l))<40,turn+': '+rise(l[0],l));}});
test('well apart they keep their height',()=>{const l=pair(1.15);l[1].pos=[31500,-668,23300];assert.equal(rise(l[0],l),0);assert.equal(rise(l[1],l),0);});
