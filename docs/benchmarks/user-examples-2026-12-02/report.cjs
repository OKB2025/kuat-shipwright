// The user's report (after) against the fleet table, every ship that has a row: mass, top speed, reactor power. usage: node report.cjs <repo> <out>
const fs=require('fs'),z=require('zlib'),cp=require('child_process');const [root,out]=process.argv.slice(2);
const m=JSON.parse(fs.readFileSync(root+'/assets/source/user-examples-2026-12-02/manifest.json','utf8')),rep=JSON.parse(z.gunzipSync(fs.readFileSync(root+'/'+m.report.file)));
const D=new Function(fs.readFileSync(root+'/data/fleet.js','utf8')+';return YardFleetData')().designs,rel=(a,b)=>a===b?0:Math.abs(a/b-1);
const rows=[],none=[];for(const s of rep.ships){const d=D[s.id];if(!d){none.push(s.id);continue;}const a=s.after;
 rows.push({id:s.id,changed:!!s.changed,massT:[d.info.mass,a.massT,rel(d.info.mass,a.massT)],topSpeedMps:[d.p.maxSpeed,a.propulsion?.terminalSpeedMps,a.propulsion?rel(d.p.maxSpeed,a.propulsion.terminalSpeedMps):null],reactorW:[d.p.power*1e25,a.reactorPowerW,rel(d.p.power*1e25,a.reactorPowerW)],nozzles:a.propulsion?[a.propulsion.workingNozzles,a.propulsion.nozzleCount]:null,brokenLinks:[a.thermal?.brokenHeatLinks,a.thermal?.brokenPowerLinks]});}
const worst=k=>rows.reduce((w,r)=>r[k][2]!=null&&r[k][2]>w[1]?[r.id,r[k][2]]:w,['-',0]);
const res={commit:cp.execSync(`git -C ${root} rev-parse HEAD`).toString().trim(),ships:rows.length,noFleetRow:none,worst:{massT:worst('massT'),topSpeedMps:worst('topSpeedMps'),reactorW:worst('reactorW')},rows};
fs.writeFileSync(out+'/report-compare.json',JSON.stringify(res,null,1));console.log(JSON.stringify({commit:res.commit,ships:res.ships,noFleetRow:none,worst:res.worst}));
for(const r of rows)if(r.massT[2]>1e-9||r.topSpeedMps[2]>1e-6||r.reactorW[2]>1e-6)console.log('OFF',r.id,r.massT[2],r.topSpeedMps[2],r.reactorW[2],r.reactorW.slice(0,2).join(' / '));
