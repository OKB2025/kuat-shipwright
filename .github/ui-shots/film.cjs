#!/usr/bin/env node
// Films the trial at an iPhone's size with a clock of its own (20 pictures a second of the game), into the job's log as base64. Not part of the game.
const {chromium}=require('playwright'),fs=require('fs'),{execFileSync}=require('child_process'),url=process.argv[2],group=process.env.GROUP,out=process.env.OUT+'/'+group,T0=Date.now();fs.mkdirSync(out,{recursive:true});
const say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
const send=(name,b)=>{const s=b.toString('base64'),N=6000;for(let i=0,k=0;i<s.length;i+=N,k++)console.log(`@@PIC ${name} ${k} ${Math.ceil(s.length/N)} ${s.slice(i,i+N)}`);say('sent',name,b.length);};
(async()=>{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']}),context=await browser.newContext({viewport:{width:874,height:402},deviceScaleFactor:1.5,isMobile:true,hasTouch:true,locale:'ja-JP'}),page=await context.newPage();
 await page.addInitScript(()=>{addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='html:root{--sa-left:62px!important;--sa-right:62px!important;--sa-top:0px!important;--sa-bottom:20px!important}';document.head.appendChild(s);});});
 page.on('pageerror',e=>say('PAGEERROR',e.message.slice(0,300)));await page.goto(url);
 const js=(f,a)=>page.evaluate(f,a),until=(f,ms)=>page.waitForFunction(f,null,{timeout:ms,polling:400}),wait=ms=>page.waitForTimeout(ms),pic=async n=>send(group+'-'+n,await page.screenshot({type:'jpeg',quality:80,timeout:90000}));
 await until(()=>{const s=document.querySelector('#splash'),b=s?.querySelector('.splash-start');return !s||s.classList.contains('out')||b&&!b.hidden;},240000);
 if(await page.locator('.splash-start:visible').count())await js(()=>document.querySelector('.splash-start').click());
 await until(()=>window.__yard?.eng?.ready&&(!document.querySelector('#splash')||document.querySelector('#splash').classList.contains('out')),180000);await wait(1500);
 const key='x_wing_remodel';await js(k=>__yard.openExample(k),key);await until(()=>__yard.ship&&__yard.stats,300000);await wait(4000);
 await js(()=>{const t=__yard.trial;t.sysKey='naboo';t.start='air';__yard.title.hide();return __yard.trialStart({system:'naboo'});});
 await until(()=>__yard.trial.on&&!document.querySelector('body.trial-on .load:not([hidden])'),300000);await wait(12000);
 // to 1,500 m over the ground (the ship: 9,000 m), at speed, the foils shut; targets ahead for the fighter
 say('SET',await js(()=>{const t=__yard.trial,u=(t.battle?.me)||t.systemsUnit,A=u?.inAir,R=A?A.radius:null;const l=Math.hypot(...t.P),up=t.P.map(x=>x/l),dot=(a,b)=>a.reduce((s,x,k)=>s+x*b[k],0);
   window.__dive=held=>{const m=(t.battle?.me)||t.systemsUnit;m.order={...m.order,stow:held?'deploy':'stow'};m.stowed=!held;m.shield=held?m.shieldMax:0;m.shieldRefill=null;const k=60*Math.PI/180,f0=[t.R[0],t.R[1],t.R[2]],d=dot(f0,up),h=f0.map((x,k)=>x-d*up[k]),n=Math.hypot(...h),f1=h.map(x=>x/n),f=f1.map((x,i)=>x*Math.cos(k)-up[i]*Math.sin(k)),u1=f1.map((x,i)=>x*Math.sin(k)+up[i]*Math.cos(k)),r=[f[1]*u1[2]-f[2]*u1[1],f[2]*u1[0]-f[0]*u1[2],f[0]*u1[1]-f[1]*u1[0]];t.P=up.map(x=>x*(R+125000));t.R=[...f,...u1,...r];t.V=f.map(x=>x*18000);t.throttle=0;t.level=false;__yard.trialCommand('foil:close');};window.__R=R;if(!t.ownOpen)__yard.trialCommand('own');
   return JSON.stringify({R,sys:t.sysKey,targets:t.targets.length,hold:__yard.C?.holdingState?.(u),cr:u?.cruising});}));
 await wait(6000);await pic('first');
 // the game's clock in our hand
 await js(()=>{let Q=[],id=1e6;window.__vt=performance.now();performance.now=()=>__vt;window.requestAnimationFrame=f=>{Q.push([++id,f]);return id;};window.cancelAnimationFrame=i=>{Q=Q.filter(q=>q[0]!==i);};window.__tick=()=>{__vt+=50;const q=Q;Q=[];for(const [,f]of q)try{f(__vt);}catch(e){console.error(e);}return q.length;};});
 await wait(1500);
 const N=130,rows=[];await js(h=>__dive(h),group==='held');
 for(let i=0;i<N;i++){
  if(Date.now()-T0>26*60e3){say('no more time at',i);break;}
  const r=await js(i=>{const t=__yard.trial,u=(t.battle?.me)||t.systemsUnit;__yard.view().renderScale=1;t.scaleAt=1e15;let n=0;const h0=Math.hypot(...t.P)-__R;if(h0<9000&&!window.__lv){window.__lv=i;t.level=true;t.throttle=.2;}for(let k=0;k<2;k++)n=__tick();return [i,Math.round(Math.hypot(...t.V)),Math.round(Math.hypot(...t.P)-__R),!!u?.cruising,t.throttle,document.querySelector('[data-th="holdnow"]')?.textContent,t.warn,Math.round(1000*(u?.ht?.qJ||0)/(u?.ht?.capacityJ||1))/10,Math.round(1000*(u?.shield||0)/(u?.shieldMax||1))/10,u?.stowed,n];},i);
  if(i%10===0)say('F',JSON.stringify(r));await page.screenshot({path:`${out}/${String(i).padStart(4,'0')}.jpg`,type:'jpeg',quality:88,timeout:90000});}
 await browser.close();
 execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','20','-i',out+'/%04d.jpg','-c:v','libx264','-crf','24','-preset','slow','-pix_fmt','yuv420p','-vf','scale=1310:602','-movflags','+faststart',out+'.mp4']);send(group+'.mp4',fs.readFileSync(out+'.mp4'));
})().catch(e=>{console.error(e);process.exit(1);});
