#!/usr/bin/env python3
# Strength of the Nebulon-B's spine without its plating (nebulon_b) beside the Imperial ship's, which has the same framework under its skin
# (docs/nebulon-b-frame-2026-12-27.md). The game itself no longer counts a ship's longitudinal strength; this compares the two by the material's figure
# of the former rule. Needs numpy.
#   python3 scripts/check-nebulon-frame.py [mass ahead of the spine, t] [its middle: x y z, m]
# The framework: hollow members with rigid joints; the aft end is held, the body ahead is one rigid mass. Lengths in pixels of the reference picture
# (k metres each): p from the stern, q down, h to starboard, as in the design's own drawing.
import sys
import numpy as np
k=300/3378;S=2.5e10;E=100*S  # S: K.sigma of js/core.js; E: assumed
PHI=3.2/7.8  # the game weighs a structure at 3.2 t/m3 of its outline (structDens x structureMassFactor); of plate at 7.8 t/m3 that is a hollow member, 41 % of its section
D={'p0':1076,'p1':2018,'n':10,'T':(92.2,288),'C':(153.3,355.5),'D':(133,389),'W':(112,434),'B':(110.2,477),'r':{'T':10,'C':9,'D':10,'frame':5.4,'diag':5,'low':4,'cross':4},'flat':{'W':(4.5,8),'B':(4,22),'wall':(4.5,9)}}
def members():
    n=D['n'];ps=[D['p0']+(D['p1']-D['p0'])*i/n for i in range(n+1)];N=lambda c,s,i:(ps[i],D[c][1],s*D[c][0]);M=[]
    for c in 'TCDWB':
        for s in (1,-1): M+=[('縦通材',c,N(c,s,i),N(c,s,i+1)) for i in range(n)]
    for i in range(n+1):
        M+=[('枠','frame',N(c,1,i),N(c,-1,i)) for c in 'TD']
        for s in (1,-1): M+=[('枠','frame',N('T',s,i),N('C',s,i)),('枠','frame',N('C',s,i),N('D',s,i)),('壁の枠','wall',N('D',s,i),N('W',s,i)),('壁の枠','wall',N('W',s,i),N('B',s,i))]
    for i in range(n):
        e=i%2;a,b=i+e,i+1-e
        for s in (1,-1): M+=[('斜材','diag',N('T',s,a),N('C',s,b)),('斜材','low',N('C',s,b),N('D',s,a)),('壁の斜材','wall',N('D',s,a),N('W',s,b)),('壁の斜材','wall',N('W',s,b),N('B',s,a))]
        for c in 'TD':
            m=((ps[i]+ps[i+1])/2,D[c][1],0)
            for s in (1,-1): M+=[('斜材','cross',N(c,s,i),m),('斜材','cross',m,N(c,s,i+1))]
    return M
def section(c):
    # area, second moments (bending across the thin and the wide way), torsion, half depths; the hollow is the outline scaled by sqrt(1-PHI)
    g=1-(1-PHI)**2
    if c in D['r']: r=D['r'][c]*k;return PHI*np.pi*r*r,g*np.pi*r**4/4,g*np.pi*r**4/4,g*np.pi*r**4/2,r,r
    t,w=(v*k for v in D['flat'][c]);i,j=g*w*t**3/12,g*t*w**3/12;return PHI*t*w,i,j,4*i,t/2,w/2
