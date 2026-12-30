#!/usr/bin/env node
'use strict';
// 2026-12-30 (user「前半分まるっと格納庫にすれば前方の細かい区画分けなんか必要ないのでは？」, docs/coarse-zones-2026-12-30.md)
// Puts the coarse division of the examples (scripts/coarse-zones-2026-12-30.json: the zones and what the holds are filled with) on their present source files. For use again when another change has replaced one of them.
//   node scripts/coarse-zones.cjs <key>...    then run build-user-examples.cjs and refresh-examples.cjs --keys
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),zlib=require('node:zlib'),{execFileSync}=require('node:child_process'),root=path.resolve(__dirname,'..'),PLAN=require('./coarse-zones-2026-12-30.json');
for(const key of process.argv.slice(2)){
 const p=PLAN[key];if(!p)throw Error('no division for '+key);const d=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(root,'assets/source/examples',key+'.json.gz'))));
 Object.assign(d,p);delete d.structuralMaterial;const f=path.join(os.tmpdir(),'ks-zones-'+key+'-'+process.pid+'.json');fs.writeFileSync(f,JSON.stringify(d));try{execFileSync(process.execPath,[path.join(__dirname,'build-user-examples.cjs'),'--add',key,f],{stdio:'inherit'});}finally{fs.unlinkSync(f);}
}
