# Perspective render of the CR90 STL (game coords), candidate regions coloured.
import gzip,struct,numpy as np,json,sys
from PIL import Image,ImageDraw
root,out=sys.argv[1],sys.argv[2]
b=gzip.open(root+'/assets/source/cr90/cr90-corvette-standard.stl.gz').read();n=struct.unpack('<I',b[80:84])[0]
a=np.frombuffer(b[84:84+n*50],dtype=np.dtype([('n','<f4',3),('v','<f4',(3,3)),('a','<u2')]));V=a['v'].astype(np.float64)
m=json.load(open(root+'/assets/source/cr90/hull-manifest.json'));s=m['uniform_scale'];lo,hi=np.array(m['source_bounds']);xmid=(lo[0]+hi[0])/2
G=np.stack([(hi[1]-V[...,1])*s,(V[...,2]-lo[2])*s,(xmid-V[...,0])*s],-1)
c=G.mean(1)
def inbox(mn,mx):return np.all((c>=mn)&(c<=mx),axis=1)
A=inbox([52.5,26.5,-4.5],[59.5,32.2,4.5])|inbox([52.5,-0.1,-4.5],[59.5,5.7,4.5])      # top/bottom finned units
B=inbox([52.3,11.0,14.9],[59.5,18.2,16.2])|inbox([52.3,11.0,-16.2],[59.5,18.2,-14.9])  # side discs
Cc=inbox([49.5,5.3,-15.3],[60.5,26.8,15.3])&~A&~B                                         # cross-shaped hub
eye=np.array([115.,62.,70.]);tgt=np.array([55.,16.,0.]);f=tgt-eye;f/=np.linalg.norm(f);r=np.cross(f,[0,1,0]);r/=np.linalg.norm(r);u=np.cross(r,f)
W,H=1400,900;foc=1700
rel=G-eye;X=rel@r;Y=rel@u;Z=rel@f
sel=(Z.min(1)>1)&(np.abs(c[:,0]-55)<40)
N=np.cross(G[:,1]-G[:,0],G[:,2]-G[:,0]);N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
L=np.array([.4,.8,.45]);L/=np.linalg.norm(L);sh=np.abs(N@L)
img=Image.new('RGB',(W,H),(250,250,250));dr=ImageDraw.Draw(img)
idx=np.where(sel)[0];idx=idx[np.argsort(-Z[idx].mean(1))]
for t in idx:
    p=[(W/2+foc*X[t,k]/Z[t,k],H/2-foc*Y[t,k]/Z[t,k]) for k in range(3)]
    g=.35+.6*sh[t]
    col=(int(230*g),int(80*g),int(60*g)) if A[t] else (int(60*g),int(110*g),int(230*g)) if B[t] else (int(70*g),int(190*g),int(90*g)) if Cc[t] else (int(200*g),)*3
    dr.polygon(p,fill=col)
dr.rectangle([10,10,600,110],fill=(255,255,255))
dr.text((20,20),'A (red): top/bottom finned units, x 52.9-58.8 m, y 27-32 / 0-5.4 m, 8.3 x 6.1 m',fill=(200,40,30))
dr.text((20,45),'B (blue): side discs, x 52.5-59.4 m, z +-15.3-16.1 m, dia 6.9 m',fill=(40,70,200))
dr.text((20,70),'C (green): cross-shaped hub between them, x ~50-60 m',fill=(40,150,60))
img.save(out)
print(A.sum(),B.sum(),Cc.sum())
