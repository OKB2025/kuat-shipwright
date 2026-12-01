# Do render triangles that stay on the hull reach into the boxes cut out of the collision union?
import json,sys,importlib.util,pathlib,numpy as np
root=pathlib.Path(sys.argv[1])
def load(n,p):
    s=importlib.util.spec_from_file_location(n,p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
cr=load('c',root/'scripts/import-cr90.py');m=json.load(open(root/'assets/source/cr90/hull-manifest.json'))
raw,tri,V,F=cr.read_stl(root/m['stored_source']);lo,hi=tri.min((0,1)),tri.max((0,1));s=cr.LENGTH_M/(hi[1]-lo[1]);lat=(lo[0]+hi[0])/2
P=np.stack(((hi[1]-V[:,1])*s,(V[:,2]-lo[2])*s,(lat-V[:,0])*s),-1)
gone=np.zeros(len(F),bool)
for g in m['detached_weapons']:gone[g['matched_master_face_indices']]=True
for c in m['detached_nozzle_caps']:gone[c['master_face_indices']]=True
for u in m['detached_radar_units']:gone[u['master_face_indices']]=True
T=P[F[~gone]]
for u in m['detached_radar_units']:
    ulo,uhi=np.array(u['game_bounds_m']);d=u['label']=='dorsal'
    a=ulo-[.01,0 if d else 1,.01];b=uhi+[.01,1 if d else 0,.01]
    tl,th=T.min(1),T.max(1);hit=np.all(th>a+1e-6,1)&np.all(tl<b-1e-6,1)
    H=T[hit];area=0.5*np.linalg.norm(np.cross(H[:,1]-H[:,0],H[:,2]-H[:,0]),axis=1).sum() if len(H) else 0
    # how far those triangles reach into the box along y (the unit's hub side is the box's own face)
    depth=(H[:,:,1].max()-a[1]) if d and len(H) else ((b[1]-H[:,:,1].min()) if len(H) else 0)
    print(u['label'],'cut box',a.round(3).tolist(),b.round(3).tolist(),'kept triangles whose bounds overlap:',int(hit.sum()),'area m2',round(float(area),2),'reach into the box along y m',round(float(depth),4))
