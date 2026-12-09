'use strict';
/* 2026-12-09 #88 (user「射出座席は座席に含まれてるとして廃止」「小型艦橋、塔型艦橋、大型司令部も廃止」; asked how a saved bridge loads:
   「構造物＋指揮所に置換」— the same outline as structures, the inside filled with command).
   - The ejection-seat part is retired: a saved one loads as the stand-in 廃止部品; every cockpit seat ejects its occupant.
   - The three bridge fits are retired: none can be placed; a saved one loads as structures with a command post.
   - The three bridge fits load as plain structures with one command post (指揮所) inside (physics review 2026-12-09: not a command zone a piece). */
const path=require('node:path'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),{C}=require(path.join(root,'scripts/update-ship-examples.cjs')).loadRuntime(root);
const BR=['brS','brT','brL'];
const saved=(fits,extra={})=>{const s=C.newShip({L:400,W:200,H:200,assembly:true},'Retired bridges');s.parts=[{id:1,k:'struct',form:'box',yaw:0,pitch:0,roll:0,c:[0,0,0],s:[300,150,60]}];s.fits=[];s.hatches=[];s.links=[];s.groups=[];s.nextId=2;return {...JSON.parse(C.publicJSON(s)),format:'starship-yard',v:3,fits,...extra};};

test('the ejection seat and the three bridges are retired and cannot be placed',()=>{
 assert.equal(C.PARTS.ejectSeat.retired,true);assert.equal(C.PARTS.ejectSeat.catalogHidden,true);
 for(const k of BR){assert.equal(C.FITS[k].retired,true,k);assert.equal(C.FITS[k].catalogHidden,true,k);
  const s=C.deserialize(saved([])),r=C.placeFit(s,k,[0,30,0],[0,1,0],0,false);assert.match(r.err,/廃止/,k);assert.equal(s.fits.length,0);}
});

test('a saved ejection seat loads as the stand-in retired part',()=>{
 const o=saved([]);o.parts.push({id:2,k:'ejectSeat',c:[0,0,0],d:.3,label:'射出座席機構 1'});o.nextId=3;
 const s=C.deserialize(o);assert.equal(s.parts.some(p=>p.k==='ejectSeat'),false);assert.equal(s.parts.find(p=>p.id===2).k,'obsolete');assert.equal(s.consolidatedParts.ejectSeat,1);
});

