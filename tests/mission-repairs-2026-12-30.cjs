'use strict';
// 「艦隊と時間」: hurt ships first and the worst of them on top, what comes back and when, the whole ones folded (msHurtHTML in js/app.js; docs/ship-repair-2026-12-30.md has the rules).
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),app=read('js/app.js');
const cut=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j);},DAY=86400;
const c=vm.createContext({console,URL,setTimeout,clearTimeout,TextEncoder,TextDecoder});c.window=c.self=c.globalThis=c;for(const f of ['js/lang-en.js','js/i18n.js'])vm.runInContext(read(f),c,{filename:f});
vm.runInContext(`const esc=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;'),msUI={},voyObShips=ob=>ob,voyShort=x=>x,voyShipDesign=sh=>({name:'Venator'}),msSysName=k=>({kuat:'Kuat'})[k]||k,msYards=()=>[{key:'kuat',slips:6}],msSlipsBusy=()=>[{}],msHurtLen=()=>1000,msSlipPlan=(st,d)=>({until:st.t+d*100*${DAY}});
${cut('const MS_DOCK = ','\n')}
${cut('const msSeg = ','\n')}
${cut('function msDur(','\n')}
${cut('function msDockText(','\n')}
${cut('const msHurtShips = ','\nfunction msDockShip(')}
this.html=msHurtHTML;this.ui=msUI;`,c);
const ship=(id,d,sec,dock)=>({id,name:id,...(d?{hurt:{d,sec}}:{}),...(dock?{dock}:{})});
const st={t:0,ob:[ship('Whole-1'),ship('Light',.1,[1,.84]),ship('Bad',.79,[.72,0,-1,-1]),ship('Aid',.4,[.5,.6],{why:'first',until:2*DAY}),ship('Slip',.5,[.4],{why:'repair',at:'kuat',from:0,until:56*DAY}),ship('Queue',.5,[.4],{why:'repair',at:'kuat',from:9*DAY,until:80*DAY}),ship('Whole-2')]};
test('the worst comes first, each with its hull, its state, its days and one press',()=>{
 const h=c.html(st),at=['Bad','Aid','Light','Slip','Queue'].map(k=>h.indexOf(`<b>${k}</b>`));assert.ok(at.every(i=>i>0));assert.deepEqual(at,[...at].sort((a,b)=>a-b));
 for(const [k,d] of [['Bad','79日間'],['Aid','40日間'],['Light','10日間']])assert.match(h,new RegExp(`data-msn="slip:${k}" aria-label="${k}：本修理へ（${d}）"><b>本修理へ</b><small>${d}</small>`));
 assert.match(h,/--h:18%/);assert.match(h,/船体 18%（区画 2 を喪失）/);assert.equal((h.match(/出撃できる/g)||[]).length,2,'the one under first aid cannot sail yet');assert.match(h,/応急処置中 ?/);
 for(const k of ['Slip','Queue'])assert.ok(!h.includes(`data-msn="slip:${k}"`),k);assert.match(h,/本修理中<\/span><span>Kuat/);assert.match(h,/造船台の順番待ち/);assert.match(h,/56日間/);
});
test('the whole ships are folded until they are asked for',()=>{
 const h=c.html(st);assert.match(h,/data-msn="whole" aria-expanded="false"><span>無傷の艦<\/span> <i>2<\/i>/);assert.ok(!h.includes('Whole-1'));c.ui.whole=true;assert.match(c.html(st),/aria-expanded="true"[^]*Whole-1[^]*Whole-2/);c.ui.whole=false;
 assert.equal(c.html({t:0,ob:[ship('A'),ship('B')]}),'','nothing hurt: the list of the task groups is enough');assert.match(app,/if \(a === 'whole'\)/);
});
test('it is there in English too',()=>{
 for(const t of c.html(st).split(/<[^>]+>/).flatMap(x=>x.split(' · ')).concat([...c.html(st).matchAll(/aria-label="([^"]+)"/g)].map(m=>m[1])).filter(x=>x.trim())){const e=c.KSI18n.english(t.trim());assert.ok(!/[\u3041-\u30fa\u4e00-\u9fff]/.test(e),`${t} → ${e}`);}
});
