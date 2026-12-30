// The start of a fleet battle, from the button to the controls: a film and measures. Not part of the game.
const pw=require('playwright'),fs=require('fs'),cp=require('child_process'),url=process.argv[2],KIND=process.env.KIND||'land',T0=Date.now(),say=(...a)=>console.log(`[${((Date.now()-T0)/1000).toFixed(0)}s]`,...a);
const out=(n,b)=>{const s=b.toString('base64'),N=6000;for(let i=0,k=0;i<s.length;i+=N,k++)console.log(`@@PIC ${n} ${k} ${Math.ceil(s.length/N)} ${s.slice(i,i+N)}`);say('pic',n,b.length);};
const PORT=KIND==='port',VP=PORT?[402,874]:[874,402];
(async()=>{
 const browser=await pw.chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']});
 const c=await browser.newContext({viewport:{width:VP[0],height:VP[1]},deviceScaleFactor:1.5,isMobile:true,hasTouch:true,locale:'ja-JP',timezoneId:'Asia/Tokyo'}),page=await c.newPage(),wait=ms=>page.waitForTimeout(ms),ev=s=>page.evaluate(s=>window.__ev(s),s),until=async(s,ms,n)=>{const t=Date.now();for(;;){if(await ev(s))return true;if(Date.now()-t>ms)throw Error('too long: '+n);await wait(200);}};
 page.on('pageerror',e=>say('PAGEERROR',e.stack.slice(0,600)));page.on('console',m=>{if(m.type()==='error')say('CONSOLE',m.text().slice(0,300));});
 await c.addInitScript(fs.readFileSync(__dirname+'/fake.js','utf8'));
 await page.addInitScript(p=>addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent=p?'html:root{--sa-top:59px!important;--sa-bottom:34px!important}':'html:root{--sa-left:62px!important;--sa-right:62px!important;--sa-top:0px!important;--sa-bottom:20px!important}';document.head.appendChild(s);}),PORT);
 await page.goto(url);await page.waitForFunction(()=>{const s=document.querySelector('#splash'),b=s?.querySelector('.splash-start');return !s||s.classList.contains('out')||b&&!b.hidden;},null,{timeout:240000,polling:200});await page.evaluate(()=>document.querySelector('.splash-start')?.click());await page.waitForFunction(()=>window.__yard?.eng?.ready&&window.__ev,null,{timeout:240000,polling:200});await wait(1500);say('ready');
 const shot=async n=>out(n,await page.screenshot({type:'jpeg',quality:84,timeout:120000}));let fr=0;fs.mkdirSync('/tmp/film',{recursive:true});
 const frame=async()=>{const b=await page.screenshot({type:'jpeg',quality:88,timeout:120000});fs.writeFileSync(`/tmp/film/${String(fr++).padStart(5,'0')}.jpg`,b);return b;},tick=ms=>page.evaluate(ms=>{__fk.tick(ms);},ms),state=()=>ev("(()=>{const o=trial.opening,h=document.querySelector('#trialHud'),r=e=>e?[e.className,e.hidden,!!e.inert]:null;return JSON.stringify({on:!!o?.on,t:o?.t==null?null:+o.t.toFixed(2),t2:o?.t2??null,ready:!!o?.ready,n:o?.ships?.length,plain:!!o?.plain,load:!!load.on,time:voy.w?.time??null,speed:voy.speed,hud:r(h),skip:!!document.querySelector('#openingSkip')});})()");
 let bad=0;
 try{
  if(KIND==='mission'){
   say('MISSION',await ev("(()=>{window.KSPreload?.stop?.();MS=msNew('empire');msUI.pick=msUI.pick||{};msEditDone();msUI.foe=MS.foes[0].id;const f=MS.foes[0];return [MS.faction,f.faction,f.sys,MS.foes.length].join();})()"));
   for(let i=0;i<8&&!(await ev("!!(voy.w&&msUI.battle)"));i++){await ev("window.__go=msBattleGo().then(()=>1,e=>{console.error('GO '+e.stack);})");await wait(4000);say('GO',i,await ev("[!!voy.w,!!msUI.battle,document.querySelector('.toast')?.textContent||'',MS&&msSortieTgs(MS).length,[...document.querySelectorAll('dialog[open],.sheet,[role=dialog]')].filter(e=>e.getClientRects().length).map(e=>e.innerText.slice(0,120)).join('|')].join()"));}
   await page.evaluate(()=>__fk.start());
  }else{
   await ev(`(()=>{window.KSPreload?.stop?.();hideTitle();voyOpen('setup');voyEnsureExamples();const s=voy.setup=voyNewSetup();Object.assign(s,{seed:5,seedFixed:true,region:'naboo',siege:null${PORT?",own:'republic',foe:'cis'":''}});${KIND==='siege'?"s.siege=R.normalizeSiege({attacker:0,planet:'fondor'});":''}voyOb(s.own);voySetupFix(s);voyRenderSetup?.();window.__started=voyStartBattle().then(()=>'began',e=>{console.error('START '+e.stack);});})()`);
   await until("OPR.open||voy.w?.time>0||!!trial.opening",240000,'the plan');await wait(1500);say('plan',await state());await shot('0-plan');
   for(let i=0;i<14;i++){await frame();}
   await page.evaluate(()=>__fk.start());if(await ev("OPR.open"))await ev("oprPress('start')");
  }
  // the loading screen: its clock runs slowly, so that the models come in their own time
  let s=null,k=0;const t0=Date.now();
  for(;;){s=JSON.parse(await state());if(s.t!=null)break;if(k<110){await tick(33.34);if(k%2===0)await frame();}else await tick(4);k++;await wait(30);if(k===20&&KIND==='siege'){await page.keyboard.press('Space');say('KEY under the cover',await state());}if(Date.now()-t0>420000)throw Error('no opening: '+JSON.stringify(s));}
  say('OPENING',JSON.stringify(s),'loaded in',((Date.now()-t0)/1000).toFixed(0));
  const marks=[.1,1,2.2,3.6,5,6.4];let after=0,i=0;
  for(;i<420&&after<75;i++){s=JSON.parse(await state());if(marks.length&&(s.t??99)>=marks[0]){say('AT',JSON.stringify(s));marks.shift();}if(!s.on){if(!after)say('ENDED',JSON.stringify(s));after++;}await tick(33.34);await frame();if([4,30,62,95,130,165].includes(i))await shot('t'+i);if((Date.now()-T0)>1080000){say('TIME');break;}}
  say('LAST',JSON.stringify(s),'frames',i);await shot('9-last');
  await page.evaluate(()=>__fk.stop());await wait(1500);say('LIVE',await state());
 }catch(e){bad++;say('FAILED',String(e.stack).slice(0,700),await state().catch(()=>''));await shot('failed').catch(()=>{});}
 if(fr>20){const f='/tmp/film.mp4';cp.execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','30','-i','/tmp/film/%05d.jpg','-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2','-c:v','libx264','-crf','21','-pix_fmt','yuv420p','-movflags','+faststart',f]);const b=fs.readFileSync(f);say('film',fr,b.length);out('film',b);}
 say('DONE bad',bad);await browser.close();
})().catch(e=>{say('ERROR',e.stack);process.exit(1);});
