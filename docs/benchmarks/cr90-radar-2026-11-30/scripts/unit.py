import gzip,struct,numpy as np,json,sys
from PIL import Image,ImageDraw
root,out=sys.argv[1],sys.argv[2];px=40
b=gzip.open(root+'/assets/source/cr90/cr90-corvette-standard.stl.gz').read();n=struct.unpack('<I',b[80:84])[0]
a=np.frombuffer(b[84:84+n*50],dtype=np.dtype([('n','<f4',3),('v','<f4',(3,3)),('a','<u2')]));V=a['v'].astype(np.float64)
m=json.load(open(root+'/assets/source/cr90/hull-manifest.json'));s=m['uniform_scale'];lo,hi=np.array(m['source_bounds']);xmid=(lo[0]+hi[0])/2
G=np.stack([(hi[1]-V[...,1])*s,(V[...,2]-lo[2])*s,(xmid-V[...,0])*s],-1);c=G.mean(1)
T=G[np.all((c>=[52.,25.5,-5])&(c<=[60.,32.2,5]),axis=1)]
N=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
print('bounds',T.reshape(-1,3).min(0).round(3),T.reshape(-1,3).max(0).round(3),len(T))
def view(i,j,d,title):
    mn=T[:,:,[i,j]].reshape(-1,2).min(0)-.5;mx=T[:,:,[i,j]].reshape(-1,2).max(0)+.5
    W=int((mx[0]-mn[0])*px)+20;H=int((mx[1]-mn[1])*px)+40;img=Image.new('RGB',(W,H),(255,255,255));dr=ImageDraw.Draw(img)
    for t in np.argsort(T[:,:,d].mean(1)):
        p=[(10+(T[t,k,i]-mn[0])*px,H-10-(T[t,k,j]-mn[1])*px) for k in range(3)];g=int(60+180*abs(N[t,d]));dr.polygon(p,fill=(g,g,g))
    for gx in np.arange(np.ceil(mn[0]),mx[0],.5):
        X=10+(gx-mn[0])*px;dr.line([(X,H-10),(X,H-16)],fill=(200,0,0));
        if gx==int(gx):dr.text((X+1,H-28),f'{gx:g}',fill=(200,0,0))
    for gy in np.arange(np.ceil(mn[1]),mx[1],.5):
        Y=H-10-(gy-mn[1])*px;dr.line([(10,Y),(16,Y)],fill=(0,0,200))
        if gy==int(gy):dr.text((18,Y-6),f'{gy:g}',fill=(0,0,200))
    dr.text((W//2-80,4),title,fill=(0,0,0));return img
ims=[view(0,1,2,'side x-y'),view(0,2,1,'top x-z'),view(2,1,0,'front z-y')]
Wt=sum(i.width for i in ims)+20;Ht=max(i.height for i in ims);cv=Image.new('RGB',(Wt,Ht),(255,255,255));x=0
for i in ims:cv.paste(i,(x,0));x+=i.width+10
cv.save(out)
