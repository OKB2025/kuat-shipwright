// keeps one browser with the game open; other scripts attach by CDP
const {chromium}=require('playwright');(async()=>{
const port=process.env.PORT||8791,cdp=process.env.CDP||9333,W=+process.env.W||1280,H=+process.env.H||720;
const c=await chromium.launchPersistentContext(require('path').join(require('os').tmpdir(),'ks-film-'+cdp),{executablePath:process.env.KS_CHROMIUM||undefined,headless:true,viewport:{width:W,height:H},args:['--headless=new','--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--remote-debugging-port='+cdp,'--js-flags=--max-old-space-size=8192','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
const p=c.pages()[0]||await c.newPage();p.on('pageerror',e=>console.log('PAGEERR',e.message));p.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.type(),m.text().slice(0,300));});
const t=Date.now();await p.goto(`http://127.0.0.1:${port}/`);await p.waitForFunction(()=>window.__yard?.eng?.ready,null,{timeout:300000});await p.evaluate(()=>window.KSPreload?.stop?.());console.log('ready',(Date.now()-t)/1000,await p.evaluate(()=>{const g=__yard.view()?.gl;return g&&[g.getParameter(g.VERSION),g.getParameter(g.MAX_TEXTURE_SIZE)]}));
})().catch(e=>{console.log(e);process.exit(1)});
