// X-4 (2026-12-05, audit docs/judgment-audit-2026-12-04.md): on the strategic map the movement AI used the true positions of enemies its side
// had not found: a transport ran from an enemy nobody had detected, an escort stood between its charge and an unseen threat, a superweapon
// turned toward a target it had no contact on. Now these read only the enemies its side has found (contact stage 2, 放射源検知, as the choice of
// target, bestTarget). With sensors off (the world's option), everything is found, as before.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console});
for(const f of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,R,D}=vm.runInContext('({C:Core,R:Rts,D:YardFleetData.designs})',cx),plain=v=>JSON.parse(JSON.stringify(v));
// A contact table that keeps nothing: the side never finds anyone (its sensors see, but nothing is kept).
const Blind=vm.runInContext('(class extends Map{set(){return this;}})',cx);
function run(a,b,{blind=false,secs=120,gap=15000}={}){
 const da=plain(D[a]),db=plain(D[b]);da.key='A-'+a;db.key='B-'+b;
 const w=R.createWorld({mode:'test',region:'kuat',seed:13,sensors:true,designs:[da,db],sides:[{faction:'rebel',ai:false},{faction:'empire',ai:false}],fleets:[{ctgs:[{name:'c',tgs:[{name:'g',ships:[{design:da.key}]}]}]},[{design:db.key}]]});
 const g=[...w.groups.values()].find(g=>g.side===0),fg=[...w.groups.values()].find(g=>g.side===1),u=w.units.get(g.flag),t=w.units.get(fg.flag);
 fg.sys=u.sys;t.sys=u.sys;t.pos=C.add(u.pos,C.mul([Math.cos(u.yaw),0,Math.sin(u.yaw)],gap));t.yaw=u.yaw+Math.PI;t.velocity=[0,0,0];
 R.orderGroup(w,fg.id,{type:'hold'});R.orderGroup(w,g.id,{type:'hold'});if(blind)w.sides[0].tc=new Blind();
 let fled=false,found=0;for(let s=0;s<secs;s+=.25){R.tick(w,.25);if(u.fleeing)fled=true;found=Math.max(found,w.sides[0].tc?.get(t.id)?.st||0);}
 return {u,t,w,fled,found,d:C.len(C.sub(t.pos,u.pos)),gap};
}

test('a transport runs only from an enemy its side has found',()=>{
 const seen=run('lh3210','imperial',{secs:240});/* the 3 km freighter needs about 75 s to come round (tests/strategic-ram-pass.cjs) */assert.ok(seen.found>=2,`found at stage ${seen.found}`);assert.equal(seen.fled,true,'found: it runs');assert.ok(seen.d>seen.gap+3000,`${seen.d.toFixed(0)} m`);
 const blind=run('lh3210','imperial',{blind:true,secs:240});assert.equal(blind.found,0);assert.equal(blind.fled,false,'not found: it holds');assert.ok(Math.abs(blind.d-blind.gap)<1000,`it stayed (${blind.d.toFixed(0)} m)`);});

test('the escort and the superweapon read found enemies only (the rule in the source: the three movement filters ask known(…, 2))',()=>{
 const core=fs.readFileSync(path.join(root,'js/core.js'),'utf8'),body=core.slice(core.indexOf('function moveShips('),core.indexOf('function peaceMoves('));
 const asks=(head,what)=>{const i=body.indexOf(head);assert.ok(i>=0,what+': the call');assert.ok(body.slice(i,i+260).includes('known(w, u.side, x, 2)'),what);};
 asks('C.fleetFleeDir(u, us.filter(','the transport');asks('C.escortThreat(t, us.filter(','the escort');asks('C.swHeading(u, us.filter(','the superweapon');});
