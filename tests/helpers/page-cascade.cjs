// 2026-12-30 What the game's style sheets say of one element, without a browser: the rules of index.html, js/design-ui.css and the ground battle's own sheet (gdStyle), in the order the page has them, by importance, specificity
// and order. For the few elements a test names by their place in the page (tag, id, classes); siblings, attributes and pseudo-elements do not match. @container and @media are asked for the size and the way up.
const fs=require('node:fs'),path=require('node:path');
const split=(s,by)=>{const out=[];let d=0,at=0;for(let i=0;i<s.length;i++){const c=s[i];if(c==='('||c==='[')d++;else if(c===')'||c===']')d--;else if(c===by&&!d){out.push(s.slice(at,i));at=i+1;}}out.push(s.slice(at));return out.map(x=>x.trim()).filter(Boolean);};
function rules(css,when=[]){
 const out=[];css=css.replace(/\/\*[\s\S]*?\*\//g,'');let i=0;
 while(i<css.length){const a=css.indexOf('{',i);if(a<0)break;let d=1,j=a+1;for(;j<css.length&&d;j++)if(css[j]==='{')d++;else if(css[j]==='}')d--;const head=css.slice(i,a).split(';').pop().trim(),body=css.slice(a+1,j-1);i=j;
  if(/^@(container|media)/.test(head))out.push(...rules(body,[...when,head]));else if(/^@supports/.test(head))out.push(...rules(body,when));else if(head[0]!=='@')out.push({sel:split(head,','),when,decl:split(body,';').map(q=>{const k=q.indexOf(':'),v=q.slice(k+1).trim();return {k:q.slice(0,k).trim().toLowerCase(),v:v.replace(/\s*!important$/,''),imp:/!important$/.test(v)};})});}
 return out;}
const px=(v,k)=>parseFloat(v)*(k==='em'||k==='rem'?16:1);
function holds(cond,w,h){// one @container or @media line: a list of them is an or
 const body=cond.replace(/^@(container|media)\s*(ks\b)?/,'');return split(body,',').some(one=>{for(const [,q] of one.matchAll(/\(([^()]*)\)/g)){const [k,v='']=q.split(':').map(x=>x.trim());let m;
  if(m=k.match(/^(min|max)-(width|height)$/)){const x=m[2]==='width'?w:h,l=px(v,v.replace(/[\d.\s]/g,''));if(m[1]==='min'?x<l:x>l)return false;}else if(k==='orientation'){if((w>h?'landscape':'portrait')!==v)return false;}
  else if(k==='pointer'){if(v!=='coarse')return false;}else return false;}return !/\bprint\b/.test(one)&&!/\bnot\b/.test(one);});}
function compound(s,e){// [matches, [ids, classes, tags]]
 const n=[0,0,0];let ok=true,i=0;while(i<s.length){const m=/^(?:([.#])([\w-]+)|(::?)([\w-]+)(\()?|(\[[^\]]*\])|([\w-]+|\*))/.exec(s.slice(i));if(!m)return [false,n];i+=m[0].length;
  if(m[1]==='.'){n[1]++;ok&&=e.cls.has(m[2]);}else if(m[1]==='#'){n[0]++;ok&&=e.id===m[2];}else if(m[6]){n[1]++;ok=false;}else if(m[7]){if(m[7]!=='*'){n[2]++;ok&&=e.tag===m[7];}}
  else if(m[5]){let d=1,j=i;for(;j<s.length&&d;j++)if(s[j]==='(')d++;else if(s[j]===')')d--;const l=split(s.slice(i,j-1),',').map(q=>matches(q,e));i=j;if(m[4]==='is'||m[4]==='where'){ok&&=l.some(q=>q[0]);}else if(m[4]==='not')ok&&=!l.some(q=>q[0]);else ok=false;
   if(m[4]!=='where'){const top=l.map(q=>q[1]).sort((a,b)=>b[0]-a[0]||b[1]-a[1]||b[2]-a[2])[0]||[0,0,0];for(let k=0;k<3;k++)n[k]+=top[k];}}
  else if(m[4]==='root'&&m[3]===':'){n[1]++;ok&&=e.tag==='html';}else ok=false;}
 return [ok,n];}
const cutUp=new Map(),parts=sel=>{let p=cutUp.get(sel);if(p)return p;p=[];let d=0,cur='';for(const c of sel.trim().replace(/\s*([>~+])\s*(?![^(]*\))/g,' $1 ')){if(c==='('||c==='[')d++;if(c===')'||c===']')d--;if(/\s/.test(c)&&!d){if(cur)p.push(cur);cur='';}else cur+=c;}if(cur)p.push(cur);cutUp.set(sel,p);return p;},lastOf=sel=>parts(sel).at(-1)||'';
function matches(sel,e){
 const p=parts(sel);
 const n=[0,0,0],add=q=>{for(let k=0;k<3;k++)n[k]+=q[k];};for(const c of p)if(!/^[>~+]$/.test(c))add(compound(c,e)[1]);
 const go=(k,at)=>{if(k<0)return true;const c=p[k];if(c==='~'||c==='+')return false;if(c==='>')return !!at&&k>0/* one that begins with > stands in a :has(), which matches nothing here */&&compound(p[k-1],at)[0]&&go(k-2,at.up);for(let q=at;q;q=q.up)if(compound(c,q)[0]&&go(k-1,q.up))return true;return false;};
 const last=p.at(-1);return [!!last&&compound(last,e)[0]&&go(p.length-2,e.up),n];}
module.exports=function pageCascade(root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'../..'))){
 const read=f=>fs.readFileSync(path.join(root,f),'utf8'),html=read('index.html'),head=html.indexOf('</head>'),app=read('js/app.js'),g=app.slice(app.indexOf('function gdStyle()')),own=g.slice(g.indexOf('s.textContent = `')+17,g.indexOf('`;\n')),sheets=[];let put=false;
 // The ground battle's sheet is added at the end of the head, and the game's own sheets stand in the body of the page: they come after it.
 for(const m of html.matchAll(/<link rel="stylesheet" href="(js\/[\w-]+\.css)[^>]*>|<style[^>]*>([\s\S]*?)<\/style>/g)){if(!put&&m.index>head){put=true;sheets.push(own);}sheets.push(m[1]?read(m[1]):m[2]);}
 const all=sheets.flatMap(s=>rules(s));
 // An element's own id and classes are the same on every screen, but for the body's: only the rules whose last part names it are asked again.
 const kept=new Map(),near=e=>{const k=e.id||e.tag;if(!kept.has(k))kept.set(k,all.map((r,at)=>[r,at]).filter(([r])=>r.sel.some(s=>{const l=lastOf(s);return e.id||e.tag==='main'?compound(l,e)[0]:/^(body|html|:root|\*|[.:])/.test(l);})));return kept.get(k);};
 // body: the classes the page's body has; the rest is the page as it stands (index.html: .app > .main > #viewport > #cv).
 return {rules:all,style(name,body,[w,h]){
  let e=null;for(const [tag,id,cls] of [['html','',[]],['body','',body],['div','app',['app']],['main','',['main']],['section','viewport',['viewport']],['canvas','cv',[]]]){e={tag,id,cls:new Set(cls),up:e};if(name===tag||name===id)break;}
  const won={};near(e).forEach(([r,at])=>{if(!r.when.every(c=>holds(c,w,h)))return;let best=null;for(const s of r.sel){const [ok,n]=matches(s,e);if(ok&&(!best||n[0]-best[0]||n[1]-best[1]||n[2]-best[2])&&(!best||(n[0]-best[0]||n[1]-best[1]||n[2]-best[2])>0))best=n;}if(!best)return;
   for(const d of r.decl)for(const [k,v] of d.k==='inset'?(l=>[['top',l[0]],['right',l[1]??l[0]],['bottom',l[2]??l[0]],['left',l[3]??l[1]??l[0]]])(d.v.split(/\s+(?![^(]*\))/)):[[d.k,d.v]]){const q=[d.imp?1:0,...best,at],o=won[k];if(!o||(q.map((x,i)=>x-o.q[i]).find(Boolean)||0)>=0)won[k]={v,q};}});
  return Object.fromEntries(Object.entries(won).map(([k,q])=>[k,q.v]));}};};
