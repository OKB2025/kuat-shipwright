// 2026-12-28 (user「性能の六角形のグラフは今のシステムに即してないのでは？」, 「この形で作る」; docs/stat-hexagon-2026-12-28.md) The performance hexagon is made of the battle's figures and placed among the examples of the same kind.
// The examples themselves stand in for the design in the editor. What is checked is the order of ships, not their numbers: the examples and the balance change.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js');
const c=vm.createContext({console,navigator:{language:'ja'},setTimeout,document:{addEventListener(){},querySelectorAll:()=>[]}});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),c,{filename:f});
{const a=app.indexOf('// ---------- the performance hexagon ----------'),b=app.indexOf('function designAccelerationG(S)',a);assert.ok(a>=0&&b>a);
 vm.runInContext(`const C=Core,R=Rts,esc=v=>String(v).replace(/[<>&"]/g,'');let ship=null,S=null,asked=[],listedSaves=[],savesSeen=true,kept={};const undoStack=[],LS={get:k=>kept[k]??null,set:(k,v)=>{kept[k]=v;return true;}},savesRead=()=>Promise.resolve(true),savedKind=r=>r.kind2||'ship',exampleOf=k=>YardFleetData.designs[k]?{key:k}:undefined,whenText=t=>'t'+t,shipFamily=()=>kin,designItems=()=>[...Object.keys(YardFleetData.designs).map(k=>({src:k,fam:C.exampleFamily(k)})),...listedSaves.map(r=>({src:'save:'+r.id,fam:r.family||'own:'+r.id}))];let kin='';const eng={profile:null,profileGen:1,statsGen:1,gen:1,adoptedGen:1},YardEngineClient={request:(type,o)=>{asked.push([type,o]);return Promise.resolve({out:R.launchMinute(o.record||YardFleetData.designs[o.key])?.out||0});}};`+app.slice(a,b),c);}
const run=s=>vm.runInContext(s,c),D=run('YardFleetData');
const open=k=>run(`{const d=YardFleetData.designs[${JSON.stringify(k)}];ship={faction:d.faction,hull:{L:d.p.len},parts:[],fits:[]};S={hullLen:d.p.len,aviation:{capacity:d.info.hangarCap,bays:d.info.stow?.bays?.map(b=>({dims:b.d,capacity:b.cap,connected:b.c,doors:b.doors,vol:b.vol}))},jumpOK:true};eng.profile=d.p;}`);
const plain=v=>JSON.parse(JSON.stringify(v)),wait=async()=>{for(let i=0;i<200&&run('hexModel().mine.launch')===undefined;i++)await new Promise(r=>setTimeout(r,5));};
const model=async k=>{open(k);run('hexModel()');await wait();return plain(run('hexModel()'));},at=(m,axis)=>m.v[m.axes.findIndex(a=>a[0]===axis)];

