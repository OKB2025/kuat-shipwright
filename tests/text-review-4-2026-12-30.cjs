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
