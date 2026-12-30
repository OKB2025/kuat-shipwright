'use strict';
/* 2026-12-30 (user「直してマージ」, to: the lit windows on engine casings, cargo containers and wing edges are taken away before the merge): js/gfx.js windowlessPart, vertex byte 246. docs/ship-windows-2026-12-28.md */
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),cx=vm.createContext({console,performance,setTimeout,clearTimeout,structuredClone,URL});
for(const f of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js','js/gfx.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),cx,{filename:f});
const {C,G}=vm.runInContext('({C:Core,G:Gfx})',cx),read=k=>C.deserialize(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,`data/examples/${k}/design.json.gz`)))));
// the parts by label that lose their windows, and those that keep them
function places(s){const E=G.engineRounds(s),bare=[],lit=[];C.withHullCacheScope(()=>{for(const p of s.parts)if(p.k==='struct')(G.windowlessPart(s,p,E)?bare:lit).push(p.label||'');});return {bare,lit};}
const CASES={ // [no windows, windows as before]
 nebula:[/^主機・.*・(胴|肋)|^翼端機/,/^主船体|^竜骨|^溝|^舷側|^甲板・二段目|^艦底の翼|^上部・(中央の箱|後部の楕円)|^艦橋・台座/],
 proclamator:[/^主機・.*・(筒|首|機関室)$/,/^主船体|^舷側・格納庫|^溝・(上|下)の縁|^甲板・後部/],
 hammerhead:[/機関筒/,/^主船体|^艦首の環状部|^艦首(上|下)部の翼|^背骨の外板・(主|補助)板/],
 consular:[/機関筒/,/^主船体|^艦橋ブロック|^サロン・ポッド$|^(中央胴|艦首側面)の外板・(主|補助)板/],
 jtype327:[/エンジンナセル|主翼/,/^胴体外殻/],
 gr75:[/コンテナ/,/外殻（主船体）|^下部外殻$|^船橋ポッド/],
 gozanti:[/^主翼・|エンジン・外殻/,/^船体・(後部|中央部|前部|艦首)外殻|^下部船体・外殻/],
 dp20:[/^噴射筒の根元環/,/船体|外板・主板/],
 consolidator:[/^主機・|^補機・/,/^主船体|^艦尾・(中央体|部材1・中)|^竜骨/],
 imperial:[null,/^後部肩の段|^後甲板/],
 lucrehulk:[null,/環状船体/]};
for(const [k,[no,yes]] of Object.entries(CASES))test(k+': no windows on engines, containers and wing edges; the hull keeps its own',()=>{
 const {bare,lit}=places(read(k));if(no){assert.ok(bare.some(l=>no.test(l)));assert.deepEqual(lit.filter(l=>no.test(l)),[]);}
 assert.ok(lit.some(l=>yes.test(l)));assert.deepEqual(bare.filter(l=>yes.test(l)),[]);
});
test('the mesh carries it: byte 246 on a casing, 251 on the hull, and the shader draws no window on 246',()=>{
 const s=read('jtype327'),r=G.meshParts(s,{}),g=r.g.struct,by=l=>{const p=s.parts.find(p=>p.label===l),n=new Set();for(const [name,start,count] of r.ranges[p.id])if(name==='struct')for(let i=start;i<start+count;i++)n.add(g.col[g.idx[i]*4+3]);return [...n];};
 assert.ok(!by('エンジンナセル').includes(251)&&by('エンジンナセル').includes(246));assert.ok(by('胴体外殻（主構造）').includes(251)&&!by('胴体外殻（主構造）').includes(246));
 const src=fs.readFileSync(path.join(root,'js/gfx.js'),'utf8');assert.match(src,/bool noWindow=[^;]*\|\|bareArmor;/);assert.match(src,/bool armorSurface=bareArmor\|\|/);
});
test('nor do those places carry the light points of a thinly plated face',()=>{
 for(const k of ['consular','jtype327','brahatok']){const s=read(k),E=G.engineRounds(s),L=G.thinArmorLights(s);assert.ok(L.length>0,k);for(const l of L){const p=s.parts.find(p=>p.id===l.host);assert.ok(l.host==='hull'||!p||!G.windowlessPart(s,p,E),k+' '+p?.label);}}
});
test('a design of the player\'s, by shape alone: a pod round an engine has no windows, a box beside it and a tall block do, a flat ledge does not',()=>{
 const s=read('jtype327'),e=s.parts.find(p=>p.k==='engine'),box=(id,c,z)=>({id,k:'struct',label:'',c,s:z,taper:0,form:'box',yaw:0,offsetX:0,offsetZ:0}),d=e.d;
 const pod=box(9001,C.add(e.c,[d*2,0,0]),[d*3,d*1.1,d*1.1]),beside=box(9002,C.add(e.c,[d*2,d*3,0]),[d*3,d*1.1,d*1.1]),far=box(9003,C.add(e.c,[d*9,0,0]),[d*3,d*1.1,d*1.1]),ledge=box(9004,[200,60,0],[40,20,1.2]),block=box(9005,[200,60,0],[40,20,9]);
 s.parts.push(pod,beside,far,ledge,block);const E=G.engineRounds(s);assert.deepEqual([pod,beside,far,ledge,block].map(p=>G.windowlessPart(s,p,E)),[true,false,false,true,false]);
});
test('a container is told by its storage zone, whatever its name; a room that only has the word in its name keeps its windows',()=>{
 const s=read('jtype327'),q=C.LIST_PRESETS.find(q=>q.id==='cargoContainer'),box=(id,label,c,z,o={})=>({id,k:'struct',label,c,s:z,taper:0,form:'box',yaw:0,offsetX:0,offsetZ:0,...o});assert.equal(q.part.zoneFill,'storage');
 const P=[box(9001,'倉',[300,0,0],[12,6,6],{zoneFill:'storage'}),box(9002,'扉',[306.4,0,0],[.4,5,5],{zoneFill:'empty'}),box(9003,'隣の部屋',[312,0,0],[8,6,6],{zoneFill:'empty'}),box(9004,'コンテナ管制室',[330,0,0],[12,6,6]),box(9005,'貨物コンテナ 3',[350,0,0],[12,6,6]),box(9006,'コンテナ・枠',[370,0,0],[12,6,6],{zoneFill:'crew'}),box(9007,'船倉の区画',[450,0,0],[64,57,28],{zoneFill:'storage'})];
 s.parts.push(...P);const E=G.engineRounds(s);assert.deepEqual(P.map(p=>G.windowlessPart(s,p,E)),[true,true,false,false,true,false,false]);
});
