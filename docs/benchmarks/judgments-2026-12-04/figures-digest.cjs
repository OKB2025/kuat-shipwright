// Digests of every recorded example with the checkout at argv[2]; diffs against tests/helpers/example-figures.json of argv[2]; writes argv[3]/{digests,diffs}.json.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');const [root,out]=process.argv.slice(2);
const {figuresDigest,figuresDiff}=require(path.join(root,'tests/helpers/figures-digest.cjs')),context=vm.createContext({console:{log(){},warn(){},error(){}}});
for(const file of ['data/reference.js','data/imperial2.js','data/user-examples.js','data/fleet.js','js/core.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
const C=vm.runInContext('Core',context),recorded=JSON.parse(fs.readFileSync(path.join(root,'tests/helpers/example-figures.json'),'utf8')).ships,digests={},diffs={};
for(const key of Object.keys(recorded)){const t=Date.now(),s=C.buildDesign(key);C.syncCompartments(s);C.remount(s);C.syncCompartments(s);const d=figuresDigest(C.computeStats(s));digests[key]=d;diffs[key]=figuresDiff(recorded[key],d);
 fs.writeFileSync(path.join(out,'digests.json'),JSON.stringify(digests));fs.writeFileSync(path.join(out,'diffs.json'),JSON.stringify(diffs,null,1));console.info(key,Date.now()-t,'ms',diffs[key].length,'diffs');}
console.info('DONE');
