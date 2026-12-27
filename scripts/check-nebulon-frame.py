#!/usr/bin/env python3
# Strength of the open framework of the Nebulon-B (docs/nebulon-b-2026-12-27.md) beside the Imperial ship's enclosed spine. The game itself no longer
# counts a ship's longitudinal strength; this compares the two by the material's figure of the former rule. Needs numpy.
#   python3 scripts/check-nebulon-frame.py [mass ahead of the framework, t] [its middle: x y z, m]
# Solid round members of the game's structural material with rigid joints; the aft end is held, the body ahead is one rigid mass. Lengths in pixels of
# the reference picture (k metres each): p from the stern, q down, h to starboard, as in the design's own drawing.
import sys
import numpy as np
k=300/3378;S=2.5e10;E=100*S  # S: K.sigma of js/core.js; E: assumed
D={'p0':1086,'p1':2028,'n':10,'T':(98,281),'C':(163,360),'B':(119,486),'r':{'T':12.4,'C':12.4,'B':11.4,'frame':8,'diag':8.6,'cross':7.4}}
def members():
    n=D['n'];ps=[D['p0']+(D['p1']-D['p0'])*i/n for i in range(n+1)];N=lambda c,s,i:(ps[i],D[c][1],s*D[c][0]);M=[]
    for c in 'TCB':
        for s in (1,-1): M+=[('縦通材',c,N(c,s,i),N(c,s,i+1)) for i in range(n)]
    for i in range(n+1):
        M+=[('枠','frame',N(c,1,i),N(c,-1,i)) for c in 'TC']
        for s in (1,-1): M+=[('枠','frame',N('T',s,i),N('C',s,i)),('枠','frame',N('C',s,i),N('B',s,i))]
    for i in range(n):
        e=i%2
        for s in (1,-1): M+=[('斜材','diag',N('T',s,i+e),N('C',s,i+1-e)),('斜材','diag',N('C',s,i+1-e),N('B',s,i+e))]
        for c in 'TC':
            m=((ps[i]+ps[i+1])/2,D[c][1],0)
            for s in (1,-1): M+=[('斜材','cross',N(c,s,i),m),('斜材','cross',m,N(c,s,i+1))]
    return M
def run(mf,cg,scale=None,bend=True):
    rad=dict(D['r'])
    if scale: rad.update(scale)
    N={};Pn=[]
    def nid(a):
        key=tuple(round(v,3) for v in a)
        if key not in N: N[key]=len(Pn);Pn.append([(a[0]-74)*k,(1318-a[1])*k,a[2]*k])
        return N[key]
    el=[(m[0],m[1],nid(m[2]),nid(m[3])) for m in members()];X=np.array(Pn);n=len(X);K=np.zeros((6*n,6*n));info=[]
    for nm,cl,a,b in el:
        r=rad[cl]*k;A=np.pi*r*r;I=np.pi*r**4/4;J=2*I;d=X[b]-X[a];L=np.linalg.norm(d);x=d/L;u=np.cross(x,[0,1,0] if abs(x[1])<.9 else [1,0,0]);u/=np.linalg.norm(u);w=np.cross(x,u);R=np.array([x,u,w]);G=E/2.6
        q=np.zeros((12,12));EA=E*A/L;GJ=G*J/L;e=E*I
        for i,s in((0,EA),(3,GJ)): q[i,i]=q[i+6,i+6]=s;q[i,i+6]=q[i+6,i]=-s
        for (v,t,sg) in((1,5,1),(2,4,-1)):
            q[v,v]=q[v+6,v+6]=12*e/L**3;q[v,v+6]=q[v+6,v]=-12*e/L**3
            for (t2) in(t,t+6): q[v,t2]=q[t2,v]=sg*6*e/L**2;q[v+6,t2]=q[t2,v+6]=-sg*6*e/L**2
            q[t,t]=q[t+6,t+6]=4*e/L;q[t,t+6]=q[t+6,t]=2*e/L
        T=np.kron(np.eye(4),R);ix=np.r_[6*a:6*a+6,6*b:6*b+6];K[np.ix_(ix,ix)]+=T.T@q@T;info.append((nm,cl,ix,q@T,A,I,r,L))
    aft=[i for i in range(n) if abs(X[i,0]-X[:,0].min())<1e-6];fore=[i for i in range(n) if abs(X[i,0]-X[:,0].max())<1e-6];mid=[i for i in range(n) if i not in aft and i not in fore]
    # reduce: free nodes + 6 of the rigid fore body about its own centre of mass
    c=np.array(cg);B=np.zeros((6*n,6*len(mid)+6))
    for m,i in enumerate(mid): B[6*i:6*i+6,6*m:6*m+6]=np.eye(6)
    o=6*len(mid)
    for i in fore:
        r=X[i]-c;B[6*i:6*i+3,o:o+3]=np.eye(3);B[6*i:6*i+3,o+3:o+6]=-np.array([[0,-r[2],r[1]],[r[2],0,-r[0]],[-r[1],r[0],0]]);B[6*i+3:6*i+6,o+3:o+6]=np.eye(3)
    Kr=B.T@K@B;out={}
    for name,dv in(('推力（押される）',[-1,0,0]),('逆推力（引かれる）',[1,0,0]),('下へ',[0,-1,0]),('上へ',[0,1,0]),('左へ',[0,0,-1]),('右へ',[0,0,1])):
        f=np.zeros(o+6);f[o:o+3]=np.array(dv)*mf*9.80665;U=B@np.linalg.solve(Kr,f);best=(1e99,)
        for nm,cl,ix,q,A,I,r,L in info:
            s=q@U[ix];N0=abs(s[0]);M0=max(np.hypot(s[4],s[5]),np.hypot(s[10],s[11]));st=N0/A+(M0*r/I if bend else 0);lim=S/max(st,1e-9);ax=S*A/max(N0,1e-9);cr=np.pi**2*E*I/L**2
            # squeezed members: share of the buckling load plus share of the bending strength; pulled ones: plain stress
            use=st/S if s[0]<=0 else max(st/S,N0/cr+M0*r/I/S);v=1/max(use,1e-12);eu=v if use>st/S else 1e99
            if v<best[0]:best=(v,nm,cl,'座屈' if eu<lim else '強さ',ax)
        out[name]=best
    A6=sum(np.pi*(rad[c]*k)**2*2 for c in 'TCB');return out,A6
