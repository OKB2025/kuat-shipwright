#!/usr/bin/env node
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
function updated(root){
 const file=path.join(root,'index.html'),html=fs.readFileSync(file,'utf8'),pattern=/window\.KS_FILES=(\{[^\n]*\});/,m=html.match(pattern);if(!m)throw Error('Missing source manifest');
 const manifest=JSON.parse(m[1]);manifest.preload='js/asset-cache.js';const names=[manifest.preload,...manifest.data,...['core','gfx','engine','app'].map(k=>manifest[k])];
 manifest.sizes={};manifest.hashes={};for(const name of names){const bytes=fs.readFileSync(path.join(root,name));manifest.sizes[name]=bytes.length;manifest.hashes[name]=crypto.createHash('sha256').update(bytes).digest('hex');}
 const cacheHash=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'js/asset-cache.js'))).digest('hex').slice(0,12);
 const languageHash=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'js/lang-en.js'))).digest('hex').slice(0,10);
 const translatorPattern=/(<script\b[^>]*\bsrc=")js\/i18n\.js(?:\?v=[a-f0-9]+)?(?=")/,translatorHash=translatorPattern.test(html)?crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'js/i18n.js'))).digest('hex').slice(0,10):'';/* 2026-12-26: the tag was written by hand and had gone stale */
 const stylePattern=/(<link\b[^>]*\bhref=")js\/design-ui\.css(?:\?v=[a-f0-9]+)?(?=")/,styleHash=stylePattern.test(html)?crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'js/design-ui.css'))).digest('hex').slice(0,12):'';
 return html.replace(pattern,'window.KS_FILES='+JSON.stringify(manifest)+';').replace(/(<script\b[^>]*\bsrc=")js\/asset-cache\.js(?:\?v=[a-f0-9]+)?(?=")/,'$1js/asset-cache.js?v='+cacheHash).replace(translatorPattern,'$1js/i18n.js?v='+translatorHash).replace(/window\.KS_ROOM_SRC="js\/room\.js\?v=[a-f0-9]+"/,()=>'window.KS_ROOM_SRC="js/room.js?v='+crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'js/room.js'))).digest('hex').slice(0,10)+'"').replace(/window\.KS_EN_SRC="js\/lang-en\.js\?v=[a-f0-9]+"/,'window.KS_EN_SRC="js/lang-en.js?v='+languageHash+'"').replace(stylePattern,'$1js/design-ui.css?v='+styleHash);
}
if(require.main===module){const root=path.resolve(__dirname,'..'),file=path.join(root,'index.html'),next=updated(root);if(process.argv.includes('--check')){if(next!==fs.readFileSync(file,'utf8')){console.error('Source manifest is stale');process.exitCode=1;}}else{fs.writeFileSync(file,next);console.log('Updated verified source download manifest');}}
module.exports={updated};