const add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,k)=>a.map(v=>v*k),unit=v=>{const l=Math.hypot(...v);return v.map(x=>x/l);},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
test('a saved bridge loads as plain structures with one command post, and the ship still has one bridge',()=>{
 for(const k of BR){
  const o=saved([{id:7,k,p:[0,30,0],n:[0,1,0],a:2,ped:0,base:0},{id:8,k:'pd',p:[100,30,0],n:[0,1,0],a:2}],{links:[{from:'f7',to:'p1'},{from:'f8',to:'p1'}]});
  const s=C.deserialize(o),made=s.parts.filter(p=>p.id!==1),structs=made.filter(p=>p.k==='struct'),posts=made.filter(p=>p.k==='command');
  assert.equal(s.fits.some(f=>BR.includes(f.k)),false,k);assert.equal(s.fits.length,1,'the other fit stays');
  assert.equal(structs.length,C.BRIDGE_OUTLINE_PIECES[k].length,k+' one structure a piece');assert.equal(posts.length,1,k+' one command post');assert.equal(made.length,structs.length+1);
  for(const p of structs)assert.equal(p.zoneFill,undefined,'the structures are plain');for(const p of made)assert.ok(p.id>8,'ids past every saved id');
  assert.equal(new Set(s.parts.map(p=>p.id)).size,s.parts.length);assert.ok(s.nextId>Math.max(...s.parts.map(p=>p.id)));
  assert.deepEqual({...s.consolidatedParts},{bridges:1});
  // the pieces stand where the bridge was drawn: over the deck point, within the bridge's own box
  const d=C.FITS[k];for(const p of made){assert.ok(p.c[1]>=30-1e-6&&p.c[1]<=30+d.hm+1e-6,k+' height '+p.c[1]);assert.ok(Math.abs(p.c[0])<=d.fm/2+1e-6&&Math.abs(p.c[2])<=d.wm/2+1e-6);}
  // the post is BRIDGE_POST_FILL of the largest block, at its centre
  const host=structs.reduce((a,b)=>b.s[0]*b.s[1]*b.s[2]>a.s[0]*a.s[1]*a.s[2]?b:a),post=posts[0];assert.deepEqual(post.c.map(v=>+v.toFixed(9)),host.c.map(v=>+v.toFixed(9)));
  post.room.forEach((v,i)=>assert.ok(Math.abs(v-host.s[i]*C.BRIDGE_POST_FILL)<1e-9));
  const S=C.computeStats(s);assert.equal(S.bridges,1,k+' one bridge, not one a piece');assert.equal(S.warnings.some(w=>/艦橋がありません|艦橋が他の区画と重なって/.test(w.text)),false);
  assert.equal(S.info[post.id].overlap,false);assert.ok(Math.abs(C.partVolume(post)-post.room[0]*post.room[1]*post.room[2])<1e-6*C.partVolume(post),'the post keeps its whole room');assert.ok(S.bridgeVolume>0);
  // saved again, nothing is converted twice
  const again=C.deserialize(JSON.parse(JSON.stringify(C.serialize(s))));assert.equal(again.parts.length,s.parts.length);assert.equal(again.consolidatedParts,undefined);
 }
});

