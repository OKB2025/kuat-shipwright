// 2026-12-28 (docs/small-user-examples-2026-12-28.md): data/user-examples.js holds each design the user handed over as its gzipped source and unpacks it when asked. The tools and tests that load it must see the designs
// as before, character for character, and no file of the repository may come near the 100 MB that GitHub refuses (it would stop every push).
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict'),{test}=require('node:test');
const root=path.resolve(process.env.KS_TEST_ROOT||path.join(__dirname,'..')),read=f=>fs.readFileSync(path.join(root,f),'utf8'),source=read('data/user-examples.js'),manifest=JSON.parse(read('assets/source/examples/manifest.json')).designs;
const load=(text=source)=>vm.runInNewContext(text+'\nUSER_EXAMPLES',{});// a bare context, as the tools make: no atob, TextDecoder or zlib
test('every design comes out as the user\'s file, character for character',()=>{
 const E=load();assert.deepEqual(Object.keys(E).sort(),Object.keys(manifest).sort());assert.ok(Object.isFrozen(E));
 for(const [key,m] of Object.entries(manifest)){const text=E[key];assert.equal(typeof text,'string');assert.ok(text===zlib.gunzipSync(fs.readFileSync(path.join(root,m.file))).toString('utf8'),key);assert.ok(E[key]===text);}
});
test('its unpacking reads all that gzip can write, and refuses a damaged design',()=>{
 const own=/const USER_EXAMPLES=\(\(\)=>\{const unpack=([\s\S]*?),packed=\{/.exec(source)[1],unpack=vm.runInNewContext('('+own+')',{}),give=(text,options)=>unpack(zlib.gzipSync(text,options).toString('base64'));
 const noise=Array.from({length:70000},(_,i)=>String.fromCharCode(32+Math.imul(i+7,2654435761)%89+(i%5?0:40))).join(''),texts={'nothing':'','one letter':'a','Japanese and a sign of two units':'帝国級スター・デストロイヤー é 𝕊 '.repeat(5000),'one letter many times':'x'.repeat(300000),noise};
 for(const [what,text] of Object.entries(texts))for(const options of [{level:9},{level:1},{level:0},{strategy:zlib.constants.Z_FIXED},{strategy:zlib.constants.Z_HUFFMAN_ONLY}])assert.ok(give(text,options)===text,what+' '+JSON.stringify(options));
 const z=zlib.gzipSync(noise);assert.throws(()=>unpack(z.subarray(0,z.length>>1).toString('base64')));assert.throws(()=>unpack(Buffer.from('no gzip').toString('base64')));
});
test('no file comes near the size that GitHub refuses',()=>{
 const big=[],walk=d=>{for(const e of fs.readdirSync(path.join(root,d),{withFileTypes:true})){const f=d+'/'+e.name;if(e.isDirectory())walk(f);else if(e.isFile()){const n=fs.statSync(path.join(root,f)).size;if(n>80e6)big.push(f+' '+n);}}};for(const d of ['data','assets','js','tests','scripts'])walk(d);assert.deepEqual(big,[]);
});
