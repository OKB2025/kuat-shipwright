// 2026-12-27 (user「またCR-90なども実装」「アートステーションなどで写真を使える作品からベースに作って」): the Raider II-class corvette from
// Fractalsponge's pictures (docs/raider-corvette-2026-12-27.md).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),cx=vm.createContext({console:{log(){},warn(){},error:console.error},performance});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(read(f),cx,{filename:f});
const {C,R,F}=vm.runInContext('({C:Core,R:Rts,F:YardFleetData})',cx),KEY='raider_ii',near=(a,b,e,what)=>assert.ok(Math.abs(a-b)<=e,`${what} ${a} != ${b}`),copy=v=>JSON.parse(JSON.stringify(v));

test('the design is parts and structures of its own and guns of the weapon list, for the Empire',()=>{
 const d=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples/'+KEY+'.json.gz')))),row=F.designs[KEY],line=read('js/app.js').split('\n').find(l=>l.startsWith('const WEAPONS = ['));
 assert.equal(d.faction,'empire');assert.equal(row.faction,'empire');
 const n={};for(const f of d.fits){n[f.k]=(n[f.k]||0)+1;assert.equal(!!C.FITS[f.k].catalogHidden,false,f.k);assert.ok(line.includes("'"+f.k+"'")||C.STRUCTURE_GUN_KEYS.includes(f.k),f.k+' is in the weapon list');}
 assert.deepEqual(n,{shipMsl:2,quadL200MT:8,twinL500MT:2});
 assert.ok(d.parts.every(p=>!p.skinAsset&&p.form!=='reference'),'no part shows a model of another work');
});

test('size, speed and hyperdrive of the documentation',()=>{
 const {p,info}=F.designs[KEY];near(p.len,221.7,.5,'length');near(p.width,103.4,.5,'width');near(p.height,49.8,.5,'height');near(info.mass/4.62e6,1,.05,'mass');near(info.hyper,2,.1,'hyperdrive class');assert.ok(p.mglt>95&&p.mglt<110,'MGLT '+p.mglt);
});

test('no launcher is shut in by the structures round it',()=>{
 const m=F.designs[KEY].p.modules.filter(m=>m.k==='launcher');assert.equal(m.length,2);assert.ok(m.every(m=>!m.launchBlocked),'both launchers can fire');
});

test('in the menu\'s fleet battle its guns and its missiles fire at a ship beside the power kept for the point defence',()=>{
 const w=R.createWorld({region:'kuat',seed:5,sensors:false,designs:[KEY,'gozanti'].map(k=>({key:k,name:k,p:copy(F.designs[k].p),info:copy(F.designs[k].info)})),sides:[{faction:'empire',ai:false},{faction:'rebel',ai:false}],
  fleets:[[{design:KEY,air:[],ground:[],troops:0}],[{design:'gozanti',air:[],ground:[],troops:0}]]}),U=[...w.units.values()],home=w.sector.systems.findIndex(s=>s.gal==='kuat');
 for(const u of U){const g=[...w.groups.values()].find(q=>q.units.includes(u.id));Object.assign(g,{sys:home,transit:null,inbound:null,order:{type:'hold'}});Object.assign(u,{sys:home,pos:[(u.side?1:-1)*3000,0,0],velocity:[0,0,0],yaw:u.side?Math.PI:0,warp:null,jump:null});}
 const a=U.find(u=>u.side===0),b=U.find(u=>u.side===1);const full=a.ammo.reduce((n,v)=>n+v,0);let fired=0;
 for(let t=0;t<120&&!b.dead;t+=.25){a.order={...a.order,type:'attack',target:b.id,fire:true};R.tick(w,.25);fired+=a.gunFiredTT||0;}
 assert.ok(fired>0,'the main guns fired');assert.ok(a.dmgDone>0,'and hit');assert.ok(a.ammo.reduce((n,v)=>n+v,0)<full,'missiles left the ship');
});