test('the pieces keep the bridge\'s own frame on tilted faces, turned and flipped, on a pedestal, mirrored and with no axis saved',()=>{
 const cases={flat:{p:[10,30,5],n:[0,1,0],a:2},tilt12:{p:[10,30,5],n:unit([0,Math.cos(.21),Math.sin(.21)]),a:2,tilt:unit([0,Math.cos(.21),Math.sin(.21)])},tiltFore:{p:[10,30,5],n:unit([.4,.9,0]),a:2,tilt:unit([.4,.9,0])},tiltBoth:{p:[-40,12,-20],n:unit([.3,.8,-.5]),a:2,tilt:unit([.3,.8,-.5])},
  forward:{p:[10,30,5],n:[0,1,0],a:2,frameForward:[0,0,1]},flip:{p:[10,30,5],n:[0,1,0],a:2,frameFlip:true},ped:{p:[10,30,5],n:[0,1,0],a:2,ped:7,pedSize:1.5},hosted:{p:[10,30,5],n:[0,1,0],a:2,host:1},side:{p:[10,0,75],n:[0,0,1],a:4},floating:{p:[10,300,5],n:[0,1,0],a:2,float:true},noAxis:{p:[10,30,5],n:[0,1,0]},port:{p:[10,30,-25],n:[0,1,0],a:2},starboard:{p:[10,30,25],n:[0,1,0],a:2}};
 for(const k of BR)for(const [name,c] of Object.entries(cases)){
  const f={id:50,k,base:0,ped:0,...c},g={...f,a:f.a??2},d=C.fitSpec(g),fr=C.fitFrameOf(g),at=C.fitOrigin(g),rt=cross(fr.fw,fr.up),pieces=C.BRIDGE_OUTLINE_PIECES[k];
  const m=C.migrateBridgeFits({parts:[],fits:[f],links:[]}),made=m.parts.filter(p=>p.k==='struct'&&/（旧艦橋）$/.test(p.label)&&!/支持台/.test(p.label));assert.equal(made.length,pieces.length,k+' '+name);
  made.forEach((p,i)=>{const q=pieces[i];for(const sx of [-.5,.5])for(const sy of [-.5,.5])for(const sz of [-.5,.5]){
   const want=add(at,add(add(mul(fr.fw,(q[1]+sx*q[4])*d.fm),mul(fr.up,(q[2]+sy*q[5])*d.hm)),mul(rt,(q[3]+sz*q[6])*d.wm))),got=C.worldStruct(p,[sx*p.s[0],sy*p.s[2],sz*p.s[1]]);
   assert.ok(Math.hypot(...got.map((v,j)=>v-want[j]))<1e-9,`${k} ${name} piece ${i}`);}});
  const post=m.parts.find(p=>p.k==='command');assert.ok(post);assert.equal(m.parts.filter(p=>p.k==='command').length,1);
  // the command post stands inside the largest piece on every face (regression/physics review 2026-12-09): its corners, loaded from a save
  if(name!=='floating'){const s=C.deserialize(saved([{...f,p:[f.p[0],30,f.p[2]]}])),ps=s.parts.filter(p=>p.k==='struct'&&/（旧艦橋）$/.test(p.label)&&!/支持台/.test(p.label)),host=ps.reduce((a,b)=>b.s[0]*b.s[1]*b.s[2]>a.s[0]*a.s[1]*a.s[2]?b:a),po=s.parts.find(p=>p.k==='command');
   const o=C.worldStruct(host,[0,0,0]),ax=[[1,0,0],[0,1,0],[0,0,1]].map(e=>unit(C.worldStruct(host,e).map((v,j)=>v-o[j]))),half=[host.s[0]/2,host.s[2]/2,host.s[1]/2],box={...po,k:'struct',form:'box',s:po.room};
   for(const sx of [-.5,.5])for(const sy of [-.5,.5])for(const sz of [-.5,.5]){const w=C.worldStruct(box,[sx*po.room[0],sy*po.room[2],sz*po.room[1]]).map((v,j)=>v-o[j]);ax.forEach((e,j)=>assert.ok(Math.abs(e[0]*w[0]+e[1]*w[1]+e[2]*w[2])<half[j]-1e-6,`${k} ${name} post corner inside`));}
   const S=C.computeStats(s);assert.equal(S.info[po.id].overlap,false,`${k} ${name}`);assert.equal(S.info[po.id].inside,1);assert.equal(S.bridges,1);assert.equal(s.parts.some(p=>p.host!=null),false,'the converted parts keep no host');}
  if(name==='ped'){const ped=m.parts.find(p=>/支持台/.test(p.label||''));assert.ok(ped);assert.ok(Math.abs(ped.s[2]-7)<1e-9);}
 }
});

test('a bridge on a pedestal keeps a plain box under it; a bridge with no usable place leaves nothing and is counted apart',()=>{
 const s=C.deserialize(saved([{id:7,k:'brT',p:[0,30,0],n:[0,1,0],a:2,ped:6,base:0}])),made=s.parts.filter(p=>p.id!==1&&p.k==='struct');
 assert.equal(made.length,C.BRIDGE_OUTLINE_PIECES.brT.length+1);const ped=made.find(p=>/支持台/.test(p.label));assert.ok(ped);assert.ok(Math.abs(ped.s[2]-6)<1e-6);assert.ok(Math.abs(ped.c[1]-33)<1e-6);
 const t=C.deserialize(saved([{id:7,k:'brS',n:[0,1,0],a:2}]));assert.equal(t.fits.length,0);assert.equal(t.parts.length,1);assert.deepEqual({...t.consolidatedParts},{bridgesDropped:1});
 const bad=C.migrateBridgeFits({parts:[{id:3,k:'gen',c:[0,0,0],d:5}],fits:[{id:1,k:'brT',p:['x',1,2]},{id:2,k:'brS',p:[0,0,0],surfaceUnplaced:true},{id:4,k:'brL',p:[NaN,0,0],n:[0,1,0]}],links:[{from:'f1',to:'p3'}]});
 assert.equal(bad.parts.length,1);assert.equal(bad.fits.length,0);assert.equal(bad.links.length,0);assert.deepEqual({...bad._consolidated},{bridgesDropped:3});
});

