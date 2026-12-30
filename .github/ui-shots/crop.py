from PIL import Image
import numpy as np,glob,os,json
os.makedirs('.github/ui-shots/planets',exist_ok=True);os.makedirs('.github/ui-shots/pins',exist_ok=True)
ok=[]
for f in sorted(glob.glob('/tmp/planets/*.jpg')):
    k=os.path.basename(f)[:-4];im=Image.open(f).convert('RGB');a=np.asarray(im).astype(float).max(2)
    m=a>46
    # the disc: rows and columns where many bright pixels lie, near the middle
    c=m[:, 60:540].sum(0);r=m[:,60:540].sum(1)
    xs=np.where(c>40)[0]+60;ys=np.where(r>40)[0]
    if len(xs)<60 or len(ys)<60: print('no disc',k);continue
    # the planet's radius by the row through its middle, kept to the middle when a ring is there
    cx,cy=np.median(xs),np.median(ys);R=(np.percentile(ys,99)-np.percentile(ys,1))/2
    ok.append((k,round(cx),round(cy),round(R)))
    im.save(f'.github/ui-shots/planets/{k}.jpg',quality=86)
    R=min(R,170);b=im.crop((int(cx-R),int(cy-R),int(cx+R),int(cy+R))).resize((120,120),Image.LANCZOS);b=b.point(lambda v:min(255,int(v*1.25)));b.save(f'.github/ui-shots/pins/{k}.jpg',quality=86)
print(ok)
print(len(ok))
