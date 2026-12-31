"""Turret models from the user's R24 turret sheet (KUAT_73_R24.json, 2026-12-17).

The user asked 「砲塔のモデル入れ替え」 and 「砲塔モデルは読み込みの軽量化もかけて」: each numbered
turret group of the sheet replaces the model of the game gun it is mapped to (MAPPING), and
the replaced models' old data leaves data/reference.js.

The sheet's groups are read as the game's own structures are placed (core meshScale:
world = c + [v0*s0, v1*s2, v2*s1], y up). A group 「NN name」 holds three levels:
  fixed      its own parts (the base, which never turns)
  traverse   the child 「NN 砲塔本体」 (turns with yaw)
  elevation  the descendant 「NN 俯仰部」 or 「NN 球体・可動部」 (turns with yaw and elevation)
The asset frame turns the barrels to +x with y up (a proper rotation, no mirror), the mount
at the bottom centre under the yaw axis. Vertices are written fixed, then traverse, then
elevation: traverseVertexStart/IndexStart and elevationVertexStart/IndexStart split them.

Barrels are found by shape (long tubes along the barrel axis inside the elevation level),
since the sheet often merges several barrels in one part. The barrel length L used by
the R24 bolt-speed rule is the sheet's own measure (R24_BARREL_LENGTH_M, from
KUAT_R24_Speed140.pdf), recorded beside the measured tube length.

Lightweighting: every level is reduced with the deterministic planar collapse of
turret_source_simplify (no source point moves) to a budget well under the old models'.

Standard library only.  Usage:
  python3 scripts/build-r24-turrets.py --source <KUAT_73_R24.json> --json-output <out.json> [--report <r.json>]
  python3 scripts/build-r24-turrets.py --source ... --write-reference   (rewrites data/reference.js)
  python3 scripts/build-r24-turrets.py --source ... --check             (registrations match)
"""
import argparse, base64, gzip, hashlib, json, math, re, struct, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from turret_source_simplify import reduce_component  # noqa: E402

SOURCE_SHA256 = '421a4216578a7382189523802e03a704a450df5562b5f9e9b1d34af75c9015e4'
SOURCE_GZ = ROOT / 'assets/source/turrets-r24/KUAT_73_R24.json.gz'

# Sheet number -> game asset whose model it replaces (user 2026-12-17: 「JSON内のモデルを参照」).
MAPPING = {
    '02': 'pd_twin_side_laser', '04': 'light_single200', '05': 'light_twin200_fast', '06': 'light_single500',
    '07': 'light_twin200', '08': 'arq_turret_quad500', '09': 'light_quad200', '10': 'family_quad40_ion',
    '11': 'family_single40', '12': 'family_twin40_dome', '13': 'family_twin40_box', '14': 'family_triple40',
    '22': 'ven_turret70_native', '25': 'family_quad70_side', '28': 'family_triple70',
    '29': 'ven_side70_native', '30': 'capital_twin175_ion', '31': 'capital_twin175', '32': 'capital_quad175',
    '33': 'capital_triple175', '34': 'capital_twin720', '35': 'capital_ball720_single',
    '36': 'capital_ball175_quad', '36B': 'capital_ball175_quad_ion', '37': 'capital_ball175_triple_ion',
    '39': 'cis_rapid_quad1', '41': 'mun_bow_twin', '42': 'mun_ventral_twin50', '46': 'sphyrna_light_twin500mt',
    # 46: 2026-12-17 (user「CR90 とスフィルナの砲は破棄で」) the Sphyrna's twin is retired; its model stays so that a saved design still draws it.
    # 2026-12-17 (user「モンカラマリの砲と40TTの８連装は何故変わってないのか」): the ISD octuple (sheet 15; its old model is in data/imperial2.js,
    # which is not edited: js/core.js lets the R24 registration win) and the six Mon Calamari guns, each in the sheet's two shapes
    # (user「形を選べる1種に」): 55 側面格子型 replaces the old model, 56 低背型 is a new model the same gun can be given instead.
    '15': 'isd_heavy_octuple',
    # 2026-12-17 (user「レキューザントの砲も組み込んで」): 44 the long bow single (2000 TT) replaces the bow heavy gun; 43, one fixed bow
    # mount with two barrels above and two below (360 TT each), the user asked to make 「4門の固定砲1種に統合」: it replaces the keel twin's
    # model and that gun becomes the four-barrel one; the hanging twin turret (rec_twin_pod) is retired.
    '43': 'rec_keel_twin', '44': 'rec_prow_heavy',
    '55A': 'moncal_single34', '55B': 'moncal_single80', '55C': 'moncal_single200', '55D': 'moncal_triple200',
    '55E': 'moncal_single150_ion', '55F': 'moncal_pd_triple',
}
# 2026-12-17 (user「装備の実装を先に行って、JSONに入ってる装備は全て実装して」): the sheets with no game gun to replace become new
# guns: number -> (asset, barrels, shot TT a barrel, title). The point defences 01/03/40 shoot 1 MT a barrel (user「全部 1 MT」).
# 47/47B/47C (fixed side singles) and 55/56 (the large Mon Calamari singles) carry no output and are left out (user「それらは実装無しで」).
NEW_SHEETS = {
    '01': ('r24_pd_quad01', 4, 1e-6, '1MT 4連装点防御軽ターボレーザー（左右2門）'),
    '03': ('r24_pd_twin03', 2, 1e-6, '1MT 2連装点防御軽ターボレーザー'),
    '40': ('r24_pd_quad40', 4, 1e-6, '1MT 4連装点防御軽ターボレーザー（上下2段）'),
    '18': ('r24_twin2880', 2, 2880, '2880TT 2連装超重ターボレーザー'),
    '19': ('r24_twin320', 2, 320, '320TT 2連装重ターボレーザー'),
    '20': ('r24_triple2880', 3, 2880, '2880TT 3連装超重ターボレーザー'),
    '24': ('r24_single40', 1, 40, '40TT 単装ターボレーザー（外装あり）'),
    '38': ('r24_twin5', 2, 5, '5TT 2連装ターボレーザー'),
    '45': ('r24_twin20', 2, 20, '20TT 2連装ターボレーザー'),
    '48': ('r24_single320', 1, 320, '320TT 単装重ターボレーザー'),
    '49': ('r24_twin55', 2, 55, '55TT 2連装ターボレーザー'),
    '50': ('r24_triple480', 3, 480, '480TT 3連装重ターボレーザー'),
    '51': ('r24_single70', 1, 70, '70TT 単装重ターボレーザー'),
    '52': ('r24_quad40', 4, 40, '40TT 4連装ターボレーザー'),
    '53': ('r24_quad70', 4, 70, '70TT 4連装重ターボレーザー'),
    '54': ('r24_triple25', 3, 25, '25TT 3連装ターボレーザー'),
}
# The Mon Calamari sheets' fixed part is a long oval pod (lattice, side plates, seams, rim) around the round ball receiver. The user
# (2026-12-17, asked whether the pod goes with the gun): 「ポッドを別部品に」 — the gun is the ball and the round receiver only (the rule
# above); each sheet's pod, side-lattice 55 or low-profile 56, becomes a structure part of its own (moncal_pod_<sheet>). The 56 sheets'
# gun is the 55 sheet's (the same ball and barrel but for 56E 16.25 m and 56F 2.23 m), so only their pods are taken.
FIXED_SHEETS = {'43', '44'}
FIXED_BARREL_WMAX = 6.0  # m
# The fixed sheets' muzzles (the thin end caps) are at their low x: the guns point -x (no moving level to read it from).
FIXED_FORWARD = {'43': '-x', '44': '-x'}
# Barrels where the sheet's gun differs from the model it replaces (43: two above and two below, user「4門の固定砲1種に統合」).
R24_BARRELS = {'43': 4}
POD_SHEETS = {n: 'moncal_pod_' + n for n in ('55A', '55B', '55C', '55D', '55E', '55F', '56A', '56B', '56C', '56D', '56E', '56F')}
POD_BUDGET = 1200  # triangles a pod

# R24 sheet barrel length L in metres (KUAT_R24_Speed140.pdf table 「砲身長」).
R24_BARREL_LENGTH_M = {
    '10': 7.49,
    '28': 6.54,
    '36': 9.44,
    '36B': 19.06,
    '18': 62.16,
    '41': 78.98,
    '01': 2.43,
    '02': 5.43,
    '03': 5.63,
    '04': 12.26,
    '05': 12.26,
    '06': 11.04,
    '07': 12.26,
    '08': 11.04,
    '09': 12.26,
    '11': 23.81,
    '12': 12.54,
    '13': 12.54,
    '14': 12.54,
    '15': 12.54,
    '19': 34.11,
    '20': 62.16,
    '22': 6.54,
    '24': 15.83,
    '25': 6.54,
    '29': 15.66,
    '30': 19.06,
    '31': 9.44,
    '32': 9.44,
    '33': 9.44,
    '34': 18.45,
    '35': 18.45,
    '37': 19.06,
    '38': 18.27,
    '39': 9.48,
    '40': 2.88,
    '42': 13.01,
    '43上': 22.16,
    '43下': 21.98,
    '44': 46.92,
    '43': 22.16,  # the sheet: upper 22.16 m, lower 21.98 m; the longer stands for the gun
    '45': 10.75,
    '46': 1.88,
    '47': 4.38,
    '47B': 1.65,
    '47C': 1.05,
    '48': 58.38,
    '49': 5.49,
    '50': 21.02,
    '51': 14.11,
    '52': 12.54,
    '53': 6.54,
    '54': 16.84,
    '55': 13.37,
    '56': 12.27,
    '55B': 14.87,
    '56B': 14.87,
    '55C': 17.88,
    '56C': 17.88,
    '44': 46.92,
    '55A': 7.95,
    '56A': 7.95,
    '55D': 17.24,
    '56D': 17.24,
    '55E': 15.00,
    '56E': 16.25,
    '55F': 2.22,
    '56F': 2.23,
}

# Behaviour settings kept from the model being replaced (not its geometry).
# The R24 sheet's shot where it differs from the old asset (user 2026-12-17: 36/36B/37「240 TT に上げる」, 42「200 GT にする」).
R24_SHOT = {'43': (360, 'レキューザント艦首固定2連装・上下2段ターボレーザー'), '36': (240, '240TT 4連装ボールターレット'), '36B': (240, '240TT 4連装イオン・ボールターレット'),
            '37': (240, '240TT 3連装イオン・ボールターレット'), '42': (.2, 'ミュニフィセント腹部200GT連装速射砲')}
KEEP_KEYS = ['title', 'catalogKind', 'nativeCalibration', 'jointLimits', 'housingFixed', 'fixedMount',
             'gunhouseElevates', 'noSupportPedestal', 'supportStandHeightM', 'boltTT', 'volleyTT']
BUDGET_SMALL, BUDGET_LARGE = 1500, 2500  # triangles: output under 1 TT a shot / otherwise


def sub(a, b): return [a[k]-b[k] for k in range(3)]
def add(a, b): return [a[k]+b[k] for k in range(3)]
def dot(a, b): return sum(a[k]*b[k] for k in range(3))
def cross(a, b): return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]
def bounds(P): return [[min(p[k] for p in P) for k in range(3)], [max(p[k] for p in P) for k in range(3)]]


