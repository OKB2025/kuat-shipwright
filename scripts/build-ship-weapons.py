#!/usr/bin/env python3
"""Weapon models from guns built of structures (user 2026-12-27「足りないターボレーザーなども構造で作った上でそのメッシュを使い武装として実装して」).

The source is a design of the game, assets/source/ship-weapons/ship-weapon-structures.json.gz (written by
scripts/build-ship-weapon-structures.cjs): each gun is a group of structures in three levels, named as on the user's R24 sheet
(「W01　name」 > 「W01 砲塔本体」 > 「W01 俯仰部」). It is read by the R24 sheet's own converter (scripts/build-r24-turrets.py): the same
levels, barrels, hidden faces, distant-view mesh, compartment and volume, so these guns follow every rule the sheet's guns follow.

Usage:
  python3 scripts/build-ship-weapons.py --write-reference   (rewrites this script's block of data/reference.js)
  python3 scripts/build-ship-weapons.py --check             (registrations match)
  python3 scripts/build-ship-weapons.py [--source F] [--only W01 ...] [--json-output F] [--report F]
"""
import argparse, gzip, hashlib, importlib.util, json, math
from multiprocessing import Pool
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location('build_r24_turrets', ROOT/'scripts/build-r24-turrets.py')
R24 = importlib.util.module_from_spec(_spec);_spec.loader.exec_module(R24)
SOURCE_GZ = ROOT/'assets/source/ship-weapons/ship-weapon-structures.json.gz'
SOURCE_NAME = 'Built from structures: ship-weapon-structures.json (2026-12-27), group '

# number -> (asset, barrels, shot TT a barrel, title, joint limits in degrees (lowest, highest[, to each side]))
# The highest elevation is the largest, to 5 degrees and at most 85, at which no part of the elevating level enters a turning part
# it does not already touch at rest (tests/ship-weapons-2026-12-27.cjs measures it on the source design).
GUNS = {
    'W01': ('sw_quad200mt', 4, 2e-4, '200MT 4連装 対空軽ターボレーザー', (-10, 85)),
    'W02': ('sw_twin500mt', 2, 5e-4, '500MT 2連装軽ターボレーザー', (-10, 85)),
    'W03': ('sw_single500mt', 1, 5e-4, '500MT 単装軽ターボレーザー', (-10, 85)),
    'W04': ('sw_twin20gt', 2, .02, '20GT 2連装軽ターボレーザー', (-10, 50)),
    'W05': ('sw_ion500mt', 2, 5e-4, '500MT 2連装軽イオン砲', (-10, 70)),
    'W06': ('sw_ion200gt', 2, .2, '200GT 2連装イオン砲', (-10, 85)),
    'W07': ('sw_ion70', 2, 70, '70TT 2連装重イオン砲', (-10, 85)),
    'W08': ('sw_twin1', 2, 1, '1TT 2連装ターボレーザー', (-10, 85)),
    'W09': ('sw_triple10', 3, 10, '10TT 3連装ターボレーザー', (-5, 85)),
    'W10': ('sw_oct70', 8, 70, '70TT 8連装重ターボレーザー', (-10, 85)),
    'W11': ('sw_twin240', 2, 240, '240TT 2連装重ターボレーザー', (-5, 85)),
    'W12': ('sw_triple240', 3, 240, '240TT 3連装重ターボレーザー', (-5, 85)),
    'W13': ('sw_triple320', 3, 320, '320TT 3連装超重ターボレーザー', (-10, 85)),
    'W14': ('sw_side200', 4, .2, '200GT 4門 舷側砲列', (-20, 20, 40)),
    'W15': ('sw_side5', 3, 5, '5TT 3門 舷側砲列', (-20, 20, 40)),
    'W16': ('sw_ciws8', 8, 1e-6, '1MT 8連装近接防御軽ターボレーザー', (-10, 85)),
    'W17': ('sw_case720', 1, 720, '720TT 単装 艦首ケースメイト', (-15, 15, 20)),  # 2026-12-31
}
WALL = {'W14', 'W15', 'W17'}  # drawn lying on their wall, as the sheet's 29
IN_FACE = {'W17'}  # a casemate: its room lies behind the hull's face
BEGIN, END = '// BEGIN SHIP WEAPONS BUILT FROM STRUCTURES', '// END SHIP WEAPONS BUILT FROM STRUCTURES'


