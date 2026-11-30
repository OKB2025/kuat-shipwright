const fs=require('fs'),path=require('path'),vm=require('vm'),zlib=require('zlib');const root=process.argv[2];const cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx);const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples/imperial/design.json.gz')))));const inside=q=>C.insideOriginalEnvelope(s,q);
const x=280.9134613,z=-100.4812,r=15;
for(const [yc,h] of [[405,34],[404,34],[403,34],[403.5,33],[403,32],[402.5,31],[402,30]]){let out=0,tot=0;const lo=yc-h/2,hi=yc+h/2;
 for(let a=0;a<360;a+=7.5)for(const rr of [0,.25,.5,.75,.99])for(const yy of [lo+.01,hi-.01]){tot++;if(!inside([x+rr*r*Math.cos(a*Math.PI/180),yy,z+rr*r*Math.sin(a*Math.PI/180)]))out++;}
 for(let a=0;a<360;a+=7.5)for(let yy=lo+.5;yy<hi;yy+=1){tot++;if(!inside([x+r*.99*Math.cos(a*Math.PI/180),yy,z+r*.99*Math.sin(a*Math.PI/180)]))out++;}
 console.log('centre y',yc,'height',h,'y',lo,'..',hi,'surface points outside',out,'/',tot);}
