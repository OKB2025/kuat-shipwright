// 2026-12-30 The fourth text review (「KUAT_JA_3a74793」; docs/text-review-4-2026-12-30.md): Japanese wording put in when a text is shown. The sources keep their words, so the English, the saved names and the battle stay as they are.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),src=read('js/i18n.js');
const open=(language,extra='')=>{const x=vm.createContext({navigator:{language}});if(language==='en-US')vm.runInContext(read('js/lang-en.js'),x);if(extra)vm.runInContext(extra,x);vm.runInContext(src,x);return vm.runInContext('KSI18n',x);};
const J=open('ja'),rows=[...src.slice(src.indexOf('const jaLabels='),src.indexOf('const jaMessageRE=')).matchAll(/^ \["((?:[^"\\]|\\.)*)","((?:[^"\\]|\\.)*)"\],?$/gm)].map(m=>[JSON.parse(`"${m[1]}"`),JSON.parse(`"${m[2]}"`)]);
test('every rule shows its text, and shown again it stays the same',()=>{
 assert.ok(rows.length>700);assert.equal(new Set(rows.map(r=>r[0])).size,rows.length);
 for(const [a,b]of rows){assert.equal(J.t(a),b);assert.equal(J.t(b),b,b);assert.deepEqual(b.match(/\{\d+\}/g),a.match(/\{\d+\}/g),a);}
});
test('a short label is only changed where it stands alone or after the name of who does it',()=>{
 assert.equal(J.t('T字を取る'),'丁字戦法');assert.equal(J.t('アクションカード：T字を取る'),'アクションカード：丁字戦法');for(const s of ['T字を取る艦','後方の砲艦','守っている艦','第1任務群：守る'])assert.equal(J.t(s),s);
 assert.equal(J.t('第2任務群：給油のため後方へ下がる'),'第2任務群：給油のため後退');
});
test('one thing has one name, on its label and in the notice of it',()=>{
 const app=read('js/app.js');for(const [s,to]of [['乱戦','近接戦闘'],['乱戦を好む','近接戦闘'],['後方の砲','支援砲兵'],['後方の砲を呼びました（約1分間）','支援砲兵を要請しました（約1分間）'],['第2大隊：後方の砲の目標を指定','第2大隊：支援砲兵の射撃目標を指定'],['指した所を取る','指定地点を取る'],['先頭の梯団で突入する','第1梯団として突入する'],['出る場所を選んでください','復帰地点を選んでください']])assert.equal(J.t(s),to);
 const E=open('en-US'),said=(K,name)=>{const m=app.match(/toast\(q && R\.playCard\(w, 0, q\.id\) \? (`[^`]*`)/)[1];return K.t(vm.runInNewContext(m,{q:{name},esc:String,T:K.t}));};assert.equal(said(J,'T字を取る'),'丁字戦法：実行します');assert.equal(said(E,'T字を取る'),'Cross the T: played');
 const st=app.match(/toast\(r\.ok \? (`艦隊：\$\{R\.STANCES[^`]*`)/)[1],line=K=>K.t(vm.runInNewContext(st,{k:'a',R:{STANCES:{a:{name:'攻撃',line:'見つけた敵の艦隊を破る'}}},T:K.t}));assert.equal(line(J),'艦隊：攻撃。捕捉した敵艦隊を撃破する');assert.equal(line(E),E.t('艦隊：攻撃。見つけた敵の艦隊を破る'));
 // a ship goes astern (後進), a vehicle backs (後退)
 const txt=ground=>vm.runInNewContext(app.match(/const trialThrottleText=(.*);/)[1],{trial:{ground}})(-.25);assert.equal(txt(false),'後進 25%');assert.equal(txt(true),'後退 25%');assert.equal(E.t('後進'),'Reverse');assert.equal((app.match(/\[low,'後進','back'\]/g)||[]).length,2);assert.match(app,/停止中に押すと後退/);
});
test('a name in a field to type in is not reworded',()=>{for(const s of ['T字を取る','ここに出る','作る物','Imperial I'])assert.equal(J.field(s),s);});
test('the English screen reads the sources as before',()=>{
 const E=open('en-US'),ja=/[\u3040-\u30ff\u3400-\u9fff]/;for(const s of ['T字を取る','補給へ下げる','降りる所'])assert.doesNotMatch(E.t(s),ja,s);
});
test('the shield left at which a ship can be boarded is that of the rules',()=>{
 const s='拿捕できるのは、戦闘不能・イオン被弾から再起動中・艦橋を失った敵艦か、シールドを失った敵艦です',core=read('js/core.js'),share=+core.match(/const BOARD\b[^]*?shieldMax:\s*([\d.]+)/)[1];
 assert.ok(core.includes(s));assert.ok(J.t(s).includes(`シールド残量が${Math.round(share*100)}%以下`));assert.ok(open('ja','const Rts={BOARD:{shieldMax:.4}};').t(s).includes('40%以下'));
});
test('the text on a battalion kept back names the column that the screen has',()=>{
 const app=read('js/app.js');assert.match(app,/\['fight', '戦う'/);for(const s of ['補給線を護衛する大隊です。「役割」で戦う側に移せます','予備の大隊です。「役割」で戦う側に移せます'])assert.match(J.t(s),/「役割」で「戦う」に変更できます$/);
});
