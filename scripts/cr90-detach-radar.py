#!/usr/bin/env python3
"""Detach the CR90's two radar units from the STL hull's render triangles.

User decision 2026-11-30 (docs/handoff-2026-11-28/README.md item 9): the radar
units above and below the hull's cross-shaped mid-body ("A" in the review image:
a turntable disc, its mounting frame and a finned array panel) are drawn and
counted as ordinary parts. Their source triangles leave the hull's render
geometry, as the six guns and the printed nozzle caps already do.

Runs without Blender. The render faces before this change are rebuilt from the
manifest's recorded gun and nozzle-cap face indices and must reproduce the
manifest's packed_sha256 exactly; only then are the radar triangles removed.
The independent collision union (built with Blender) is left unchanged: it
supplies point-in-hull occupancy only, no performance.

python3 scripts/cr90-detach-radar.py --check            # verify and report only
python3 scripts/cr90-detach-radar.py --write            # patch data/reference.js and the manifest
"""
import argparse
import base64
import hashlib
import importlib.util
import json
import re
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / 'assets/source/cr90/hull-manifest.json'
REFERENCE = ROOT / 'data/reference.js'
# Game-space boxes (m; x from the stern, y up from the lowest point, z to starboard) that hold the two units.
# A source component is a radar component when all of its vertices lie in one of these boxes. The lower
# edges stand above (below) the hub's own end caps, which stay in the hull.
UNITS = {
    'dorsal': ([52.0, 26.7, -4.7], [61.0, 32.2, 4.7]),
    'ventral': ([52.0, -0.1, -4.7], [61.0, 5.42, 4.7]),
}


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    cr90 = load('cr90_import', ROOT / 'scripts/import-cr90.py')
    sphyrna = load('sphyrna_import', ROOT / 'scripts/import-sphyrna.py')
    manifest = json.loads(MANIFEST.read_text())
    raw, triangles, vertices, faces = cr90.read_stl(ROOT / manifest['stored_source'])
    if hashlib.sha256(raw).hexdigest() != manifest['source_sha256']:
        raise SystemExit('source hash differs from the manifest')
    lo, hi = triangles.min((0, 1)), triangles.max((0, 1))
    scale, lateral = cr90.LENGTH_M / (hi[1] - lo[1]), (lo[0] + hi[0]) / 2
    positions = np.stack(((hi[1] - vertices[:, 1]) * scale, (vertices[:, 2] - lo[2]) * scale,
                          (lateral - vertices[:, 0]) * scale), axis=-1)
    removed = np.zeros(len(faces), dtype=bool)
    for gun in manifest['detached_weapons']:
        removed[gun['matched_master_face_indices']] = True
    for cap in manifest['detached_nozzle_caps']:
        removed[cap['master_face_indices']] = True
    center, size = np.array(manifest['asset_center_m']), np.array(manifest['asset_size_m'])
    before = cr90.pack_render(positions, faces[~removed], center, size)[1]
    previous = manifest.get('packed_sha256_before_radar', manifest['packed_sha256'])
    if hashlib.sha256(before).hexdigest() != previous:
        raise SystemExit('rebuilt render payload does not reproduce the recorded packed_sha256')
    labels = sphyrna.component_labels(vertices, faces)
    units = []
    radar = np.zeros(len(faces), dtype=bool)
    for label, (box_lo, box_hi) in UNITS.items():
        box_lo, box_hi = np.array(box_lo), np.array(box_hi)
        unit = np.zeros(len(faces), dtype=bool)
        for component in np.unique(labels):
            mask = labels == component
            world = positions[faces[mask]].reshape(-1, 3)
            if np.all(world >= box_lo) and np.all(world <= box_hi):
                unit |= mask
        if np.any(unit & removed):
            raise SystemExit('radar selection overlaps detached guns or caps: ' + label)
        world = positions[faces[unit]].reshape(-1, 3)
        units.append({'label': label, 'triangles': int(unit.sum()),
                      'components': int(len(np.unique(labels[unit]))),
                      'game_bounds_m': [world.min(0).round(6).tolist(), world.max(0).round(6).tolist()],
                      'selection_box_m': [box_lo.tolist(), box_hi.tolist()],
                      'master_face_indices': np.flatnonzero(unit).tolist()})
        radar |= unit
    keep = ~removed & ~radar
    points, payload, index_bytes = cr90.pack_render(positions, faces[keep], center, size)
    report = {'render_triangles_before': int((~removed).sum()), 'render_triangles_after': int(keep.sum()),
              'render_vertices_after': len(points), 'packed_sha256_before': previous,
              'packed_sha256_after': hashlib.sha256(payload).hexdigest(),
              'units': [{k: v for k, v in u.items() if k != 'master_face_indices'} for u in units]}
    print(json.dumps(report, indent=1))
    if not args.write:
        return
    text = REFERENCE.read_text()
    match = re.search(r'"cr90_stl_hull":\{', text)
    start = match.end() - 1
    depth, end = 0, start
    for end in range(start, len(text)):
        depth += {'{': 1, '}': -1}.get(text[end], 0)
        if depth == 0:
            break
    asset = json.loads(text[start:end + 1])
    asset.update({'n': len(points), 'faces': int(keep.sum()), 'indexBytes': index_bytes,
                  'data': base64.b64encode(payload).decode('ascii')})
    REFERENCE.write_text(text[:start] + json.dumps(asset, ensure_ascii=False, separators=(',', ':')) + text[end + 1:])
    manifest.update({'packed_sha256_before_radar': previous, 'packed_sha256': report['packed_sha256_after'],
                     'render_vertices': len(points), 'render_triangles': int(keep.sum()), 'index_bytes': index_bytes,
                     'detached_radar_triangles': int(radar.sum()), 'detached_radar_units': units})
    notes = manifest.setdefault('notes', [])
    note = ('2026-11-30: the dorsal and ventral radar units (turntable disc, frame, finned array) are detached from the render '
            'and built as ordinary parts (scripts/cr90-detach-radar.py); the collision union is unchanged.')
    if note not in notes:
        notes.append(note)
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')


if __name__ == '__main__':
    main()
