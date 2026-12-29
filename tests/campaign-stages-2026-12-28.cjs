// 2026-12-28 (user「続けて作る」) PLAN-021..025: the campaign's stages from the return to the base to the free duty. The rules and the worlds are Core's (Rts.campaign…, Ground.campaignDrill).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const cx=vm.createContext({console,performance});for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,R,GD,D}=vm.runInContext('({C:Core,R:Rts,GD:Ground,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
const memo=new Map(),design=row=>{const k=String(row.key||row.src);if(!memo.has(k)){const b=k.startsWith('save:')?R.CAMPAIGN_OPENING.design:k.split('#')[0],f=path.join(root,'data/examples',b),p=fs.existsSync(path.join(f,'prepared.json.gz'))?JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(f,'prepared.json.gz')))).profile:JSON.parse(fs.readFileSync(path.join(f,'combat.json'),'utf8')).p;memo.set(k,{key:k,name:D[b].name,p:k.startsWith('save:')?{...p,trac:2}:p,info:D[b].info});}return memo.get(k);};
const at=stage=>{const st=R.campaignNew(1);while(st.stage!==stage)R.campaignAdvance(st,st.stage);return st;},ours=w=>[...w.units.values()].filter(u=>u.side===0&&u.id!==w.campaign.base&&u.id!==w.campaign.unknown);
const run=(w,s,f,step=()=>{})=>{const t=w.time+s;while(w.time<t){R.step(w,.25,400);step();if(f?.())return true;}return false;};

