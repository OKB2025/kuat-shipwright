// 2026-12-30 (user「赤い格子とクレーンはドック用パーツとして独立化して実装して」; docs/dock-parts-2026-12-30.md): the dock lattice (a structure with truss, Core.TRUSS) and the dock crane (part 'crane' with arm, Core.CRANE): their shapes, weight, figures, how they are placed, turned into another, kept and drawn.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console,performance,setTimeout,clearTimeout,structuredClone,URL});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(read(f),cx,{filename:f});const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx),plain=v=>JSON.parse(JSON.stringify(v));
const near=(a,b,e)=>[a].flat().forEach((v,i)=>assert.ok(Math.abs(v-[b].flat()[i])<=e,`${a} is not ${b}`));
const net=(o={})=>({id:1,k:'struct',form:'box',c:[0,0,0],s:[1000,20,400],taper:0,yaw:0,truss:{pitch:100,bar:13},...o}),crane=(q={},o={})=>C.craneShape(C.normalizeRoundPart({id:2,k:'crane',c:[0,0,0],s:[1,1,1],surfaceNormal:[0,1,0],...o}),q);
const closed=T=>{const e=new Map(),k=i=>[T[i],T[i+1],T[i+2]].map(v=>v.toFixed(2)).join();for(let i=0;i<T.length;i+=9)for(const [a,b]of [[0,3],[3,6],[6,0]]){const u=k(i+a),v=k(i+b);e.set(u+'>'+v,(e.get(u+'>'+v)||0)+1);}for(const [q,n]of e){const [a,b]=q.split('>');if(e.get(b+'>'+a)!==n)return false;}return true;};
let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647,filled=(p,n)=>{const b=C.partAABB(p);let k=0;for(let i=0;i<n;i++)if(C.inPart(p,[0,1,2].map(j=>b[j]+rnd()*(b[j+3]-b[j]))))k++;return k/n*(b[3]-b[0])*(b[4]-b[1])*(b[5]-b[2]);};

