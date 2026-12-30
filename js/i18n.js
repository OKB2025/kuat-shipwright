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
const RENAMED=Object.freeze({/* 2026-12-30 text review, 3rd edition: point defence fires at craft and missiles only (its words stay in the tables, which are in the key of the stored figures) */'旋回・俯仰し、対艦射撃と艦載機・ミサイル迎撃を兼ねる。':'旋回・俯仰し、敵の艦載機とミサイルを自動で迎撃する。','艦載機・ミサイル迎撃と対艦射撃を兼ねる。':'敵の艦載機とミサイルを自動で迎撃する。',/* 2026-12-27 the text review: sentences of the check that are kept in stored figures */' 名が不足。戦闘では必要な乗員が各部品に乗りますが、住む場所の無い乗員の分だけ居住が足りません。':' 名分の居住スペースが不足しています。戦闘時の要員は確保されていますが、全員分の居住スペースがありません。','戦闘では必要な乗員が各部品に乗りますが、住む場所の無い乗員の分だけ居住が足りません。':'戦闘時の要員は確保されていますが、全員分の居住スペースがありません。','自動の再充填は始まりません。収納から展開すると（敵の探知での自動の展開を含む）0 から再充填するため、展開しただけで艦を失います。':'再充填時の発熱が安全基準を超えるため、自動再充填は始まりません。ただし、収納したシールドは自動展開時もゼロから充填されます。過熱で発生器が爆発し、艦を失うおそれがあります。','／巡洋戦艦':'／バトルクルーザー','歩行機降下バージ':'ウォーカー降下バージ','LAAT/c 歩行機輸送':'LAAT/c ウォーカー輸送','センチネル級揚陸艇':'センチネル級上陸艇','AT-AT 全地形装甲トランスポート':'AT-AT 全地形対応装甲トランスポート','AT-ST 全地形偵察トランスポート':'AT-ST 全地形対応偵察トランスポート','AT-RT 全地形偵察トランスポート':'AT-RT 全地形対応偵察トランスポート','AT-TE 全地形戦術攻撃トランスポート':'AT-TE 全地形対応戦術攻撃兵器','74-Z スピーダーバイク':'74-Z スピーダー・バイク','OG-9 ホームワールド・スパイダー・ドロイド':'OG-9 ホーミング・スパイダー・ドロイド','IG-227 ヘイルファイア級ドロイド戦車':'IG-227 ヘイルファイア級ドロイド・タンク','T2-B 反重力戦車':'T2-B リパルサー・タンク','TX-130 ホバータンク':'TX-130 ファイター・タンク','トラクタービーム管制装置（ISD':'トラクター・ビーム管制装置（ISD','トラクター・ビーム投射機':'トラクター・ビーム投射装置','（歩行機中隊）':'（ウォーカー中隊）','円筒形の超空間航行装置':'円筒形のハイパースペース航行装置','超空間の航路を計算':'ハイパースペースの航路を計算','弩級艦向け':'ドレッドノート向け','航法が足りないと跳躍できません':'航法が足りないとジャンプできません','跳躍に必要な電力':'ジャンプに必要な電力','）。跳躍できません。制御':'）。ジャンプできません。制御','を牽引ビームで捕捉':'をトラクター・ビームで捕捉','：牽引ビームを解除':'：トラクター・ビームを解除','：牽引ビームで':'：トラクター・ビームで',
/* 2026-12-30 (user「艦名の言語が統一されてないのと開発時の名称がそのまま入ってる(R○○など)」「英語で揃えて」, docs/example-names-2026-12-30.md) the numbers of drawings, dates and file names */'アクラメイターI級 強襲揚陸艦 R80':'Acclamator I-class Assault Ship','ゴラン M3185 シールドゲート・ステーション R79':'Golan M3185 Shield Gate Station','プロカセイター級':'プロカーセイター級','レキューザント級の艦首下の固定砲架。上段2門・下段2門の砲身を持ち、艦首方向へ撃つ（R24 図面 43）。':'レキューザント級の艦首下の固定砲架。上段2門・下段2門の砲身を持ち、艦首方向へ撃つ。','R24 図面 55F の小型球状砲塔に点防御の軽ターボレーザー3門を収める（2026-12-17）。':'小型の球状砲塔に点防御の軽ターボレーザー3門を収める。','旋回砲塔に4門×70 TT（25番の舷側4連装とは別）。':'旋回砲塔に4門×70 TT（舷側の4連装とは別の砲）。','添付arquitens_turret.stlの砲塔本体を使い、左右の大きな円形砲基部に縦2門ずつを載せる中型砲塔。最新の参考写真に合わせた長さ・太さの4門×500 GT':'左右の大きな円形砲基部に縦2門ずつを載せる中型砲塔。4門×500 GT','既存のISD 8連装モデルの形状を保ち、参考画像を基準に寸法だけを調整。8門×40 TT':'ISD II の艦橋脇に並ぶ主砲。8門×40 TT','既存のDBY-827モデルの形状を保ち、参考画像を基準に寸法だけを調整。2門×70 TT':'ヴェネター級の主砲。2門×70 TT','175TT砲室の形状を参考写真の比率で拡大した超重砲塔。2門×720TT。':'175TT 2連装の砲室を大きくした超重砲塔。2門×720TT。','出力比ではなく写真の寸法基準を使う。':'','太く長い砲身を持つ960TTの単装イオン砲（2026-12-27）。':'太く長い砲身を持つ960TTの単装イオン砲。','艦の一部だけを球形のシールドで覆う発生器（2026-11-29）。':'艦の一部だけを球形のシールドで覆う発生器。','（2026-11-24、旧「着陸脚」）':''});
const renamedRE=new RegExp(Object.keys(RENAMED).map(escapeRE).join('|'),'g');
// The drawing numbers that the parts of the bundled designs were given while they were made (兵装集 S04, B02｜, R56 ...). Only in front of or after the words those designs
// have, so a number the player put in a part's name stays.
const CODES=[[/（兵装集 S\d\d(?:・S\d\d)*）/g,''],[/・兵装集 S\d\d(?=）)/g,''],[/R24 (?:図面 )?\d\d。/g,''],[/級(Ⅰ型|Ⅱ型)?・艦橋 R\d\d/g,'級$1・艦橋'],
 [/[BCFHR]\d\d｜(?=上部航法室|左右の機器ラック|点検用中継器架|背面整備ハッチ|天蓋航法機器|中央指揮室と排熱板|三連開口と左右機器層|前面奥壁・|低背通信機列|低架の横桁型管制器|牽引ビーム管制器Ⅱ|塔後面上端の排熱板|後部冷却器と放熱板|ISD-72x と局点発生器|ドームの環状座|八脚開放架と環状座|複合センサードームと局点発生器|標的追跡ドームと埋込座)/g,''],
 [/(?<![A-Za-z0-9\-])[CR]\d\d (?=指揮回線予備・|航空管制・艦橋|艦隊通信・|航法測距センサー|前部・艦橋|塔頂・艦橋|艦首電測受信器|(?:艦首)?指向アンテナ・|超空間通信用・|艦隊監視・艦橋)/g,'']];
