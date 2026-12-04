// A scene with no body in the flight view: Terminus against Kuat. usage: node probe.cjs <url> <outdir>
const {chromium}=require('playwright');const [url,out]=process.argv.slice(2);
(async()=>{const browser=await chromium.launch(),page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1}),r={errors:[],steps:[]};page.on('pageerror',e=>r.errors.push(String(e.message).slice(0,200)));
 const settled=()=>page.waitForFunction(()=>{const Y=window.__yard;return Y&&Y.eng&&!Y.eng.error&&Y.eng.adoptedGen>=Y.eng.gen&&Y.eng.statsGen>=Y.eng.gen&&!!Y.stats;},null,{timeout:600000});
 try{await page.goto(url);await page.waitForFunction(()=>!!window.__yard,null,{timeout:120000});await page.evaluate(()=>window.__yard.title.hide());await page.evaluate(()=>window.__yard.openExample('cr90'));await settled();
  await page.evaluate(()=>window.__yard.trialStart({}));await page.waitForFunction(()=>window.__yard.trial.on&&!window.__yard.trial.busy,null,{timeout:600000});await page.waitForTimeout(1500);
  for(const key of ['kuat','terminus','kaliida']){await page.evaluate(k=>{const Y=window.__yard;Y.trial.sysKey=k;Y.trialCommand('retry');},key);await page.waitForTimeout(3500);
   r.steps.push(await page.evaluate(()=>{const t=window.__yard.trial;return {head:(document.querySelector('#trialHud')?.innerText||'').replace(/\s+/g,' ').slice(0,110),sys:t.sysKey,on:t.on,warn:t.warn||'',dist:Math.round(Math.hypot(...t.P)/1000),battle:!!t.battle};}));await page.screenshot({path:out+'/trial-'+key+'.png'});}
  await page.evaluate(()=>{const Y=window.__yard;Y.trial.sysKey='kuat';Y.trialCommand('retry');});await page.waitForTimeout(2500);for(let k=0;k<3;k++){await page.evaluate(()=>window.__yard.trialCommand('start'));await page.waitForTimeout(2500);r.steps.push(await page.evaluate(()=>{const t=window.__yard.trial;return {head:(document.querySelector('#trialHud')?.innerText||'').replace(/\s+/g,' ').slice(0,110),start:t.start,dist:Math.round(Math.hypot(...t.P)/1000)};}));}
 }catch(e){r.errors.push('script: '+String(e.message).slice(0,300));}
 require('fs').writeFileSync(out+'/result.json',JSON.stringify(r,null,1));console.log(JSON.stringify(r));await browser.close();})();
