// Run from the repository root with Playwright and WebGL enabled.
'use strict';
const fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:960,height:540}});
  page.on('pageerror',e=>console.error(e.message));
  await page.setContent('<canvas width="960" height="540" style="width:960px;height:540px"></canvas>');
  for(const path of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/gfx.js'])await page.addScriptTag({path});
  const designs=['tie_ln_remodel','x_wing_remodel'].map(k=>JSON.parse(zlib.gunzipSync(fs.readFileSync('data/examples/'+k+'/design.json.gz'))));
  const r=await page.evaluate(designs=>{
   const cv=document.querySelector('canvas'),view=new Gfx.Renderer(cv),gl=view.gl,keys=['a','b'];
   view.noShadow=true;view._captureTime=1;
   view.cam={th:0,ph:Math.PI/2,r:315,target:[0,0,0],fov:.72};
   const assets=designs.map((d,i)=>view.loadFleet(keys[i],Gfx.fleetGeometry(Core.deserialize(d))));
   const batch=view.gunBatch();if(!batch)throw Error('WebGL instancing unavailable');
   let draws=0,groups=0,instances=0;
   for(const fn of ['drawElements','drawArrays']){
    const old=gl[fn].bind(gl);gl[fn]=(...args)=>{draws++;old(...args);};
   }
   const call=batch.call.bind(batch);
   batch.call=(mm,n)=>{groups++;instances+=n;call(mm,n);};
   const fleet=Array.from({length:24},(_,i)=>({key:keys[i%2],pos:[0,(Math.floor(i/6)-1.5)*30,(i%6-2.5)*35],
    yaw:i*.31,foils:Object.fromEntries(assets[i%2].foils.map(f=>[f.id,(i%5)/4]))}));
   function render(on){
    for(const u of fleet)u.airframe=on;
    draws=groups=instances=0;
    view.draw({fleet,lod:true,noStars:true,noShadow:true,mode:'trial'});
    const pixels=new Uint8Array(cv.width*cv.height*4);
    gl.readPixels(0,0,cv.width,cv.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    return {pixels,draws,groups,instances,calls:draws+groups,error:gl.getError()};
   }
   function compare(){
    const a=render(false),b=render(true);let diff=0,visible=0;
    for(let i=0;i<a.pixels.length;i+=4){
     if(a.pixels[i]+a.pixels[i+1]+a.pixels[i+2]>100)visible++;
     if(Math.abs(a.pixels[i]-b.pixels[i])+Math.abs(a.pixels[i+1]-b.pixels[i+1])+Math.abs(a.pixels[i+2]-b.pixels[i+2])>15)diff++;
    }
    delete a.pixels;delete b.pixels;
    return {a,b,diff,visible};
   }
   const active=compare();
   view.gunBatch=()=>null;
   const fallback=compare();
   view.dispose();return {active,fallback};
  },designs);
  console.log(JSON.stringify(r));
  for(const row of [r.active,r.fallback]){
   assert.equal(row.a.error+row.b.error,0);assert.ok(row.visible>100);
   assert.ok(row.diff<30,'visible output changed');
  }
  assert.ok(r.active.b.instances>=24&&r.active.b.calls<r.active.a.calls);
  assert.equal(r.fallback.b.calls,r.fallback.a.calls);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
