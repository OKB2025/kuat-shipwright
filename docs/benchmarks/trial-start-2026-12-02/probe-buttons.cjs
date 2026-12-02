// The two ways into the trial that the regression review found broken in the first version: the design screen's quick button and a [data-trial="start"] button.
const {chromium}=require('playwright');const [url,out]=process.argv.slice(2);
(async()=>{const b=await chromium.launch(),page=await b.newPage({viewport:{width:1280,height:800}}),r={errors:[],steps:[]};page.on('pageerror',e=>r.errors.push(String(e.message).slice(0,200)));
 const settled=()=>page.waitForFunction(()=>{const Y=window.__yard;return Y&&Y.eng&&!Y.eng.error&&Y.eng.adoptedGen>=Y.eng.gen&&Y.eng.statsGen>=Y.eng.gen&&!!Y.stats;},null,{timeout:600000});
 const on=()=>page.waitForFunction(()=>window.__yard.trial.on&&!window.__yard.trial.busy,null,{timeout:600000});
 try{await page.goto(url);await page.waitForFunction(()=>!!window.__yard,null,{timeout:120000});await page.evaluate(()=>window.__yard.title.hide());await page.evaluate(()=>window.__yard.openExample('cr90'));await settled();
  r.quick=await page.evaluate(()=>{const e=document.querySelector('#btnTrialQuick');return e?{visible:!!(e.offsetWidth||e.offsetHeight)}:null;});
  await page.evaluate(()=>document.querySelector('#btnTrialQuick').click());await on();r.steps.push({via:'btnTrialQuick',on:await page.evaluate(()=>window.__yard.trial.on),km:await page.evaluate(()=>Math.round(Math.hypot(...window.__yard.trial.P)/1000))});
  await page.evaluate(()=>window.__yard.trialCommand('exit'));await page.waitForTimeout(2000);r.afterExit=await page.evaluate(()=>window.__yard.trial.on);
  r.startButtons=await page.evaluate(()=>[...document.querySelectorAll('[data-trial="start"]')].length);
  if(r.startButtons){await page.evaluate(()=>{const e=document.createElement('button');e.dataset.trial='start';document.body.appendChild(e);e.click();e.remove();});await on();r.steps.push({via:'data-trial=start',on:await page.evaluate(()=>window.__yard.trial.on)});}
  else{await page.evaluate(()=>{const e=document.createElement('button');e.dataset.trial='start';document.body.appendChild(e);e.click();e.remove();});await on();r.steps.push({via:'data-trial=start (a button added for the check)',on:await page.evaluate(()=>window.__yard.trial.on)});}
 }catch(e){r.errors.push('script: '+String(e.message).slice(0,300));}
 require('fs').writeFileSync(out+'/result.json',JSON.stringify(r,null,1));console.log(JSON.stringify(r));await b.close();})();
