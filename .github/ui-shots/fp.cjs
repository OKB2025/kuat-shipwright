// The parts that turn with the S-foils: films and pictures. Not part of the game.
const pw=require('playwright'),fs=require('fs'),cp=require('child_process'),url=process.argv[2],KIND=process.env.KIND,T0=Date.now(),say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
const out=(n,b)=>{const s=b.toString('base64'),N=6000;for(let i=0,k=0;i<s.length;i+=N,k++)console.log(`@@PIC ${KIND}-${n} ${k} ${Math.ceil(s.length/N)} ${s.slice(i,i+N)}`);say('pic',n,b.length);};
const KEY={bwing:'a_sf_01_b_wing',blade:'blade_wing',design:'a_sf_01_b_wing',seat:'a_sf_01_b_wing'}[KIND],DESK=KIND==='bwing'||KIND==='blade',VP=DESK?[1280,720]:[874,402];
(async()=>{
 const browser=await pw.chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']});
 const c=await browser.newContext({viewport:{width:VP[0],height:VP[1]},deviceScaleFactor:DESK?1:2,isMobile:!DESK,hasTouch:!DESK,locale:'ja-JP',timezoneId:'Asia/Tokyo'}),page=await c.newPage(),wait=ms=>page.waitForTimeout(ms),ev=s=>page.evaluate(s=>window.__ev(s),s),until=async(s,ms,n)=>{const t=Date.now();for(;;){if(await ev(s))return true;if(Date.now()-t>ms)throw Error('too long: '+n);await wait(300);}};
 page.on('pageerror',e=>say('PAGEERROR',e.stack.slice(0,600)));page.on('console',m=>{if(m.type()==='error')say('CONSOLE',m.text().slice(0,300));});
 await c.addInitScript(fs.readFileSync(__dirname+'/fake.js','utf8'));
 if(!DESK)await page.addInitScript(()=>addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='html:root{--sa-left:62px!important;--sa-right:62px!important;--sa-top:0px!important;--sa-bottom:20px!important}';document.head.appendChild(s);}));
 await page.goto(url);await page.waitForFunction(()=>{const s=document.querySelector('#splash'),b=s?.querySelector('.splash-start');return !s||s.classList.contains('out')||b&&!b.hidden;},null,{timeout:240000,polling:200});await page.evaluate(()=>document.querySelector('.splash-start')?.click());await page.waitForFunction(()=>window.__yard?.eng?.ready&&window.__ev,null,{timeout:240000,polling:200});await wait(1500);say('ready');
 const shot=async n=>out(n,await page.screenshot({type:'jpeg',quality:84,timeout:120000}));let fr=0;fs.mkdirSync('/tmp/film',{recursive:true});
 const frame=async()=>{fs.writeFileSync(`/tmp/film/${String(fr++).padStart(5,'0')}.jpg`,await page.screenshot({type:'jpeg',quality:90,timeout:120000}));},tick=ms=>page.evaluate(ms=>{__fk.tick(ms);},ms);
 try{
  await ev(`(()=>{window.KSPreload?.stop?.();window.__o=openExample('${KEY}');__yard.title.hide();return 1})()`);await until("ship?._geoProxy&&meshStore.bounds&&eng.geoGen>=eng.gen&&!eng.uploading&&!!S&&eng.statsGen>=eng.gen",600000,'design');await wait(3000);say('open',await ev("ship.name+' '+C.Motion.turners(ship).length"));
  if(KIND==='design'){
   const J=await ev("ship.parts.find(C.isTurnJoint).id");
   await ev("(()=>{view.cam.th=2.3;view.cam.ph=1.3;view.cam.r*=.8;requestDraw();})()");await wait(1500);await shot('0-open');
   await ev(`motionOpen(${J})`);await wait(2500);await shot('1-joint');
   await ev("foilPreview(true);renderPanel();");await wait(3000);await shot('2-folded');await ev("foilPreview(false);renderPanel();");await wait(1500);
   await ev(`motionStart('joint',${J},true)`);await wait(1800);await shot('3-moving');await ev("motionEnd()");await wait(800);
   const P=await ev("ship.parts.find(p=>p.k==='struct'&&!C.isFoil(p)&&motionOwner('parts',p.id)==null&&p!==C.primaryHullPart(ship)&&!C.Motion.owners(ship).foil.has(p.id)).id");
   await ev(`(()=>{selPick('parts',${P},false,true);if(!dsEditShelf({list:'parts',id:${P}},'動き')){st.tab='edit';designUIOpen('edit');}renderPanel();})()`);await wait(2500);await shot('4-any-part');say('make',await ev("motionMakeHTML().length"));
   await ev("motionMake()");await wait(5000);await shot('5-made');say('joints',await ev("ship.parts.filter(C.isTurnJoint).length"));
  }else{
   await ev("trialStart({})");await until("trial.on&&!!trial.asset&&!!trial.pod",300000,'trial');await wait(4000);say('trial',await ev("JSON.stringify({n:trial.pod.n,at:trial.pod.at,fo:trialFoilUnit()?.fo?.d,seat:trialPodSeat()?.lay,ground:trial.ground,cam:trial.cam})"));
   if(DESK)await page.addStyleTag({content:'body>*:not(:has(canvas)):not(canvas){visibility:hidden!important} #trialHud,#trialHud *{visibility:hidden!important}'});
   await page.evaluate(()=>__fk.start());await tick(33);const L=await ev("trial.p.len");
   if(KIND==='seat')await ev("trialSetCam('cockpit')");
   const say2=i=>ev("(()=>{const u=C.Motion?0:0,M=trial.R,g=trial.asset.geometry.foils.find(f=>f.lay);return JSON.stringify({hullUp:trialCol(M,1).map(v=>+v.toFixed(2)),pod:+trial.pod.at[g.id].toFixed(1),n:+(trial.pod.n*180/Math.PI).toFixed(1),d:trialFoilUnit().fo.d.map(v=>+v.toFixed(2)),up:trialUp().map(v=>+v.toFixed(2)),cam:[view.cam.th,view.cam.ph,view.cam.r].map(v=>+v.toFixed(2))});})()").then(s=>say('AT',i,s));
   const N=KIND==='seat'?230:300;
   for(let i=0;i<N;i++){
    if(i===24)await ev("trialFoilCommand('open')");if(i===(KIND==='seat'?130:215))await ev("trialFoilCommand('close')");
    if(DESK){if(i>=115&&i<205){const a=Math.sin((i-115)/90*2*Math.PI)*2*Math.PI/90*50;await ev(`(()=>{trial.R=trialRollR(trial.R,${(a*Math.PI/180).toFixed(6)});})()`);}
     await ev(`(()=>{view.cam.th=${(KIND==='blade'?.62:.62)+0};view.cam.ph=1.42;view.cam.r=${KIND==='blade'?34:31};})()`);}
    await tick(41.667);await frame();if(i%20===0)await say2(i);if([12,40,60,100,137,160,182,250,290].includes(i))await shot('f'+String(i).padStart(3,'0'));if(Date.now()-T0>2400000){say('TIME');break;}
   }
  }
 }catch(e){say('FAILED',String(e.stack).slice(0,900));await shot('failed').catch(()=>{});}
 if(fr>20){const f='/tmp/film.mp4';cp.execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','24','-i','/tmp/film/%05d.jpg','-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2','-c:v','libx264','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',f]);out('film',fs.readFileSync(f));}
 say('DONE');await browser.close();
})().catch(e=>{say('ERROR',e.stack);process.exit(1);});
