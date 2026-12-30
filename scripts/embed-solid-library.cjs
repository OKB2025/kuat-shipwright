'use strict';
// #191 (2026-12-26, the order of the calculation work, put into words by Claude and allowed by the user: 「#191として、設計の「重なりを除いた体積」と「外に出ている面」の計算をManifoldにまとめる」): puts the solid library Manifold (npm package manifold-3d, Apache-2.0) into js/core.js.
//   node scripts/embed-solid-library.cjs <unpacked package directory>            writes the block between the two marks at the top of js/core.js and the licence file
//   node scripts/embed-solid-library.cjs <unpacked package directory> --check    says whether the block is that of the package (exit code 1: it is not)
// Core is run synchronously by the page, the Workers and several hundred tests and scripts, each of which reads js/core.js by itself. So the library is inside that file, and is made ready synchronously
// at its first use. The package's own loader (manifold.js) is an ES module that is ready only later; it is changed at the places listed below and nowhere else, which the block's head says too.
const fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..'),BEGIN='/* solid library: begin',END='/* solid library: end */';
// What of the block is no part of the package: how the library is made and dropped. tests/solids-2026-12-26.cjs compares it with js/core.js (the package itself is not in the repository).
function tail(){return `let made=null,compiled=null;
// A plain decoder: the bare contexts of the tests have no atob.
function bytes(){const at=new Uint8Array(128),abc='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';for(let i=0;i<64;i++)at[abc.charCodeAt(i)]=i;const pad=WASM.endsWith('==')?2:WASM.endsWith('=')?1:0,out=new Uint8Array(WASM.length/4*3-pad);
 for(let i=0,o=0;i<WASM.length;i+=4){const v=at[WASM.charCodeAt(i)]<<18|at[WASM.charCodeAt(i+1)]<<12|at[WASM.charCodeAt(i+2)]<<6|at[WASM.charCodeAt(i+3)];out[o++]=v>>16;if(o<out.length)out[o++]=v>>8&255;if(o<out.length)out[o++]=v&255;}return out;}
return {
 // The library, made at the first call. Throws where the program cannot be compiled at once.
 get(){if(!made){compiled=compiled||new WebAssembly.Module(bytes());const m=Module({compiled});m.setup();made=m;}return made;},
 // After a failure in use (no memory left, a trap): the next get makes it anew.
 drop(){made=null;},
 // How much room it has taken, bytes.
 size(){return made?.HEAPU8?.length||0;},
 // A page may compile the program beforehand, off its own thread: some browsers refuse to compile a program of this size at once there.
 async prepare(){if(!compiled&&!made){const m=await WebAssembly.compile(bytes());compiled=compiled||m;}return true;}
};})();
`;}
function block(dir){
 const meta=JSON.parse(fs.readFileSync(path.join(dir,'package.json'),'utf8'));let glue=fs.readFileSync(path.join(dir,'manifold.js'),'utf8');const wasm=fs.readFileSync(path.join(dir,'manifold.wasm'));
 if(meta.name!=='manifold-3d'||meta.license!=='Apache-2.0')throw Error('not the package manifold-3d: '+meta.name+' '+meta.license);
 const swap=(from,to,times=1)=>{const n=glue.split(from).length-1;if(n!==times)throw Error(`the loader has ${n} instead of ${times} of: ${from}`);glue=glue.split(from).join(to);};
 swap('export default Module;','');
 swap('async function Module(moduleArg={})','function Module(moduleArg={})');
 swap('var ENVIRONMENT_IS_NODE=globalThis.process?.versions?.node&&globalThis.process?.type!="renderer";if(ENVIRONMENT_IS_NODE){const{createRequire}=await import("node:module");var require=createRequire(import.meta.url)}','var ENVIRONMENT_IS_NODE=false;');
 swap('import.meta.url','""',2);
 swap('wasmExports=await (createWasm());','wasmExports=applySignatureConversions(new WebAssembly.Instance(Module["compiled"],getWasmImports()).exports);assignWasmExports(wasmExports);updateMemoryViews();');
 swap('HEAPU8=new Uint8Array(b);','Module.HEAPU8=HEAPU8=new Uint8Array(b);');/* its room can be measured (size) */
 if(/[^\x00-\x7f]/.test(glue)||glue.includes('</script'))throw Error('the loader has characters that the block cannot hold');
 return `${BEGIN}. Manifold ${meta.version} (npm manifold-3d, https://github.com/elalish/manifold), Apache License 2.0: assets/licenses/manifold-LICENSE.txt. Written by scripts/embed-solid-library.cjs; not edited by hand.
   Changed from the package: its loader manifold.js is a plain function that is ready at once (no export, no import of node:module, no import.meta, the compiled program is handed in, its memory can be measured); manifold.wasm is unchanged, as base64. */
const SolidLibrary=(()=>{'use strict';
const WASM='${wasm.toString('base64')}';
${glue.trim()}
${tail()}${END}
`;
}
function place(source,made){const a=source.indexOf(BEGIN);if(a<0)return made+source;const b=source.indexOf(END,a);if(b<0)throw Error('js/core.js: the end mark of the solid library is missing');return source.slice(0,a)+made+source.slice(b+END.length+1);}
if(require.main===module){
 const [dir,flag]=process.argv.slice(2);if(!dir||flag&&flag!=='--check'){console.error('usage: node scripts/embed-solid-library.cjs <unpacked manifold-3d package> [--check]');process.exit(2);}
 const file=path.join(ROOT,'js/core.js'),licence=path.join(ROOT,'assets/licenses/manifold-LICENSE.txt'),text=fs.readFileSync(path.join(dir,'LICENSE'),'utf8'),source=fs.readFileSync(file,'utf8'),next=place(source,block(dir));
 if(flag==='--check'){const same=next===source&&fs.existsSync(licence)&&fs.readFileSync(licence,'utf8')===text;console.log(same?'the solid library is that of the package':'the solid library differs from the package');process.exit(same?0:1);}
 fs.mkdirSync(path.dirname(licence),{recursive:true});fs.writeFileSync(licence,text);fs.writeFileSync(file,next);console.log(`js/core.js ${source.length} -> ${next.length} characters`);
}
module.exports={block,place,tail,BEGIN,END};
