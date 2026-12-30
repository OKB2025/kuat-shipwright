// 2026-12-30 (user, with a photo of the ground battle on an iPhone: 「半分何故か隠れてる」; docs/view-fills-window-2026-12-30.md)
// The 3D view takes the whole window behind a ground battle, whatever screen it was opened from and however the phone is held; on the design screen it still leaves the shelf its room.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),P=require('./helpers/page-cascade.cjs')();
const SIZES={'on its side':[874,402],upright:[402,874],'a small phone on its side':[667,375],'a tablet':[1180,820],'a computer':[1440,900]};
const DESIGN=[['designer-ui'],['designer-ui','ds-on'],['designer-ui','ds-on','ds-item'],['designer-ui','ds-on','ds-fold'],['designer-ui','ds-on','ds-drawer','design-new-open'],['designer-ui','ds-on','ds-quick','design-armed']],TITLE=['title-open'];
const FROM=[[],...DESIGN,...DESIGN.map(d=>[...d,...TITLE]),['title-open'],['trial-on'],['fleet-active'],['tut-on','designer-ui','ds-on']];
const whole=(body,size,t)=>{const v=P.style('viewport',body,size),c=P.style('cv',body,size);
 assert.deepEqual([v.position,v.left,v.top,v.right,v.bottom],['fixed','0','0','0','0'],t+': the view');assert.ok(!v.width&&!v.height&&!v['max-width']&&!v['max-height']&&!(parseFloat(v['min-height'])>size[1])&&!v.margin&&!v.transform,t+': nothing else holds its size');
 assert.deepEqual([c.position,c.left,c.top,c.width,c.height],['absolute','0','0','100%','100%'],t+': the canvas in it');
 for(const up of ['body','app','main']){const q=P.style(up,body,size);for(const k of ['transform','filter','backdrop-filter','-webkit-backdrop-filter','perspective','contain','will-change','zoom'])assert.ok(!q[k]||q[k]==='none',`${t}: ${up} would hold the view in its own frame (${k})`);}};
const each=(list,f)=>{for(const [name,size] of Object.entries(SIZES))for(const l of list)f(l,size,`${l.join('.')||'no class'}, ${name}`);};

test('a ground battle has the whole window for its ground, whatever screen it was opened from',()=>each(FROM.flatMap(f=>[[...f,'gnd-on','gnd-3d'],[...f,'gnd-on','gnd-3d','gnd-up'],[...f,'gnd-on','gnd-3d','touch']]),(b,s,t)=>{whole(b,s,t);assert.equal(P.style('viewport',b,s).visibility,'visible',t);assert.notEqual(P.style('cv',b,s).visibility,'hidden',t);}));
// (2026-12-30 nothing of the 3D view stands behind the title any more: docs/title-film-2026-12-30.md)
test('behind the title the design screen is not seen, whatever was open in it',()=>each(DESIGN.map(d=>[...d,...TITLE]),(b,s,t)=>assert.equal(P.style('app',b,s).visibility,'hidden',t)));
test('the glow about the design’s view, while a part is in hand, stays on the design screen',()=>{const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');assert.match(html,/body\.gnd-3d \.viewport::after \{ display: none; \}/);});
test('a picture taken of the design has the whole of the screen',()=>each(DESIGN.map(d=>[...d,'shot-mode']),(b,s,t)=>{const v=P.style('viewport',b,s);assert.deepEqual([v.left,v.top,v.right,v.bottom],['0','0','0','0'],t);}));
test('on the design screen the view leaves the shelf its room, at the left on its side and below when upright',()=>{
 const b=['designer-ui','ds-on'],land=P.style('viewport',b,SIZES['on its side']),up=P.style('viewport',b,SIZES.upright);assert.equal(land.position,'absolute');assert.match(land.left,/--ds-w/);assert.equal(land.bottom,'0');assert.match(up.bottom,/--ds-h/);assert.equal(up.left,'0');
 const m=P.style('main',b,SIZES['on its side']);assert.equal(m['--ds-w'],'clamp(226px,26cqw,336px)');});
test('a trial flight and a fleet battle have none of the design screen’s room',()=>each([['trial-on'],['trial-on','ds-on'],['fleet-active'],[]],(b,s,t)=>{const v=P.style('viewport',b,s);for(const k of ['left','right','bottom','top'])assert.ok(!v[k]||v[k]==='0',t+' '+k);}));
test('the steps of the exercise stand clear under the line above them, however many rows it has',()=>{
 const app=fs.readFileSync(path.join(__dirname,'../js/app.js'),'utf8');const at=app.indexOf("const sk = q('sky')"),line=app.slice(app.lastIndexOf('if (dr && !dr.hidden)',at),at);assert.ok(line.length<700);
 const run=(ban,dr={hidden:false,style:{top:''}})=>{new Function('ban','dr',line)(ban,dr);return dr.style.top;};assert.equal(run({hidden:false,offsetTop:8,offsetHeight:55}),'75px');assert.equal(run({hidden:false,offsetTop:8,offsetHeight:93}),'113px');assert.equal(run({hidden:true,offsetTop:0,offsetHeight:0},{hidden:false,style:{top:'75px'}}),'');});
