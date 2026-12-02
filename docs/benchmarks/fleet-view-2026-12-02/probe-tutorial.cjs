// The fleet tutorial followed through by pressing what its guide points at (the ring), step by step; "next" on the steps that only explain.
// usage: node probe-tutorial.cjs <url> <outdir> [lang]
const {chromium}=require('playwright'),fs=require('fs');const [url,out,lang='ja']=process.argv.slice(2);
(async()=>{const browser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']}),page=await browser.newPage({viewport:{width:1400,height:800},deviceScaleFactor:1}),r={lang,errors:[],log:[]};page.on('pageerror',e=>r.errors.push(String(e.message).slice(0,200)));
 await page.addInitScript(l=>{localStorage.clear();localStorage.setItem('yard.language',l);},lang);
 const read=()=>page.evaluate(()=>{const V=window.__voy,voy=V.voy,t=window.__yard.trial,box=document.querySelector('#vtut'),hi=document.querySelector('#vtutHi'),ring=hi&&!hi.hidden?hi.querySelector('.vth-ring').getBoundingClientRect():null;
  return {no:box?.querySelector('.tut-no')?.textContent||'',title:box?.querySelector('h3')?.textContent||'',text:(box?.querySelector('.tut-text')?.textContent||'').slice(0,60),nextOff:!!box?.querySelector('[data-vtut=next]')?.disabled,hasNext:!!box?.querySelector('[data-vtut=next]'),tag:hi&&!hi.hidden?hi.querySelector('.vth-tag').textContent:'',info:!!hi?.classList.contains('info'),ring:ring&&[Math.round(ring.x+ring.width/2),Math.round(ring.y+ring.height/2)],orders:!!voy.orders,over3d:!!voy.over3d,opsWin:!!voy.opsWin,screen:voy.screen,specCam:t.specCam,speed:voy.speed,follow:(()=>{const u=voy.w.units.get(t.battle?.follow);return u?u.name+'@'+u.sys:null})(),groups:[...voy.w.groups.values()].filter(g=>g.side===0).map(g=>g.name+':'+g.sys+(g.spool?' spool':'')+(g.transit?' transit':'')+(g.waitJump?' wait':'')+' '+g.order.type).join(', '),outs:[...voy.w.units.values()].filter(u=>u.side===0&&u.out).map(u=>u.name+':'+u.out+'@'+u.sys+(u.recover?' rec':'')).join(', '),jump:!!t.jump?.follow,battles:[...voy.w.battles.keys()].join(','),time:+voy.w.time.toFixed(0),result:voy.w.result??null};});
 try{await page.goto(url+'?splash=',{waitUntil:'domcontentloaded'});await page.waitForSelector('#splash.ready .splash-start',{timeout:300000});await page.evaluate(()=>document.querySelector('#splash.ready .splash-start').click());
  await page.waitForFunction(()=>window.__yard?.eng?.ready,null,{timeout:300000});await page.evaluate(async()=>{window.__yard.title.hide();await window.__voy.tut();});
  for(let i=0;i<150;i++){const busy=await page.evaluate(()=>!!window.__voy.voy.loading);if(!busy)break;await page.waitForTimeout(2000);}
  await page.waitForTimeout(3000);let lastNo='',lastTag='',shots=0,idle=0;
  for(let n=0;n<230;n++){const s=await read();r.log.push({n,...s});
   if(s.no!==lastNo||s.tag!==lastTag){if(s.no!==lastNo)idle=0;lastNo=s.no;lastTag=s.tag;await page.screenshot({path:`${out}/tut-${lang}-${String(++shots).padStart(2,'0')}.png`});}
   if(/^11\//.test(s.no)&&(!s.tag||s.info)){break;}
   if(s.tag&&s.ring&&!s.info){await page.mouse.click(s.ring[0],s.ring[1]);idle=0;await page.waitForTimeout(1300);continue;}
   // an explaining step (or nothing to press): the box's own "next" when it is there
   if(s.hasNext&&!s.nextOff&&(s.info||!s.tag)&&++idle>=(s.info?3:60)){await page.evaluate(()=>document.querySelector('#vtut [data-vtut=next]').click());idle=0;await page.waitForTimeout(900);continue;}
   await page.waitForTimeout(1500);}
  r.end=await read();await page.screenshot({path:`${out}/tut-${lang}-end.png`});
 }catch(e){r.errors.push('probe: '+String(e.message).slice(0,300));}
 fs.writeFileSync(`${out}/result-tutorial-${lang}.json`,JSON.stringify(r,null,1));await browser.close();
 let p='';for(const x of r.log){const k=[x.no,x.title,x.tag,x.screen,x.over3d,x.opsWin].join(' | ');if(k!==p){console.log(x.n,k,x.info?'(info)':'',x.ring||'');p=k;}}console.log('errors',r.errors.length,r.errors.slice(0,3),'end',JSON.stringify(r.end));})();