test('the lattice fills its size with whole meshes, and only its bars weigh, are touched and stop a shot',()=>{
 const p=net(),T=C.structTriangles(p),q=C.trussNet(p);assert.ok(closed(T));near(C.partAABB(p),[-500,-200,-10,500,200,10],1.2);assert.equal(q.cols,10);assert.equal(q.rows,5);
 near(C.partVolume(p)/filled(p,60000),1,.05);assert.ok(C.partVolume(p)<.4*1000*400*20);
 const node=[-q.L/2+q.dx*3,q.dy*2-q.H/2,0];assert.equal(C.inPart(p,node),true);assert.equal(C.inPart(p,[node[0]+q.dx/2,node[1]+q.dy*.35,0]),false,'open between the bars');
 assert.equal(C.rayPart([node[0]+q.dx/2,node[1]+q.dy*.35,100],[0,0,-1],p),null,'a shot goes through');assert.ok(C.rayPart([...node.slice(0,2),100],[0,0,-1],p));
 const fine=net({truss:{pitch:40,bar:4}});assert.ok(C.trussNet(fine).cols===25&&C.partVolume(fine)<C.partVolume(p)*1.1);assert.equal(C.isTruss({...p,form:'cylinder'}),false);
 assert.deepEqual(plain(C.normalizeTruss({pitch:100,bar:900})),{pitch:100,bar:45});near(C.trussNet(net({s:[2000,20,800]})).dx,q.dx*2,q.dx*1.02,'a larger one has more meshes, not larger ones');
});
test('any structure can be made one and set back; it has no rooms, no plating and no clamp',()=>{
 const s=C.newShip({...C.HULLS.block,L:1200,W:600,H:300},'格子','station'),p=C.placePart(s,'struct',[0,400,0],[800,20,300],{form:'box'});p.zoneFill='storage';assert.equal(C.setPartTruss(s,p.id,{}).ok,true);assert.equal(C.isTruss(p),true);assert.equal(C.structureZoneFill(p),null);assert.equal('zoneFill'in p,false);
 assert.ok(!C.surfacePatches(s).some(q=>q.host==='p'+p.id));assert.equal(C.setPartTruss(s,p.id,{bar:20}).ok,true);assert.equal(p.truss.bar,20);C.setPartTruss(s,p.id,null);assert.equal(C.isTruss(p),false);assert.equal(C.setPartTruss(s,C.placePart(s,'gen',[0,0,0],20,{}).id,{}).ok,false);
});
test('the arm keeps its foot where it stands whatever is changed, and is scaled as any part',()=>{
 const p=crane({length:840,thick:30}),a=C.craneAt(p);near([a.length,a.thick],[840,30],1e-6);assert.equal(p.arm.links,2);assert.ok(closed(C.structTriangles(p)));
 for(const q of [{links:4},{bend:120},{lean:40},{length:300},{thick:12}]){C.craneShape(p,q);near(C.craneAt(p).foot,a.foot,1e-6);const b=C.partAABB(p),T=C.structTriangles(p);let lo=Infinity;for(let i=1;i<T.length;i+=3)lo=Math.min(lo,T[i]);near(lo,a.foot[1],1e-2);near([b[3]-b[0],b[4]-b[1]],[p.s[0],p.s[2]],.05);}
 near(C.craneAt(p).thick,12,1e-6);near(C.craneLength({...p,s:p.s.map(v=>v*3)}),900,1e-6);assert.equal(C.craneAt(p).joints.length,5,'the foot, three elbows and the hand');
 const long=crane({length:1000,thick:1});near(C.craneAt(long).thick,1000*C.CRANE.slim[0],1e-6);const still=crane({bend:0,length:500});near(C.craneAt(still).hand[0],C.craneAt(still).foot[0],1e-6);near(C.partVolume(still)/filled(still,40000),1,.05);
});
test('what it holds, how fast it works and what it draws follow from its size',()=>{
 const f=C.craneFigures(crane({length:840,thick:30})),d=C.PARTS.struct.dens;near(f.handT,(C.CRANE.hand*30)**3*d,1e-6);near(f.forceN,C.LANDING.stressMPa*1e6*Math.PI*30**3/32/840,1);near(f.rateTps,f.handT/2/f.tripS,1e-9);assert.ok(f.reach<840&&f.reach>780);assert.ok(f.tripS>840/C.MOOR.speed);for(const [L,s] of [[20,12.1],[100,27.1],[840,78.7]])near(C.craneFigures(crane({length:L,thick:L*.036})).tripS,s,.1);
 const thick=C.craneFigures(crane({length:840,thick:60})),short=C.craneFigures(crane({length:420,thick:30}));assert.ok(thick.rateTps>f.rateTps*4);assert.ok(short.rateTps>f.rateTps&&short.forceN>f.forceN);
 const old=crane({length:840,thick:30},{techGen:1}),now=crane({length:840,thick:30},{techGen:7});assert.equal(C.techGenCarrier('parts',old),true);assert.notEqual(C.craneFigures(old).powerW,C.craneFigures(now).powerW);assert.equal(C.techGenCarrier('parts',net()),false,'a structure has no generation');
});
test('it is a machine of the ship: crew, a system that can be hit, a generation, a name',()=>{
 const s=C.newShip({...C.HULLS.block,L:1200,W:600,H:300},'クレーン','station'),hit=C.rayEnv(s,[0,900,120],[0,-1,0]),q=C.alignStructure(crane({length:400}),{...hit,kind:'hull'},'surface'),p=C.placePart(s,'crane',q.c,q.s,q,true/* and its twin */);near(C.craneAt(p).foot[1],hit.p[1],.05);assert.ok(p.tw!=null);
 const t=C.deserialize(plain(C.serialize(s))),l=t.parts.filter(x=>x.k==='crane');assert.equal(l.length,2);for(const x of l){near(C.craneLength(x),400,.01);assert.deepEqual(plain(x.arm),plain(p.arm));}
 const S=C.computeStats(t),B=C.computeStats(C.deserialize(plain({...plain(C.serialize(s)),parts:plain(C.serialize(s)).parts.filter(x=>x.k!=='crane')})));assert.ok(S.crew>B.crew);assert.ok(S.mass>B.mass);assert.equal(C.fleetProfile(S,'x',t).modules.filter(m=>m.k==='crane').length,2);
});
test('the list has both, a lattice is placed from it and saved, and it is drawn with dark hubs and without window lights',()=>{
 const e=C.listPresetPart('dockLattice');assert.equal(e.k,'struct');assert.ok(e.truss&&e.paint);assert.equal(C.PARTS.crane.catalogHidden,undefined);const s=C.newShip({...C.HULLS.block,L:1200,W:600,H:300},'格子','station'),{k,s:size,...o}=e,p=C.placePart(s,k,[0,600,0],size,o,false);assert.equal(C.isTruss(p),true);
 const t=C.deserialize(plain(C.serialize(s))),x=t.parts.find(C.isTruss);assert.deepEqual(plain(x.truss),plain(e.truss));const g=G.fleetGeometry(t).meshes;let dark=0,red=0,other=0;for(const m of Object.values(g)){const a=m.geo;if(!a?.ni)continue;for(let i=0;i<a.n;i++)if(a.pos[i*3+1]>300){const [r,gg,b,w]=[0,1,2,3].map(j=>a.col[i*4+j]);if(w!==247)other++;else if(r>100&&gg<60)red++;else if(r<70&&gg<30)dark++;else other++;}}
 assert.ok(red>500&&dark>200);assert.equal(other,0);
});
test('its panel and texts',()=>{
 const app=read('js/app.js'),en=read('js/lang-en.js');for(const f of ['craneFormHTML','trussControls','setTruss','newCrane'])assert.match(app,new RegExp('function '+f+'\\('));for(const c of ['scrLen','ecrLen','ecrThick'])assert.ok(app.includes(`case '${c}'`));
 for(const t of ['ドッククレーン','ドック用の格子',C.partDescription('crane'),C.LIST_PRESETS.find(q=>q.id==='dockLattice').sub,'この構造物を格子にする','関節の曲げ','腕の太さ','届く距離 {0}・つかめる荷 {1} t・運ぶ量 毎秒 {2} t・働く時の電力 {3}'])assert.ok(en.includes(JSON.stringify(t)+': "'),t);
});
test('its sliders set the next one placed and the chosen one',()=>{
 const app=read('js/app.js'),fn=name=>{const at=app.search(new RegExp('function '+name+'\\s*\\('));assert.ok(at>=0,name);for(let i=app.indexOf('}',at);i>=0;i=app.indexOf('}',i+1)){const s=app.slice(at,i+1);try{new vm.Script(s);return s;}catch{}}assert.fail(name);},u=vm.createContext({C,assert}),run=c=>vm.runInContext(c,u);
 run(`const st={},ship=null,num=(v,d=0)=>String(+v.toFixed(d)),fmtM=v=>v.toFixed(1)+' m',fW=v=>v.toExponential(1)+' W',deg=v=>Math.round(v)+'°',one={k:'crane',c:[5,6,7],s:[1,1,1],surfaceNormal:[0,0,1]};C.normalizeRoundPart(one);const editSel=f=>f(one),selItem=()=>one,slider=(id,label,v,lo,hi)=>{assert.ok(v>=lo-1e-9&&v<=hi+1e-9,id);return '['+id+':'+v+']';};${app.match(/^const CRANE_KEYS=.*$/m)[0]}`);for(const f of ['newCrane','craneOut','craneFiguresHTML','craneFormHTML','craneSet'])run(fn(f));
 assert.match(run('craneFormHTML(newCrane(),false)'),/\[scrLen:420\].*\[scrThick:.*\[scrLinks:2\].*届く距離/s);run(`craneSet('scrLen',600);craneSet('scrLinks',4)`);near(run('C.craneLength(newCrane())'),600,1e-6);assert.equal(run('newCrane().arm.links'),4);
 const foot=run('C.craneAt(one).foot');run(`craneSet('ecrLen',900);craneSet('ecrThick',50)`);near(run('C.craneAt(one).foot'),foot,1e-6);near(run('C.craneAt(one).thick'),50,1e-6);assert.match(run('craneFormHTML(one,true)'),/\[ecrLen:900\]/);
});
// The way the editor and its Worker take: a draft with the tapped point, then the solve.
const put=(s,part,req)=>{const d=C.preparePlacementDraft(s,part,{placementModelVersion:C.PLACEMENT_MODEL_VERSION,geometryRevision:1,...req});assert.equal(d.ok,true,d.error);s.parts.push(d.part);s.nextId=Math.max(s.nextId,d.part.id+1);C.refreshPlacementGeometry(s,{force:true});return s.parts.find(q=>q.id===d.part.id);},good=q=>{assert.equal(q._placementError,undefined);assert.ok(!q.placement.validationFailed&&!q.placement.repairRequired&&!q.placement.pendingGeometry,q.k+' '+JSON.stringify(q._placementFailure||''));};
test('both are placed by the editor, a crane on a bar of the lattice too, and stay placed when changed, saved and turned into another',()=>{
 const s=C.newShip({...C.HULLS.block,L:1200,W:600,H:300},'置く','station'),base=C.placePart(s,'struct',[0,300,0],[900,300,60],{form:'box'},false),top=C.rayPart([0,900,0],[0,-1,0],base),{k,s:size,...o}=C.listPresetPart('dockLattice');
 const L=put(s,{id:s.nextId,k,...o,c:[0,0,0],s:size,yaw:0,pitch:0,roll:0,offsetX:0,offsetZ:0},{mode:'horizontal',parentStructureId:base.id,hostId:base.id,hit:{p:top.p,n:top.n},contactFit:'cut',position:[0,top.p[1]+199,0]});good(L);const placed=filled(L,60000);near(placed/C.partVolume(L),1,.04);/* a placed one is touched by its bars too, where they cross as well */
 const q=C.trussNet(L),bar=C.rayPart([L.c[0]-q.L/2+q.dx*4.5,L.c[1]-q.H/2+q.dy*2,500],[0,0,-1],L),arm=()=>C.craneShape(C.normalizeRoundPart({id:s.nextId,k:'crane',c:[0,0,0],s:[1,1,1]}),{length:400,thick:20}),K=put(s,arm(),{mode:'surface',parentStructureId:L.id,hostId:L.id,hit:{p:bar.p,n:bar.n}});good(K);near(C.craneAt(K).foot,bar.p,1e-3);
 const side=C.rayPart([200,300,500],[0,0,-1],base),W=put(s,arm(),{mode:'surface',parentStructureId:base.id,hostId:base.id,hit:{p:side.p,n:side.n}});good(W);near(C.craneAt(W).foot,side.p,1e-3);
 const up=C.rayPart([bar.p[0],L.c[1]-q.H/2+q.dy*2+q.w,L.c[2]],[0,-1,0],L),Z=put(s,{id:s.nextId,k:'sensor',c:up.p.slice(),d:8},{parentStructureId:L.id,hostId:L.id,hit:{p:up.p,n:up.n}});good(Z);
 assert.deepEqual(plain(C.computeStats(s).ungrounded.parts),[],'its sole on a bar holds it');C.craneShape(K,{length:600,bend:20});assert.equal(C.setPartTruss(s,L.id,{pitch:25}).ok,true);C.refreshPlacementGeometry(s,{force:true});for(const x of [L,K,W])good(s.parts.find(y=>y.id===x.id));const t=C.deserialize(plain(C.serialize(s)));C.refreshPlacementGeometry(t);for(const x of t.parts.slice(1))good(x);near(C.craneAt(t.parts.find(x=>x.id===K.id)).foot,bar.p,.01);
 for(const x of [K,L])assert.deepEqual(plain(C.replacementOptions(x)),[]);assert.ok(!C.replacementOptions(base).includes('crane'));assert.equal(C.setPartClamp(s,L.id,{}).ok,false);assert.equal(C.setPartPad(s,L.id,{}).ok,false);assert.equal(C.setPartSolidArmor(s,L.id,8).ok,false);
});
test('its volume is what its bars and hubs fill, of any thickness and any number, and the number is held',()=>{
 for(const [s,t]of [[[1000,20,400],{pitch:100,bar:45}],[[1000,20,400],{pitch:100,bar:30}],[[10,2,10],{pitch:100,bar:4.5}],[[1000,20,65.3],{pitch:100,bar:2}],[[1000,20,400],{pitch:40,bar:4}]]){const p=net({s,truss:t});near(filled(p,120000)/C.partVolume(p),1,.03);}
 const p=net({truss:{pitch:4,bar:.5}}),q=C.trussNet(p);assert.ok(q.rows*q.cols<=C.TRUSS.most*1.05);const thin=C.trussNet(net({s:[4000,20,1],truss:{pitch:.5,bar:.05}}));assert.ok(thin.rows*thin.cols<=C.TRUSS.most);const s=C.newShip({...C.HULLS.block,L:1200,W:600,H:300},'小','station'),x=C.placePart(s,'struct',[0,400,0],[10,2,10],{form:'box'},false);C.setPartTruss(s,x.id,{});assert.equal(x.truss.pitch,1);
 near(filled(crane({length:840,thick:30}),30000)/C.partVolume(crane({length:840,thick:30})),1,.06);assert.equal(C.techGenUses(crane({})).power,true);
});