test('a clipboard (no nextId) is converted with ids past its own, and keeps the other conversions\' counts',()=>{
 const m=C.migrateConsolidatedParts({parts:[{id:900,k:'struct',form:'box',c:[0,0,0],s:[10,10,10]},{id:7,k:'ejectSeat',c:[0,0,0],d:.3}],fits:[{id:2000,k:'brS',p:[0,5,0],n:[0,1,0],a:2},{id:3,k:'pd',p:[0,5,3],n:[0,1,0],a:2}],links:[{from:'f2000',to:'p900'},{from:'f3',to:'p900'}]});
 assert.equal('nextId' in m,false);assert.deepEqual(Array.from(m.fits,f=>f.id),[3]);assert.equal(m.links.length,1);assert.deepEqual({...m._consolidated},{ejectSeat:1,bridges:1});
 assert.equal(m.parts.find(p=>p.id===7).k,'obsolete');const fresh=m.parts.filter(p=>p.id!==900&&p.id!==7);assert.equal(fresh.length,4);for(const p of fresh)assert.ok(p.id>2000);assert.equal(new Set(m.parts.map(p=>p.id)).size,m.parts.length);
});

test('a ship with no bridge fit is not touched by the conversion',()=>{
 const o=saved([{id:8,k:'pd',p:[100,30,0],n:[0,1,0],a:2}]);assert.equal(C.migrateBridgeFits(o),o);
});

test('every cockpit seat ejects its occupant',()=>{
 const mk=(seats,crew)=>{const s=C.newShip({L:20,W:12,H:8},'Seats');s.parts=[{id:1,k:'cockpit',c:[10,3,0],d:1,seats,room:[1.1,.7,1.2]},{id:2,k:'gen',c:[16,3,0],d:3}];s.nextId=3;const st={mass:100,power:1e25,draw:{hotel:1e20,ray:0},crew,seats,accuracy:1,info:{},warnings:[],jumpOK:true,canLand:true};C.craftSystemsStats(s,st);return st;};
 const a=mk(1,1).craftSystems;assert.equal(a.ejectionSeats,1);assert.equal(a.ejectionCoverage,1);assert.ok(Math.abs(a.ejectionSurvival-.9)<1e-12);
 const b=mk(2,6);assert.equal(b.craftSystems.ejectionSeats,2);assert.ok(Math.abs(b.craftSystems.ejectionCoverage-1/3)<1e-12);assert.ok(Math.abs(b.craftSystems.ejectionSurvival-(.1+.8/3))<1e-12);
 assert.ok(b.warnings.some(w=>/座席（射出できる席）は 2 名分／乗員 6 名/.test(w.text)),'the craft is told its seats do not cover its crew');
 // a seat that seats nobody (no room: cockpitSeatFits) ejects nobody (physics review 2026-12-09)
 const s=C.newShip({L:20,W:12,H:8},'Seats');s.parts=[{id:1,k:'cockpit',c:[10,3,0],d:1,seats:1}];s.nextId=2;const st={mass:100,power:1e25,draw:{hotel:1e20,ray:0},crew:1,seats:0,accuracy:1,info:{},warnings:[],jumpOK:true,canLand:true};C.craftSystemsStats(s,st);assert.equal(st.craftSystems.ejectionSeats,0);
});

test('new parts take ids past the hatches and other id lists when the save has no (or an old) nextId',()=>{
 // save-format check 2026-12-09 (F-2): the loader counts hatches, cuts, trenches… in the same id set
 const hatch={id:5,p:[0,30,40],n:[0,1,0],w:10,h:6};
 for(const extra of [{nextId:undefined},{nextId:3}]){const o=saved([{id:2,k:'brS',p:[0,30,0],n:[0,1,0],a:2,ped:0,base:0}],{hatches:[hatch],...extra});if(extra.nextId===undefined)delete o.nextId;
  const m=C.migrateBridgeFits(o);for(const p of m.parts.filter(p=>p.id!==1))assert.ok(p.id>5,'past the hatch id');assert.doesNotThrow(()=>C.deserialize(o));}
 const m=C.migrateBridgeFits({parts:[{id:1,k:'gen',c:[0,0,0],d:5}],fits:[{id:2,k:'brS',p:[0,5,0],n:[0,1,0],a:2}],groups:[{id:40}],cuts:[{id:50}],subs:[{id:60}],trenches:[{id:70}],solidCuts:[{id:80}],hatches:[{id:30}]});
 assert.ok(Math.min(...m.parts.filter(p=>p.id!==1).map(p=>p.id))>80);
});