XYZ=lambda a:np.array([(a[0]-74)*k,(1318-a[1])*k,a[2]*k])
def run(mf,cg):
    N={};Pn=[]
    def nid(a):
        key=tuple(round(v,3) for v in a)
        if key not in N: N[key]=len(Pn);Pn.append(XYZ(a))
        return N[key]
    el=[(m[0],m[1],nid(m[2]),nid(m[3])) for m in members()];X=np.array(Pn);n=len(X);K=np.zeros((6*n,6*n));info=[];G=E/2.6
    for nm,cl,a,b in el:
        A,It,Iw,J,ct,cw=section(cl);d=X[b]-X[a];L=np.linalg.norm(d);x=d/L
        # w: the wide way of a flat bar (along the wall, across the bar), u: its thickness
        o=np.array([0,0,np.sign(X[a][2]) or 1.]) if cl in D['flat'] else np.array([0,1.,0] if abs(x[1])<.9 else [1.,0,0]);w=np.cross(x,o);w/=np.linalg.norm(w);u=np.cross(w,x);R=np.array([x,u,w])
        q=np.zeros((12,12));EA=E*A/L;GJ=G*J/L
        for i,s in((0,EA),(3,GJ)): q[i,i]=q[i+6,i+6]=s;q[i,i+6]=q[i+6,i]=-s
        for (v,t,sg,I) in((1,5,1,It),(2,4,-1,Iw)):
            e=E*I;q[v,v]=q[v+6,v+6]=12*e/L**3;q[v,v+6]=q[v+6,v]=-12*e/L**3
            for t2 in(t,t+6): q[v,t2]=q[t2,v]=sg*6*e/L**2;q[v+6,t2]=q[t2,v+6]=-sg*6*e/L**2
            q[t,t]=q[t+6,t+6]=4*e/L;q[t,t+6]=q[t+6,t]=2*e/L
        T=np.kron(np.eye(4),R);ix=np.r_[6*a:6*a+6,6*b:6*b+6];K[np.ix_(ix,ix)]+=T.T@q@T;info.append((nm,cl,ix,q@T,A,It,Iw,ct,cw,L))
    aft=[i for i in range(n) if abs(X[i,0]-X[:,0].min())<1e-6];fore=[i for i in range(n) if abs(X[i,0]-X[:,0].max())<1e-6];mid=[i for i in range(n) if i not in aft and i not in fore]
    # reduce: free nodes + 6 of the rigid fore body about its own centre of mass
    c=np.array(cg);B=np.zeros((6*n,6*len(mid)+6))
    for m,i in enumerate(mid): B[6*i:6*i+6,6*m:6*m+6]=np.eye(6)
    o=6*len(mid)
    for i in fore:
        r=X[i]-c;B[6*i:6*i+3,o:o+3]=np.eye(3);B[6*i:6*i+3,o+3:o+6]=-np.array([[0,-r[2],r[1]],[r[2],0,-r[0]],[-r[1],r[0],0]]);B[6*i+3:6*i+6,o+3:o+6]=np.eye(3)
    Kr=B.T@K@B;out={}
    for name,dv in WAYS.items():
        f=np.zeros(o+6);f[o:o+3]=np.array(dv)*mf*9.80665;U=B@np.linalg.solve(Kr,f);best=(1e99,)
        for nm,cl,ix,q,A,It,Iw,ct,cw,L in info:
            s=q@U[ix];N0=abs(s[0]);mb=max(abs(s[5])*ct/It+abs(s[4])*cw/Iw,abs(s[11])*ct/It+abs(s[10])*cw/Iw);st=N0/A+mb;cr=np.pi**2*E*min(It,Iw)/L**2
            # squeezed members: share of the buckling load plus share of the bending strength; pulled ones: plain stress
            use=st/S if s[0]<=0 else max(st/S,N0/cr+mb/S);v=1/max(use,1e-12)
            if v<best[0]:best=(v,nm,cl,'座屈' if use>st/S*(1+1e-9) else '強さ')
        out[name]=best
    return out
WAYS={'推力（押される）':[-1,0,0],'逆推力（引かれる）':[1,0,0],'下へ':[0,-1,0],'上へ':[0,1,0],'左へ':[0,0,-1],'右へ':[0,0,1]}
SKIN=[((98,275),(168,354)),((168,354),(140.6,402)),((140.6,402),(120,438)),((120,438),(115,490))]
def plated(mf,cg):
    # the Imperial spine: by the former rule (0.003 + 0.0448) of the section's area is structure. The framework is part of it; the rest is the skin, the roof,
    # the floor and the walls. A beam of the longerons and the skin round them, held aft, by its plain stress
    poly=lambda c:abs(sum(c[i][0]*c[(i+1)%len(c)][1]-c[(i+1)%len(c)][0]*c[i][1] for i in range(len(c))))/2
    whole=.0478*k*k*(poly([(-98,275),(98,275),(168,354),(140.6,402),(-140.6,402),(-168,354)])+2*poly([(140.6,402),(120,438),(115,490),(107,490),(107,402)]))
    P=[(section(c)[0],D[c][1],s*D[c][0]) for c in 'TCDWB' for s in(1,-1)];lon=sum(a for a,_,_ in P);length=(D['p1']-D['p0'])*k
    web=sum(section(m[1])[0]*np.linalg.norm(XYZ(m[2])-XYZ(m[3])) for m in members() if m[0]!='縦通材')/length;rest=whole-lon-web
    line=[((-98,275),(98,275)),((-140.6,402),(140.6,402))]+[((s*a[0],a[1]),(s*b[0],b[1])) for a,b in SKIN for s in(1,-1)];per=sum(np.hypot(a[0]-b[0],a[1]-b[1]) for a,b in line);sk=[]
    for a,b in line:
        for i in range(40): t=(i+.5)/40;sk.append((rest*np.hypot(a[0]-b[0],a[1]-b[1])/per/40,a[1]+(b[1]-a[1])*t,a[0]+(b[0]-a[0])*t))
    Q=np.array(P+sk);a,y,z=Q[:,0],(1318-Q[:,1])*k,Q[:,2]*k;A=a.sum();yc=(a*y).sum()/A;Iz=(a*(y-yc)**2).sum();Iy=(a*z*z).sum();F=mf*9.80665;arm=cg[0]-(D['p0']-74)*k
    Y,Z=np.abs(y-yc).max(),np.abs(z).max();t=S/(F/A+F*abs(cg[1]-yc)*Y/Iz);v=S/(F*arm*Y/Iz);w=S/(F*arm*Z/Iy);return dict(zip(WAYS,(t,t,v,v,w,w))),whole,lon,web,rest,per*k
if __name__=='__main__':
    v=[float(x) for x in sys.argv[1:5]] or [2281298,225.27,75.12,.87];mf=v[0]*1000;cg=v[1:];o=run(mf,cg);p,whole,lon,web,rest,per=plated(mf,cg)
    print('structure of the Imperial spine %.1f m2 of its section: longerons %.1f, frames and diagonals %.1f, skin, roof, floor and walls %.1f (%.0f mm over %.0f m)'%(whole,lon,web,rest,rest/per*1000,per))
    for q in o: print(q,'外装なし %.2f G（%s・%s・%s）'%o[q],'帝国版 %.2f G'%p[q])
