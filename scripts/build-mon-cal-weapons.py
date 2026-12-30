#!/usr/bin/env python3
"""Weapon models of the user's Mon Calamari ship weapons (2026-12-30, KUAT_MonCal_ships.zip, Weapons_M01-M03.json).

The source is the user's own design, kept as it was sent (assets/source/mon-cal-weapons/mon-cal-weapons.json.gz): one group of structures a
weapon. They are read by the R24 sheet's converter (scripts/build-r24-turrets.py), as scripts/build-small-ship-weapons.py reads the small-ship
guns: the same levels, barrels, hidden faces and distant-view mesh, and the sheet's ground is the hull's surface. The balls turn about the centre of the ball. The design's reference group and its stand are not weapons and are not read.

Usage:
  python3 scripts/build-mon-cal-weapons.py --write-reference   (rewrites this script's block of data/reference.js)
  python3 scripts/build-mon-cal-weapons.py --check             (registrations match)
  python3 scripts/build-mon-cal-weapons.py [--source F] [--only M01 ...] [--json-output F]
"""
import argparse, gzip, hashlib, importlib.util, json, math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
_spec = importlib.util.spec_from_file_location('build_r24_turrets', ROOT/'scripts/build-r24-turrets.py')
R24 = importlib.util.module_from_spec(_spec);_spec.loader.exec_module(R24)
SOURCE_GZ = ROOT/'assets/source/mon-cal-weapons/mon-cal-weapons.json.gz'
SOURCE_NAME = 'User-supplied Mon Calamari ship weapons (2026-12-30, Weapons_M01-M03.json), group '
# number -> (asset, title, barrels, one shot TT, lowest and highest elevation in degrees: the range of the listed Mon Calamari balls). Barrels and shots are the ones written in the group's name.
GUNS = {
    'M01': ('mcw_ball_pd3', '182kt 3連装球状点防御（円座）', 3, 1.82e-7, (-90, 90)),
    'M03': ('mcw_ball_quad200', '200TT 4連装球状ターボレーザー', 4, 200, (-90, 90)),
    'M02': ('mcw_shutter_hex200', '200TT 6連装シャッター式ターボレーザー', 6, 200, (-32, 85)),
}
# The shutter gun: its well, its door and their rails are made on the hull it is put on (js/core.js SET_IN), so of the sheet only the turret, the drum it
# turns on under the well's floor (12 m) included, is read.
SHUTTER = {'M02': {'drop': ('井戸', '扉のレール', 'シャッター扉', '扉の補強')}}
BEGIN, END = '// BEGIN MON CALAMARI SHIP WEAPONS', '// END MON CALAMARI SHIP WEAPONS'


def _turret_of(d, number):
    q = SHUTTER[number];drop = {p['id'] for p in d['parts'] if p.get('label', '').startswith(number+'\u3000') and any(w in p['label'] for w in q['drop'])}
    for g in d['groups']: g['parts'] = [i for i in g['parts'] if i not in drop]
    d['parts'] = [p for p in d['parts'] if p['id'] not in drop]
    return d


# How far (m, rms) the merging of nearly flat faces may leave the drawn surface: 2 mm by the converter's rule; the small balls stand on a ship by the hundred and the shutter guns forty deep in their wells.
FLAT = {'M01': .02, 'M02': .045}


def _one(d, digest, number):
    R24.PLANAR_RMS_M = FLAT.get(number, .002)
    R24.mount_plane = lambda *_: 0.0  # the sheet's own ground: the big ball's receiver goes 3 m into the hull, as drawn
    key, title, n, bolt, lim = GUNS[number]
    d = json.loads(json.dumps(d))
    for p in d['parts']:  # the converter knows a ball by the label of its shell
        if p.get('label', '').replace('\u3000', ' ') == number+' 球体': p['label'] = number+'\u3000球殻'
    ball = number not in SHUTTER
    if not ball: d = _turret_of(d, number)
    old = {'gunhouseElevates': ball, 'barrels': n, 'boltTT': bolt, 'volleyTT': bolt*n, 'jointLimits': {'yaw': None, 'lo': math.radians(lim[0]), 'hi': math.radians(lim[1])}}
    a, rep, _ = R24.build_one(d, number, old)
    a['source'] = SOURCE_NAME+a['sourceGroup'];a['sourceSha256'] = digest;a['title'] = title
    if ball: a['fixedReceiver'] = True  # at a resting pitch the ball looks up in its receiver, which stays
    a['polygonBudget']['note'] = 'the visible source faces (flat faces merged within %g mm), and a distant-view mesh' % (R24.PLANAR_RMS_M*1000)
    for i, r in enumerate(a['barrelCenters']): r['label'] = 'barrel %d' % (i+1);r['lengthSource'] = 'measured on the source structure'
    return key, a, '%s %-16s faces %5d far %5s size %s barrels %s dropped %s pivot %s ball %s' % (number, key, a['faces'], (a.get('lod') or {}).get('faces'), 'x'.join('%.2f' % v for v in a['size']), ' '.join('%.2f' % b['measuredM'] for b in rep['barrels']), rep['droppedFixedParts'], [round(v, 2) for v in a['elevationPivot']], a.get('sphereRadiusM'))


def build(d, digest, only=None): return [_one(d, digest, k) for k in GUNS if not only or k in only]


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
        text = text.rstrip('\n')+'\n\n'+BEGIN+'\n// Generated by scripts/build-mon-cal-weapons.py from assets/source/mon-cal-weapons/mon-cal-weapons.json.gz (user 2026-12-30); do not edit by hand.\n'
        text += 'Object.assign(YardReferenceData.assets,'+json.dumps(assets, ensure_ascii=False, separators=(',', ':'))+');\n'+END+'\n'
        ref.write_text(text, encoding='utf-8')
    if a.check:
        now = registered(ref.read_text(encoding='utf-8'));stale = [k for k, v in assets.items() if now.get(k) != json.loads(json.dumps(v))]
        if stale or (not a.only and set(now) != set(assets)): raise SystemExit('Mon Calamari weapon registrations are stale: '+', '.join(stale))


if __name__ == '__main__': main()