def load_source(path):
    raw = Path(path).read_bytes()
    if raw[:2] == b'\x1f\x8b': raw = gzip.decompress(raw)
    digest = hashlib.sha256(raw).hexdigest()
    if digest != SOURCE_SHA256: raise SystemExit('R24 sheet hash differs: ' + digest)
    return json.loads(raw.decode('utf-8'))


def _outline_cross(a, b, c): return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])


def _outline_area(P): return sum(P[i][0]*P[(i+1) % len(P)][1]-P[i][1]*P[(i+1) % len(P)][0] for i in range(len(P)))/2


def _outline_ears(P):
    """core outlineEars, line for line (the game's triangulation of a polygon)."""
    ids = list(range(len(P)))
    if _outline_area(P) < 0: ids.reverse()
    out, guard = [], len(P)**2
    while len(ids) > 3 and guard > 0:
        guard -= 1;found = False
        for k in range(len(ids)):
            a, b, c = ids[(k+len(ids)-1) % len(ids)], ids[k], ids[(k+1) % len(ids)]
            if _outline_cross(P[a], P[b], P[c]) <= 1e-10: continue
            if any(i not in (a, b, c) and _outline_cross(P[a], P[b], P[i]) >= -1e-10 and _outline_cross(P[b], P[c], P[i]) >= -1e-10 and _outline_cross(P[c], P[a], P[i]) >= -1e-10 for i in ids): continue
            out.append((a, b, c));ids.pop(k);found = True;break
        if not found:
            k = next((i for i, b in enumerate(ids) if abs(_outline_cross(P[ids[(i+len(ids)-1) % len(ids)]], P[b], P[ids[(i+1) % len(ids)]])) < 1e-10), -1)
            if k < 0: break
            ids.pop(k)
    if len(ids) == 3: out.append(tuple(ids))
    return out


def face_triangles(v, f):
    """core meshFaceTriangles: a polygon is ear-clipped in the plane of its strongest normal axis (local, unscaled vertices), so a
    concave face keeps its notch (reference-fidelity review 2026-12-17: a fan filled 183 concave faces of the sheets)."""
    if len(f) == 3: return [tuple(f)]
    n = [0.0, 0.0, 0.0]
    for i in range(len(f)):
        p, q = v[f[i]], v[f[(i+1) % len(f)]]
        n[0] += p[1]*q[2]-p[2]*q[1];n[1] += p[2]*q[0]-p[0]*q[2];n[2] += p[0]*q[1]-p[1]*q[0]
    if (n[0]**2+n[1]**2+n[2]**2)**.5 < 1e-12: return []
    axis = max(range(3), key=lambda i: (abs(n[i]), -i));a, b = (axis+1) % 3, (axis+2) % 3
    P = [(v[i][a], v[i][b]) for i in f];reverse = _outline_area(P) < 0
    return [tuple(f[i] for i in ((t[0], t[2], t[1]) if reverse else t)) for t in _outline_ears(P)]


def part_mesh(p):
    """World vertices and triangles of one mesh structure (as core meshStructTriangles; the sheets' parts have no rotation)."""
    c, s = p['c'], p['s'];sc = [s[0], s[2], s[1]]
    assert not any(p.get(k) for k in ('yaw', 'pitch', 'roll', 'surfaceNormal')), p.get('label')
    V = [[c[k]+v[k]*sc[k] for k in range(3)] for v in p['mesh']['v']]
    T = [t for f in p['mesh']['f'] for t in face_triangles(p['mesh']['v'], f)]
    return V, T


def components(V, T):
    """Connected pieces of one part (shared vertex index)."""
    parent = list(range(len(V)))
    def find(i):
        while parent[i] != i: parent[i] = parent[parent[i]];i = parent[i]
        return i
    for a, b, c in T:
        for x, y in [(a, b), (b, c)]:
            rx, ry = find(x), find(y)
            if rx != ry: parent[rx] = ry
    groups = {}
    for t in T: groups.setdefault(find(t[0]), []).append(t)
    out = []
    for tris in groups.values():
        used = sorted({i for t in tris for i in t});m = {v: j for j, v in enumerate(used)}
        out.append(([V[i] for i in used], [tuple(m[i] for i in t) for t in tris]))
    return out


def group_levels(d, number):
    G = {g['id']: g for g in d['groups']};child = {c for g in d['groups'] for c in g['groups']}
    top = [g for g in d['groups'] if g['id'] not in child and g['name'].split('\u3000')[0] == number]
    if len(top) != 1: raise ValueError(number + ': group not found')
    top = top[0]
    def walk(g):
        r = list(g['parts'])
        for c in g['groups']: r += walk(G[c])
        return r
    traverse = elevation = None
    def find(g):
        nonlocal traverse, elevation
        for c in g['groups']:
            name = G[c]['name']
            if name.endswith('砲塔本体') and traverse is None: traverse = G[c]
            if (name.endswith('俯仰部') or name.endswith('可動部')) and elevation is None: elevation = G[c]
            find(G[c])
    find(top)
    if elevation is None and number in FIXED_SHEETS:
        # A fixed mount (the Recusant's bow guns): no level turns or elevates; the whole sheet is the gun, read as one level
        # so that its barrels are found as on any other sheet. It stays still in the game (fixedMount, housingFixed).
        return top, [], [], walk(top)
    if elevation is None: raise ValueError(number + ': no elevating level')
    return top, list(top['parts']), (list(traverse['parts']) if traverse else []), walk(elevation)


class Frame:
    """Sheet world -> asset frame: barrels to +x, y up, a proper rotation, origin at the mount."""
    def __init__(self, forward, origin):
        self.forward, self.origin = forward, origin
        self.R = {'+x': ((1, 0, 0), (0, 1, 0), (0, 0, 1)), '-x': ((-1, 0, 0), (0, 1, 0), (0, 0, -1)),
                  '+z': ((0, 0, 1), (0, 1, 0), (-1, 0, 0)), '-z': ((0, 0, -1), (0, 1, 0), (1, 0, 0))}[forward]
    def __call__(self, p):
        q = sub(p, self.origin);return [sum(self.R[i][k]*q[k] for k in range(3)) for i in range(3)]


