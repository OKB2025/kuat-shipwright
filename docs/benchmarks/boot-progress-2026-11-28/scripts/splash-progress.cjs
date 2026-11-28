// usage: node measure.cjs <url> <cpu slowdown> <out.json> : the title-screen percentage and label over time
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const [url,rate,out]=process.argv.slice(2);const b=await chromium.launch();const p=await b.newPage();const s=await p.context().newCDPSession(p);await s.send('Emulation.setCPUThrottlingRate',{rate:+rate});
 const t0=Date.now(),log=[];let last='';
 await p.goto(url,{waitUntil:'domcontentloaded'});
 for(;;){const v=await p.evaluate(()=>{const e=document.getElementById('splash');if(!e)return 'gone';return (e.querySelector('.splash-pct')?.textContent||'')+' | '+(e.querySelector('.splash-text')?.textContent||'')+(e.classList.contains('ready')?' | READY':'');}).catch(()=>'eval-fail');
  if(v!==last){log.push([(Date.now()-t0)/1000,v]);last=v;}if(/READY|gone/.test(v)||Date.now()-t0>600000)break;await new Promise(r=>setTimeout(r,100));}
 fs.writeFileSync(out,JSON.stringify(log,null,0));for(const [t,v] of log)console.log(t.toFixed(1)+'s',v);await b.close();})();
