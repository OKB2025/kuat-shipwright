// Display-only localization. Designs, identifiers and simulation data stay intact.
(function(root){
'use strict';
const storageKey='yard.language',supported=new Set(['ja','en']);
let saved;try{saved=root.localStorage?.getItem(storageKey);}catch(_){}
let language=supported.has(saved)?saved:/^ja\b/i.test(root.navigator?.language||'ja')?'ja':'en';
const cache=new Map(),originals=new WeakMap(),attributes=new WeakMap(),contexts=new WeakSet();
const hasJapanese=/[\u3040-\u30ff\u3400-\u9fff]/,escapeRE=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
// 2026-12-26 (user「巡洋戦艦ではなく「バトルクルーザー」その辺のスターウォーズ用語などを確認して直して」): names the game gave until then are
// kept in saved designs, saved lists and the example files. Those files stay as they are; on the screen the old name reads as today's.
// The words of the part and fitting tables (PARTS, FITS) are here too, not changed in js/core.js: the whole tables are hashed into
// Core.profileModelKey, so one letter there makes every stored figure of the examples and of the player's designs be worked out again.
// Only names the game itself gave (with their model number or as it wrote them), so a name the player typed is left alone.
const RENAMED=Object.freeze({/* 2026-12-27 the text review: sentences of the check that are kept in stored figures */' 名が不足。戦闘では必要な乗員が各部品に乗りますが、住む場所の無い乗員の分だけ居住が足りません。':' 名分の居住スペースが不足しています。戦闘時の要員は確保されていますが、全員分の居住スペースがありません。','戦闘では必要な乗員が各部品に乗りますが、住む場所の無い乗員の分だけ居住が足りません。':'戦闘時の要員は確保されていますが、全員分の居住スペースがありません。','自動の再充填は始まりません。収納から展開すると（敵の探知での自動の展開を含む）0 から再充填するため、展開しただけで艦を失います。':'再充填時の発熱が安全基準を超えるため、自動再充填は始まりません。ただし、収納したシールドは自動展開時もゼロから充填されます。過熱で発生器が爆発し、艦を失うおそれがあります。','／巡洋戦艦':'／バトルクルーザー','歩行機降下バージ':'ウォーカー降下バージ','LAAT/c 歩行機輸送':'LAAT/c ウォーカー輸送','センチネル級揚陸艇':'センチネル級上陸艇','AT-AT 全地形装甲トランスポート':'AT-AT 全地形対応装甲トランスポート','AT-ST 全地形偵察トランスポート':'AT-ST 全地形対応偵察トランスポート','AT-RT 全地形偵察トランスポート':'AT-RT 全地形対応偵察トランスポート','AT-TE 全地形戦術攻撃トランスポート':'AT-TE 全地形対応戦術攻撃兵器','74-Z スピーダーバイク':'74-Z スピーダー・バイク','OG-9 ホームワールド・スパイダー・ドロイド':'OG-9 ホーミング・スパイダー・ドロイド','IG-227 ヘイルファイア級ドロイド戦車':'IG-227 ヘイルファイア級ドロイド・タンク','T2-B 反重力戦車':'T2-B リパルサー・タンク','TX-130 ホバータンク':'TX-130 ファイター・タンク','トラクタービーム管制装置（ISD':'トラクター・ビーム管制装置（ISD','トラクター・ビーム投射機':'トラクター・ビーム投射装置','（歩行機中隊）':'（ウォーカー中隊）','円筒形の超空間航行装置':'円筒形のハイパースペース航行装置','超空間の航路を計算':'ハイパースペースの航路を計算','弩級艦向け':'ドレッドノート向け','航法が足りないと跳躍できません':'航法が足りないとジャンプできません','跳躍に必要な電力':'ジャンプに必要な電力','）。跳躍できません。制御':'）。ジャンプできません。制御','を牽引ビームで捕捉':'をトラクター・ビームで捕捉','：牽引ビームを解除':'：トラクター・ビームを解除','：牽引ビームで':'：トラクター・ビームで'});
const renamedRE=new RegExp(Object.keys(RENAMED).map(escapeRE).join('|'),'g'),today=s=>s.replace(renamedRE,k=>RENAMED[k]);
// The English catalog (js/lang-en.js, ~0.9 MB) is only fetched by the page when English is chosen; in Japanese the
// page starts without it and it is loaded the first time the player switches. The lookup tables are built from
// whichever catalog is present and rebuilt once if it arrives later.
let preparedFor=null,exact={},terms={},patterns=[],termRE=null;
function prepare(){
 if(preparedFor===root.KS_EN)return;preparedFor=root.KS_EN;
 const catalog=root.KS_EN||{};exact=catalog.messages||{};terms=catalog.terms||{};
 patterns=Object.entries(exact).filter(([s])=>/\{\d+\}/.test(s)&&s.replace(/\{\d+\}/g,'').trim().length>=2).map(([s,to])=>{
  const order=[],parts=s.split(/(\{\d+\})/);return {re:new RegExp('^'+parts.map((p,i)=>/^\{\d+\}$/.test(p)?(order.push(+p.slice(1,-1)),parts[i-1]?.endsWith('第')?'(\\d+)':'(.*?)'):escapeRE(p)).join('')+'$'),to,order,weight:s.replace(/\{\d+\}/g,'').length};
 }).sort((a,b)=>b.weight-a.weight);
 const termKeys=Object.keys(terms).sort((a,b)=>b.length-a.length);termRE=termKeys.length?new RegExp(termKeys.map(escapeRE).join('|'),'g'):null;
 englishMemo.clear();cache.clear();
}
let catalogLoad=null;
function loadCatalog(){
 if(root.KS_EN||!root.document)return Promise.resolve();
 return catalogLoad||(catalogLoad=new Promise(resolve=>{const s=root.document.createElement('script');s.src=root.KS_EN_SRC||'js/lang-en.js';s.onload=s.onerror=()=>{s.remove();if(!root.KS_EN)catalogLoad=null;resolve();};(root.document.head||root.document.documentElement).appendChild(s);}));
}
const englishMemo=new Map();
function english(value,depth=0){prepare();if(depth)return englishRaw(value,depth);const k=today(String(value??''));let v=englishMemo.get(k);if(v===undefined){v=englishRaw(k,0);if(englishMemo.size>20000)englishMemo.clear();englishMemo.set(k,v);}return v;}
function englishRaw(value,depth=0){
 const s=String(value??'');if(!hasJapanese.test(s))return s;
 if(Object.hasOwn(exact,s))return exact[s];
 const trimmed=s.trim();if(trimmed!==s)return s.slice(0,s.indexOf(trimmed))+english(trimmed,depth)+s.slice(s.indexOf(trimmed)+trimmed.length);
 if(Object.hasOwn(terms,s))return terms[s];
 if(depth<8&&s.startsWith('— '))return '— '+english(s.slice(2),depth+1);
 if(depth<8&&s.endsWith(' ▸'))return english(s.slice(0,-2),depth+1)+' ▸';
 // Complete templates preserve grammar before individual terms are substituted.
 let partial=s,remaining=(s.match(/[\u3040-\u30ff\u3400-\u9fff]/g)||[]).length;
 const consider=out=>{const n=(out.match(/[\u3040-\u30ff\u3400-\u9fff]/g)||[]).length;if(n<remaining){partial=out;remaining=n;}return n===0;};
 // Keep looking when a broad template leaves a nested label untranslated.
 // Skip unchanged captures to avoid consuming the recursion budget on itself.
 if(depth<8)for(const p of patterns){const m=p.re.exec(s);if(!m||m.slice(1).includes(s))continue;const args={};p.order.forEach((k,i)=>{args[k]=english(m[i+1],depth+1);});const out=p.to.replace(/\{(\d+)\}/g,(_,k)=>args[k]??'');if(consider(out))return out;}
 // Translate compound labels only when all of their Japanese terms are known.
 if(termRE&&!/[。！？]/.test(s)){const out=s.replace(termRE,k=>' '+terms[k]+' ').replace(/（/g,'(').replace(/）/g,')').replace(/：/g,': ').replace(/・/g,' / ').replace(/\s+/g,' ').trim();if(!hasJapanese.test(out))return out;}
 if(depth<8&&s.includes(' · ')){const out=s.split(' · ').map(p=>english(p,depth+1)).join(' · ');if(consider(out))return out;}
 return partial;
}
function t(value){const raw=String(value??'');if(!hasJapanese.test(raw))return raw;const s=today(raw);if(language==='ja')return s;if(cache.has(s))return cache.get(s);const out=english(s);if(cache.size>=4096)cache.clear();cache.set(s,out);return out;}
const skip='script,style,[translate="no"],[data-l10n-skip],[contenteditable]:not([contenteditable="false"])';
function ignored(n){return !!(n.nodeType===1?n:n.parentElement)?.closest?.(skip);}
function textNode(n){if(ignored(n)||n.parentElement?.closest('textarea'))return;const prev=originals.get(n),current=n.nodeValue,source=prev&&current===prev.shown?prev.source:current,shown=t(source);originals.set(n,{source,shown});if(current!==shown)n.nodeValue=shown;}
const attrNames=['aria-label','aria-description','aria-valuetext','title','placeholder','alt','label'];
function localize(el){
 if(!el||ignored(el))return;if(el.nodeType===3){textNode(el);return;}if(![1,9,11].includes(el.nodeType))return;
 if(el.nodeType===1){
  if(el.tagName==='OPTION'&&!el.hasAttribute('value'))el.setAttribute('value',el.textContent);
  let rec=attributes.get(el);if(!rec){rec={};attributes.set(el,rec);}
  for(const name of attrNames){const current=el.getAttribute(name);if(current==null){delete rec[name];continue;}const prev=rec[name],source=prev&&current===prev.shown?prev.source:current,shown=t(source);rec[name]={source,shown};if(current!==shown)el.setAttribute(name,shown);}
 }
 for(const child of el.childNodes||[])localize(child);
}
function sourceText(n){if(!n)return '';if(n.nodeType===3){const r=originals.get(n);return r&&n.nodeValue===r.shown?r.source:n.nodeValue;}return Array.from(n.childNodes||[],sourceText).join('');}
function sourceHTML(el){if(!el)return '';const copy=el.cloneNode(true);function restore(from,to){if(from.nodeType===3){to.nodeValue=sourceText(from);return;}const rec=attributes.get(from);if(rec)for(const [name,v]of Object.entries(rec))if(from.getAttribute(name)===v.shown)to.setAttribute(name,v.source);for(let i=0;i<from.childNodes.length;i++)restore(from.childNodes[i],to.childNodes[i]);}restore(el,copy);return copy.innerHTML;}
function canvas(ctx){if(!ctx||contexts.has(ctx))return ctx;contexts.add(ctx);for(const key of ['fillText','strokeText','measureText']){const original=ctx[key];if(typeof original==='function')ctx[key]=function(text,...args){return original.call(this,t(text),...args);};}return ctx;}
let observer;
function watch(){if(observer&&root.document?.documentElement)observer.observe(root.document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrNames});}
function refresh(){const doc=root.document;if(!doc)return;observer?.disconnect();doc.documentElement.lang=language;localize(doc.documentElement);for(const el of doc.querySelectorAll('[data-language]'))el.value=language;watch();}
function announce(){root.dispatchEvent?.(new root.CustomEvent('ks-language-change',{detail:{language}}));}
function apply(){refresh();announce();if(language==='en'&&!root.KS_EN)loadCatalog().then(()=>{if(language==='en'&&root.KS_EN){cache.clear();refresh();announce();}});}
function setLanguage(value){if(!supported.has(value))return false;language=value;cache.clear();try{root.localStorage?.setItem(storageKey,value);}catch(_){}apply();return true;}
root.KSI18n={t,english,today,setLanguage,localize,sourceText,sourceHTML,canvas,refresh,get language(){return language;},get locale(){return language==='en'?'en-US':'ja-JP';}};
if(root.document){
 const init=()=>{
  if(root.MutationObserver)observer=new root.MutationObserver(records=>{observer.disconnect();const nodes=new Set();for(const r of records){if(r.type==='childList')for(const n of r.addedNodes)nodes.add(n);else nodes.add(r.target);}for(const n of nodes)if(n.isConnected)localize(n);watch();});
  root.document.addEventListener('change',e=>{if(e.target.matches?.('[data-language]'))setLanguage(e.target.value);});refresh();if(language==='en'&&!root.KS_EN)apply();
 };
 if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',init,{once:true});else init();
 root.addEventListener('storage',e=>{if(e.key===storageKey&&supported.has(e.newValue)){language=e.newValue;cache.clear();apply();}});
}
})(typeof window==='undefined'?globalThis:window);