test('a ship is placed among the examples of its own class by the figures of the battle',async()=>{
 const I=await model('imperial'),V=await model('venator'),R=await model('recusant');assert.equal(I.kind,'デストロイヤー');assert.deepEqual(I.axes.map(a=>a[0]),['火力','防御','機動','航空','対空','継戦']);
 for(const m of [I,V,R])for(const v of m.v)assert.ok(v>=0&&v<=1);
 const p=D.designs.imperial.p;assert.equal(I.mine.fire,60*p.gunRateBest,'sixty seconds of what the reactor keeps up');assert.equal(I.mine.shield,p.shieldBuffer);
 assert.ok(at(I,'火力')>.5&&at(I,'防御')>at(V,'防御'));assert.ok(at(V,'航空')>.9&&at(V,'航空')>at(I,'航空')&&at(I,'航空')>at(R,'航空'));assert.ok(at(R,'対空')>.9,'the Recusant has the most point defence of its class');
});
// 2026-12-30 (user「外す」 to 「コンソリデーター級を、六角形の物差しから外しますか？」)
test('the Consolidator is no measure for the others, and can still be opened and compared with',async()=>{
 const V=await model('venator');assert.ok(D.designs.consolidator&&run("hexPools().ship.some(e=>e.key==='consolidator')"));assert.ok(!V.rows.some(e=>e.key==='consolidator'));assert.equal(V.n,V.rows.length);
 run("HEX.cmp='consolidator'");open('venator');run('hexModel()');for(let i=0;i<200&&run('hexModel().cmp.r.launch')===undefined;i++)await new Promise(r=>setTimeout(r,5));const m=plain(run('hexModel()'));run("HEX.cmp=''");
 assert.equal(m.cmp.key,'consolidator');assert.ok(m.cmp.r.launch>0);assert.deepEqual(m.v,V.v,'the ship compared with moves nothing');assert.equal(at({axes:m.axes,v:m.cmp.v},'航空'),1);assert.ok(run('hexInner()').includes('value="consolidator"'));
 const own=await model('consolidator');assert.ok(!own.rows.some(e=>e.key==='consolidator'));for(const v of own.v)assert.ok(v>=0&&v<=1);assert.equal(at(own,'航空'),1);
});
test('a Munificent no longer outguns an Imperial, and a ship in another navy\'s colours counts once',async()=>{
 const I=await model('imperial'),M=await model('munificent');assert.ok(M.mine.fire<I.mine.fire/5);
 const twins=plain(run('hexPools().ship.filter(e=>e.twin).map(e=>e.key)'));assert.ok(twins.includes('imperator')||twins.includes('imperial'));assert.ok(!I.rows.some(e=>twins.includes(e.key)));assert.equal(new Set(I.rows.map(e=>e.key)).size,I.n);
});
test('missiles count as many as are carried, and the gas goes by what is fired',async()=>{
 const V=await model('victory'),p=D.designs.victory.p,L=p.modules.filter(m=>m.k==='launcher'),all=L.reduce((n,m)=>n+m.tt*m.ammo0,0);assert.ok(V.mine.salvo>0&&V.mine.salvo<=all*(1+1e-9));assert.equal(V.mine.fire,60*p.gunRateBest+V.mine.salvo);
 const M=await model('munificent'),m=D.designs.munificent.p,s=m.systems;assert.ok(s.gasTTs>m.gunRateBest,'its reactor feeds a part of its guns');assert.ok(M.mine.last>s.laserGasSeconds*2);
 run("ship={...ship};HEX.rec.p=null");const none=plain(run("hexValues([['航空',['cap','launch']]],{cap:4,launch:null},{cap:hexSpread([1,4,8]),launch:hexSpread([1])})"));assert.deepEqual(none,[.5],'a count that failed is left out');
});
test('the median of the kind is the middle ring, the best the rim, and figures that hardly differ are not pulled apart',()=>{
 const s=plain(run('hexSpread([1,2,4,8,16,0,Infinity])'));assert.deepEqual(s,{n:5,min:1,max:16,med:4});const at=x=>run(`hexPlace(${x},hexSpread([1,2,4,8,16]))`);
 assert.equal(at(4),.5);assert.equal(at(16),1);assert.equal(at(400),1);assert.ok(Math.abs(at(1)-.1)<1e-12);assert.equal(at(0),0);assert.equal(at('Infinity'),1);assert.ok(run('hexPlace(1.01,hexSpread([.99,1,1.01]))')<.52);
});
test('craft and vehicles have axes of their own',()=>{
 const P=plain(run('hexPools()')),kinds=l=>[...new Set(l.map(e=>e.kind))].sort();assert.deepEqual(kinds(P.craft),['戦闘機','爆撃機','輸送艇'].sort());assert.deepEqual(kinds(P.vehicle),['ウォーカー','リパルサー・装輪'].sort());
 const get=(l,k)=>l.find(e=>e.key===k).r;assert.ok(get(P.craft,'x_wing_remodel').ord>0&&get(P.craft,'tie_ln_remodel').ord===0);assert.ok(get(P.vehicle,'at_at').front>get(P.vehicle,'at_st').front&&get(P.vehicle,'at_at').troops===40);
});
test('a class with fewer than three examples is measured with the nearest that has them',()=>{
 run(`HEX.pools={ship:[...['a','b'].map(k=>({key:k,kind:'クルーザー',r:{}})),...['c','d','e'].map(k=>({key:k,kind:'重クルーザー',r:{}}))],craft:[],vehicle:[]};S={hullLen:500};`);assert.equal(run("hexGroup({pool:'ship',kind:'クルーザー'}).kind"),'重クルーザー');run('HEX.pools=null');
});
test('a ship is laid over the other, on the scale of the one that is open',async()=>{
 run("HEX.cmp='venator'");const m=await model('imperial');run("HEX.cmp=''");assert.equal(m.cmp.key,'venator');assert.ok(m.cmp.r.launch>m.mine.launch);const V=await model('venator');for(let i=0;i<6;i++)assert.ok(Math.abs(m.cmp.v[i]-V.v[i])<1e-9);
 const html=run('hexHTML()');assert.match(html,/\d+隻中\d+位|どれよりも下/);assert.doesNotMatch(html,/NaN|undefined|Infinity/);
});
test('counts lost with a Worker that was started again are asked for anew',async()=>{
 const good=await model('recusant');run("HEX.launch.clear();HEX.asked.clear();HEX.rec.p=null;var ask0=YardEngineClient.request;YardEngineClient.request=()=>Promise.reject(new Error('engine restarted'))");open('recusant');run('hexModel()');await new Promise(r=>setTimeout(r,20));run('YardEngineClient.request=ask0');
 const again=await model('recusant');assert.deepEqual(again.v,good.v);run("HEX.launch.clear();HEX.asked.clear();HEX.failed.clear();HEX.rec.p=null;YardEngineClient.request=()=>Promise.reject(new Error('gone'))");for(let i=0;i<4;i++){run('hexModel()');await new Promise(r=>setTimeout(r,10));}
 const none=plain(run('hexModel()'));assert.equal(none.mine.launch,null);assert.equal(at(none,'航空'),run("(()=>{const m=hexModel();return hexPlace(m.mine.cap,m.spread.cap);})()"),'by the craft it holds alone');run('YardEngineClient.request=ask0;HEX.launch.clear();HEX.asked.clear();HEX.failed.clear()');
});
test('the craft of the first minute are counted by the battle\'s own launching',()=>{
 const n=k=>plain(run(`R.launchMinute(YardFleetData.designs.${k})`));for(const k of ['imperial','venator','recusant']){const r=n(k);assert.ok(r.out>0&&r.out<=r.n,k);}assert.ok(n('venator').out>2*n('imperial').out);assert.deepEqual(n('imperial'),n('imperial'),'the same every time');assert.equal(run('R.launchMinute({...YardFleetData.designs.imperial,p:{...YardFleetData.designs.imperial.p,launch:0}})'),null);
 // the same craft in a battle, stepped as it is (0.25 s): within a tenth
 const b=run(`{const d=JSON.parse(JSON.stringify(YardFleetData.designs.imperial)),e=JSON.parse(JSON.stringify(d));d.key='A';e.key='B';const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:false,designs:[d,e],sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],fleets:[[{design:'A',air:R.defaultAir(d.info,'empire').filter(q=>!R.CRAFT[q.craft].stay)}],[{design:'B',air:[]}]]}),[u,t]=[...w.units.values()];
  w.groups.get(t.group).sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,[400000,0,0]);for(const x of [t,u])R.orderGroup(w,x.group,{type:'hold'});u.p={...u.p,airCtl:999};for(const g of w.wings.values())R.orderWing(w,g.id,{type:'strike',target:[...w.units.values()].find(x=>x.side===1).id}/* 2026-12-30 (fixture changed, docs/field-distance-2026-12-30.md): was {type:'auto'}; left to itself a strike waits aboard now while its target is further off than its craft reach, and the enemy here stands 400 km away to be out of the way */);const ops=new Map();let t0=null;for(let i=0;i<300&&!(t0!=null&&w.time-t0>=60);i++){R.tick(w,.25);if(t0==null&&w.battles.has(u.sys))t0=w.time-.25;for(const s of w.squads.values())if(s.home===u.id&&!ops.has(s.id)&&s.ops?.k==='launch')ops.set(s.id,{a:s.ops.t0,per:s.ops.per,n:s.n});}
  let n=0;for(const o of ops.values())for(let i=0;i<o.n;i++)if(o.a+i*o.per-t0<=60)n++;n;}`),m=n('imperial').out;assert.ok(Math.abs(m/b-1)<.1,`${m} counted, ${b} in the battle`);
});
// 2026-12-30 (user「6角形のグラフを同じ等級の艦艇と比べる(作例や自作関わらず)に変えることはできる？」)
const mine=(id,at,more={})=>({id,savedAt:at,name:id,len:1600,...more}),note=(id,at,k,f=q=>q)=>{const d=JSON.parse(JSON.stringify(D.designs[k]));d.p.len*=1.001;delete d.p.catalogOnly;f(d.p);c.__d={key:`save:${id}-${at}`,p:d.p,info:d.info};run('hexNoteFleet(__d)');};
const saves=l=>{c.__l=l;run('listedSaves=__l');};
test('the player\'s own designs of the kind are counted with the examples, by the figures noted at their save',async()=>{
 const I=await model('imperial'),n=I.n;note('strong',5,'imperial',p=>{p.gunRateBest*=40;});saves([mine('strong',5),mine('old',9),mine('small',3,{len:150}),mine('guest',4,{guest:'x'})]);const m=plain(run('hexModel()'));
 assert.equal(m.n,n+1);assert.equal(m.own,1);assert.ok(m.rows.some(e=>e.key==='save:strong'&&e.own));assert.ok(at(m,'火力')<at(I,'火力'),'a stronger one of the player\'s own sets the rim');assert.equal(m.wait,1,'one of this class has no figures yet: neither the corvette nor a friend\'s is spoken of');
 const html=run('hexInner(true)');assert.match(html,new RegExp(`比べる相手：デストロイヤーの${n+1}隻（自分の設計1隻）`));assert.match(html,/ほかに自分の設計が1隻あります。一度開くと加わります。/);assert.match(html,/<optgroup label="自分の設計"><option value="save:strong"/);assert.doesNotMatch(html,/NaN|undefined|Infinity/);
 run("HEX.cmp='save:strong'");const o=plain(run('hexModel()'));run("HEX.cmp=''");assert.equal(o.cmp.key,'save:strong');assert.equal(at({axes:o.axes,v:o.cmp.v},'火力'),1);
 saves([mine('strong',6)]);assert.equal(run('hexModel().n'),n,'saved again since: not by the figures of before');assert.equal(run('hexModel().wait'),1);
});
test('the same ship counts once, and the design on the screen is not measured with its own save',async()=>{
 const I=await model('imperial'),n=I.n;note('a',1,'imperial',p=>{p.accel*=2;});note('b',2,'imperial',p=>{p.accel*=2;});note('copy',3,'imperial',p=>{p.len=D.designs.imperial.p.len;});note('own',4,'imperial',p=>{p.accel*=3;});
 saves([mine('a',1),mine('b',2),mine('copy',3),mine('plain',7,{example:'imperial'}),mine('own',4)]);assert.equal(run('hexModel().n'),n+2,'a and own; b is a again, copy and plain are the example');run("ship={...ship,saveId:'own'}");assert.equal(run('hexModel().n'),n+1);assert.equal(run('hexModel().wait'),0);
});
test('the design on the screen is noted when it is saved, and not after an edit',async()=>{
 await model('venator');run("kept={};HEX_NOTES.map=null;ship.saveId='v';hexNoteAsk('v',11)");const n=run("hexNotes().get('v')");assert.equal(n.at,11);assert.equal(n.k,'デストロイヤー');assert.ok(n.r.launch>0,'with the count of its launches');assert.ok(run("kept['yard.hex1']").length<400);
 run("undoStack.push('edit');HEX.rec.p=null;eng.profile={...eng.profile,shieldBuffer:1};hexNoteStep()");assert.notEqual(run("hexNotes().get('v').r.shield"),1);assert.equal(run('HEX_NOTES.want'),null);
 run("HEX_NOTES.map=null");assert.equal(run("hexNotes().get('v').r.last")>0||run("hexNotes().get('v').r.last")==='inf',true,'read back from the device');run("undoStack.length=0;listedSaves=[]");
});
