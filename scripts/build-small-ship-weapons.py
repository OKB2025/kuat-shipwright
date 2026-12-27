#!/usr/bin/env python3
"""Weapon models of the user's eleven small-ship weapons S01 to S11 (2026-12-27, KUAT_small_ships.zip, Weapons_S01-S11.json).

The source is the user's own design, kept as it was sent (assets/source/small-ship-weapons/small-ship-weapons.json.gz): one group of
structures a weapon, its figures in the group's name. The guns are read by the R24 sheet's converter (scripts/build-r24-turrets.py), as
scripts/build-ship-weapons.py reads the guns built of structures: the same levels, barrels, hidden faces and distant-view mesh. What differs:
the mount plane is the foot of the gun's own base plate (it stands on the hull as drawn, not sunk in it); S10 is a fixed gun, one still
level with its base; S11 has a dish and no barrel, its mouth is the middle of the dish's front; S09 is a rack with its bomb, one still model.

Usage:
  python3 scripts/build-small-ship-weapons.py --write-reference   (rewrites this script's block of data/reference.js)
  python3 scripts/build-small-ship-weapons.py --check             (registrations match)
  python3 scripts/build-small-ship-weapons.py [--source F] [--only S01 ...] [--json-output F]
"""
import argparse, gzip, hashlib, importlib.util, json, math
from multiprocessing import Pool
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location('build_r24_turrets', ROOT/'scripts/build-r24-turrets.py')
R24 = importlib.util.module_from_spec(_spec);_spec.loader.exec_module(R24)
SOURCE_GZ = ROOT/'assets/source/small-ship-weapons/small-ship-weapons.json.gz'
SOURCE_NAME = 'User-supplied small-ship weapons (2026-12-27, Weapons_S01-S11.json), group '
# number -> (asset, barrels, one shot TT, lowest and highest elevation in degrees). Shots are the ones written in the group's name.
GUNS = {
    'S01': ('ssw_s01', 1, 2e-4, (-10, 85)), 'S02': ('ssw_s02', 4, 3.71e-7, (-10, 85)), 'S03': ('ssw_s03', 2, 8e-7, (-10, 85)),
    'S04': ('ssw_s04', 2, 3.1e-7, (-10, 85)), 'S05': ('ssw_s05', 1, 5.64e-7, (-10, 85)), 'S06': ('ssw_s06', 2, 2e-4, (-10, 85)),
    'S07': ('ssw_s07', 2, 2.21e-7, (-10, 85)), 'S08': ('ssw_s08', 2, 2.21e-7, (-10, 85)), 'S10': ('ssw_s10', 1, 5e-5, (0, 0)),
    'S11': ('ssw_s11', 0, 0, (-10, 85)),
}
BOMB = 'S09'
BEGIN, END = '// BEGIN SMALL SHIP WEAPONS', '// END SMALL SHIP WEAPONS'
_find = R24.find_barrels
R24.find_barrels = lambda pieces, count, wmax=None: _find(pieces, count, wmax) if count else []


def _gun(job):
    d, digest, number = job
    R24.MOUNT_AT_POST = set(R24.MOUNT_AT_POST) | set(GUNS)
    R24.plan_round = lambda V: True  # the base plate is kept whatever its outline (S07's and S10's are not round): it stands on the hull
    R24.FIXED_SHEETS = set(R24.FIXED_SHEETS) | {'S10'}
    R24.FIXED_FORWARD = {**R24.FIXED_FORWARD, **{k: '+x' for k in GUNS}}
    key, n, bolt, lim = GUNS[number]
    old = {'barrels': n, 'boltTT': bolt, 'volleyTT': bolt*n, 'jointLimits': {'lo': math.radians(lim[0]), 'hi': math.radians(lim[1])}}
    a, rep, _ = R24.build_one(d, number, old)
    a['source'] = SOURCE_NAME+a['sourceGroup'];a['sourceSha256'] = digest;a['title'] = a['sourceGroup'].split('\u3000')[-1]
    a['polygonBudget']['note'] = 'the visible source faces (flat faces merged within 2 mm), and a distant-view mesh'
    for i, r in enumerate(a['barrelCenters']): r['label'] = 'barrel %d' % (i+1);r['lengthSource'] = 'measured on the source structure'
    if not n: a['muzzlePoints'] = [[a['bounds'][1][0], a['elevationPivot'][1], a['elevationPivot'][2]]]
    return key, a, '%s %-8s faces %5d far %5s size %s barrels %s dropped %s pivot %s' % (number, key, a['faces'], (a.get('lod') or {}).get('faces'), 'x'.join('%.2f' % v for v in a['size']), ' '.join('%.2f' % b['measuredM'] for b in rep['barrels']), rep['droppedFixedParts'], [round(v, 2) for v in a['elevationPivot']])


