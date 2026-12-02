// The trial's start position choice (user「公試でも遠くに出現できるようにして」): each choice restarts the trial at its distance, a far start faces the planet.
// usage: node probe.cjs <url> <outdir>
const {chromium}=require('playwright');const [url,out]=process.argv.slice(2);
(async()=>{const browser=await chromium.launch(),page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:2}),r={errors:[],steps:[]};page.on('pageerror',e=>r.errors.push(String(e.message).slice(0,200)));
 const settled=()=>page.waitForFunction(()=>{const Y=window.__yard;return Y&&Y.eng&&!Y.eng.error&&Y.eng.adoptedGen>=Y.eng.gen&&Y.eng.statsGen>=Y.eng.gen&&!!Y.stats;},null,{timeout:600000});
 const read=()=>page.evaluate(()=>{const t=window.__yard.trial,P=t.P,d=Math.hypot(...P),col=[t.R[0],t.R[3],t.R[6]],row=[t.R[0],t.R[1],t.R[2]],toPlanet=P.map(x=>-x/d),dot=a=>a[0]*toPlanet[0]+a[1]*toPlanet[1]+a[2]*toPlanet[2];
  return {start:t.start||null,distanceKm:Math.round(d/1000),speed:Math.hypot(...t.V),facingPlanetCol:+dot(col).toFixed(3),facingPlanetRow:+dot(row).toFixed(3),mode:t.mode,battle:t.battle?Object.keys(t.battle).slice(0,6):null,plan:!!t.battlePlan,sandbox:!!t.sandbox,menuHtml:(document.querySelector('#thMenu')?.innerHTML||'').includes('data-trial-cmd="start"'),button:document.querySelector('#trialHud [data-th="startbtn"]')?.textContent||null,sys:t.sysKey};});
 try{await page.goto(url);await page.waitForFunction(()=>!!window.__yard,null,{timeout:120000});await page.evaluate(()=>window.__yard.title.hide());await page.evaluate(()=>window.__yard.openExample('cr90'));await settled();
  await page.evaluate(()=>window.__yard.trialStart({}));await page.waitForFunction(()=>window.__yard.trial.on&&!window.__yard.trial.busy,null,{timeout:600000});await page.waitForTimeout(1500);r.steps.push(await read());
  for(let k=0;k<4;k++){await page.evaluate(()=>window.__yard.trialCommand('start'));await page.waitForTimeout(2500);r.steps.push(await read());if(k===2)await page.screenshot({path:out+'/trial-start-edge.png'});if(k===0)await page.screenshot({path:out+'/trial-start-1000km.png'});}
 }catch(e){r.errors.push('script: '+String(e.message).slice(0,300));}
 require('fs').writeFileSync(out+'/result.json',JSON.stringify(r,null,1));console.log(JSON.stringify(r));await browser.close();})();
