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

The collision union is rebuilt without the radar (2026-12-01, physics review: the old union still held the radar's room,
so its material and armour were counted twice) with Blender's Python module, the same voxel union as scripts/import-cr90.py:
<python with bpy> scripts/cr90-detach-radar.py --collider [--without-radar 0|1] [--write]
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
    parser.add_argument('--collider', action='store_true')
    parser.add_argument('--without-radar', type=int, default=1)
    parser.add_argument('--boolean', action='store_true')
    parser.add_argument('--report', default=None)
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
    if args.collider and args.boolean:
        # Cut the two radar units out of the recorded collision union only (a global re-voxelisation also changes the nacelles).
        import bpy, bmesh
        text = REFERENCE.read_text()
        start = re.search(r'"cr90_stl_hull":\{', text).end() - 1
        depth, end = 0, start
        for end in range(start, len(text)):
            depth += {'{': 1, '}': -1}.get(text[end], 0)
            if depth == 0:
                break
        asset = json.loads(text[start:end + 1])
        if manifest.get('collision_radar_cut'):
            raise SystemExit('the recorded collision union already has the radar cut out (collision_radar_cut)')
        old = np.array(asset['collider']).reshape(-1, 3) * size + center
        verts, inverse = np.unique(np.round(old, 7), axis=0, return_inverse=True)
        tris = inverse.reshape(-1, 3)
        bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
        mesh = bpy.data.meshes.new('cr90 collision'); mesh.from_pydata(verts.tolist(), [], tris.tolist()); mesh.update()
        hull = bpy.data.objects.new('cr90 collision', mesh); bpy.context.collection.objects.link(hull)
        for unit in units:
            ulo, uhi = np.array(unit['game_bounds_m'][0]), np.array(unit['game_bounds_m'][1])
            # the cut stands on the unit's own source bound at the hub side and reaches past its outer side
            dorsal = unit['label'] == 'dorsal'
            lo_c = ulo - [.01, 0 if dorsal else 1, .01]; hi_c = uhi + [.01, 1 if dorsal else 0, .01]
            bpy.ops.mesh.primitive_cube_add(size=1, location=((lo_c + hi_c) / 2).tolist())
            cut = bpy.context.active_object; cut.scale = (hi_c - lo_c).tolist(); bpy.ops.object.transform_apply(scale=True)
            mod = hull.modifiers.new('cut ' + unit['label'], 'BOOLEAN'); mod.operation = 'DIFFERENCE'; mod.object = cut; mod.solver = 'EXACT'
            bpy.context.view_layer.objects.active = hull; bpy.ops.object.modifier_apply(modifier=mod.name)
            bpy.data.objects.remove(cut, do_unlink=True)
        bm = bmesh.new(); bm.from_mesh(hull.data); bmesh.ops.triangulate(bm, faces=bm.faces[:])
        cv = np.array([v.co[:] for v in bm.verts]); cf = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free()
        cv, cf, removed_pairs = cr90.normalize_collision(cv, cf, center, size)
        volume = np.einsum('ij,ij->i', cv[cf[:, 0]], np.cross(cv[cf[:, 1]], cv[cf[:, 2]])).sum() / 6
        if volume < 0:
            cf = cf[:, [0, 2, 1]]; volume *= -1
        collision = np.round((cv[cf.reshape(-1)] - center) / size, 7).reshape(-1).tolist()
        info = {'method': 'boolean difference of the radar unit boxes from the recorded union', 'triangles': len(cf), 'vertices': len(cv),
                'components': int(len(np.unique(sphyrna.component_labels(cv, cf)))), 'volume_m3': float(volume),
                'bounds_m': [cv.min(0).tolist(), cv.max(0).tolist()], 'removed_pairs': removed_pairs,
                'recorded_volume_m3': manifest['collision_volume_m3']}
        print(json.dumps(info, indent=1))
        if args.report:
            Path(args.report).write_text(json.dumps(info, indent=1) + '\n')
        if args.write:
            manifest.update({'collision_before_radar_sha256': hashlib.sha256(json.dumps(asset['collider'], separators=(',', ':')).encode()).hexdigest(),
                             'collision_before_radar_volume_m3': manifest['collision_volume_m3'], 'collision_before_radar_triangles': manifest['collision_triangles']})
            asset['collider'] = collision
            REFERENCE.write_text(text[:start] + json.dumps(asset, ensure_ascii=False, separators=(',', ':')) + text[end + 1:])
            manifest.update({'collision_radar_cut': info['method'], 'collision_triangles': len(cf), 'collision_vertices': len(cv),
                             'collision_components': info['components'], 'collision_volume_m3': float(volume),
                             'collision_bounds_m': info['bounds_m'], 'collision_blender_module': 'bpy ' + bpy.app.version_string})
            MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
        return
    if args.collider:
        guns = np.zeros(len(faces), dtype=bool)
        for gun in manifest['detached_weapons']:
            guns[gun['matched_master_face_indices']] = True
        hull_faces = faces[~guns & ~(radar if args.without_radar else np.zeros(len(faces), dtype=bool))]
        game_lo = np.array([0, 0, -(hi[0] - lo[0]) * scale / 2])
        game_hi = np.array([cr90.LENGTH_M, (hi[2] - lo[2]) * scale, -game_lo[2]])
        voxel, target = manifest['collision_voxel_size_m'], 8000
        cv, cf, union_faces = sphyrna.collider(positions, hull_faces, voxel, target)
        cv, cf = cr90.bound_collision(cv, cf, game_lo, game_hi)
        cv, cf, removed_pairs = cr90.normalize_collision(cv, cf, center, size)
        volume = np.einsum('ij,ij->i', cv[cf[:, 0]], np.cross(cv[cf[:, 1]], cv[cf[:, 2]])).sum() / 6
        if volume < 0:
            cf = cf[:, [0, 2, 1]]
            volume *= -1
        collision = np.round((cv[cf.reshape(-1)] - center) / size, 7).reshape(-1).tolist()
        info = {'without_radar': bool(args.without_radar), 'union_triangles': union_faces, 'triangles': len(cf), 'vertices': len(cv),
                'components': int(len(np.unique(sphyrna.component_labels(cv, cf)))), 'volume_m3': float(volume),
                'bounds_m': [cv.min(0).tolist(), cv.max(0).tolist()], 'removed_pairs': removed_pairs,
                'recorded_volume_m3': manifest['collision_volume_m3']}
        print(json.dumps(info, indent=1))
        if args.report:
            Path(args.report).write_text(json.dumps(info, indent=1) + '\n')
        if args.write:
            text = REFERENCE.read_text()
            start = re.search(r'"cr90_stl_hull":\{', text).end() - 1
            depth, end = 0, start
            for end in range(start, len(text)):
                depth += {'{': 1, '}': -1}.get(text[end], 0)
                if depth == 0:
                    break
            asset = json.loads(text[start:end + 1])
            asset['collider'] = collision
            REFERENCE.write_text(text[:start] + json.dumps(asset, ensure_ascii=False, separators=(',', ':')) + text[end + 1:])
            manifest.update({'collision_rebuilt_without_radar': bool(args.without_radar), 'collision_union_triangles': union_faces,
                             'collision_triangles': len(cf), 'collision_vertices': len(cv), 'collision_components': info['components'],
                             'collision_volume_m3': float(volume), 'collision_internal_opposite_face_pairs_removed': removed_pairs,
                             'collision_bounds_m': info['bounds_m'], 'collision_blender_module': 'bpy ' + __import__('bpy').app.version_string})
            MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
        return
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