def plan_round(V):
    """True when a fixed-base part is round in plan (user 2026-12-17 「固定台座は円形以外は含めない」):
    its plan (x, z) convex hull has at least 12 corners, all within 3% of one radius about the
    hull's box centre. Octagonal, square, oval and side-lying parts are not round."""
    P = sorted(set((round(v[0], 4), round(v[2], 4)) for v in V))
    if len(P) < 12: return False
    cr = lambda o, a, b: (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
    lo, up = [], []
    for q in P:
        while len(lo) >= 2 and cr(lo[-2], lo[-1], q) <= 1e-9: lo.pop()
        lo.append(q)
    for q in reversed(P):
        while len(up) >= 2 and cr(up[-2], up[-1], q) <= 1e-9: up.pop()
        up.append(q)
    H = lo[:-1]+up[:-1]
    if len(H) < 12: return False
    cx = (min(q[0] for q in H)+max(q[0] for q in H))/2;cz = (min(q[1] for q in H)+max(q[1] for q in H))/2
    r = [math.hypot(q[0]-cx, q[1]-cz) for q in H]
    return min(r) >= .97*max(r)


def convex_hull(points):
    """Closed convex hull (incremental), faces outward, for the gunhouse compartment."""
    P = [list(p) for p in {tuple(round(v, 4) for v in p) for p in points}]
    if len(P) < 4: return None
    i0 = 0;i1 = max(range(len(P)), key=lambda i: math.dist(P[i], P[i0]))
    i2 = max(range(len(P)), key=lambda i: math.hypot(*cross(sub(P[i1], P[i0]), sub(P[i], P[i0]))))
    n = cross(sub(P[i1], P[i0]), sub(P[i2], P[i0]))
    i3 = max(range(len(P)), key=lambda i: abs(dot(n, sub(P[i], P[i0]))))
    if abs(dot(n, sub(P[i3], P[i0]))) < 1e-9: return None
    faces = [(i0, i1, i2), (i0, i2, i3), (i0, i3, i1), (i1, i3, i2)]
    inner = [sum(P[i][k] for i in (i0, i1, i2, i3))/4 for k in range(3)]
    def orient(f):
        a, b, c = f;N = cross(sub(P[b], P[a]), sub(P[c], P[a]))
        return f if dot(N, sub(P[a], inner)) > 0 else (a, c, b)
    faces = [orient(f) for f in faces]
    for i in range(len(P)):
        if i in (i0, i1, i2, i3): continue
        p = P[i];visible = []
        for f in faces:
            a, b, c = f;N = cross(sub(P[b], P[a]), sub(P[c], P[a]));L = math.sqrt(dot(N, N)) or 1
            if dot(N, sub(p, P[a]))/L > 1e-7: visible.append(f)
        if not visible: continue
        edges = {}
        for a, b, c in visible:
            for e in [(a, b), (b, c), (c, a)]: edges[e] = edges.get(e, 0)+1
        horizon = [e for e in edges if (e[1], e[0]) not in edges]
        faces = [f for f in faces if f not in visible]+[(a, b, i) for a, b in horizon]
    used = sorted({v for f in faces for v in f});m = {v: j for j, v in enumerate(used)}
    V = [P[v] for v in used];F = [[m[v] for v in f] for f in faces]
    vol = sum(dot(V[a], cross(V[b], V[c])) for a, b, c in F)/6
    return {'verticesM': V, 'faces': F, 'volumeM3': vol}


def principal(V):
    """Unit principal axis and elongation (sqrt of the eigenvalue ratio) of a point set."""
    n = len(V);m = [sum(p[k] for p in V)/n for k in range(3)]
    C = [[sum((p[i]-m[i])*(p[j]-m[j]) for p in V)/n for j in range(3)] for i in range(3)]
    v = [1, .7, .3]
    for _ in range(60):
        w = [sum(C[i][j]*v[j] for j in range(3)) for i in range(3)];L = math.sqrt(dot(w, w)) or 1;v = [x/L for x in w]
    l1 = sum(v[i]*sum(C[i][j]*v[j] for j in range(3)) for i in range(3))
    proj = [[p[k]-m[k]-v[k]*dot(sub(p, m), v) for k in range(3)] for p in V]
    l2 = max(1e-12, max(dot(q, q) for q in proj))
    ext = max(dot(sub(p, m), v) for p in V)-min(dot(sub(p, m), v) for p in V)
    return v, math.sqrt(max(0, l1)/l2)*2, ext, m


def rotate_about(p, origin, axis, angle):
    k = axis;q = sub(p, origin);c, s_ = math.cos(angle), math.sin(angle)
    kq = cross(k, q);kd = dot(k, q)
    return [origin[i]+q[i]*c+kq[i]*s_+k[i]*kd*(1-c) for i in range(3)]


def find_barrels(pieces, count, wmax=None):
    """Elongated tubes along +x first (with their tip rings); else pieces on one axis line."""
    try: return find_barrels_elongated(pieces, count, wmax)
    except ValueError: return find_barrels_line(pieces, count)


def find_barrels_elongated(pieces, count, wmax=None):
    cand = [];xl, xh = bounds([p for V, T in pieces for p in V]);span = xh[0]-xl[0]
    for idx, (V, T) in enumerate(pieces):
        lo, hi = bounds(V);L = hi[0]-lo[0];w = max(hi[1]-lo[1], hi[2]-lo[2])
        if L > .5 and L >= 2*w and L >= .2*span and (wmax is None or w <= wmax): cand.append((idx, lo, hi))
    clusters = []
    for idx, lo, hi in sorted(cand, key=lambda r: -(r[2][0]-r[1][0])):
        cy, cz = (lo[1]+hi[1])/2, (lo[2]+hi[2])/2;r = max(hi[1]-lo[1], hi[2]-lo[2])/2
        for cl in clusters:
            if math.hypot(cy-cl['y'], cz-cl['z']) <= max(.1, .5*max(r, cl['r'])) and r <= 1.3*cl['r']:
                cl['pieces'].append(idx);cl['lo'] = [min(a, b) for a, b in zip(cl['lo'], lo)];cl['hi'] = [max(a, b) for a, b in zip(cl['hi'], hi)];cl['r'] = max(cl['r'], r);break
        else: clusters.append({'y': cy, 'z': cz, 'r': r, 'lo': list(lo), 'hi': list(hi), 'pieces': [idx]})
    for idx, (V, T) in enumerate(pieces):
        if any(idx in cl['pieces'] for cl in clusters): continue
        lo, hi = bounds(V);cy, cz = (lo[1]+hi[1])/2, (lo[2]+hi[2])/2;r = max(hi[1]-lo[1], hi[2]-lo[2])/2
        for cl in clusters:
            if math.hypot(cy-cl['y'], cz-cl['z']) <= max(.1, .3*cl['r']) and r <= 1.3*cl['r'] and lo[0] >= cl['lo'][0]-.05 and hi[0] <= cl['hi'][0]+.05+.3*(cl['hi'][0]-cl['lo'][0]):
                cl['pieces'].append(idx);cl['lo'] = [min(a, b) for a, b in zip(cl['lo'], lo)];cl['hi'] = [max(a, b) for a, b in zip(cl['hi'], hi)];break
    clusters.sort(key=lambda cl: (-round(cl['hi'][0], 1), -(cl['hi'][0]-cl['lo'][0])))
    chosen = clusters[:count]
    if len(chosen) < count: raise ValueError('found %d barrels, expected %d' % (len(chosen), count))
    return sorted(chosen, key=lambda cl: (cl['z'], -cl['y']))


def find_barrels_line(pieces, count):
    """Barrels in the elevation level (asset frame, barrels along +x): pieces on one axis line,
    no wider than three times the line's thinnest piece, together long along x."""
    items = []
    for idx, (V, T) in enumerate(pieces):
        lo, hi = bounds(V);items.append((idx, lo, hi, (lo[1]+hi[1])/2, (lo[2]+hi[2])/2, max(hi[1]-lo[1], hi[2]-lo[2])/2))
    clusters = []
    for idx, lo, hi, cy, cz, r in sorted(items, key=lambda t: t[5]):
        for cl in clusters:
            if math.hypot(cy-cl['y'], cz-cl['z']) <= max(.1, .5*cl['rmin']) and r <= 3*max(cl['rmin'], .05):
                cl['pieces'].append(idx);cl['lo'] = [min(a, b) for a, b in zip(cl['lo'], lo)];cl['hi'] = [max(a, b) for a, b in zip(cl['hi'], hi)];cl['r'] = max(cl['r'], r);break
        else: clusters.append({'y': cy, 'z': cz, 'rmin': r, 'r': r, 'lo': list(lo), 'hi': list(hi), 'pieces': [idx]})
    tubes = [cl for cl in clusters if cl['hi'][0]-cl['lo'][0] > .5 and cl['hi'][0]-cl['lo'][0] >= 2*(2*cl['r'])]
    tubes.sort(key=lambda cl: (-round(cl['hi'][0], 1), -(cl['hi'][0]-cl['lo'][0])))
    chosen = tubes[:count]
    if len(chosen) < count: raise ValueError('found %d barrels, expected %d' % (len(chosen), count))
    return sorted(chosen, key=lambda cl: (cl['z'], -cl['y']))


def barrel_row(cl, pieces, i, exposed_x):
    pts = [p for idx in cl['pieces'] for p in pieces[idx][0]]
    x0, x1 = cl['lo'][0], cl['hi'][0];L = x1-x0
    front = [p for p in pts if p[0] >= x1-max(.05, .15*L)]
    radial = sorted(math.hypot(p[1]-cl['y'], p[2]-cl['z']) for p in front)
    outer = radial[-1] if radial else cl['r']
    inner = [r for r in radial if r > .3*outer and r < .92*outer]  # 2026-12-17: a pin hole (light_single200, 0.029 m in a 0.505 m tube) is not the bore
    bore = inner[0] if inner else None
    root, muzzle = [x0, cl['y'], cl['z']], [x1, cl['y'], cl['z']]
    start = min(max(exposed_x, x0), x1)
    return {'label': 'R24 barrel %d' % (i+1), 'root': root, 'muzzle': muzzle, 'centerM': [(x0+x1)/2, cl['y'], cl['z']],
            'axis': [1, 0, 0], 'outerRadiusM': outer, 'boreRadiusM': bore if bore else outer*.6,
            'boreSource': 'modelled inner tube' if bore else 'solid tube: 0.6 x outer radius',
            'muzzleRecessM': None, 'exposedStartX': start, 'fullLengthM': L, 'measuredTubeLengthM': L,
            'photoVisibleReachM': x1-start, 'weaponRole': 'turbolaser', 'mechanicalRole': 'moving-complete-barrel'}


def pack(points, indices, title_fields, codes=None, frame=None):
    """codes: per vertex, 0 for the structures' skin, k for palette colour k-1 (written as the vertex's u, in 1/65535; v stays 0).
    frame: (center, size) to quantize in (a distant-view mesh shares its near mesh's frame, so both decode the same way)."""
    lo, hi = bounds(points);size = [max(1e-6, hi[k]-lo[k]) for k in range(3)];center = [(hi[k]+lo[k])/2 for k in range(3)]
    if frame: center, size = frame
    n = len(points);ib = 2 if n < 65536 else 4;packed = bytearray()
    for p in points:
        for k in range(3): packed.extend(struct.pack('<h', round((p[k]-center[k])/size[k]*65532)))
    for i in range(len(points)): packed.extend(struct.pack('<HH', codes[i] if codes else 0, 0))
    for i in indices: packed.extend(struct.pack('<H' if ib == 2 else '<I', i))
    err = max(math.dist(p, [struct.unpack_from('<h', packed, i*6+k*2)[0]/65532*size[k]+center[k] for k in range(3)]) for i, p in enumerate(points))
    return {'n': n, 'faces': len(indices)//3, 'indexBytes': ib, 'c': center, 'size': size, 'bounds': [lo, hi],
            'maxQuantizationErrorM': err, 'data': base64.b64encode(bytes(packed)).decode('ascii')}


def norm_collider(pk, pts, idx):
    """The collision triangles as the game reads a structure's collider: each vertex as (p - c) / size, within +-0.5 (as the ISD
    bridge's). 2026-12-17: the pods were first written in metres, which the game read as fractions of the size, so a pod's volume came
    out about size_x*size_y*size_z times too large."""
    c, size = pk['c'], pk['size']
    return [round((pts[i][k]-c[k])/size[k], 5) for i in idx for k in range(3)]


class Lab(str):
    """A part's label that also carries its paint ('#rrggbb') through the levels, reductions and transforms."""
    def __new__(cls, text, paint=None):
        o = str.__new__(cls, text);o.paint = paint;return o


def plain_paint(paint):
    """2026-12-17 (user「白いところは構造物と同じスキンでそのまま色も変えられるように。黒いところや色がついてるとこは実際にその色で実装して」):
    None for a white part (light and grey: drawn with the structures' skin, in the colour the player gives it); the colour itself for a
    dark or coloured part. White: luminance at least SKIN_LUMINANCE and no hue (channels within SKIN_CHROMA of each other)."""
    if not isinstance(paint, str) or len(paint) != 7: return None
    r, g, b = (int(paint[i:i+2], 16) for i in (1, 3, 5))
    return None if (.3*r+.59*g+.11*b)/255 >= SKIN_LUMINANCE and max(r, g, b)-min(r, g, b) <= SKIN_CHROMA else paint.lower()


SKIN_LUMINANCE, SKIN_CHROMA = .6, 40


class Palette:
    """The colours of an asset's dark and coloured parts. 2026-12-17 (user「白いところは構造物と同じスキンでそのまま色も変えられるように。
    黒いところや色がついてるとこは実際にその色で実装して」): each vertex carries the code of its part's colour in its u coordinate
    (0: the structures' skin, k: palette[k-1]); a face never mixes parts, so clipping keeps the code."""
    def __init__(self): self.colors = []
    def code(self, label):
        c = getattr(label, 'paint', None)
        if c is None: return 0
        if c not in self.colors: self.colors.append(c)
        return self.colors.index(c)+1


def facet(V, T):
    """Give each flat face its own corners (user 2026-12-17「見ていて不自然なレベルで砲が丸められてるので角は取らずに外見上構造物とほぼ同じに」):
    the source parts are drawn flat, face by face, as structures are; the game smooths a reference mesh's normals over every
    triangle that shares a vertex, so a corner shared by two faces at an angle was shaded round. A vertex is shared only by
    triangles in the same plane direction (normals within about 0.06 degrees)."""
    out, ids, tris = [], {}, []
    for t in T:
        a, b, c = (V[i] for i in t);n = cross(sub(b, a), sub(c, a));L = math.sqrt(dot(n, n))
        key = tuple(round(x/L, 3) for x in n) if L > 1e-12 else None
        row = []
        for i in t:
            k = (i, key)
            if k not in ids: ids[k] = len(out);out.append(V[i])
            row.append(ids[k])
        tris.append(tuple(row))
    return out, tris


# 2026-12-17 (user「角は取らずに外見上構造物とほぼ同じに」): a triangle is merged away only where its corner moves off the face
# by at most this (about the packing's own rounding), so only the extra triangles inside a flat face go and every corner,
# edge and curve of the source stays where it is. It was 3 % of the piece's span (up to about 1.5 m), which rounded corners off.
PLANAR_RMS_M = .002


HIDDEN_OFFSET_M = .005


def _inside(points, V, T):
    """Ray parity (along a fixed skew direction) of each point against the closed shell (V, T): a boolean per point."""
    import numpy as np
    P = np.asarray(points, float);A = np.asarray(V, float)[np.asarray(T)[:, 0]];B = np.asarray(V, float)[np.asarray(T)[:, 1]];C = np.asarray(V, float)[np.asarray(T)[:, 2]]
    d = np.array([.5773, .6159, .5361]);e1, e2 = B-A, C-A;h = np.cross(d, e2);det = (e1*h).sum(1);ok = np.abs(det) > 1e-14;inv = np.where(ok, 1/np.where(ok, det, 1), 0)
    s = P[:, None, :]-A[None];u = (s*h[None]).sum(2)*inv;q = np.cross(s, e1[None]);v = (q*d).sum(2)*inv;t = (q*e2[None]).sum(2)*inv
    hit = ok[None] & (u >= 0) & (v >= 0) & (u+v <= 1) & (t > 0)
    return hit.sum(1) % 2 == 1


def _seg_hits(P0, P1, A, B, C, eps=1e-9):
    """[segments x triangles] any crossing (inclusive, so touching counts as crossing: the cull stays conservative)."""
    import numpy as np
    d = P1-P0;e1, e2 = B-A, C-A
    h = np.cross(d[:, None, :], e2[None]);det = (e1[None]*h).sum(2);okd = np.abs(det) > 1e-14;inv = np.where(okd, 1/np.where(okd, det, 1), 0)
    s = P0[:, None, :]-A[None];u = (s*h).sum(2)*inv;q = np.cross(s, e1[None]);v = (q*d[:, None, :]).sum(2)*inv;t = (q*e2[None]).sum(2)*inv
    return okd & (u >= -eps) & (v >= -eps) & (u+v <= 1+eps) & (t >= -eps) & (t <= 1+eps)


def _tris_cross(F, G, chunk=64):
    """Per face of F (M,3,3): does it cross any triangle of G (N,3,3)? Edges of F against G and edges of G against F."""
    import numpy as np
    out = np.zeros(len(F), bool)
    GA, GB, GC = G[:, 0], G[:, 1], G[:, 2]
    GE0 = np.concatenate([GA, GB, GC]);GE1 = np.concatenate([GB, GC, GA])
    for s0 in range(0, len(F), chunk):
        f = F[s0:s0+chunk];m = len(f);r = np.zeros(m, bool)
        for k in range(3):
            r |= _seg_hits(f[:, k], f[:, (k+1) % 3], GA, GB, GC).any(1)
        r |= _seg_hits(GE0, GE1, f[:, 0], f[:, 1], f[:, 2]).any(0)
        out[s0:s0+m] = r
    return out


def signed_volume(V, T):
    return sum((V[a][0]*(V[b][1]*V[c][2]-V[b][2]*V[c][1])-V[a][1]*(V[b][0]*V[c][2]-V[b][2]*V[c][0])+V[a][2]*(V[b][0]*V[c][1]-V[b][1]*V[c][0]))/6 for a, b, c in T)


def union_volume(pieces, N=256):
    """Volume of the union of closed pieces: lines along x on an N x N grid over y-z; each piece's hits pair up into spans
    (ray parity, a line through a seam of a piece leaves that piece out of the line), the spans of all pieces merge (Core referenceUnionVolume)."""
    import numpy as np
    allp = np.concatenate([np.asarray(V, float) for V, T, _ in pieces]);lo, hi = allp.min(0), allp.max(0)
    dy, dz = (hi[1]-lo[1])/N, (hi[2]-lo[2])/N
    if not (dy > 0 and dz > 0): return 0.0
    spans = {}
    for V, T, _ in pieces:
        A = np.asarray(V, float);I = np.asarray(T);a, b, c = A[I[:, 0]], A[I[:, 1]], A[I[:, 2]]
        y0, y1 = A[:, 1].min(), A[:, 1].max();z0, z1 = A[:, 2].min(), A[:, 2].max()
        i0, i1 = max(0, int((y0-lo[1])/dy)), min(N-1, int((y1-lo[1])/dy));j0, j1 = max(0, int((z0-lo[2])/dz)), min(N-1, int((z1-lo[2])/dz))
        ii, jj = np.meshgrid(np.arange(i0, i1+1), np.arange(j0, j1+1), indexing='ij');ii, jj = ii.ravel(), jj.ravel()
        Y = lo[1]+(ii+.5+1e-4*2**.5)*dy;Z = lo[2]+(jj+.5+1e-4*np.pi)*dz
        for s0 in range(0, len(Y), 4096):
            y, z = Y[s0:s0+4096, None], Z[s0:s0+4096, None]
            ay, az, by, bz, cy, cz = a[:, 1]-y, a[:, 2]-z, b[:, 1]-y, b[:, 2]-z, c[:, 1]-y, c[:, 2]-z
            u = by*cz-bz*cy;v = cy*az-cz*ay;w = ay*bz-az*by;S = u+v+w
            hit = (((u >= 0) & (v >= 0) & (w >= 0)) | ((u <= 0) & (v <= 0) & (w <= 0))) & (S != 0)
            X = np.where(hit, (u*a[:, 0]+v*b[:, 0]+w*c[:, 0])/np.where(S != 0, S, 1), np.nan)
            for r in np.where(hit.any(1))[0]:
                h = np.sort(X[r][~np.isnan(X[r])])
                if len(h) % 2: continue
                spans.setdefault((ii[s0+r], jj[s0+r]), []).extend(zip(h[0::2], h[1::2]))
    V = 0.0
    for sp in spans.values():
        sp.sort();L = 0.0;l, h = -1e300, -1e300
        for x0, x1 in sp:
            if x0 > h:
                if h > l: L += h-l
                l, h = x0, x1
            elif x1 > h: h = x1
        if h > l: L += h-l
        V += L*dy*dz
    return V


def _watertight(T):
    """Every edge of the piece is shared by exactly two of its triangles (a closed surface)."""
    from collections import Counter
    e = Counter()
    for a, b, c in T:
        for u, v in ((a, b), (b, c), (c, a)): e[(min(u, v), max(u, v))] += 1
    return bool(e) and all(k == 2 for k in e.values())


# 2026-12-17 (reference-fidelity review): `--audit OUT` checks the hidden-face cull independently and writes, per sheet,
# [removed faces, faces with a hole point, hole points on edges, hole points inside]; a hole point is a point 5 mm off a removed
# face from which some outward direction reaches no kept triangle of the same level. Off by default; the assets are unchanged.
AUDIT = {'on': False, 'sheet': '', 'result': {}}


def _audit_level(pieces, out):
    """Independent hole check of the cull: target = only the triangles KEPT at this level; points = a barycentric grid on each
    removed face (edges and corners included), 5 mm out along its outward normal; 26 directions in the outward hemisphere.
    A point is a hole if some direction hits no kept triangle. Returns [removed faces, faces with a hole point, hole points (edge), hole points (interior)]."""
    import numpy as np
    kept = {}
    for V, T, label in out: kept.setdefault(id(V), set()).update(map(tuple, T))
    W = np.concatenate([np.asarray(V, float)[np.asarray(T)] for V, T, _ in out]) if out else np.zeros((0, 3, 3))
    p0, e1, e2 = W[:, 0], W[:, 1]-W[:, 0], W[:, 2]-W[:, 0]
    dirs = [];g = (1+5**.5)/2
    for k in range(52):
        z = 1-2*(k+.5)/52;r = (1-z*z)**.5;t = 2*np.pi*k/g;dirs.append([r*np.cos(t), r*np.sin(t), z])
    dirs = np.array(dirs)
    S = 6;bary = np.array([(i/S, j/S, 1-(i+j)/S) for i in range(S+1) for j in range(S+1-i)]);edge = (bary == 0).any(1)
    res = [0, 0, 0, 0]
    for V, T, _ in pieces:
        A = np.asarray(V, float);ks = kept.get(id(V), set());rem = [t for t in T if tuple(t) not in ks]
        if not rem: continue
        vol = signed_volume(V, T);I = np.asarray(rem);a, b, c = A[I[:, 0]], A[I[:, 1]], A[I[:, 2]]
        n = np.cross(b-a, c-a);L = np.linalg.norm(n, axis=1);n = n/np.where(L > 0, L, 1)[:, None]*(1 if vol >= 0 else -1)
        P = (bary[None, :, 0:1]*a[:, None]+bary[None, :, 1:2]*b[:, None]+bary[None, :, 2:3]*c[:, None])+.005*n[:, None]
        hole = np.zeros(P.shape[:2], bool)
        flatP = P.reshape(-1, 3);flatN = np.repeat(n, len(bary), 0)
        for d in dirs:
            sel = np.where(flatN@d > 0)[0]
            if not len(sel) or not len(W): hole.reshape(-1)[sel] = True;continue
            h = np.cross(d, e2);det = (e1*h).sum(1);good = np.abs(det) > 1e-14;inv = np.where(good, 1/np.where(good, det, 1), 0)
            for s0 in range(0, len(sel), 256):
                q = sel[s0:s0+256];sv = flatP[q][:, None, :]-p0[None];u = (sv*h[None]).sum(2)*inv;qq = np.cross(sv, e1[None]);v = (qq@d)*inv;t = (qq*e2[None]).sum(2)*inv
                anyhit = (good[None] & (u >= 0) & (v >= 0) & (u+v <= 1) & (t > 1e-6)).any(1)
                hole.reshape(-1)[q[~anyhit]] = True
        res[0] += len(rem);res[1] += int(hole.any(1).sum());res[2] += int(hole[:, edge].sum());res[3] += int(hole[:, ~edge].sum())
    return res


def cull_hidden(pieces):
    """2026-12-17 (user「距離で切り替えと隠れた面の削除で進めて」): leave out the faces that nothing outside can see: a face that, moved
    HIDDEN_OFFSET_M off along its outward normal, lies wholly inside one other closed (watertight) piece of the same level (the same
    moving part: a face hidden by a part that moves relative to it can come into view, so it stays). "Wholly inside" is exact: the
    three corners of the moved face are inside that piece and no edge of the face crosses the piece's surface, nor any edge of the
    piece the face (touching counts as crossing, so the test only ever keeps a face it is unsure of). A face inside the union of the
    pieces can then never be on its outside, so no hole wider than the HIDDEN_OFFSET_M gap opens (the audit's only finding, four
    faces of launcher 58, came from its own 1 µm ray-start threshold: docs/r24-turret-models-2026-12-17.md) (reference-fidelity review 2026-12-17, third round: the earlier tests
    sampled the face at a few points, 4 then 15, and let a face whose edge stood out between the samples go; an independent ray
    audit found such slivers in 55B, 18, 45 and 41). A gap between two pieces keeps its faces. A piece wound inside out is read with
    its normals turned. A face of an open piece has no known outside, so both of its sides must be inside that piece (reference-
    fidelity review 2026-12-17: open occluders and single-sided panels)."""
    import numpy as np
    if len(pieces) < 2: return pieces
    sign, boxes, closed = [], [], []
    for V, T, _ in pieces:
        A = np.asarray(V, float);I = np.asarray(T);vol = (np.cross(A[I[:, 0]], A[I[:, 1]])*A[I[:, 2]]).sum()/6
        sign.append(1 if vol >= 0 else -1);boxes.append((A.min(0), A.max(0)));closed.append(_watertight(T))
    out = []
    for i, (V, T, label) in enumerate(pieces):
        A = np.asarray(V, float);I = np.asarray(T);a, b, c = A[I[:, 0]], A[I[:, 1]], A[I[:, 2]]
        n = np.cross(b-a, c-a);L = np.linalg.norm(n, axis=1);n = n/np.where(L > 0, L, 1)[:, None]*sign[i]
        # exact test: the face moved HIDDEN_OFFSET_M off along its normal must lie wholly inside one other closed piece — its three
        # corners inside, and no edge of it crossing that piece's surface nor any edge of that piece crossing it
        sides = [HIDDEN_OFFSET_M] + ([] if closed[i] else [-HIDDEN_OFFSET_M])
        hidden = np.zeros(len(T), bool)
        for j, (W, U, _) in enumerate(pieces):
            if j == i or not closed[j]: continue
            lo, hi = boxes[j];ok = ~hidden
            for o in sides:
                tri = np.stack([a, b, c], 1)+o*n[:, None, :]
                ok &= ((tri >= lo-1e-9).all(2) & (tri <= hi+1e-9).all(2)).all(1)
            rows = np.where(ok)[0]
            if not len(rows): continue
            good = np.ones(len(rows), bool)
            for o in sides:
                tri = np.stack([a[rows], b[rows], c[rows]], 1)+o*n[rows][:, None, :]
                good &= _inside(tri.reshape(-1, 3), W, U).reshape(-1, 3).all(1)
                good &= ~_tris_cross(tri, np.asarray(W, float)[np.asarray(U)])
            hidden[rows[good]] = True
        hidden &= L > 0
        keep = [t for t, h in zip(T, hidden) if not h]
        if keep: out.append((V, keep, label))
    if AUDIT['on']:
        r = _audit_level(pieces, out);st = AUDIT['result'].setdefault(AUDIT['sheet'], [0, 0, 0, 0])
        for q in range(4): st[q] += r[q]
    return out


FAR_REL = .01  # the distant-view mesh may depart from the near one by about this fraction of the gun's extent


def reduce_far(pieces, tol):
    """The distant-view mesh of a level (user 2026-12-17「距離で切り替え」): the visible faces merged while each collapse stays
    within `tol` metres (rms of its planes), split into flat faces."""
    out = []
    for V, T, label in cull_hidden(pieces):
        if len(T) > 4:
            positions, origins, faces, _ = reduce_component(V, T, 4, max_rms=tol, min_triangle_altitude=.002)
            used = sorted({v for f in faces for v in f[0]});m = {v: j for j, v in enumerate(used)}
            V, T = [positions[v] for v in used], [tuple(m[v] for v in f[0]) for f in faces]
        if T: out.append((*facet(V, T), label))
    return out


def mesh_error(P, V, T):
    """The largest distance from the points P to the triangles (V, T), in metres (numpy, exact point-triangle distance)."""
    import numpy as np
    if not len(P) or not len(T): return 0.0
    P = np.asarray(P, float);V = np.asarray(V, float);I = np.asarray(T);A, B, C = V[I[:, 0]], V[I[:, 1]], V[I[:, 2]]
    best = np.full(len(P), np.inf)
    for s in range(0, len(P), 512):
        p = P[s:s+512, None, :];ab, ac, ap = B-A, C-A, p-A
        d1, d2 = (ab*ap).sum(2), (ac*ap).sum(2);bp = p-B;d3, d4 = (ab*bp).sum(2), (ac*bp).sum(2);cp = p-C;d5, d6 = (ab*cp).sum(2), (ac*cp).sum(2)
        va, vb, vc = d3*d6-d5*d4, d5*d2-d1*d6, d1*d4-d3*d2;den = va+vb+vc;den = np.where(np.abs(den) < 1e-20, 1e-20, den)
        v, w = vb/den, vc/den;q = A+v[..., None]*ab+w[..., None]*ac
        # outside the face: the nearest point of the three edges
        def seg(a, b):
            t = np.clip(((p-a)*(b-a)).sum(2)/np.maximum(((b-a)*(b-a)).sum(1), 1e-20), 0, 1);return a+t[..., None]*(b-a)
        inside = (va >= 0) & (vb >= 0) & (vc >= 0)
        dist = np.where(inside, np.linalg.norm(p-q, axis=2), np.minimum(np.minimum(np.linalg.norm(p-seg(A, B), axis=2), np.linalg.norm(p-seg(B, C), axis=2)), np.linalg.norm(p-seg(C, A), axis=2)))
        best[s:s+512] = dist.min(1)
    return float(best.max())


def reduce_level(pieces, budget):
    """Merge the extra triangles inside the flat faces of a level's pieces (no corner of the source moves), then give each
    flat face its own corners; returns [(points, tris, label)]. `budget` no longer limits the shape: it is only the
    target the merging stops at when it is reached first."""
    out = []
    for V, T, label in cull_hidden(pieces):
        if len(T) > 12:
            positions, origins, faces, _ = reduce_component(V, T, 4, max_rms=PLANAR_RMS_M, min_triangle_altitude=.002)
            used = sorted({v for f in faces for v in f[0]});m = {v: j for j, v in enumerate(used)}
            V, T = [positions[v] for v in used], [tuple(m[v] for v in f[0]) for f in faces]
        out.append((*facet(V, T), label))
    return out


# The mount plane (where the hull surface meets the gun). By default the turning part's foot, the round fixed base sinking
# below it. 2026-12-17 (user, on the Dreadnought): some guns sink further, as their sheets were drawn to sit:
#  15 「40TTの8連装は皿の上面の少し下まではめり込ませて」: the plane a tenth of the dish's height below the dish's top;
#  18/20 「2880TTも自然に下面を減り込ませて」: the lower fifth of the turning housing (its curved skirt) inside the hull;
#  06/36/36B/37 「500GT、240GTの球形砲もめり込ませて」: the ball sunk to 35% of its height;
#  02 「点防御の02は支柱を含んで」: the plane at the post's foot, so the round post stands on the hull.
MOUNT_SINK_DISH = {'15': ('砲塔下部・回転盤', .1)}
MOUNT_SINK_HOUSING = {'18': .2, '20': .2}
MOUNT_SINK_BALL = {'06': .35, '36': .35, '36B': .35, '37': .35}
MOUNT_AT_POST = {'02'}
# 2026-12-17 (user「40TT舷側2連装が変に減り込んでるのと回転位置の円形が下面に置かれてる。そうではなく接地面になる背面に円形を置いて」,
# answer「70TT×2 舷側（29番）」): the sheet draws this side gun lying on its wall, the wall as its floor and the barrels pointing up out of it.
# The whole gun is turned rigidly (no resting-tilt levelling of the barrels alone): the sheet's up becomes the asset's +x (out of the
# wall, the wall gun's forward), so the round base is on the back, the wall plane is x = 0 and the barrels keep their angle to the base.
WALL_BACK = {'29'}
# 2026-12-31 a casemate (scripts/build-ship-weapons.py W17): the source's own zero is the hull's face, its room lies behind it.
MOUNT_AT_FACE = set()


def mount_plane(number, fixed, trav, elev):
    if number in MOUNT_AT_FACE: return 0.0
    foot = min(p[1] for V, T, _ in (trav+elev or fixed) for p in V)
    if number in MOUNT_SINK_DISH:
        label, k = MOUNT_SINK_DISH[number]
        dish = max(([V for V, T, l in trav+fixed if l.endswith(label)]), key=lambda V: max(p[1] for p in V)-min(p[1] for p in V))
        lo, hi = min(p[1] for p in dish), max(p[1] for p in dish)
        return hi-k*(hi-lo)
    if number in MOUNT_SINK_HOUSING:
        top = max(p[1] for V, T, _ in trav for p in V)
        return foot+MOUNT_SINK_HOUSING[number]*(top-foot)
    if number in MOUNT_SINK_BALL:
        shell = [p for V, T, l in elev if '球殻' in l or '主外板' in l for p in V]
        lo, hi = min(p[1] for p in shell), max(p[1] for p in shell)
        return lo+MOUNT_SINK_BALL[number]*(hi-lo)
    if number in MOUNT_AT_POST and fixed:
        return min(p[1] for V, T, _ in fixed for p in V)
    return foot


# 2026-12-25 #216 (user「砲塔下のバスケットと指示台がずれる」): the training axis is the middle of the round fixed base (円台, the basket that sinks into
# the hull). On every sheet whose turning level has a round part of its own (a turntable, a skirt) that part shares the base's centre; the middle of the whole
# turning level's box, taken before, lies up to 9.6 m beside it where the house reaches farther fore than aft, so the base stood beside its round support and
# the house swung off its ring. Without a round fixed base (15) it is the widest round part of the turning level on the gun's mid-plane (its turntable);
# a gun with neither (30, 34, 25, 41, 43, 44, 46) keep the origin; a ball turns about its own centre (ball_of). In the asset frame, plan only.
def ball_of(shell):
    """The ball of a ball gun among its shell pieces: the widest one as wide along all three axes (to 3%). (centre, radius) or None.
    The box of the whole shell takes in the hood and the front plates, so its middle lies up to 1.7 m before the ball's (2026-12-25 #216)."""
    rows = []
    for V in shell:
        lo, hi = bounds(V);w = [hi[k]-lo[k] for k in range(3)]
        if max(w)-min(w) <= .03*max(w): rows.append((max(w), [(lo[k]+hi[k])/2 for k in range(3)]))
    return (lambda w, c: (c, w/2))(*max(rows)) if rows else None


def ring_centre(number, fixed, trav, sphere):
    if number in WALL_BACK or sphere: return [0.0, 0.0]
    rows = []
    for level in (fixed, trav):
        for V in level:
            if not plan_round(V): continue
            lo, hi = bounds(V);c = [(lo[k]+hi[k])/2 for k in (0, 2)]
            if abs(c[1]) <= .05: rows.append((hi[0]-lo[0], c))
        if rows: break
    if not rows: return [0.0, 0.0]
    x, z = max(rows, key=lambda r: r[0])[1]
    return [round(x, 4)+0.0, round(z, 4)+0.0 if abs(z) > .005 else 0.0]


def build_one(d, number, old):
    top, fixed_ids, trav_ids, elev_ids = group_levels(d, number)
    parts = {p['id']: p for p in d['parts']}
    def pieces(ids):
        r = []
        for pid in ids:
            V, T = part_mesh(parts[pid])
            for cV, cT in components(V, T): r.append((cV, cT, Lab(parts[pid].get('label', ''), plain_paint(parts[pid].get('paint')))))
        return r
    # 2026-12-17 (user「固定台座は円形以外は含めない。円形部分は艦内に入り込む区画扱い」): only the round parts
    # of the fixed base are kept; they sit below the mount plane, inside the hull, as part of the gun's compartment.
    dropped_fixed = [parts[pid].get('label', '') for pid in fixed_ids if not plan_round(part_mesh(parts[pid])[0])]
    pod_ids = [pid for pid in fixed_ids if not plan_round(part_mesh(parts[pid])[0])]
    fixed_ids = [pid for pid in fixed_ids if plan_round(part_mesh(parts[pid])[0])]
    fixed, trav, elev = pieces(fixed_ids), pieces(trav_ids), pieces(elev_ids)
    allpts = [p for V, T, _ in fixed+trav+elev for p in V]
    # Elevation pivot: the 横軸 part's centre, else (ball/sphere) the sphere shell's, else the level's.
    axle = [V for V, T, label in elev if '横軸' in label or '円形側板の軸' in label or '共通軸' in label]
    shell = [V for V, T, label in elev if '球殻' in label or '球形外板' in label or '内球面' in label]
    ref = axle or shell or [V for V, T, label in elev]
    lo, hi = bounds([p for V in ref for p in V]);pivot_w = [(lo[k]+hi[k])/2 for k in range(3)]
    # Barrel direction: the longest clearly elongated moving piece, pointing away from the pivot.
    elo, ehi = bounds([p for V, T, _ in elev for p in V]);espan = max(ehi[k]-elo[k] for k in range(3))
    best = None
    AXLE = ('横軸', '共通軸', '円形側板の軸')
    adir = principal([p for V in axle for p in V])[0] if axle else None
    for V, T, label in elev:
        if len(V) < 4 or any(a_ in label for a_ in AXLE): continue
        v, el, ext, m = principal(V)
        if adir and abs(dot(v, adir)) > .3: continue
        if el >= 2.5 and ext >= .15*espan and (best is None or ext > best[2]):
            if dot(v, sub(m, pivot_w)) < 0: v = [-x for x in v]
            best = (v, el, ext)
    repose = 0.0
    if number in WALL_BACK:
        plane = mount_plane(number, fixed, trav, elev)
        turn = lambda q: [q[1], -q[0], q[2]]  # a proper rotation about z: the sheet's +y to +x, its +x to -y
        fixed, trav, elev = [[([turn(p) for p in V], T, label) for V, T, label in L] for L in (fixed, trav, elev)];pivot_w = turn(pivot_w)
        yref = [p for V, T, _ in trav for p in V] or [p for V in ref for p in V];ylo, yhi = bounds([turn(p) for p in yref] if not trav else yref)
        frame = Frame('+x', [plane, (ylo[1]+yhi[1])/2, (ylo[2]+yhi[2])/2]);forward = '+x'
    # 2026-12-17: level every resting tilt (R24 04 rests about 1° up); the game's rest pose is a level barrel.
    if number in WALL_BACK: pass
    elif best and abs(best[0][1]) > math.sin(math.radians(.05)):
        d_ = best[0];h = [d_[0], 0, d_[2]];hl = math.hypot(h[0], h[2])
        if hl < math.sin(math.radians(10)):
            av = adir or [0, 0, 1]
            h = [-abs(av[2]) if abs(av[2]) >= abs(av[0]) else 0, 0, -abs(av[0]) if abs(av[0]) > abs(av[2]) else 0]
        hl = math.hypot(h[0], h[2]);h = [h[0]/hl, 0, h[2]/hl]
        axis = cross(d_, h);al = math.sqrt(dot(axis, axis));axis = [x/al for x in axis]
        repose = math.acos(max(-1, min(1, dot(d_, h))))
        elev = [([rotate_about(p, pivot_w, axis, repose) for p in V], T, label) for V, T, label in elev]
        forward = max(['+x', '-x', '+z', '-z'], key=lambda f: {'+x': h[0], '-x': -h[0], '+z': h[2], '-z': -h[2]}[f])
    elif best:
        forward = max(['+x', '-x', '+z', '-z'], key=lambda f: {'+x': best[0][0], '-x': -best[0][0], '+z': best[0][2], '-z': -best[0][2]}[f])
    else:
        elo, ehi = bounds([p for V, T, _ in elev for p in V])
        reach = {'+x': ehi[0]-pivot_w[0], '-x': pivot_w[0]-elo[0], '+z': ehi[2]-pivot_w[2], '-z': pivot_w[2]-elo[2]}
        forward = max(reach, key=reach.get)
    if number in FIXED_FORWARD: forward = FIXED_FORWARD[number]
    allpts = [p for V, T, _ in fixed+trav+elev for p in V]
    # The asset's origin: the traverse level's plan centre, else the pivot's. The gun is mounted and trains about ring_centre's point ('mount').
    if number not in WALL_BACK:
        yref = [p for V, T, _ in trav for p in V] or [p for V in ref for p in V]
        ylo, yhi = bounds(yref);ymin = mount_plane(number, fixed, trav, elev)
        frame = Frame(forward, [(ylo[0]+yhi[0])/2, ymin, (ylo[2]+yhi[2])/2])
    tf = lambda L: [([frame(p) for p in V], T, label) for V, T, label in L]
    ring = ring_centre(number, *[[[frame(p) for p in part_mesh(parts[pid])[0]] for pid in ids] for ids in ([] if number in WALL_BACK else fixed_ids, [] if number in WALL_BACK else trav_ids)], bool(shell and not trav))
    fixed, trav, elev = tf(fixed), tf(trav), tf(elev);pivot = frame(pivot_w)
    # A ball gun turns and elevates about the centre of its ball, as levelled above.
    ball = ball_of([V for V, T, label in elev if '球殻' in label or '球形外板' in label or '内球面' in label]) if shell and not trav and not axle else None
    if ball and max(abs(ball[0][k]-pivot[k]) for k in range(3)) <= .005: ball = None  # the shell's box has the same middle
    if ball: pivot = [round(v, 6)+0.0 if abs(v) > .005 else 0.0 for v in ball[0]];ring = [round(pivot[k], 4) for k in (0, 2)]
    pod = None
    if number in POD_SHEETS and pod_ids:
        whole = tf(pieces(pod_ids));L = reduce_level(whole, POD_BUDGET);pts, idx, codes, pal = [], [], [], Palette()
        for V, T, label in L:
            fv = len(pts);pts.extend(V);codes.extend([pal.code(label)]*len(V))
            for t in T: idx.extend(fv+v for v in t)
        pk = pack(pts, idx, None, codes);pk.update({'palette': pal.colors} if pal.colors else {});kind = '側面格子型' if number.startswith('55') else '低背型'
        pod = {'title': 'モン・カラマリ砲ポッド（%s・%s）' % (kind, top['name'].split('\u3000')[1]), 'kind': 'struct', 'plainMetal': True, 'paletteCodes': True,
               'source': 'User-supplied R24 turret sheet KUAT_73_R24.json (2026-12-17), group ' + top['name'] + ', the non-round fixed parts',
               'sourceSha256': SOURCE_SHA256, 'sourceGroup': top['name'], **pk,
               'gunMountM': [-pk['c'][k] for k in range(3)],  # where the gun's mount is, from the pod's centre
               'collider': norm_collider(pk, pts, idx),
               # 2026-12-18 #149: the volume of the union of the pod's pieces (they overlap; the mesh's signed volume counts the overlaps twice),
               # in the unit box of the asset's size, so Core gives a pod part this times its three sizes (referenceUnionVolume). Measured on the
               # whole closed pieces, before cull_hidden opens the faces hidden inside other pieces (an opened piece drops out of the ray count).
               'unionVolume': round(union_volume(whole)/(pk['size'][0]*pk['size'][1]*pk['size'][2]), 6)}
    count = R24_BARRELS.get(number, old['barrels']);pieces_e = [(V, T) for V, T, _ in elev]
    # A fixed sheet is one level whose long housings are also elongated: its barrels are the slender tubes (at most FIXED_BARREL_WMAX across).
    clusters = find_barrels(pieces_e, count, FIXED_BARREL_WMAX if number in FIXED_SHEETS else None)
    barrel_ids = {i for cl in clusters for i in cl['pieces']}
    body_e = [p for i, (V, T) in enumerate(pieces_e) if i not in barrel_ids for p in V]
    # Barrels leave the housing where the non-barrel moving geometry ends on their line.
    out_budget = BUDGET_SMALL if (old.get('boltTT') or 0) < 1 else BUDGET_LARGE
    levels = [fixed, trav, [e for i, e in enumerate(elev) if i not in barrel_ids]]
    keep = sum(len(e[1]) for i, e in enumerate(elev) if i in barrel_ids)
    rest = sum(len(T) for L in levels for V, T, _ in L) or 1
    reduced = [reduce_level(L, max(50, (out_budget-min(keep, out_budget//2))*sum(len(T) for V, T, _ in L)/rest)) for L in levels]
    barrel_pieces = []
    for cl in clusters:
        group = [elev[i] for i in cl['pieces']];barrel_pieces.append(reduce_level(group, max(24, (out_budget//2)//max(1, len(clusters)))))
    points, indices, comps, codes, pal = [], [], [], [], Palette()
    def put(L, role):
        for V, T, label in L:
            fv, fi = len(points), len(indices);points.extend(V);codes.extend([pal.code(label)]*len(V))
            for t in T: indices.extend(fv+v for v in t)
            comps.append({'label': label or role, 'componentRole': role, 'firstVertex': fv, 'vertices': len(V), 'firstIndex': fi, 'indices': len(T)*3})
    put(reduced[0], 'fixed-base');tv, ti = len(points), len(indices)
    put(reduced[1], 'traverse-housing');ev, ei = len(points), len(indices)
    put(reduced[2], 'elevating-cradle')
    rows = []
    for i, (cl, L) in enumerate(zip(clusters, barrel_pieces)):
        fv, fi = len(points), len(indices);put(L, 'barrel')
        line = [p for p in body_e if math.hypot(p[1]-cl['y'], p[2]-cl['z']) <= cl['r']*1.5 and p[0] <= cl['hi'][0]]
        exposed = max([p[0] for p in line], default=cl['lo'][0])
        row = barrel_row(cl, pieces_e, i, exposed);row['_pieces'] = [(elev[j][2], [round(v, 2) for v in bounds(elev[j][0])[0]], [round(v, 2) for v in bounds(elev[j][0])[1]]) for j in cl['pieces']]
        row.update({'firstVertex': fv, 'vertices': len(points)-fv, 'firstIndex': fi, 'indices': len(indices)-fi})
        if number in R24_BARREL_LENGTH_M: row['fullLengthM'] = R24_BARREL_LENGTH_M[number];row['lengthSource'] = 'R24 sheet 砲身長'
        rows.append(row)
    packed = pack(points, indices, None, codes)
    if pal.colors: packed['palette'] = pal.colors
    # The distant-view mesh, in the same levels and order (its own split indices), the same palette and frame. Its departure from
    # the near mesh (largest distance either way, in metres) is written with it: the game switches when that is under half a pixel.
    span = max(packed['size']);tol = FAR_REL*span
    fpts, fidx, fcodes = [], [], []
    def fput(L):
        for V, T, label in L:
            fv = len(fpts);fpts.extend(V);fcodes.extend([pal.code(label)]*len(V))
            for t in T: fidx.extend(fv+v for v in t)
    fput(reduce_far(levels[0], tol));fti = len(fidx);ftv = len(fpts)
    fput(reduce_far(levels[1], tol));fei = len(fidx);fev = len(fpts)
    fput(reduce_far(levels[2], tol))
    for cl in clusters: fput(reduce_far([elev[i] for i in cl['pieces']], tol))
    if len(fidx) < len(indices)*.9:
        fp = pack(fpts, fidx, None, fcodes, (packed['c'], packed['size']))
        err = max(mesh_error(points, fpts, [fidx[i:i+3] for i in range(0, len(fidx), 3)]), mesh_error(fpts, points, [indices[i:i+3] for i in range(0, len(indices), 3)]))
        packed['lod'] = {'n': fp['n'], 'faces': fp['faces'], 'indexBytes': fp['indexBytes'], 'data': fp['data'], 'errorM': round(err, 4),
                         'traverseVertexStart': ftv, 'traverseIndexStart': fti, 'elevationVertexStart': fev, 'elevationIndexStart': fei}
    house = [p for V, T, _ in (trav or [e for i, e in enumerate(elev) if i not in barrel_ids]) for p in V]
    hull = convex_hull(house)
    # 2026-12-17 (user「円形部分は館内に入り込む区画扱い」): the round base is the part below the mount plane; clip its hull
    # at y = 0 so it does not count the gunhouse's volume a second time (vertices below the plane plus the plane's cut of every edge).
    base_hull = None
    if fixed:
        bh = convex_hull([p for V, T, _ in fixed for p in V])
        if bh:
            ax = 0 if number in WALL_BACK else 1  # the mount plane: x = 0 for a gun on its back (the wall), else y = 0
            # Clipped at the moving part's foot, not at the mount plane: where the mount plane is raised (a sunk gun), the band between
            # the foot and the plane is in the gunhouse hull already and is not counted twice (physics review 2026-12-18: the 2880 TT
            # triple's base hull grew 26,814 -> 124,928 m³ when clipped at the raised plane).
            foot = min([p[ax] for V, T, _ in trav+elev for p in V], default=0.0);clip = min(0.0, foot)
            HV = bh['verticesM'];below = [v for v in HV if v[ax] <= clip]
            cut = [[a[k]+(b[k]-a[k])*((clip-a[ax])/(b[ax]-a[ax])) if k != ax else clip for k in range(3)] for a in HV if a[ax] < clip for b in HV if b[ax] > clip]
            base_hull = convex_hull(below+cut)
    convexes = ([{'label': 'R24 gunhouse hull', **hull}] if hull else [])+([{'label': 'R24 round base (inside the hull)', **base_hull}] if base_hull else [])
    asset = {k: old[k] for k in KEEP_KEYS if k in old}
    if number in R24_SHOT:
        bolt, title = R24_SHOT[number];asset.update({'boltTT': bolt, 'volleyTT': bolt*R24_BARRELS.get(number, old['barrels']), 'title': title})
    asset.update({'kind': 'fit', 'plainMetal': True, 'paletteCodes': True,
                  'source': 'User-supplied R24 turret sheet KUAT_73_R24.json (2026-12-17), group ' + top['name'],
                  'sourceSha256': SOURCE_SHA256, 'sourceGroup': top['name'],
                  'polygonBudget': {'unit': 'triangles', 'maximum': packed['faces'], 'distantView': packed.get('lod', {}).get('faces'), 'countsAllFixedAndMovingGeometry': True, 'note': '2026-12-17: no budget; the visible source faces (flat faces merged within 2 mm), and a distant-view mesh'},
                  **packed, 'mount': [ring[0], 0, ring[1]], 'forward': [1, 0, 0], 'up': [0, 1, 0],
                  'barrels': len(rows), 'barrelCenters': rows, 'muzzlePoints': [r['muzzle'] for r in rows],
                  'barrelAxis': [1, 0, 0], 'elevationAxis': [0, 0, 1], 'elevationPivot': pivot,
                  'traverseVertexStart': tv, 'traverseIndexStart': ti,
                  'elevationVertexStart': ev, 'elevationIndexStart': ei, 'housingVertices': ev, 'housingFaces': ei//3,
                  'drivePivots': [], 'noSupportPedestal': True, 'supportStandHeightM': 0,
                  'turretCompartment': {'version': 1, 'role': 'gunhouse',
                                        'convexes': convexes,
                                        'volumeM3': sum(c['volumeM3'] for c in convexes),
                                        'excludes': ['barrels']},
                  'components': [],
                  # physics review 2026-12-17: the game's turret volume (turretModelVolume → rated power, cycle, heat) is read from
                  # the source pieces before hidden faces are culled, so culling (a drawing saving) changes no physical value. It is the volume of their
                  # union (physics and reference-fidelity reviews 2026-12-17, second round): pieces overlap (a barrel sleeve in its housing), and
                  # the sum of the pieces' volumes counted the overlap twice (09: 1,551 m³ summed, 861 m³ the union).
                  'meshVolumeM3': round(union_volume(fixed+trav+elev), 3)})
    if number in WALL_BACK:
        # The gun turns about the wall's up through its elevation axle, not about the wall plane (reference-fidelity review 2026-12-18):
        # the turning cradle stays in its fixed housing.
        asset['traversePivot'] = [pivot[0], 0.0, pivot[2]]
    if shell and not trav:
        slo, shi = bounds([frame(p) for V in shell for p in V])
        asset['sphereCenterM'] = [(slo[k]+shi[k])/2 for k in range(3)];asset['sphereRadiusM'] = max(shi[k]-slo[k] for k in range(3))/2
        if ball: asset['sphereCenterM'] = pivot[:];asset['sphereRadiusM'] = ball[1]
    report = {'podFaces': pod and pod['faces'], 'podSize': pod and pod['size'], 'droppedFixedParts': dropped_fixed, 'baseBelowMountM': round(-min([p[0 if number in WALL_BACK else 1] for V, T, _ in fixed for p in V], default=0), 3), 'reposeDeg': round(math.degrees(repose), 2), 'number': number, 'asset': MAPPING.get(number, POD_SHEETS.get(number)), 'group': top['name'], 'forward': forward,
              'sourceTriangles': sum(len(T) for V, T, _ in fixed+trav+elev), 'faces': packed['faces'], 'vertices': packed['n'],
              'size': packed['size'], 'oldSize': old.get('size'), 'oldFaces': old.get('faces'),
              'levels': {'fixed': ti//3, 'traverse': (ei-ti)//3, 'elevation': packed['faces']-ei//3},
              'barrels': [{'measuredM': round(r['measuredTubeLengthM'], 3), 'usedM': r['fullLengthM'], 'outerR': round(r['outerRadiusM'], 3),
                           'boreR': round(r['boreRadiusM'], 3), 'boreSource': r['boreSource'], 'pieces': r.pop('_pieces')} for r in rows],
              'gunhouseM3': asset['turretCompartment']['volumeM3'], 'oldGunhouseM3': old.get('turretCompartment', {}).get('volumeM3'),
              'packedBytes': len(base64.b64decode(packed['data']))}
    return asset, report, pod


# 2026-12-17 (user「装備の実装を先に行って、JSONに入ってる装備は全て実装して」) the sheets that are not guns, taken whole as one still model.
# Launchers (user「艦載ミサイル、穴の数だけ」): one ship missile a hole. 57 (艦縁発射装置・1基) has one opening, a two-leaf lid (蓋A + 蓋B),
# its mouth up (+y). 58 (艦底用・7個 × 2列) has fourteen round covers; on the sheet its mouths face down (開口縁 at its low y, 奥板 at its
# high y), so it is turned over (y and z flipped, a proper rotation): the mouths are at the mount plane and the box sinks into the hull.
# Linkage (user「連接装置はそのまま中に区画を作ればいい」): 26/27 are ordinary structure parts; zones are made inside them as in any structure,
# and guns are placed on them. Their cups (受け口) are recorded as gunSeatsM: x, z = the centre of the cup's 円台, y = the example assembly's turret foot relative to the cup bottom
# (the example's turret sits 6.6 cm into the cup floor; a gun snapped to the seat comes to rest on the floor). Core.linkageGunSeat snaps to them.
STATIC_SHEETS = {
    '57': {'asset': 'r24_launcher57', 'kind': 'launcher', 'flip': False, 'title': '艦縁ミサイル発射装置'},
    '58': {'asset': 'r24_launcher58', 'kind': 'launcher', 'flip': True, 'title': '艦底ミサイル発射装置・7×2'},
    '26': {'asset': 'r24_linkage26', 'kind': 'linkage', 'flip': False, 'title': '武装用外装区画連接装置I'},
    '27': {'asset': 'r24_linkage27', 'kind': 'linkage', 'flip': False, 'title': '武装用外装区画連接装置II'},
}
STATIC_BUDGET = 2500  # triangles


def build_static(d, number):
    spec = STATIC_SHEETS[number];G = {g['id']: g for g in d['groups']}
    top = [g for g in d['groups'] if g['name'].split('\u3000')[0] == number]
    if len(top) != 1: raise ValueError(number + ': group not found')
    top = top[0];parts = {p['id']: p for p in d['parts']}
    def walk(g):
        r = list(g['parts'])
        for c in g['groups']: r += walk(G[c])
        return r
    pieces = []
    for pid in walk(top):
        V, T = part_mesh(parts[pid])
        for cV, cT in components(V, T): pieces.append((cV, cT, Lab(parts[pid].get('label', ''), plain_paint(parts[pid].get('paint')))))
    lo, hi = bounds([p for V, T, _ in pieces for p in V])
    sy = -1 if spec['flip'] else 1
    origin = [(lo[0]+hi[0])/2, lo[1], (lo[2]+hi[2])/2]
    # the mount plane: the sheet's floor (y = lo); turned over, the old floor (the mouths) stays the mount plane
    tf = lambda p: [p[0]-origin[0], sy*(p[1]-origin[1]), sy*(p[2]-origin[2])]
    pieces = [([tf(p) for p in V], T, label) for V, T, label in pieces]
    # 2026-12-17 (user「発射器の土台は無くしていい」): 57's flat edge plates (艦縁台板, 55 x 58 m, 0.2-2.7 m thick) are left out;
    # the launcher stands on its own body (下部外板), whose foot becomes the mount plane.
    if number == '57':
        pieces = [e for e in pieces if '台板' not in e[2]]
        foot = min(p[1] for V, T, _ in pieces for p in V);pieces = [([[p[0], p[1]-foot, p[2]] for p in V], T, label) for V, T, label in pieces]
        xs = bounds([p for V, T, _ in pieces for p in V]);cx, cz = (xs[0][0]+xs[1][0])/2, (xs[0][2]+xs[1][2])/2
        pieces = [([[p[0]-cx, p[1], p[2]-cz] for p in V], T, label) for V, T, label in pieces]
    extra = {}
    if spec['kind'] == 'launcher':
        # 2026-12-17 (user「ハッチ部分は丸めないでその角度のまま発射されるようにして」): the missiles leave along the hatch's own
        # outward normal (the lid or cover plate's largest face, turned to point up out of the launcher), from the hatch's centre.
        hatch = [(V, T) for V, T, label in pieces if (label.endswith('円形カバー') if number == '58' else (label.endswith('蓋A') or label.endswith('蓋B')))]
        best, axis = 0, [0, 1, 0]
        for V, T in hatch:
            for t in T:
                n = cross(sub(V[t[1]], V[t[0]]), sub(V[t[2]], V[t[0]]));L = math.sqrt(dot(n, n))
                if L > best: best, axis = L, [x/L for x in n]
        if axis[1] < 0: axis = [-x for x in axis]
        if number == '58':
            big = sorted([V for V, T in hatch], key=lambda V: -(bounds(V)[1][0]-bounds(V)[0][0]))[:14]
        else:
            # 2026-12-18 #150 (user, asked how many openings 57 has:「2 つ（蓋ごとに 1 発）」): lid A and lid B are two openings (each 5.82 m
            # round), one missile each; was one point at the centre of both lids together
            big = [[p for V, T, label in pieces if label.endswith(s) for p in V] for s in ('蓋A', '蓋B')]
        pts = []
        for V in big:
            b = bounds(V);pts.append([(b[0][k]+b[1][k])/2 for k in range(3)])
        pts.sort(key=lambda q: (round(q[2], 2), round(q[0], 2)))
        extra = {'launchPointsM': [[round(v, 4) for v in q] for q in pts], 'launchAxis': [round(v, 4) for v in axis]}
    else:
        # 2026-12-17 (user「何故搭載してる砲はなんで外部に出てる？元のJSONはこうではなかったはず」): the guns sit down inside the
        # cups, as the sheet's own fitted example P<number>-09 (two 200 GT x 4 turrets) shows them: each seat is that example's round
        # base (円台) centre in plan and its turret's foot (the turning part's lowest point, the game's mount plane) in height, measured
        # from the example's cup (受け口) and moved onto this sheet's cup.
        ex = [g for g in d['groups'] if g['name'].split('\u3000')[0] == 'P%s-09' % number and '連接' in g['name']]
        if len(ex) != 1: raise ValueError(number + ': fitted example P%s-09 not found' % number)
        ex = ex[0];expart = [parts[pid] for pid in ex['parts']]
        cup_ex = [p for q in expart if q.get('label', '').endswith('受け口') for p in part_mesh(q)[0]]
        cup_me = [p for V, T, label in pieces if label.endswith('受け口') for p in V]
        ce, cm = bounds(cup_ex), bounds(cup_me);shift = [(cm[0][k]+cm[1][k])/2-(ce[0][k]+ce[1][k])/2 for k in (0, 2)]
        floor_ex, floor_me = ce[0][1], cm[0][1]
        seats = []
        for q in expart:
            if '円台' not in q.get('label', ''): continue
            side = '前' if '前・' in q['label'] else '後'
            gun = [G[c] for c in ex['groups'] if side + '・砲塔本体' in G[c]['name']][0]
            foot = min(p[1] for pid in walk(gun) for p in part_mesh(parts[pid])[0])
            b = bounds(part_mesh(q)[0])
            seats.append([round((b[0][0]+b[1][0])/2+shift[0], 4), round(foot-floor_ex+floor_me, 4), round((b[0][2]+b[1][2])/2+shift[1], 4)])
        extra = {'gunSeatsM': sorted(seats), 'gunSeatSource': ex['name']}
    # 2026-12-17 (user「連接装置は特に簡略化などは行わずに、JSONの外装そのままでパーツとして実装して」): the linkage keeps every
    # source triangle of its exterior (only split into flat faces so its corners stay sharp); the launchers keep the planar-only reduction.
    L = [(*facet(V, T), label) for V, T, label in pieces] if spec['kind'] == 'linkage' else reduce_level(pieces, STATIC_BUDGET)
    pts, idx, codes, pal = [], [], [], Palette()
    for V, T, label in L:
        fv = len(pts);pts.extend(V);codes.extend([pal.code(label)]*len(V))
        for t in T: idx.extend(fv+v for v in t)
    pk = pack(pts, idx, None, codes)
    if pal.colors: pk['palette'] = pal.colors
    hull = convex_hull(pts)
    # the body without 57's flat edge plates (艦縁台板, 55 x 58 m and 0.2-2.7 m thick, they lie on the hull): the launcher's own volume
    body = convex_hull([p for V, T, label in pieces if '台板' not in label for p in V])
    extra['bodyVolumeM3'] = round(body['volumeM3'], 3) if body else 0
    asset = {'title': spec['title'], 'kind': 'fit' if spec['kind'] == 'launcher' else 'struct', 'plainMetal': True, 'paletteCodes': True,
             'source': 'User-supplied R24 turret sheet KUAT_73_R24.json (2026-12-17), group ' + top['name'] + (', turned over' if spec['flip'] else ''),
             'sourceSha256': SOURCE_SHA256, 'sourceGroup': top['name'], **pk, 'mount': [0, 0, 0], 'forward': [1, 0, 0], 'up': [0, 1, 0], **extra,
             'hullVolumeM3': hull['volumeM3'] if hull else 0,
             **({'collider': norm_collider(pk, pts, idx)} if spec['kind'] == 'linkage' else {})}
    report = {'number': number, 'asset': spec['asset'], 'group': top['name'], 'forward': '+x', 'reposeDeg': 0, 'faces': pk['faces'], 'oldFaces': None,
              'vertices': pk['n'], 'size': pk['size'], 'barrels': [], 'sourceTriangles': sum(len(T) for V, T, _ in pieces), **extra}
    return asset, report


BEGIN, END = '// BEGIN R24 TURRET MODELS', '// END R24 TURRET MODELS'


def load_registry(path):
    assets = {}
    for line in path.read_text(encoding='utf-8').split('\n'):
        if line.startswith('const YardReferenceData='): assets.update(json.loads(line.split('=', 1)[1].rstrip(';')).get('assets', {}))
        elif line.startswith('Object.assign(YardReferenceData.assets,'): assets.update(json.loads(line.split('.assets,', 1)[1][:-2]))
    return assets


def write_reference(path, assets):
    """Drop the replaced models from their old lines and write the R24 block (one line) at the end."""
    lines = path.read_text(encoding='utf-8').split('\n');out = [];skip = False
    for line in lines:
        if line == BEGIN: skip = True;continue
        if line == END: skip = False;continue
        if skip: continue
        if line.startswith('const YardReferenceData='):
            body = line.split('=', 1)[1];semi = body.endswith(';');o = json.loads(body.rstrip(';'))
            if any(k in o.get('assets', {}) for k in assets):
                for k in assets: o['assets'].pop(k, None)
                line = 'const YardReferenceData='+json.dumps(o, ensure_ascii=False, separators=(',', ':'))+(';' if semi else '')
        elif line.startswith('Object.assign(YardReferenceData.assets,'):
            body = line.split('.assets,', 1)[1];o = json.loads(body[:-2])
            if any(k in o for k in assets):
                for k in assets: o.pop(k, None)
                if not o: continue
                line = 'Object.assign(YardReferenceData.assets,'+json.dumps(o, ensure_ascii=False, separators=(',', ':'))+body[-2:]
        out.append(line)
    while out and out[-1] == '': out.pop()
    out += ['', BEGIN, '// Generated by scripts/build-r24-turrets.py from assets/source/turrets-r24/KUAT_73_R24.json.gz (user 2026-12-17); do not edit by hand.',
            'Object.assign(YardReferenceData.assets,'+json.dumps(assets, ensure_ascii=False, separators=(',', ':'))+');', END, '']
    path.write_text('\n'.join(out), encoding='utf-8')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--source', type=Path, default=SOURCE_GZ)
    ap.add_argument('--only', nargs='*')
    ap.add_argument('--json-output', type=Path)
    ap.add_argument('--report', type=Path)
    ap.add_argument('--write-reference', action='store_true')
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--audit', type=Path, help='write an independent hole check of the hidden-face cull (JSON)')
    a = ap.parse_args()
    AUDIT['on'] = bool(a.audit)
    d = load_source(a.source);ref = ROOT/'data/reference.js';current = load_registry(ref)
    imperial2 = {}
    for line in (ROOT/'data/imperial2.js').read_text(encoding='utf-8').split('\n'):
        if line.startswith('Object.assign(YardImperial2Data.assets,'): imperial2.update(json.loads(line.split('.assets,', 1)[1][:-2]))
    previous = {**imperial2, **{k: v for k, v in current.items() if 'KUAT_73_R24' not in str(v.get('source', ''))}}
    old_path = ROOT/'assets/source/turrets-r24/replaced-models.json'
    old_meta = json.loads(old_path.read_text(encoding='utf-8')) if old_path.exists() else {}
    assets, reports, errors = {}, [], []
    for number in list(MAPPING)+[n for n in POD_SHEETS if n not in MAPPING]+list(NEW_SHEETS):
        if a.only and number not in a.only: continue
        AUDIT['sheet'] = number
        if number in NEW_SHEETS:
            key, n, bolt, title = NEW_SHEETS[number]
            old = {'barrels': n, 'boltTT': bolt, 'volleyTT': bolt*n, 'title': title}
        else:
            key = MAPPING.get(number) or MAPPING['55'+number[2:]]
            old = old_meta.get(key) or previous.get(key)
        if old is None: raise SystemExit(key + ': no model to replace')
        try: asset, rep, pod = build_one(d, number, old)
        except ValueError as e:
            errors.append(number + ': ' + str(e));continue
        if number in MAPPING or number in NEW_SHEETS: assets[key] = asset
        if pod: assets[POD_SHEETS[number]] = pod
        reports.append(rep)
    for number in STATIC_SHEETS:
        if a.only and number not in a.only: continue
        AUDIT['sheet'] = number
        try: asset, rep = build_static(d, number)
        except ValueError as e:
            errors.append(number + ': ' + str(e));continue
        assets[STATIC_SHEETS[number]['asset']] = asset;reports.append(rep)
    if a.write_reference and not a.only:
        missing = [k for k in MAPPING.values() if k not in old_meta]
        if missing:  # the replaced models' behaviour settings, recorded once before their registrations go
            for k in missing:
                o = previous[k]
                old_meta[k] = {**{x: o[x] for x in KEEP_KEYS+['barrels'] if x in o}, 'size': o['size'], 'faces': o['faces'],
                               'turretCompartment': {'volumeM3': o.get('turretCompartment', {}).get('volumeM3')}}
            old_path.parent.mkdir(parents=True, exist_ok=True);old_path.write_text(json.dumps(old_meta, ensure_ascii=False, indent=1)+'\n', encoding='utf-8')
        if not SOURCE_GZ.exists():
            raw = Path(a.source).read_bytes();raw = gzip.decompress(raw) if raw[:2] == b'\x1f\x8b' else raw
            SOURCE_GZ.write_bytes(gzip.compress(raw, compresslevel=9, mtime=0))
        write_reference(ref, assets)
    if a.json_output: a.json_output.write_text(json.dumps(assets, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    if a.audit: a.audit.write_text(json.dumps(AUDIT['result']), encoding='utf-8')
    if a.report: a.report.write_text(json.dumps(reports, ensure_ascii=False, indent=1), encoding='utf-8')
    print('\n'.join('%s %-28s %s r%s faces %5d (old %5s) verts %5d size %s barrels %s' % (r['number'], r['asset'], r['forward'], r['reposeDeg'], r['faces'], r['oldFaces'], r['vertices'],
                    'x'.join('%.1f' % v for v in r['size']), ' '.join('%.2f/%.2f' % (b['measuredM'], b['usedM']) for b in r['barrels'])) for r in reports))
    if errors: print('FAILED', *errors, sep='\n  ')
    if a.check:
        stale = [k for k, v in assets.items() if current.get(k) != v]
        if stale: raise SystemExit('R24 turret registrations are stale: ' + ', '.join(stale))


if __name__ == '__main__': main()
