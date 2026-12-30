const {chromium}=require('playwright');
module.exports=async(cdp=process.env.CDP||9333)=>{const b=await chromium.connectOverCDP('http://127.0.0.1:'+cdp),p=b.contexts()[0].pages()[0];const ev=s=>p.evaluate(s=>window.__ev(s),s);return {b,p,ev};};
