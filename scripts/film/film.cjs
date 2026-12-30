// node film.cjs OUT W H SS scene[:from:to:step] …  — pictures of the film, OUT/scene_####.jpg
(async()=>{const fs=require('fs'),{p,ev}=await require('./att.cjs')();const [,,out,W,H,SS,...jobs]=process.argv;fs.mkdirSync(out,{recursive:true});
await p.evaluate(fs.readFileSync(__dirname+'/dir.js','utf8'));await ev(await p.evaluate(()=>window.__dir));await ev(fs.readFileSync(__dirname+'/film.js','utf8'));await ev(`D.begin();D.S=${SS};D.size(${W*SS},${H*SS})`);
const only=process.env.TIMES?.split(',').map(Number);
for(const j of jobs){const [name,a=0,z,st=1]=j.split(':'),T=await ev(`D.scenes['${name}'].T`),n=Math.round(T*24),l=only?only.map(q=>Math.round(q*n)):Array.from({length:Math.ceil((Math.min(+z||n,n)-a)/st)},(_,i)=>+a+i*st),t0=Date.now();
 for(const i of l){const f=`${out}/${name}_${String(i).padStart(4,'0')}.jpg`;if(!only&&fs.existsSync(f))continue;const u=await ev(`D.to('${name}',${i/24})===false?'':D.png(.97)`);if(!u){console.log('nothing drawn',name,i);process.exit(2);}fs.writeFileSync(f,Buffer.from(u.split(',')[1],'base64'));}
 console.log(name,l.length,'in',((Date.now()-t0)/1000).toFixed(1));}process.exit(0);})().catch(e=>{console.log(e.message.slice(0,1500));process.exit(1)});
