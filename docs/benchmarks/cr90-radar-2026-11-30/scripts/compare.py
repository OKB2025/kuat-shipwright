# Original radar units (grey, from the STL) against the ordinary parts (red outlines), three orthographic views each.
import gzip,struct,numpy as np,json,sys
from PIL import Image,ImageDraw
root,out=sys.argv[1],sys.argv[2];px=36
m=json.load(open(root+'/assets/source/cr90/hull-manifest.json'))
b=gzip.open(root+'/assets/source/cr90/cr90-corvette-standard.stl.gz').read();n=struct.unpack('<I',b[80:84])[0]
tri=np.frombuffer(b[84:84+n*50],dtype=np.dtype([('n','<f4',3),('v','<f4',(3,3)),('a','<u2')]))['v'].astype('f8')
verts,inv=np.unique(np.round(tri.reshape(-1,3),6),axis=0,return_inverse=True);faces=inv.reshape(-1,3)
s=m['uniform_scale'];lo,hi=tri.min((0,1)),tri.max((0,1));lat=(lo[0]+hi[0])/2
P=np.stack(((hi[1]-verts[:,1])*s,(verts[:,2]-lo[2])*s,(lat-verts[:,0])*s),-1)
parts=json.load(open('parts.json'))
rows=[]
for unit in m['detached_radar_units']:
    T=P[faces[unit['master_face_indices']]]
    pt=[np.array(p['tris']).reshape(-1,3,3) for p in parts if p['label'].startswith('上部' if unit['label']=='dorsal' else '下部')]
    Q=np.concatenate(pt)
    N=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12
    ims=[]
    for i,j,d,t in [(0,1,2,'side x-y'),(0,2,1,'top x-z'),(2,1,0,'front z-y')]:
        allp=np.concatenate([T.reshape(-1,3),Q.reshape(-1,3)]);mn=allp[:,[i,j]].min(0)-.5;mx=allp[:,[i,j]].max(0)+.5
        W=int((mx[0]-mn[0])*px)+20;H=int((mx[1]-mn[1])*px)+40;img=Image.new('RGB',(W,H),(255,255,255));dr=ImageDraw.Draw(img)
        f=lambda x,y:(10+(x-mn[0])*px,H-10-(y-mn[1])*px)
        for t in np.argsort(T[:,:,d].mean(1)):
            g=int(90+150*abs(N[t,d]));dr.polygon([f(T[t,k,i],T[t,k,j]) for k in range(3)],fill=(g,g,g))
        for q in Q:
            pts=[f(q[k,i],q[k,j]) for k in range(3)];dr.line(pts+[pts[0]],fill=(220,30,30),width=1)
        for gx in np.arange(np.ceil(mn[0]),mx[0],1.0):
            X=f(gx,0)[0];dr.line([(X,H-10),(X,H-16)],fill=(200,0,0));dr.text((X+1,H-28),f'{gx:g}',fill=(200,0,0))
        for gy in np.arange(np.ceil(mn[1]),mx[1],1.0):
            Y=f(0,gy)[1];dr.line([(10,Y),(16,Y)],fill=(0,0,200));dr.text((18,Y-6),f'{gy:g}',fill=(0,0,200))
        dr.text((10,4),f"{unit['label']} {t}: grey = STL source, red = parts",fill=(0,0,0));ims.append(img)
    Wt=sum(im.width for im in ims)+20;Ht=max(im.height for im in ims);row=Image.new('RGB',(Wt,Ht),(255,255,255));x=0
    for im in ims:row.paste(im,(x,0));x+=im.width+10
    rows.append(row)
cv=Image.new('RGB',(max(r.width for r in rows),sum(r.height for r in rows)+10),(255,255,255));y=0
for r in rows:cv.paste(r,(0,y));y+=r.height+10
cv.save(out)
