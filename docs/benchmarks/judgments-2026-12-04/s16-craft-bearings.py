# Share of approach bearings (4000 on a Fibonacci sphere) whose proximity burst, at the fuse radius from the craft's centre, lies inside the
# shield shell, old and new. Input: the table s16-craft-measure.cjs prints (argv[1]).
import math,sys
rows=[l.split('\t') for l in open(sys.argv[1]).read().strip().split('\n')[1:-1]]
N=4000;g=math.pi*(3-math.sqrt(5));dirs=[]
for i in range(N):
    y=1-2*(i+.5)/N;r=math.sqrt(1-y*y);t=g*i;dirs.append((math.cos(t)*r,y,math.sin(t)*r))
print('craft\tshieldMax\tf\tburst\tinside old\tinside new\tchange')
for r in rows:
    k,sm,ln,cc,hf,old,new,f,fuse,body,burst=r[:11]
    o=[float(v) for v in old.split('/')];n=[float(v) for v in new.split('/')];R=float(fuse)
    fi=lambda s:sum(1 for d in dirs if math.hypot(R*d[0]/s[0],R*d[1]/s[1],R*d[2]/s[2])<1)/N
    a,b=fi(o),fi(n);print(f"{k}\t{sm}\t{f}\t{burst}\t{a:.3f}\t{b:.3f}\t{b-a:+.3f}")
