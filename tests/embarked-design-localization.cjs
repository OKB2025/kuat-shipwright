const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),context=vm.createContext({navigator:{language:'en-US'}});
for(const file of ['data/reference.js','data/imperial2.js','data/fleet.js','js/core.js','js/lang-en.js','js/i18n.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const app=fs.readFileSync(path.join(root,'js/app.js'),'utf8'),run=code=>vm.runInContext(code,context),jp=/[\u3040-\u30ff\u3400-\u9fff]/;
function translated(source){const out=context.KSI18n.t(source);assert.doesNotMatch(out,jp,source+' => '+out);return out;}
function translatedHTML(html){
 for(const text of html.split(/<[^>]*>/))if(text.trim())translated(text);
 for(const m of html.matchAll(/(?:label|title|aria-label)="([^"]*)"/g))translated(m[1]);
}
run(`const LocalExamples={sha:()=>'',at:()=>'here'},C=Core,R=Rts,esc=s=>String(s),num=s=>String(s),fCr=s=>s+' cr';
 const ship={name:'設計艦'},voy={saves:[{id:'my-save',name:'Xウイング'}],sel:{wing:'wing'}},voySqLoadHTML=()=>'',voyWingOrderText=()=> '待機',voyWingFollowText=()=>'',voyWingStateText=x=>R.WING_PHASE[x.phase]||'';
`);
const a=app.indexOf('function voyEmbarkedSources()'),b=app.indexOf('// ---- the order of battle of one ship',a);
assert.ok(a>=0&&b>a);run(app.slice(a,b));run(app.slice(app.indexOf('const EXAMPLES = Object.entries('),app.indexOf('const titleState = ')));/* 2026-12-27 the lists fold by kind and faction: the harness loads that section too */

test('air group, wing and squadron headings stay distinct and retain their numbers',()=>{
 for(const group of [1,3,99])for(const wing of [1,7,99]){
  assert.equal(context.KSI18n.t(`第${group}飛行団`),`Air Group ${group}`);
  assert.equal(context.KSI18n.t(`第${wing}飛行隊`),`Air Wing ${wing}`);
  assert.equal(context.KSI18n.t(`設計艦 第${group}飛行団 第${wing}飛行隊`),`Custom Ship Air Group ${group} / Air Wing ${wing}`);
 }
 assert.equal(context.KSI18n.t('飛行団'),'Air Group');
 assert.equal(context.KSI18n.t('第1合同任務群飛行団'),'CTF-1 Air Group');
 assert.equal(context.KSI18n.t('第12戦闘中隊'),'Fighter Squadron 12');
});

test('battle lists translate the parent air group, nested wing and its squadrons together',()=>{
 const html=run(`(()=>{
  const squad={id:'sq',name:'第1戦闘中隊',n:4,n0:12,state:'out'};
  const wing={id:'wing',name:'設計艦 第3飛行団 第7飛行隊',home:'carrier',groupNo:3,no:7,phase:'docked',squads:['sq']};
  const world={units:new Map([['carrier',{name:'設計艦'}]]),squads:new Map([['sq',squad]])};
  return voyBattleWingListHTML([wing],world);
 })()`);
 translatedHTML(html);
 assert.match(html,/第3飛行団/);assert.match(html,/第7飛行隊/);assert.match(html,/第1戦闘中隊/);
});
// 2026-12-30 (user「航空隊の編成や地上部隊は数を入れるのではなく部隊単位で入れる」; docs/battle-prep-2026-12-30.md): the rows of squadrons and the notes under them left the preparation, and their English checks with them.