def _bomb(d, digest):
    """S09, a still model: the rack and the bomb in it, standing on the foot of its base."""
    G = {g['id']: g for g in d['groups']};parts = {p['id']: p for p in d['parts']}
    top = [g for g in d['groups'] if g['name'].split('\u3000')[0] == BOMB and '15GT' in g['name']][0]
    def walk(g):
        r = list(g['parts'])
        for c in g['groups']: r += walk(G[c])
        return r
    pieces = []
    for pid in walk(top):
        V, T = R24.part_mesh(parts[pid])
        for cV, cT in R24.components(V, T): pieces.append((cV, cT, R24.Lab(parts[pid].get('label', ''), R24.plain_paint(parts[pid].get('paint')))))
    lo, hi = R24.bounds([p for V, T, _ in pieces for p in V]);o = [(lo[0]+hi[0])/2, lo[1], (lo[2]+hi[2])/2]
    pieces = [([[p[k]-o[k] for k in range(3)] for p in V], T, label) for V, T, label in pieces]
    pts, idx, codes, pal = [], [], [], R24.Palette()
    for V, T, label in R24.reduce_level(pieces, 0):
        fv = len(pts);pts.extend(V);codes.extend([pal.code(label)]*len(V))
        for t in T: idx.extend(fv+v for v in t)
    pk = R24.pack(pts, idx, None, codes)
    if pal.colors: pk['palette'] = pal.colors
    asset = {'title': top['name'].split('\u3000')[-1], 'kind': 'fit', 'plainMetal': True, 'paletteCodes': True, 'source': SOURCE_NAME+top['name'],
             'sourceSha256': digest, 'sourceGroup': top['name'], **pk, 'mount': [0, 0, 0], 'forward': [1, 0, 0], 'up': [0, 1, 0],
             'noSupportPedestal': True, 'meshVolumeM3': round(R24.union_volume(pieces), 3)}
    return 'ssw_s09', asset, '%s %-8s faces %5d size %s' % (BOMB, 'ssw_s09', pk['faces'], 'x'.join('%.2f' % v for v in pk['size']))


def _one(job): return _bomb(*job[:2]) if job[2] == BOMB else _gun(job)


def build(d, digest, only=None):
    # A weapon's groups only: the design's other groups (the stand and the number plates) are not read.
    with Pool() as pool: return pool.map(_one, [(d, digest, k) for k in sorted([*GUNS, BOMB]) if not only or k in only], 1)


def registered(text):
    if BEGIN not in text: return {}
    line = [l for l in text.split(BEGIN, 1)[1].split(END, 1)[0].split('\n') if l.startswith('Object.assign(')][0]
    return json.loads(line.split('.assets,', 1)[1][:-2])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--source', type=Path, default=SOURCE_GZ);ap.add_argument('--only', nargs='*');ap.add_argument('--json-output', type=Path)
    ap.add_argument('--write-reference', action='store_true');ap.add_argument('--check', action='store_true')
    a = ap.parse_args();raw = gzip.decompress(a.source.read_bytes());digest = hashlib.sha256(raw).hexdigest()
    rows = build(json.loads(raw.decode('utf-8')), digest, a.only);assets = {k: v for k, v, _ in rows};ref = ROOT/'data/reference.js'
    for _, _, line in rows: print(line)
    if a.json_output: a.json_output.write_text(json.dumps(assets, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    if a.write_reference and not a.only:
        text = ref.read_text(encoding='utf-8')
        if BEGIN in text: text = text.split(BEGIN, 1)[0].rstrip('\n')+text.split(END, 1)[1]
        text = text.rstrip('\n')+'\n\n'+BEGIN+'\n// Generated by scripts/build-small-ship-weapons.py from assets/source/small-ship-weapons/small-ship-weapons.json.gz (user 2026-12-27); do not edit by hand.\n'
        text += 'Object.assign(YardReferenceData.assets,'+json.dumps(assets, ensure_ascii=False, separators=(',', ':'))+');\n'+END+'\n'
        ref.write_text(text, encoding='utf-8')
    if a.check:
        now = registered(ref.read_text(encoding='utf-8'));stale = [k for k, v in assets.items() if now.get(k) != json.loads(json.dumps(v))]
        if stale or (not a.only and set(now) != set(assets)): raise SystemExit('small-ship weapon registrations are stale: '+', '.join(stale))


if __name__ == '__main__': main()
