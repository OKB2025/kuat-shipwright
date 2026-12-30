// a clock of our own: while on, time goes only as tick(ms) says; the page's timers, frames and CSS motions follow it
(()=>{const R={now:performance.now.bind(performance),raf:requestAnimationFrame.bind(window),caf:cancelAnimationFrame.bind(window),st:setTimeout.bind(window),ct:clearTimeout.bind(window),si:setInterval.bind(window),ci:clearInterval.bind(window)};
const F=window.__fk={on:false,t:0,R,rafs:new Map(),tm:new Map(),n:1e9};
performance.now=()=>F.on?F.t:R.now();
window.requestAnimationFrame=f=>{if(!F.on){let id=R.raf(t=>{if(F.on){F.rafs.set(id,f);}else f(performance.now());});return id;}const id=++F.n;F.rafs.set(id,f);return id;};
window.cancelAnimationFrame=id=>{F.rafs.delete(id);if(id<1e9)R.caf(id);};
window.setTimeout=(f,ms=0,...a)=>{if(!F.on||typeof f!=='function')return R.st(f,ms,...a);const id=++F.n;F.tm.set(id,{f:()=>f(...a),at:F.t+Math.max(0,+ms||0)});return id;};
window.clearTimeout=id=>{F.tm.delete(id);if(!(id>=1e9))R.ct(id);};
window.setInterval=(f,ms=0,...a)=>{if(!F.on||typeof f!=='function')return R.si(f,ms,...a);const id=++F.n;F.tm.set(id,{f:()=>f(...a),at:F.t+Math.max(4,+ms||0),every:Math.max(4,+ms||0)});return id;};
window.clearInterval=id=>{F.tm.delete(id);if(!(id>=1e9))R.ci(id);};
F.start=()=>{F.t=R.now();F.on=true;};
F.stop=()=>{F.on=false;for(const f of F.rafs.values())R.raf(()=>f(performance.now()));F.rafs.clear();for(const q of F.tm.values())R.st(q.f,Math.max(0,q.at-F.t));F.tm.clear();for(const a of document.getAnimations({subtree:true}))try{a.play();}catch(e){}};
F.tick=ms=>{const to=F.t+ms;for(let g=0;g<200;g++){let b=null,bi;for(const [i,q] of F.tm)if(q.at<=to&&(!b||q.at<b.at)){b=q;bi=i;}if(!b)break;F.t=Math.max(F.t,b.at);if(b.every)b.at+=b.every;else F.tm.delete(bi);try{b.f();}catch(e){console.error(e);}}F.t=to;
 for(const a of document.getAnimations({subtree:true})){try{if(a.playState==='running'||a._fk!=null){if(a._fk==null){a._fk=0;a.pause();}else a._fk+=ms;const end=a.effect?.getComputedTiming().endTime??Infinity;if(a._fk>=end){a._fk=null;a.finish();}else a.currentTime=a._fk;}}catch(e){}}
 const l=[...F.rafs];F.rafs.clear();for(const [,f] of l)try{f(F.t);}catch(e){console.error(e);}return F.t;};
})();
