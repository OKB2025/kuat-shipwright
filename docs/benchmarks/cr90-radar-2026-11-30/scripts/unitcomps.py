import gzip,struct,numpy as np,json,sys,importlib.util
root=sys.argv[1]
def load(n,p):
    s=importlib.util.spec_from_file_location(n,p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
cr=load('c',root+'/scripts/import-cr90.py');sp=load('s',root+'/scripts/import-sphyrna.py')
m=json.load(open(root+'/assets/source/cr90/hull-manifest.json'))
raw,tri,V,F=cr.read_stl(__import__('pathlib').Path(root+'/'+m['stored_source']))
lo,hi=tri.min((0,1)),tri.max((0,1));s=cr.LENGTH_M/(hi[1]-lo[1]);lat=(lo[0]+hi[0])/2
P=np.stack(((hi[1]-V[:,1])*s,(V[:,2]-lo[2])*s,(lat-V[:,0])*s),-1)
lab=sp.component_labels(V,F)
u=m['detached_radar_units'][0];idx=np.array(u['master_face_indices'])
rows=[]
for c in np.unique(lab[idx]):
    f=idx[lab[idx]==c];w=P[F[f]].reshape(-1,3);mn,mx=w.min(0),w.max(0)
    T=P[F[f]];area=0.5*np.linalg.norm(np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]),axis=1).sum()
    rows.append((int(c),len(f),mn.round(3).tolist(),mx.round(3).tolist(),round(float(area),2)))
rows.sort(key=lambda r:(r[2][0],r[2][2]))
for r in rows:print(r)
