const fs=require('fs'),path=require('path'),vm=require('vm'),zlib=require('zlib');const root=process.argv[2],key=process.argv[3]||'imperial';const cx=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const C=vm.runInContext('Core',cx);const s=C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'data/examples',key,'design.json.gz')))));
const L=s.parts.filter(p=>p.k==='localField');console.log(key,'localField parts (from design.json.gz):',JSON.stringify(L.map(p=>({id:p.id,c:p.c,d:p.d,length:p.length,dir:p.dir,label:p.label,fieldSensorId:p.fieldSensorId}))));
const inside=q=>C.insideOriginalEnvelope(s,q);
for(const g of L){const [x,y,z]=g.c,r=g.d/2,h=g.length/2;const groups={top:[],bottom:[],side:[]};
 for(let a=0;a<360;a+=15)for(const rr of [0,r*.5,r*.99]){const px=x+rr*Math.cos(a*Math.PI/180),pz=z+rr*Math.sin(a*Math.PI/180);groups.top.push([px,y+h-.01,pz]);groups.bottom.push([px,y-h+.01,pz]);}
 for(let a=0;a<360;a+=15)for(let yy=y-h+1;yy<=y+h-1;yy+=2)groups.side.push([x+r*.99*Math.cos(a*Math.PI/180),yy,z+r*.99*Math.sin(a*Math.PI/180)]);
 for(const [k,pts] of Object.entries(groups)){const out=pts.filter(q=>!inside(q));console.log(' part',g.id,k,'outside',out.length,'/',pts.length,out.slice(0,6).map(q=>q.map(v=>+v.toFixed(1)).join(',')).join(' | '));}
 // fine vertical boundary on the axis and at the rim (towards and away from the centre line)
 for(const [lab,dz] of [['axis',0],['rim outboard',Math.sign(z)*r*.99],['rim inboard',-Math.sign(z)*r*.99]]){let lo=null,hi=null;for(let yy=370;yy<=440;yy+=.25){const v=inside([x,yy,z+dz]);if(v&&lo==null)lo=yy;if(v)hi=yy;}console.log(' ',lab,'inside from y',lo,'to',hi);}
}
