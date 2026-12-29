// battery: matchups x sides x distances x cfg. node bat.cjs cfgs dists [names] > jobs. Cfg: which of (first,second faction) has a staff.
const e='empire',M={
er1:['e',[['imperial2'],['victory'],['vindicator']],'r',[['republic_sd'],['republic_sd'],['venator'],['venator'],['arquitens_republic','arquitens_republic']]],
er2:['e',[['imperial'],['vindicator'],['arquitens_546','arquitens_546']],'r',[['republic_sd'],['venator'],['venator'],['arquitens_republic']]],
ec1:['e',[['imperial2'],['imperial'],['victory'],['vindicator']],'c',[['providence'],['munificent','munificent'],['recusant'],['recusant']]],
ec2:['e',[['imperial2'],['victory'],['vindicator','vindicator']],'c',[['providence'],['munificent','munificent','munificent'],['recusant']]],
rc1:['r',[['republic_sd'],['venator'],['venator'],['acclamator'],['arquitens_republic','arquitens_republic']],'c',[['providence'],['munificent','munificent'],['recusant'],['recusant']]],
rc2:['r',[['venator'],['venator'],['acclamator']],'c',[['providence'],['munificent','munificent'],['recusant']]],
en1:['e',[['imperial2'],['imperial2'],['imperial'],['vindicator','arquitens_546']],'n',[['mon_mothma'],['mon_mothma'],['nebula']]],
en2:['e',[['imperial2'],['victory'],['vindicator']],'n',[['mon_mothma'],['nebulon_b','nebulon_b'],['cr90','hammerhead','dp20']]]};
const [,,,,,,stx]=process.argv;/* stance of the first faction */
const cf=process.argv[2].split(','),ds=process.argv[3].split(','),nm=(process.argv[4]||Object.keys(M).join()).split(','),sd=(process.argv[5]||'0').split(',');
for(const d of ds)for(const c of cf)for(const n of nm)for(const z of sd)for(const sw of [0,1]){const m=M[n],[fa,A,fb,B]=sw?[m[2],m[3],m[0],m[1]]:m;console.log(JSON.stringify({n:n+(sw?'~':''),fa,A,fb,B,sa:+c[sw],sb:+c[1-sw],cfg:c+(stx?stx[0]:''),...(stx?{[sw?'stb':'sta']:stx}:{}),seed:1,z:+z,d:+d,T:900,wall:200000}));}
