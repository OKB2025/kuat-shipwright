import sys
a=" // v24 Ion torpedoes and ion bombs are physical rounds: they pass the field and work on the ship itself."
p=sys.argv[1]+'/js/core.js';s=open(p,encoding='utf8').read();assert s.count(a)==1
s=s.replace(a," if(globalThis.DLX){const q=DLX[u.id]||(DLX[u.id]=[]),T=ctx.time||0;q.push([T,leak-(received.bareLeak||0),received.bareLeak||0,o.direct||0,(o.blasts||[]).reduce((n,b)=>n+(b.n||1)*(b.tt||0),0),o.crush?.length||0]);while(q.length&&T-q[0][0]>5)q.shift();}\n"+a)
open(p,'w',encoding='utf8').write(s)
