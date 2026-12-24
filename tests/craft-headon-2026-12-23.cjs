// 2026-12-23 #188 Two craft that meet head-on pass each other. User, 2026-11-24:「すれ違いはそれこそバレルロールやバンクで避けるようにして」. Each craft takes the side it leaves by
// from its own line to the other, and the two lines point opposite ways, so "half a turn apart" sent two banking craft to the SAME side: they always touched (27 of these 108
// meetings; in fights of 4 X-wings and 6 TIE/ln, 8 TIEs in 12 fights were lost that way in the first pass). docs/damage-penetration.md. Run: node --test tests/craft-headon-2026-12-23.cjs
'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),H=require('./helpers/engine-inline.cjs'),X=H(root),{C}=X,plain=x=>JSON.parse(JSON.stringify(x));
const made={},craft=async key=>plain(made[key]||(made[key]=(await H.bundled(root,key,X)).profile));
const meet=(pa,pb,i,j,dy)=>{const a=C.fleetUnit('a'+i,'a',pa,0),b=C.fleetUnit('b'+j,'b',pb,1);a.pos=[-3000,0,0];a.yaw=0;a.velocity=[400,0,0];b.pos=[3000,dy,3];b.yaw=Math.PI;b.velocity=[-400,0,0];
 a.order={...a.order,type:'attack',target:b.id,fire:false};b.order={...b.order,type:'attack',target:a.id,fire:false};const B=C.fleetBattle([a,b],true);B.seed=3;let near=Infinity,touched=false,p=[...a.pos],q=[...b.pos];
 for(let t=0;t<9;t+=.25){C.fleetTick(B,.25,{});for(let s=1;s<=10;s++)near=Math.min(near,Math.hypot(...[0,1,2].map(x=>p[x]+(a.pos[x]-p[x])*s/10-q[x]-(b.pos[x]-q[x])*s/10)));p=[...a.pos];q=[...b.pos];touched=touched||(B.bumps||[]).length>0/* one step's touches */||!!a.dead||!!b.dead;}
 return {near,touched};};
test('two craft that meet head-on do not touch, whatever their numbers',async()=>{
 for(const [ka,kb] of [['x_wing_remodel','tie_ln_remodel'],['x_wing_remodel','btl_b']]){const pa=await craft(ka),pb=await craft(kb);
  for(let i=0;i<6;i++)for(let j=0;j<6;j++)for(const dy of [-4,0,4]){const r=meet(pa,pb,i,j,dy);assert.equal(r.touched,false,`${ka} ${i} and ${kb} ${j}, ${dy} m up: ${r.near.toFixed(1)} m between their centres`);}}
});