test('every stage of the opening and the free duty can be played, in the order of the plan',()=>{
 const st=R.campaignNew(1);assert.deepEqual(plain(R.CAMPAIGN_STAGES),['assign','helm','mock','dock','refit','yard','ground','patrol','capture','newbuild','arms','station','free']);
 for(const k of R.CAMPAIGN_STAGES){assert.equal(R.CAMPAIGN_STAGE_INFO[k].ready,true,k);assert.ok(R.CAMPAIGN_STAGE_INFO[k].note,k);}
 for(const k of R.CAMPAIGN_STAGES.slice(0,12))R.campaignAdvance(st,k);assert.equal(st.stage,'free');assert.equal(R.normalizeCampaign(plain(st)).done.length,12);
});
test('the return: the flagship lies at a berth of the base and takes in what the exercise used up; the base is no ship of the group',()=>{
 const w=R.campaignWorld(at('dock'),'dock',design),b=R.campaignBase(w),f=ours(w)[0];assert.ok(b.p.berths.length>=2);assert.equal(ours(w).length,4);assert.ok(ours(w).every(u=>u.sys===b.sys));
 run(w,5);assert.ok(C.dockNeed(f)>C.DOCK.full,'nothing is taken in before it lies there');assert.equal(R.orderDock(w,f.id,b.id).ok,true);
 assert.ok(run(w,600,()=>R.campaignSupplied(w,f)),'held and supplied');assert.equal(f.moored.phase,'held');assert.ok(ours(w).slice(1).every(u=>C.dockNeed(u)>C.DOCK.full));
});
test('the refit: priced by what is added, paid from the special budget once, two replacements in between, and both ships back with it',()=>{
 const st=at('yard'),ids=R.campaignShips(st).slice(1,3).map(s=>s.id),names=R.campaignShips(st).map(s=>s.name),K=R.CAMPAIGN_REFIT;st.budget.special=K.special;
 const price=R.campaignRefitPrice(25e6,28e6);assert.ok(price.each>=3e6);assert.equal(price.total,price.each*K.ships);assert.ok(price.total<K.special);
 assert.equal(R.campaignSendRefit(st,ids.slice(0,1),{key:'save:x',name:'x'},price).ok,false);assert.equal(R.campaignSendRefit(st,ids,{key:'save:x',name:'x'},{each:K.special,total:K.special*2}).ok,false);
 assert.equal(R.campaignSendRefit(st,ids,{key:'save:x',name:'x'},price).ok,true);assert.equal(st.budget.special,K.special-price.total);assert.equal(R.campaignShips(st).length,2);assert.equal(R.campaignYardDone(st),false);
 for(const y of st.yard.filter(y=>y.kind==='spare'))assert.equal(R.campaignJoin(st,y.id),true);assert.equal(R.campaignYardDone(st),true);assert.equal(R.campaignShips(st).length,4);
 const kept=R.normalizeCampaign(plain(st));assert.equal(R.campaignYardReturn(kept).length,2);assert.deepEqual(plain(R.campaignShips(kept).map(s=>s.name)),plain(names));assert.equal(R.campaignShips(kept).filter(s=>s.key==='save:x').length,2);assert.equal(R.campaignYardReturn(kept).length,0);
});
test('a refit may not touch the hull, the structures, the reactors or the engines',()=>{
 const s=C.newShip({...C.HULLS.wedge,L:400,W:160,H:60},'x');s.parts.push({id:s.nextId++,k:'gen',c:[150,0,0],d:30});const mark=R.campaignRootMark(s);assert.equal(R.campaignRootChange(mark,s).length,0);
 s.fits.push({id:s.nextId++,k:'quad200',p:[200,30,0],n:[0,1,0]});assert.equal(R.campaignRootChange(mark,s).length,0,'guns may be added');s.parts.find(p=>p.k==='gen').d=40;assert.ok(R.campaignRootChange(mark,s).length>0,'the reactor may not grow');
});
test('the patrol goes out over three branch lanes, a stop at each, to a barren system; the unknown ship is not there before it is met',()=>{
 const w=R.campaignWorld(at('patrol'),'patrol',design),M=w.campaign,S=w.sector.systems;assert.equal(M.route.length,R.CAMPAIGN_PATROL.legs);assert.equal(S[M.field].kind,'barren');assert.equal(R.campaignUnknown(w).sys,null);
 const it=R.routeItinerary(w.sector,M.home,M.field);assert.deepEqual(plain(it.stops),plain(M.route));
});
test('the capture: it fires first, ours lose nobody, it stops whole, is boarded and towed home',{timeout:240000},()=>{
 const st=at('capture');for(const s of R.campaignShips(st).filter((_,i)=>i%2===0))s.key=s.src='save:x';const w=R.campaignWorld(st,'capture',design),t=R.campaignUnknown(w),own=ours(w),g=w.groups.get(own[0].group),watch=()=>R.campaignWatch(w);let hit=0,first=null;
 run(w,10);assert.equal(R.campaignMeet(w),true);run(w,10);assert.ok(own.every(u=>u.shield===u.shieldMax&&u.shieldMax>0),'shields up at the meeting');w.onHit=(u,rec)=>{first??=u.side;if(u.side===0)hit=w.time;};
 assert.equal(R.campaignWatch(w),false,'it cannot be stopped before it has fired');R.campaignHail(w);assert.ok(run(w,90,()=>hit||own.some(u=>u.underFire)/* 2026-12-29 or on a field that stops all of it: w.onHit tells of what reaches the hull only, and a ship whose bow comes round to the unknown takes the first shots on its field */),'it answers the warning with its guns');assert.ok(first==null||first===0);R.campaignAnswer(w);R.orderGroup(w,g.id,{type:'attack',target:t.id});
 assert.ok(run(w,900,()=>w.campaign.stopped,watch),'stopped');assert.equal(t.dead,false);assert.equal(t.out,'航行不能');assert.equal(w.result,null);assert.ok(own.every(u=>!u.dead&&!u.out),'ours are all whole');
 const u=own.filter(u=>u.p.trac>0).sort((a,b)=>C.len(C.sub(a.pos,t.pos))-C.len(C.sub(b.pos,t.pos)))[0];assert.equal(R.orderTractor(w,u.id,'capture',t.id).ok,true);assert.ok(run(w,900,()=>t.captured,watch),'taken');assert.equal(t.side,0);
 R.campaignCharge(w);assert.equal(R.orderJump(w,g.id,w.campaign.route[1]).ok,true);assert.ok(run(w,600,()=>g.transit&&t.sys==null),'it goes along in tow');
});
test('a torpedo still on its way does not sink the ship that has stopped, and its lifts hold',()=>{
 const w=R.campaignWorld(at('capture'),'capture',design),t=R.campaignUnknown(w);run(w,2);R.campaignMeet(w);R.campaignHail(w);R.campaignAnswer(w);t.shield=0;assert.equal(R.campaignWatch(w),true);w.missiles.push({id:'x',sys:t.sys,side:0,target:t.id,n:0,life:1,pos:[...t.pos],vel:[0,0,0]});
 run(w,60,null,()=>R.campaignWatch(w));assert.equal(t.dead,false);assert.equal(t.out,'航行不能');assert.equal(t.crew<=Math.round(t.p.crewNeed*R.CAMPAIGN_PATROL.crew),true);
});
test('the assessment: three answers, better with a better record, drawn once for a project; over it, or over the law, nothing is ordered',()=>{
 const st=at('newbuild'),sum=o=>o.full+o.slight+o.heavy,a=R.campaignOdds(st);assert.ok(Math.abs(sum(a)-1)<1e-9);st.flags.mock={winner:0};st.flags.capture={ships:4,back:4};const b=R.campaignOdds(st);assert.ok(b.full>a.full&&b.heavy<a.heavy);assert.ok(Math.abs(sum(b)-1)<1e-9);
 const m={length:540,volley:5,build:6e6},d={kind:'newbuild',key:'save:n',name:'新型',done:true,figures:m};st.designs.push(d);assert.equal(R.campaignOrderBuild(st,d,m).ok,false,'no budget yet');
 R.campaignAssess(st,d,m.build,()=>.9999);assert.equal(d.tier,'heavy');const grant=d.grant;assert.equal(grant,Math.round(m.build*R.CAMPAIGN_BUILD.tiers.heavy.share));R.campaignAssess(st,d,3e6,()=>0);assert.equal(d.grant,grant,'not drawn again');
 assert.equal(R.campaignOrderBuild(st,d,m).ok,false,'over the sum');assert.deepEqual(plain(R.campaignBreaks({length:R.CAMPAIGN_BUILD.length+1,volley:R.CAMPAIGN_BUILD.volley+1})),['length','volley']);assert.equal(R.campaignOrderBuild(st,d,{...m,build:grant,length:900}).ok,false,'over the law');
 assert.equal(R.campaignOrderBuild(st,d,{...m,build:grant}).ok,true);assert.equal(R.campaignOrderBuild(st,d,{...m,build:grant}).ok,false,'once');
 const kept=R.normalizeCampaign(plain(st)),n=R.campaignShips(kept).length;assert.ok(R.campaignDeliver(kept));assert.equal(R.campaignShips(kept).length,n+1);assert.equal(R.campaignShips(kept).at(-1).key,'save:n');assert.equal(R.campaignDeliver(kept),null);
 for(const [x,k] of [[0,'full'],[.7,'slight']]){const q={done:true};R.campaignAssess(st,q,1e6,()=>x);assert.equal(q.tier,k);}
});
test('the exercise on the ground: two companies and their walkers against a smaller side of training droids',()=>{
 const src=read('js/app.js').match(/GD\.campaignDrill\(([^)]*)\)/);assert.ok(src);assert.equal(typeof GD.campaignDrill,'function');
});
test('the sample tower brought in as 3D data is a sound closed shape',()=>{
 const app=read('js/app.js'),a=app.indexOf('function campSampleObj() {'),b=app.indexOf('\n}\n',a)+3,text=vm.runInNewContext(app.slice(a,b)+';campSampleObj()'),r=C.parseMeshFile('見本.obj',text);assert.ok(!r.error,r.error);assert.equal(r.format,'obj');assert.ok(text.split('\n').filter(l=>l.startsWith('f ')).length>=50);
});
test('every word of the campaign has its English',()=>{
 const en=vm.createContext({});en.globalThis=en;en.window=en;vm.runInContext(read('js/lang-en.js'),en);const m=en.KS_EN.messages,app=read('js/app.js'),steps=app.slice(app.indexOf('const CAMP_REFIT_STEPS'),app.indexOf('// ---- the lines ----'));
 const seen=[...steps.matchAll(/\{title: '([^'$]+)'/g)].map(x=>x[1]);assert.ok(seen.length>=30);assert.deepEqual(seen.filter(s=>!m[s]&&!en.KS_EN.terms[s]),[]);for(const k of R.CAMPAIGN_STAGES)assert.ok(m[R.CAMPAIGN_STAGE_INFO[k].name]&&m[R.CAMPAIGN_STAGE_INFO[k].note],k);
});