test('a design at the part limit still opens: the bridge that does not fit is removed and counted apart',()=>{
 // save-format check 2026-12-09 (F-1): the conversion adds up to 8 parts a bridge; main opened these saves
 const lim=C.DESIGN_LIMITS.parts,fill=n=>Array.from({length:n},(_,i)=>({id:i+10,k:'gen',c:[0,0,0],d:1}));
 const full=C.migrateBridgeFits({parts:fill(lim),fits:[{id:2,k:'brS',p:[0,5,0],n:[0,1,0],a:2}],links:[]});assert.equal(full.parts.length,lim);assert.equal(full.fits.length,0);assert.deepEqual({...full._consolidated},{bridgesDropped:1});
 const near=C.migrateBridgeFits({parts:fill(lim-5),fits:[{id:2,k:'brL',p:[0,5,0],n:[0,1,0],a:2},{id:3,k:'brS',p:[50,5,0],n:[0,1,0],a:2}],links:[]});
 assert.equal(near.parts.length,lim-5+C.BRIDGE_OUTLINE_PIECES.brS.length+1,'the large one does not fit, the small one does');assert.deepEqual({...near._consolidated},{bridges:1,bridgesDropped:1});assert.equal(new Set(near.parts.map(p=>p.id)).size,near.parts.length);
 const room=C.migrateBridgeFits({parts:fill(lim-20),fits:[{id:2,k:'brL',p:[0,5,0],n:[0,1,0],a:2}],links:[]});assert.deepEqual({...room._consolidated},{bridges:1});
});

test('on an ordinary hull the command post stays whole inside its structure when nothing else stands there',()=>{
 // physics review 2026-12-09: the earlier evidence ship had its reactor standing through the deck under the large bridge, and a command post that
 // overlaps another part is repacked by the ordinary room rule. With the reactor clear, the post is not reshaped on any of the three.
 for(const k of BR){const s=C.newShip({L:400,W:120,H:60},'Ordinary');s.parts=[{id:1,k:'gen',c:[100,10,0],d:20}];s.fits=[];s.nextId=100;const top=C.rayEnv(s,[240,5000,0],[0,-1,0],{});
  const o=JSON.parse(JSON.stringify(C.serialize(s)));o.fits=[{id:50,k,p:Array.from(top.p),n:[0,1,0],a:2,ped:0,base:0}];const d=C.deserialize(o),S=C.computeStats(d);
  const ps=d.parts.filter(p=>p.k==='struct'),host=ps.reduce((a,b)=>b.s[0]*b.s[1]*b.s[2]>a.s[0]*a.s[1]*a.s[2]?b:a),post=d.parts.find(p=>p.k==='command'),vs=C.volSamples(post);
  assert.ok(vs.length>100);assert.equal(vs.filter(q=>!C.inPart(host,q)).length,0,k+' every sample of the post is inside its structure');
  assert.equal(S.info[post.id].exposed,0,k);assert.equal(S.info[post.id].overlap,false);assert.ok(S.info[post.id].inHull<=S.info[host.id].inHull+1e-9,k+' not deeper in the hull than its structure');
  assert.ok(Math.abs(C.partVolume(post)-post.room[0]*post.room[1]*post.room[2])<1e-6*C.partVolume(post));assert.equal(S.bridges,1);}
});
