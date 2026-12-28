// 2026-12-28 The plan's map (作戦図; user「艦隊戦をしつつ地上軍を大まかに指揮する」, of two drawings 「1 半分の窓」): docs/battle-plan-map-2026-12-28.md. The functions are taken out of js/app.js and run on a real siege of js/core.js.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js'),css=read('js/design-ui.css'),cx=vm.createContext({console,structuredClone,performance,navigator:{language:'en-US'}});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js','js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,R,G,D,KSI18n}=vm.runInContext('({C:Core,R:Rts,G:Ground,D:YardFleetData.designs,KSI18n})',cx),plain=x=>JSON.parse(JSON.stringify(x));
const source=(a0,b0)=>{const a=app.indexOf(a0),b=app.indexOf(b0,a+a0.length);assert.ok(a>=0&&b>a,a0);return app.slice(a,b);},line=a0=>source(a0,'\n')+'\n';
const PLANSRC=source("// ---------- the plan's map",'// ---------- flying a ship of a battle ----------'),WLC=R.exampleCraftKeys.walker_landing_craft,design=k=>({key:k,name:k,faction:D[k].faction,p:C.emptyDesignProfile(C.referenceSpeedProfile(D[k].p,k)),info:D[k].info});
// A siege of ours (attacker 0) or against us, with troops down; both battles are real.
function siege({attacker=0,seconds=0,shield=false}={}){
 const ship=(key,name,o={})=>({design:key,name,air:o.air||[],ground:o.ground||[],troops:0,landers:[]}),fleet=(l,n)=>({ctgs:[{name:n,tgs:[{name:n+'群',ships:l}]}]}),come=[ship('procursator','P',{ground:[R.makeRegiment('empire','第1連隊')],air:[{craft:WLC,n:6}]})],hold=[ship('munificent','M')],f=['empire','cis'],l=[fleet(come,'甲'),fleet(hold,'乙')];if(attacker){f.reverse();l.reverse();}
 const w=R.createWorld({region:'kuat',seed:7,designs:['procursator','munificent'].map(design),siege:{attacker,fort:1,shield},sides:f.map((faction,i)=>({faction,ai:i>0})),fleets:l});for(const u of w.units.values())delete u.warp;
 const P=[...w.units.values()].find(u=>u.name==='P'),M=[...w.units.values()].find(u=>u.name==='M');M.pos=[4e6,0,0];const c=vm.createContext({console,C,R,GD:G,performance:{now:()=>c.now},now:1000,w,sys:w.siege.sys,calls:[]});let L=null;
 if(!shield){const r=G.orderLanding(w,P.group,attacker?{}:{live:true,assist:true});assert.ok(r.ok,r.why);L=r.landing;if(seconds)G.step(L.b,seconds);}
 vm.runInContext(`const esc=String,num=String,T=t=>t,toast=t=>calls.push(['toast',t]),box={hidden:true,querySelector:()=>null},hud={cls:new Set(),classList:{toggle(k,on){on?hud.cls.add(k):hud.cls.delete(k);}},querySelector:s=>s==='[data-pm]'?box:null},$=s=>s.includes('data-pm')?box:hud,gdStyle=()=>{},I18N=null;
  const voy={w,orders:false,speed:1,last:0},trial={on:true,spectate:true,rts:{w,sys},battle:{spectate:true},camF:null},GV={sel:new Set(),mode:null,near:new Map()},deck={pop:null},deckOn=()=>!voy.orders,deckRender=()=>planRender(hud),parts={},deckPart=(h,k,t)=>{parts[k]=t;},deckIcon=k=>'<svg data-i="'+k+'"></svg>',deckPct=v=>Math.round(100*Math.max(0,Math.min(1,v))),deckBar=v=>'<i class="dk-bar"><em style="width:'+v+'%"></em></i>',voyLandingShow=L=>calls.push(['whole',L]),view=null,trialApply=(E,v)=>v,tv={add:(a,b,k=1)=>a.map((x,i)=>x+b[i]*k)};`,c);
 for(const s of [line('const voyLandingMine = '),line('const gdT = '),line('const gdArms = '),line('const gdShare = '),line('const GD_DOING = '),line('const gdDoes = '),line('const gdHold = '),line('const gdFires = '),line('const gdAirReady = '),PLANSRC])vm.runInContext(s,c);
 const run=code=>vm.runInContext(code,c);return {w,L,c,run,b:L?.b,P,press:k=>{c.now+=1000;run(`planPress(${JSON.stringify(k)})`);},html:()=>{run('deckRender()');return run('Object.values(parts).join("")');},groups:()=>run('planGroups(planL().b)')};
}
const DOWN=1500,by=(b,g)=>b.sides[0].byPlan?.[`${g.tag}/${g.ri}/${g.bi}`]||null;/* what the player has corrected (Ground.armyOrder) */
// The land a siege of the game is fought on (js/gfx.js landAt), not the flat field.
function onLand(f){if(vm.runInContext('typeof Gfx',cx)==='undefined')vm.runInContext(read('js/gfx.js'),cx,{filename:'gfx'});const X=vm.runInContext('Gfx',cx),got=new Map(),uv=[17600,3300],sea=X.LAND.kinds[2].sea>-5?0:-1e4,was=R.groundHooks.land;R.groundHooks.land=()=>({kind:2,land:{at(p,q){const k=p*1e4+q;if(!got.has(k)){const h=X.landAt(2,uv[0]+p-1500,uv[1]+q-1000,16),w=Math.max(sea,Math.abs(X.landAt.river)<1.4?X.landAt.water:-1e4);got.set(k,[h,w>h?w:null]);}return got.get(k);}}});try{return f();}finally{R.groundHooks.land=was;}}
test('the steps of the siege stand over the fleet: what is done, what goes on, what is still to come; a press opens the map with the fleet beside it',()=>{
 const s=siege({seconds:30}),st=()=>plain(s.run('planSteps(w,planL())'));assert.deepEqual(st().map(q=>q.k),['land','o0','o1','o2']);assert.equal(st()[0].s,'on');assert.ok(st().slice(1).every(q=>q.s==='wait'||q.s==='on'));
 assert.match(s.html(),/data-plan="open"/);s.press('open');assert.equal(s.run('PLAN.open'),true);assert.equal(s.run('box.hidden'),false);assert.ok(s.run('hud.cls.has("pm-on")'));assert.equal(s.run('parts.plan'),'','the line goes while the map is there');assert.ok(!s.c.calls.some(q=>q[0]==='whole'),'the fleet battle is not left');
 s.press('big');assert.equal(s.c.calls.at(-1)[1],s.L,'the corner opens the whole ground battle');s.run('deckRender()');assert.equal(s.run('PLAN.open'),true,'back over the fleet it is there again');s.press('close');assert.equal(s.run('PLAN.open'),false);assert.match(s.run('parts.plan'),/pm-strip/);
 const v=s.run('w.siege.attacker');assert.equal(v,0);s.b.map.objectives[0].owner=0;assert.deepEqual([st()[1].s,st()[1].note],['done','確保']);Object.assign(s.b.map.objectives[1],{prog:.4,by:0});assert.match(st()[2].note,/奪取中 40%/);Object.assign(s.b.map.objectives[0],{prog:.4,by:1});assert.equal(st()[1].s,'bad','ours, and they are taking it');
});
test('a shield is the first step, before anybody is down; with nobody down there is no map to open',()=>{
 const s=siege({shield:true});assert.deepEqual(plain(s.run('planSteps(w,null)')).map(q=>[q.k,q.s]),[['sky','on']]);const h=s.html();assert.match(h,/強さ 100%/);assert.doesNotMatch(h,/data-plan="open"/);assert.equal(s.run('planOpen(null)'),false);
});
test('two presses: a battalion and another objective; the others go on under the AI, and it goes back to the AI when the place is ours',()=>{
 const s=siege({seconds:DOWN}),b=s.b;s.press('open');const g=s.groups();assert.ok(g.length>=2,'battalions: '+g.map(q=>q.name));s.press('g:'+g[1].key);s.press('to');assert.match(s.html(),/data-plan="o:2"/);s.press('o:2');
 const us=g[1].units.filter(u=>u.n>0&&u.landed);assert.ok(us.length);assert.deepEqual(plain(by(b,g[1])),{act:'go',obj:2});G.step(b,6);assert.ok(us.filter(u=>u.n>0&&u.order.type==='capture').every(u=>u.order.obj===2));assert.equal(by(b,g[0]),null,'the other battalion is the AI’s');assert.equal(b.sides[0].ai,false);assert.equal(b.sides[0].rough,true);
 assert.match(s.html(),/指示中/);b.sides[0].air.sorties=5;const was=b.sides[0].air.used;const o=b.map.objectives[2];o.owner=0;o.by=null;o.prog=0;for(let i=0;i<4;i++){G.step(b,3);s.w.time+=3;o.owner=0;s.press('g:'+g[0].key);s.press('hold');}assert.equal(by(b,g[1]),null,'the place is ours: back to the plan');s.press('auto');assert.ok(b.sides[0].air.used>=was);
});
test('the whole ground battle and back: what the plan’s map ordered stands',()=>{
 const s=siege({seconds:DOWN}),b=s.b;s.press('open');const g=s.groups();s.press('g:'+g[0].key);s.press('hold');assert.equal(by(b,g[0]).act,'stop');G.command(b,0,'assist');assert.equal(b.sides[0].rough,false);const other=g[1].units.find(u=>u.landed&&u.n>0);G.order(b,other.id,{type:'hold'});
 s.run(source('function voyLandingLeave(','\n}\n')+'\n}');s.run(`const voyShowResult=()=>{},voyCan3D=()=>false,voyRenderHud=()=>{},voyRenderSide=()=>{};voyLandingLeave(planL(),true,false,1)`);assert.equal(b.sides[0].rough,true);assert.equal(by(b,g[0]).act,'stop','the battalion still holds');assert.equal(other.byHand,false,'the single unit is the AI’s again');
 s.press('auto');assert.equal(by(b,g[0]),null,'任せる gives it back');
});
test('a call for help lands on the enemy that is clear of our own, and says why when it cannot',()=>{
 const s=siege({seconds:DOWN}),b=s.b;s.press('open');const g=s.groups()[0],foe=b.units.find(u=>u.side===1&&u.n>0),own=b.units.filter(u=>u.side===0&&u.landed&&u.n>0);s.run('PLAN.sel='+JSON.stringify(g.key));s.c.g=g;s.c.b=b;
 b.sides[0].vis.clear();assert.match(s.run('planAim(b,g,"air").why'),/見える敵がいません/);b.sides[0].vis.add(foe.id);foe.pos=[...own[0].pos];foe.pos[0]+=20;assert.match(s.run('planAim(b,g,"air").why'),/近すぎ/);
 const m=g.units.find(u=>u.landed&&u.n>0),y=Math.min(...own.map(u=>u.pos[1]));foe.pos=[m.pos[0],y-600];const a=s.run('planAim(b,g,"air")');assert.deepEqual(plain(a.at),plain(foe.pos));Object.assign(b.sides[0].air,{sorties:3,used:0,ready:0});if(b.support)b.support.strike=8;
 s.press('help');const h=s.html();if(s.run('PLAN.cmd')==='help'){assert.match(h,/data-plan="h:air"/);s.press('h:air');}assert.equal(b.sides[0].air.used,1);assert.equal(b.airs.length,1);
 s.run('PLAN.cmd="help"');b.sides[0].air.used=3;assert.match(s.html(),/data-plan="h:air" disabled[^]*使い切りました/);
});
test('a tap on the map: a sign chooses its battalion, the ring of an objective sends it, any place only after 目標変更',()=>{
 const s=siege({seconds:DOWN}),b=s.b;s.press('open');const g=s.groups();s.run('PLAN.v={k:.1,p:(x,y)=>[x*.1,y*.1],w:(x,y)=>[x*10,y*10]}');const tap=(x,y)=>{s.c.now+=1000;s.run(`planTap(${x},${y})`);};
 s.c.g=g;s.run('PLAN.marks=[{key:g[1].key,x:20,y:190}]');tap(22,188);assert.equal(s.run('PLAN.sel'),g[1].key);const free=[150,195];tap(...free);assert.equal(by(b,g[1]),null,'an empty place gives no order by itself');
 const o=b.map.objectives[0];o.owner=1;tap(o.pos[0]*.1,o.pos[1]*.1);assert.equal(by(b,g[1]).obj,0);s.press('to');tap(...free);assert.deepEqual(plain(by(b,g[1])),{act:'go',at:[1500,1950]});assert.equal(s.run('PLAN.cmd'),null);
});
test('those who are gone count against their battalion; under a half it is told of in red, on its card and at its objective',()=>{
 const s=siege({seconds:DOWN}),b=s.b;s.press('open');const g=s.groups()[0];s.c.b=b;s.c.g=g;for(const u of b.units)if(G.groupOf(u)===g.key){u.n=Math.min(u.n,1);u.pending=0;if(u.n)u.order={type:'capture',obj:1,off:[0,0]};}assert.equal(s.run('planState(b,g).low'),true);assert.match(s.html(),/pm-g[^"]* bad"[^]*崩れかけ/);Object.assign(b.map.objectives[1],{owner:1,prog:0,by:null});assert.equal(plain(s.run('planSteps(w,planL())')).find(q=>q.k==='o1').s,'bad');
});
test('how far a battalion has to go, how long it will be at its pace and what keeps it; the enemy is told of only where he was seen',()=>onLand(()=>{
 const s=siege({seconds:420}),b=s.b;s.press('open');const g=s.groups().find(g=>g.units.some(u=>u.landed&&u.n>0));s.press('g:'+g.key);s.press('o:2');const tell=()=>plain(s.run('planTell(planL().b,planPick(planL().b))'));let q=tell();assert.equal(q.to,'C');assert.ok(q.d>200);assert.equal(q.min,null,'no pace yet');assert.match(s.html(),/Cまで \d+0 m/);
 const got=[];for(let i=0;i<10;i++){G.step(b,30);s.c.now+=1000;const t=tell();if(t)got.push(t);}assert.ok(got.some(t=>t.min>0),JSON.stringify(got));assert.ok(got.every(t=>!(t.min&&t.stuck)));
 const us=s.groups().find(q=>q.key===g.key).units.filter(u=>u.landed&&u.n>0);if(us.length&&tell()){s.run('PLAN.pace=null');tell();b.time+=60;q=tell();assert.equal(q.stuck,true);assert.equal(q.min,null);assert.match(s.html(),/class="bad"/);}
 const o=b.map.objectives[1];b.sides[0].seen=new Map();b.sides[0].vis=new Set();assert.equal(s.run('planKnown(planL().b,planL().b.map.objectives[1])'),0);if(o.owner===1){s.press('to');assert.match(s.html(),/data-plan="o:1">B<small>敵は不明/);}const e=b.units.find(u=>u.side===1&&u.n>0&&Math.hypot(u.pos[0]-o.pos[0],u.pos[1]-o.pos[1])<300);if(e){b.sides[0].vis.add(e.id);assert.equal(s.run('planKnown(planL().b,planL().b.map.objectives[1])'),1);}
}));
test('急ぐ and the reserve of a plan; no button for what there is not',()=>{
 const s=siege({seconds:DOWN}),b=s.b,W=s.w;s.press('open');const g=s.groups();s.press('g:'+g[0].key);assert.match(s.html(),/data-plan="rush"/);assert.doesNotMatch(s.html(),/data-plan="spare"/,'no plan, no reserve');s.press('rush');assert.equal(by(b,g[0]).rush,true);s.press('auto');
 const last=g.at(-1),P=G.planDraft(W,0)||{v:1,steps:[{id:'a',act:'advance',to:{site:'fort',obj:0}}]};P.roles=[{who:[{ship:last.tag,ri:last.ri,bi:last.bi}],role:'reserve'}];assert.ok(G.planSet(W,0,P));b.map.objectives[1].owner=1;s.press('o:1');assert.match(s.html(),/data-plan="spare"/);s.press('spare');assert.equal(by(b,last).act,'go');assert.equal(by(b,last).obj,1);assert.doesNotMatch(s.html(),/data-plan="spare"/,'it has been sent');s.press('g:'+last.key);assert.match(s.html(),/指示中/);
 const d=siege({attacker:1,seconds:60});d.press('open');assert.doesNotMatch(d.html(),/data-plan="rush"/,'a garrison has no plan');
});
test('a battalion keeps its number when another is gone, and one that is gone is told of once and is no longer chosen',()=>{
 const s=siege({seconds:DOWN}),b=s.b;s.press('open');assert.equal(b.sides[0].rough,true,'from the first the AI calls in what there is');const g=s.groups(),no=new Map(g.map(q=>[q.key,q.no]));assert.deepEqual(plain(g.map(q=>q.no)),plain(g.map(q=>q.bi+1)));s.press('g:'+g[1].key);
 for(const u of b.units)if(G.groupOf(u)===g[1].key)u.n=u.pending=0;s.run('deckRender()');s.run('deckRender()');assert.equal(s.c.calls.filter(q=>/戦えなくなりました/.test(q[1])).length,1);assert.notEqual(s.run('PLAN.sel'),g[1].key);for(const q of s.groups())assert.equal(q.no,no.get(q.key));
});
test('when the ground battle is over the map goes, and says how it ended; a defended planet has its line too',()=>{
 const s=siege({seconds:DOWN});s.press('open');s.b.result={winner:0,reason:Object.keys(G.REASONS)[0]};s.run('deckRender()');assert.equal(s.run('PLAN.open'),false);assert.match(s.c.calls.at(-1)[1],/の勝利/);
 const d=siege({attacker:1,seconds:60});if(d.run('!!planL()')){const l=plain(d.run('planSteps(w,planL())'));assert.ok(l.every(q=>/を守る$/.test(q.name)),JSON.stringify(l));assert.ok(l.every(q=>q.s==='done'));}
});
// 2026-12-28 what the independent review found
test('on the land of a real siege: a place that is ours already is held until it is given back; those who land later go after their battalion',()=>onLand(()=>{
 const d=siege({attacker:1,seconds:60}),b=d.b;assert.ok(b.map.land);d.press('open');const g=d.groups().find(q=>q.home===0);assert.ok(g,'a garrison');d.press('g:'+g.key);d.press('o:2');G.step(b,20);{const us=g.units.filter(u=>u.n>0&&!u.fixed);assert.ok(us.length&&us.every(u=>u.byHand&&u.order.type==='capture'&&u.order.obj===2||u.order.type==='join'),JSON.stringify(us.map(u=>[u.byHand,u.order.type,u.order.obj])));d.press('auto');assert.ok(us.every(u=>!u.byHand));}
 const s=siege();s.press('open');G.step(s.b,240);const q=s.groups().find(q=>q.units.some(u=>u.landed&&u.n>0)&&q.units.some(u=>!u.landed&&u.pending>0));assert.ok(q);const late=q.units.filter(u=>!u.landed&&u.pending>0).map(u=>u.id);s.press('g:'+q.key);s.press('o:2');G.step(s.b,260);const us=s.b.units.filter(u=>late.includes(u.id)&&u.n>0&&u.landed);assert.ok(us.length,'somebody landed later');assert.ok(us.every(u=>!['capture'].includes(u.order.type)||u.order.obj===2),JSON.stringify(us.map(u=>u.order)));
}));
test('the ships are not called onto what stands inside the fortress’s shield',()=>{
 const s=siege({seconds:DOWN}),b=s.b;s.press('open');const g=s.groups()[0];s.c.g=g;s.c.b=b;const m=g.units.find(u=>u.landed&&u.n>0),keep=b.units.find(u=>u.side===1&&u.kind==='fort'&&u.n>0)||b.units.find(u=>u.side===1&&u.n>0),was=keep.key;b.goal={obj:0,kind:'raze',site:'shield'};b.ward=400;keep.key='keep';for(const u of b.units)if(u.side===1)u.n=u===keep?1:0;
 const own=b.units.filter(u=>u.side===0&&u.landed&&u.n>0),y=Math.min(...own.map(u=>u.pos[1]))-700;b.map.objectives[0].pos=[m.pos[0],y];keep.pos=[m.pos[0]+30,y];b.sides[0].vis.add(keep.id);assert.equal(G.warded(b,keep.pos),true);assert.match(s.run('planAim(b,g,"guns").why'),/シールドの内側/);assert.ok(s.run('planAim(b,g,"air").at'),'aircraft go under it');keep.key=was;
});
test('arrows and names keep to what the open window leaves of the screen; put away under the command window it is not in the way',()=>{
 const rects={canvas:[0,0,874,402],'.dk-tags':[780,60,812,290],'.dk-map':[0,0,0,0],'.dk-mid':[470,8,700,40],'.dk-cmd':[620,290,812,392],'[data-pm]':[0,0,465,402]},R0=k=>{const [l,t,r,b]=rects[k]||[0,0,0,0];return {left:l,top:t,right:r,bottom:b,width:r-l,height:b-t};},el=k=>({getBoundingClientRect:()=>R0(k),childElementCount:3,firstElementChild:{offsetHeight:44},clientHeight:230,classList:{toggle(){}}}),c=vm.createContext({deck:{},PLAN:{open:true},view:{canvas:el('canvas')},$:()=>null,hud:{querySelector:k=>el(k),classList:{toggle(){}}}});
 vm.runInContext(source('function deckLayout(','\n}\n')+'\n}',c);const e=()=>{vm.runInContext('deckLayout(hud)',c);return plain(c.deck.edge);};assert.deepEqual(e(),{l:469,r:94,t:40,b:112});rects['[data-pm]']=[0,145,402,874];rects.canvas=[0,0,402,874];rects['.dk-tags']=[0,0,0,0];assert.deepEqual(e(),{l:10,r:10,t:40,b:729},'on a narrow screen it stands below');c.PLAN.open=false;rects['.dk-map']=[10,600,144,700];assert.equal(e().b,274);
 const s=siege({seconds:60});s.press('open');s.run('voy.orders=true;planRender(hud)');assert.equal(s.run('box.hidden'),true);assert.ok(!s.run('hud.cls.has("pm-on")'));s.run('voy.orders=false;planRender(hud)');assert.equal(s.run('box.hidden'),false,'and it is there again after');
});
test('every word of it has an English form, its keys and its layer are there',()=>{
 const jp=/[぀-ヿ㐀-鿿]/,words=new Set(),eat=h=>{for(const m of String(h).matchAll(/>([^<>]+)</g))words.add(m[1].trim());for(const m of String(h).matchAll(/aria-label="([^"]+)"/g))words.add(m[1]);};
 for(const sec of [0,60,400,DOWN]){const s=siege({seconds:sec});eat('<p>'+s.html()+'</p>');s.press('open');eat(s.html());for(const k of ['to','to','help']){s.press(k);eat(s.html());}s.press('hold');eat(s.html());const g=s.groups();if(g[0]){s.press('g:'+g[0].key);s.press('o:0');eat(s.html());}s.press('auto');for(const q of s.c.calls)if(q[0]==='toast')words.add(q[1]);}
 {const s=siege({shield:true});eat(s.html());const k=s.w.skyShields[s.w.siege.sys];eat('<p>'+s.html()+'</p>');}
 for(const m of PLANSRC.matchAll(/'([^'\n]*[぀-ヿ㐀-鿿][^'\n]*)'/g))if(!/\$\{|</.test(m[1]))words.add(m[1]);eat(source('function voySpectateHudHTML()','\n}').replace(/\$\{[^{}]*\}/g,''));
 const bad=[...words].filter(x=>jp.test(x)&&!/\$\{/.test(x)).map(x=>[x,KSI18n.english(x)]).filter(([,e])=>jp.test(e));assert.deepEqual(bad,[]);assert.match(app,/k === 'KeyT'/);assert.match(css,/\.pm\{position:absolute/);
});
