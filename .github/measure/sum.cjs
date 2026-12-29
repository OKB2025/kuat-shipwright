const L=require('fs').readFileSync(process.argv[2],'utf8').split('\n').filter(l=>l[0]==='{').map(JSON.parse),S={};
for(const r of L){const sw=r.n.endsWith('~'),n=r.n.replace('~',''),a=sw?r.b:r.a,b=sw?r.a:r.b,w=r.win==null?(Math.abs(a-b)<.15?.5:a>b?1:0):(r.win===(sw?1:0)?1:0),k=n+' '+r.cfg0;(S[k]||=[]).push([r.d,sw?'~':'',w,a,b,r.gun,r.t,r.win==null?'open':'']);}
for(const k of Object.keys(S).sort())console.log(k,(S[k].reduce((n,x)=>n+x[2],0)/S[k].length*100).toFixed(0)+'%',S[k].map(x=>x[0]+x[1]+':'+x[2]+'('+x[3]+'/'+x[4]+' '+x[5]+'-'+x[6]+x[7]+')').join(' '));