def solid(mf,cg):
    # the enclosed spine by the game's former rule: (0.003 + 0.0448) of the section's area is structure, spread evenly over the hexagon and the two side walls
    f=.0478;P=[((-98,275),(98,275),(168,354),(140.6,402),(-140.6,402),(-168,354))]+[((s*140.6,402),(s*120,438),(s*115,490),(s*107,490),(s*107,402)) for s in(1,-1)];A=Sx=Iy=Iz=0
    H=np.arange(-170,170,1)+.5;Q=np.arange(270,495,1)+.5;hh,qq=np.meshgrid(H,Q);m=np.zeros(hh.shape,bool)
    for p in P:
        c=np.array(p,float);ins=np.ones(hh.shape,bool);a=sum(c[i][0]*c[(i+1)%len(c)][1]-c[(i+1)%len(c)][0]*c[i][1] for i in range(len(c)));sg=np.sign(a)
        for i in range(len(c)):
            u,v=c[i],c[(i+1)%len(c)];ins&=sg*((v[0]-u[0])*(qq-u[1])-(v[1]-u[1])*(hh-u[0]))>=0
        m|=ins
    y=(1318-qq[m])*k;z=hh[m]*k;da=k*k*f;A=len(y)*da;yc=y.mean();Iz=((y-yc)**2).sum()*da;Iy=(z**2).sum()*da;L=(2028-1092)*k;arm=cg[0]-(1092-74)*k
    F=mf*9.80665
    def lims(y,z,da):
        A=len(y)*da;yc=y.mean();Iz=((y-yc)**2).sum()*da;Iy=(z**2).sum()*da;Y=np.abs(y-yc).max();sg=F/A+F*abs(cg[1]-yc)*Y/Iz;t=S/sg;v=S/(F*arm*Y/Iz);w=S/(F*arm*np.abs(z).max()/Iy);return dict(zip(('推力（押される）','逆推力（引かれる）','下へ','上へ','左へ','右へ'),(t,t,v,v,w,w)))
    # the same material spread through the section, and all of it in the skin (the more favourable of the two for the enclosed spine)
    e=m&~(np.roll(m,1,0)&np.roll(m,-1,0)&np.roll(m,1,1)&np.roll(m,-1,1));ye=(1318-qq[e])*k;ze=hh[e]*k
    return lims(y,z,da),lims(ye,ze,A/len(ye)),A,yc
if __name__=='__main__':
    import warnings;warnings.filterwarnings('ignore')
    v=[float(x) for x in sys.argv[1:5]] or [2281298,225.27,75.12,.87];mf=v[0]*1000;cg=v[1:];o,A=run(mf,cg);so,sk,sa,yc=solid(mf,cg);print('longerons %.1f m2, enclosed %.1f m2 (middle y %.1f)'%(A,sa,yc))
    for q in o: print(q,'骨組み %.2f G（%s・%s・%s）'%o[q][:4],'閉じた胴 一様 %.2f G 外板 %.2f G'%(so[q],sk[q]))