const codeRE=/[A-Z]\d\d/;
function today(s){s=s.replace(renamedRE,k=>RENAMED[k]);if(codeRE.test(s))for(const [re,to]of CODES)s=s.replace(re,to);return s;}
// The names of ships, craft and vehicles are in English in the Japanese game too. FORMER_NAMES: what the bundled designs were handed over as, where data/examples/names.json
// says another; a fleet, a mission or a planned load saved before keeps the old one, which reads as today's in both languages. TYPE_NAMES: the game's own types and the names of
// planned loads, in Japanese in the tables. Both only where the name stands as a label (alone, or before a bracket, a count or 中隊): in a sentence the Japanese one stays,
// and so does a longer name the player typed.
const FORMER_NAMES=Object.freeze({'軌道エレベータの駅':'Orbital Elevator Station','軌道エレベータの柱':'Orbital Elevator Column','軌道エレベータの昇降機':'Orbital Elevator Car','アクラメイターI級 強襲揚陸艦 R80':'Acclamator I-class Assault Ship','ブレードウィング':'Blade Wing','BTL-A4 Y-wing (Rebel Alliance)':'BTL-A4 Y-wing','C-9979 上陸艇':'C-9979 Landing Craft','コンペラー級スター・クルーザー':'Compellor-class Star Cruiser','コンソリデーター級':'Consolidator-class Assault Ship','ドミネーター級スター・デストロイヤー':'Dominator-class Star Destroyer','Dreadnought-class Heavy Cruiser (TIE/ln)':'Dreadnought-class Heavy Cruiser (Empire)','Dreadnought-class Heavy Cruiser (V-wing)':'Dreadnought-class Heavy Cruiser (Republic)','ドロッホ級移乗艇':'Droch-class Boarding Craft','ガンマ級強襲輸送艇':'Gamma-class Assault Transport','ゴラン M3185 シールドゲート・ステーション R79':'Golan M3185 Shield Gate Station','ゴザンティ級クルーザー｜帝国仕様':'Gozanti-class Cruiser (Empire)','地上シールド装置':'Ground Shield Generator','HMPドロイド・ガンシップ':'HMP Droid Gunship','Immobilizer 418（インターディクター級）':'Immobilizer 418-class Interdictor Cruiser','インペラー級フリートキャリア':'Impellor-class Fleet Carrier','Shuttle with Interior':'Passenger Shuttle','デルタ級JV-7シャトル':'Delta-class JV-7 Shuttle','カッパ級シャトル':'Kappa-class Shuttle','クワット軍港・管制塔と動力部':'Kuat Naval Harbor, Control Tower and Power Plant','クワット軍港・係留リング（大型艦）':'Kuat Naval Harbor, Mooring Ring (Large Ships)','クワット軍港・係留リング（中型艦）':'Kuat Naval Harbor, Mooring Ring (Medium Ships)','クワット軍港・係留リング（最大級）':'Kuat Naval Harbor, Mooring Ring (Greatest Ships)','造船リングのシールドゲート':'Shipyard Ring Shield Gate','LAAT/c 低空強襲輸送艇・車両型':'LAAT/c Low Altitude Assault Transport (Carrier)','LAAT/i 低空強襲輸送艇':'LAAT/i Low Altitude Assault Transport','LAAV/i 軽大気圏強襲艇':'LAAV/i Light Atmospheric Assault Vehicle','ラムダ級T-4aシャトル':'Lambda-class T-4a Shuttle','MC70スター・クルーザー':'MC70 Star Cruiser','モン・モスマ（インペリアルII級、重力井戸内蔵）':'Imperial II-class Star Destroyer (Mon Mothma)','Nebulon-B Escort Frigate (Rebel)':'Nebulon-B Escort Frigate (New Republic)','Nebulon-B Escort Frigate (Imperial)':'Nebulon-B Escort Frigate (Empire)','ニュー級攻撃シャトル':'Nu-class Attack Shuttle','ロー級輸送シャトル':'Rho-class Transport Shuttle','センチネル級上陸艇':'Sentinel-class Landing Craft','シーシピード級輸送シャトル':'Sheathipede-class Transport Shuttle','SPHA Self-Propelled Heavy Artillery (Railgun)':'SPHA Self-Propelled Heavy Artillery (Railcannon)','T2C Self-propelled Gun (Railgun)':'T2C Self-propelled Gun (Railcannon)','シータ級AT-AT降下バージ':'Theta-class AT-AT Barge','ゼータ級戦術輸送艇':'Zeta-class Tactical Transport','地上シールドゲートステーション':'Ground Shield Generator','Lucrehulk-class Droid Control Ship':'Lucrehulk-class Battleship'});
const TYPE_NAMES=Object.freeze({'AT-AT 全地形対応装甲トランスポート':'AT-AT All Terrain Armored Transport','AT-ST 全地形対応偵察トランスポート':'AT-ST All Terrain Scout Transport','74-Z スピーダー・バイク':'74-Z Speeder Bike','AT-TE 全地形対応戦術攻撃兵器':'AT-TE All Terrain Tactical Enforcer','SPHA 自走式重砲':'SPHA Self-Propelled Heavy Artillery','AT-RT 全地形対応偵察トランスポート':'AT-RT All Terrain Recon Transport','BARC スピーダー':'BARC Speeder','MTT 大型兵員輸送車':'MTT Multi-Troop Transport','MTT 兵員輸送車':'MTT Multi-Troop Transport','AAT 装甲強襲戦車':'AAT Armored Assault Tank','IG-227 ヘイルファイア級ドロイド・タンク':'IG-227 Hailfire-class Droid Tank','OG-9 ホーミング・スパイダー・ドロイド':'OG-9 Homing Spider Droid','LM-432 クラブ・ドロイド':'LM-432 Crab Droid','ドロイデカ':'Droideka','DSD1 ドワーフ・スパイダー・ドロイド':'DSD1 Dwarf Spider Droid','AT-AP 全地形対応攻撃ポッド':'AT-AP All Terrain Attack Pod','AV-7 対車両砲':'AV-7 Anti-vehicle Artillery Cannon','TX-130 ファイター・タンク':'TX-130 Saber-class Fighter Tank','A6 ジャガーノート':'HAVw A6 Juggernaut','T-47 エアスピーダー':'T-47 Airspeeder','T2-B リパルサー・タンク':'T2-B Repulsor Tank','カイ級重降下艇':'Chi-class Heavy Dropship','LAAT/i 強襲ガンシップ':'LAAT/i Gunship','LAAT/i ガンシップ':'LAAT/i Gunship','LAAT/c 車両輸送ガンシップ':'LAAT/c Vehicle Gunship','LAAT/c ウォーカー輸送隊':'LAAT/c Walker Transport Wing','LAAT/c ウォーカー輸送':'LAAT/c Walker Transport','ラムダ級シャトル':'Lambda-class Shuttle','ラムダ級連絡シャトル':'Lambda-class Shuttle','ラムダ級':'Lambda-class','ウォーカー降下バージ（単機用）':'Walker Barge (Single Walker)','ウォーカー降下バージ':'Walker Barge','シータ級降下バージ':'Theta-class Barge','ゼータ級輸送艇':'Zeta-class Transport','ヴァルチャー級ドロイド戦闘機':'Vulture-class Droid Starfighter','ドロイド・トライファイター':'Droid Tri-Fighter','ハイエナ級ドロイド爆撃機':'Hyena-class Droid Bomber','TIE/ln 制宙戦闘機':'TIE/ln Space Superiority Fighter','Xウイング':'X-wing','X-ウイング':'X-wing','Yウイング':'Y-wing','Aウイング':'A-wing','Bウイング':'B-wing','Uウイング':'U-wing','Vウイング':'V-wing','アリージャンス級':'Allegiance-class','インペリアルI級':'Imperial I-class','インペリアルII級':'Imperial II-class','インペリアル級':'Imperial-class','ヴェネター級':'Venator-class','ドレッドノート級重クルーザー':'Dreadnought-class Heavy Cruiser','ネビュロンB':'Nebulon-B','エグゼクター級':'Executor-class','ミュニフィセント級':'Munificent-class','レキューザント級':'Recusant-class','プロヴィデンス級':'Providence-class','ルクレハルク級':'Lucrehulk-class','レイダー級':'Raider-class','センチネル級':'Sentinel-class','オナガー級':'Onager-class'});
const labelRE=names=>new RegExp('(?<![A-Za-z0-9/\\-\\u3041-\\u309f\\u30a0-\\u30fa\\u30fc-\\u30ff\\u4e00-\\u9fff]|[^団] )(?:'+Object.keys(names).sort((a,b)=>b.length-a.length).map(escapeRE).join('|')+')(?=$|[（「」）×・、：｜／]|(?:迎撃機|戦闘機)?(?:中隊|小隊|隊$|隊（)| (?:[×·・（(—|]|第?\\d|連絡隊|輸送隊$))','g'),formerRE=labelRE(FORMER_NAMES),typeRE=labelRE(TYPE_NAMES);
const named=s=>s.replace(formerRE,(k,i)=>!/[。！？]/.test(s)||s[i-1]==='「'&&s[i+k.length]==='」'?FORMER_NAMES[k]:k),labelled=s=>/[。！？]/.test(s)?s:s.replace(typeRE,k=>TYPE_NAMES[k]);
// The English catalog (js/lang-en.js, ~0.9 MB) is only fetched by the page when English is chosen; in Japanese the
// page starts without it and it is loaded the first time the player switches. The lookup tables are built from
// whichever catalog is present and rebuilt once if it arrives later.
let preparedFor=null,exact={},terms={},patterns=[],termRE=null;
function prepare(){
 if(preparedFor===root.KS_EN)return;preparedFor=root.KS_EN;
 const catalog=root.KS_EN||{};exact={...catalog.messages,...TYPE_NAMES};terms={...catalog.terms,...TYPE_NAMES};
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
const shownMemo=new Map(),latin=/[A-Za-z]{3}/;
function t(value){let raw=String(value??'');const kana=hasJapanese.test(raw);if(!kana&&!latin.test(raw))return raw;
 if(language==='ja'){let v=shownMemo.get(raw);if(v===undefined){v=named(today(raw));if(kana)v=labelled(v);if(shownMemo.size>=4096)shownMemo.clear();shownMemo.set(raw,v);}return v;}
 raw=named(raw);if(!hasJapanese.test(raw))return raw;const s=today(raw);if(cache.has(s))return cache.get(s);const out=english(s);if(cache.size>=4096)cache.clear();cache.set(s,out);return out;}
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
// A stored name in a field to type in: in Japanese as the screen writes it (no drawing numbers, the bundled designs by their names of today). Nothing is stored until the player types.
const field=s=>language==='ja'?t(s):String(s??'');
root.KSI18n={t,field,english,today,setLanguage,localize,sourceText,sourceHTML,canvas,refresh,get language(){return language;},get locale(){return language==='en'?'en-US':'ja-JP';}};
if(root.document){
 const init=()=>{
  if(root.MutationObserver)observer=new root.MutationObserver(records=>{observer.disconnect();const nodes=new Set();for(const r of records){if(r.type==='childList')for(const n of r.addedNodes)nodes.add(n);else nodes.add(r.target);}for(const n of nodes)if(n.isConnected)localize(n);watch();});
  root.document.addEventListener('change',e=>{if(e.target.matches?.('[data-language]'))setLanguage(e.target.value);});refresh();if(language==='en'&&!root.KS_EN)apply();
 };
 if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',init,{once:true});else init();
 root.addEventListener('storage',e=>{if(e.key===storageKey&&supported.has(e.newValue)){language=e.newValue;cache.clear();apply();}});
}
})(typeof window==='undefined'?globalThis:window);
