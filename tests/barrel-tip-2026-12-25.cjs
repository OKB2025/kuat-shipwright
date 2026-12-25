// 2026-12-25 (user「Xウィング等の方は直して」) The bundled X-wing's four lasers never fired in the trial: the step collar, suppressor and antenna nozzle that stand on their muzzles as structures were read as a
// wall. They are the barrel's own tip (Core craftBarrelTip); whatever else stands ahead of a gun blocks it as before.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const root=process.env.KS_TEST_ROOT||path.resolve(__dirname,'..'),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const design=key=>{const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))));C.remount(s,{keepFitPose:true});return s;};
const lasers=s=>s.fits.filter(f=>f.k==='claser'),free=(s,f,ctx=C.turretRayContext(s))=>C.turretClear(s,f,C.fitFrameOf(f).fw,ctx);
let xwing=null;const wing=()=>C.deserialize(JSON.parse(JSON.stringify(C.serialize(xwing||=design('x_wing_remodel')))));
const NOZZLE=/発射端の段付きカラー|磁気フラッシュバックサプレッサー|アンテナ型発射ノズル/;
// The wing without the pieces on its muzzles, and boxes of our own at the first gun: at and size in metres along the bore, from the muzzle.
const bare=()=>{const s=wing();s.parts=s.parts.filter(p=>!NOZZLE.test(p.label||''));C.remount(s,{keepFitPose:true});return s;};
let next=9000;const box=(s,at,len,wide,off=0)=>{const f=lasers(s)[0],m=C.craftGunMuzzle(f);s.parts.push({id:next++,k:'struct',form:'box',c:[m[0]+at+len/2,m[1]+off,m[2]],s:[len,wide,wide]});return s;};

test('the X-wing fires past the nozzle that stands on its muzzles; every fixed laser of the bundled craft has a free line ahead',()=>{
 const s=design('x_wing_remodel'),g=lasers(s);assert.equal(g.length,4);for(const f of g){assert.ok(free(s,f),'gun '+f.id);assert.ok(Math.abs(C.craftBarrelTip(s,f)-1.272)<.01,'the tip ends with the antenna nozzle: '+C.craftBarrelTip(s,f));}
 for(const key of ['arc_170','v_19_torrent_remodel','btl_a4','btl_b','a_wing_remodel','tie_ln_remodel']){const q=design(key),ctx=C.turretRayContext(q);for(const f of lasers(q)){assert.ok(free(q,f,ctx),key+' gun '+f.id);assert.equal(C.craftBarrelTip(q,f),0,key+' gun '+f.id+' has no tip of its own');}}
});

test('a slim piece on the muzzle is barrel, piece after piece; a wall, a wide plate, a long spar, a rod beside the bore or one further off are not',()=>{
 const gun=s=>lasers(s)[0],tip=s=>+C.craftBarrelTip(s,gun(s)).toFixed(3);let s=bare();assert.equal(tip(s),0);assert.ok(free(s,gun(s)));
 s=box(bare(),0,.3,.4);assert.equal(tip(s),.3);assert.ok(free(s,gun(s)),'a collar of our own');
 s=box(box(bare(),.3,.5,.1),0,.3,.4);assert.equal(tip(s),.8);assert.ok(free(s,gun(s)),'a collar and a tube before it');
 for(const [what,q] of [['a wall ahead',box(bare(),5,.5,4)],['a wide plate on the muzzle',box(bare(),0,.1,1.2)],['a spar longer than the barrel',box(bare(),0,6,.3)],['a rod with a gap before it',box(bare(),.5,.4,.2)],['a rod beside the bore',box(bare(),0,.4,.3,.12)],['a wall behind the nozzle',box(wing(),3,.5,4)],['three tubes in a row, longer than the barrel together',box(box(box(bare(),0,1.5,.2),1.5,1.5,.2),3,1.5,.2)],['a wall the muzzle stands in, from behind it to before it',box(bare(),-.4,1,4)]])assert.equal(free(q,gun(q)),false,what);
});

test('the line is free over the cone the tracking nozzle aims in, not only straight ahead',()=>{
 const s=wing(),ctx=C.turretRayContext(s),f=lasers(s)[0],fr=C.fitFrameOf(f);let n=0;const dirs=[];for(const a of [0,4,8])for(let k=0;k<4;k++){const t=k*Math.PI/2,r=a*Math.PI/180;dirs.push(C.norm(C.add(C.mul(fr.fw,Math.cos(r)),C.add(C.mul(fr.up,Math.sin(r)*Math.sin(t)),C.mul(fr.rt,Math.sin(r)*Math.cos(t))))));}
 for(const d of dirs)if(C.turretClear(s,f,d,ctx))n++;assert.equal(n,dirs.length,'up to 8° to every side (from 10° down the gun looks into its own mounting face)');
});