def _one(job):
    d, digest, number = job
    R24.WALL_BACK = set(R24.WALL_BACK) | WALL;R24.MOUNT_AT_FACE = IN_FACE
    key, n, bolt, title, lim = GUNS[number]
    old = {'barrels': n, 'boltTT': bolt, 'volleyTT': bolt*n, 'title': title,
           'jointLimits': {**({'yaw': math.radians(lim[2])} if len(lim) > 2 else {}), 'lo': math.radians(lim[0]), 'hi': math.radians(lim[1])}}
    if number in WALL: old['housingFixed'] = True
    a, rep, _ = R24.build_one(d, number, old)
    a['source'] = SOURCE_NAME+a['sourceGroup'];a['sourceSha256'] = digest
    a['polygonBudget']['note'] = 'the visible source faces (flat faces merged within 2 mm), and a distant-view mesh'
    for i, r in enumerate(a['barrelCenters']): r['label'] = 'barrel %d' % (i+1);r['lengthSource'] = 'measured on the source structure'
    rep['asset'] = key
    return key, a, json.loads(json.dumps(rep, ensure_ascii=False))  # plain strings (its labels carry their paint)


def build(d, digest, only=None):
    with Pool() as pool: rows = pool.map(_one, [(d, digest, k) for k in GUNS if not only or k in only], 1)
    return {k: a for k, a, _ in rows}, [r for _, _, r in rows]


def registered(text):
    if BEGIN not in text: return {}
    line = [l for l in text.split(BEGIN, 1)[1].split(END, 1)[0].split('\n') if l.startswith('Object.assign(')][0]
    return json.loads(line.split('.assets,', 1)[1][:-2])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--source', type=Path, default=SOURCE_GZ);ap.add_argument('--only', nargs='*')
    ap.add_argument('--json-output', type=Path);ap.add_argument('--report', type=Path)
    ap.add_argument('--write-reference', action='store_true');ap.add_argument('--check', action='store_true')
    a = ap.parse_args();raw = gzip.decompress(a.source.read_bytes());digest = hashlib.sha256(raw).hexdigest()
    assets, reports = build(json.loads(raw.decode('utf-8')), digest, a.only);ref = ROOT/'data/reference.js'
    for r in reports: print('%s %-16s faces %5d far %5s verts %5d size %s barrels %s' % (r['number'], r['asset'], r['faces'], (assets[r['asset']].get('lod') or {}).get('faces'), r['vertices'], 'x'.join('%.1f' % v for v in r['size']), ' '.join('%.2f' % b['measuredM'] for b in r['barrels'])))
    if a.json_output: a.json_output.write_text(json.dumps(assets, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    if a.report: a.report.write_text(json.dumps(reports, ensure_ascii=False, indent=1), encoding='utf-8')
    if a.write_reference and not a.only:
        text = ref.read_text(encoding='utf-8')
        if BEGIN in text: text = text.split(BEGIN, 1)[0].rstrip('\n')+text.split(END, 1)[1]
        text = text.rstrip('\n')+'\n\n'+BEGIN+'\n// Generated by scripts/build-ship-weapons.py from assets/source/ship-weapons/ship-weapon-structures.json.gz (user 2026-12-27); do not edit by hand.\n'
        text += 'Object.assign(YardReferenceData.assets,'+json.dumps(assets, ensure_ascii=False, separators=(',', ':'))+');\n'+END+'\n'
        ref.write_text(text, encoding='utf-8')
    if a.check:
        now = registered(ref.read_text(encoding='utf-8'));stale = [k for k, v in assets.items() if now.get(k) != json.loads(json.dumps(v))]
        if stale or (not a.only and set(now) != set(assets)): raise SystemExit('ship weapon registrations are stale: '+', '.join(stale))


if __name__ == '__main__': main()
