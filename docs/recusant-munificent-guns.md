# Recusant and Munificent model-cut guns

> **2026-12-27: none of these shapes is in the game any more.** On 2026-12-17 the user's R24 turret sheet
> (`assets/source/turrets-r24/KUAT_73_R24.json.gz`, groups 41 to 44) replaced the models of `munBow`, `munTwin`, `recKeel`
> and `recProw`, and `recTwin` was removed ([r24-turret-models-2026-12-17.md](r24-turret-models-2026-12-17.md)). See
> [Where the shapes come from now](#where-the-shapes-come-from-now-2026-12-27). What follows records how the guns were first made.

The guns described here were cut from the supplied 3D models that the two examples were then measured from:

- The Recusant: "Star Wars: The Clone Wars Recusant (S3E2 style)" by lolqeeeeeeeeee, CC BY-NC 4.0.
- The Munificent: "Munificent Class Star Frigate" by SomeGuyUsingBlender, CC BY 4.0.

Each gun keeps the model's own triangles at the ship's scale. The only processing is one rigid rotation and the
ship's uniform scale. The Munificent barrels are rebuilt with the source radius profile at a lighter tessellation, to
stay within the 5,000-triangle budget. The outputs were set by the user on 2026-11-05.

| Key | Gun | Barrels × bolt | Volley | Interval | Mount |
| --- | --- | --- | ---: | ---: | --- |
| `recProw` | Recusant prow heavy turbolaser (centre barrel of the long ventral gun) | 1 × 2,000 TT | 2 PT | 15 s | fixed, bow |
| `recTwin` | Recusant turret hanging under the nose | 2 × 360 TT | 720 TT | 15 s | traversing |
| `recKeel` | Recusant pair in the nose keel above it | 2 × 360 TT | 720 TT | 15 s | fixed, bow |
| `munBow` | Munificent bow gun: round gunhouse, two stacked barrels | 2 × 2,500 TT | 5 PT | 1.6 s | fixed, bow |
| `munTwin` | Munificent ventral twin rapid-fire cannon, 9 a side, barrels outboard | 2 × 300 GT | 600 GT | 0.2 s | traversing |

The eighteen 300 GT rapid twins retain their native turret models and placements. Its 0.2 s cycle follows the existing CIS rapid-fire gun as a gameplay setting; its geometry, placement, mass and cost are retained.

All of these are ordinary guns. They have no special charge-up, but like every gun they carry charging plant.

## Fixed mounts

A fixed mount does not turn: the ship aims it. Its forward sector counts in full when the bore line is clear of
the hull (`fixedMount` in `fireArcs`).

## Intervals

The native Recusant bow guns retain their 15 s interval and the Munificent bow gun retains its 1.6 s interval. The eighteen Munificent ventral twins fire every 0.2 s. These mechanical intervals specify each gun's maximum firing cadence; finite charging branches and the shared reactor output determine sustained fire. Crew accommodation is checked with the installed conduits and equipment.

## Armament changes in the examples

### Recusant light destroyer

Only the flank guns remain: the 4 heavy turbolaser cannons, the 30 dual laser cannons and the broadside casemates.
The following are left off:

- the 6 dorsal turrets
- the 5 bow-ridge cannons
- the 60 point-defence guns

New on the flank, in the round ports of the model's textured side:

- a 34 TT ball gun in each of the eight 6 m ports along the lower side
- a ball point-defence mount in the five smaller ports above them

Both are per side.

The old ventral centre fin, which stood in for the prow gun, is replaced by the gun's keel mount. The nose keel
stops at its own underside, because the pod that hung from it is now the twin turret. The dreadnought is unchanged.

### Munificent

The 2 long-range ion cannons and the remaining flank twin turbolasers are left off. The bow gun replaces the two
forward heavy turbolaser cannons, and the 18 ventral twins replace the list's twin turbolasers.

The side plates under the shells had been measured with dips at each ventral turret. They now keep their level
between the turrets. Plates take no fittings, so the turrets hang from small mounting blocks just under them.

## Rebuilding

```sh
python3 scripts/build-recusant-guns.py --check      # source: assets/source/recusant-s3e2/ (deleted on 2026-12-26: no longer runs)
python3 scripts/build-munificent-guns.py --check    # source: assets/source/munificent/ (place the supplied model there)
node --test tests/recusant-munificent-guns.cjs
```

The Munificent source model (19 MB) is not kept in the repository. The registered asset records its SHA-256.
The Recusant source model (`assets/source/recusant-s3e2/`) was deleted on 2026-12-26 at the user's word: the bundled
Recusant is the user's own rebuild from official pictures, and the guns cut from the model have since been replaced by
the shapes of the R24 sheets. It can still be found in the repository's history.

## Bow guns without a room, and the Munificent's bow bulkhead (2026-12-22)

User: 「円柱のない艦首砲などは内部区画は無しにして、ミュニファスントの内部区画拡張用の白い構造物も無くして」.

- `munBow`, `recProw` and `recKeel` have no round base, so they take no room inside the hull (see
  [parts-consolidation-2026-12-05.md](parts-consolidation-2026-12-05.md)).
- The bundled Munificent (the user's R37 design) no longer has its part 8232, 「艦首二連主砲・装甲隔壁」: an unpainted box
  of 130 × 130 × 13.4 m around the bow gun, there to make room for the gun's compartment. It was removed at the user's
  request; every other part is as in the user's file. No structure comes loose.
  The user's R68 design, which took its place on 2026-12-24 ([examples-reset-2026-12-05.md](examples-reset-2026-12-05.md)), has the
  same part again; it was taken out in the same way.

## Where the shapes come from now (2026-12-27)

Checked before the old model's name is taken off anything, because its licence (CC BY-NC 4.0) asks for the author's name
wherever something of the model is used.

- **Registered models** (`data/reference.js`): the `source` of `rec_prow_heavy`, `rec_keel_twin`, `mun_bow_twin` and
  `mun_ventral_twin50` is "User-supplied R24 turret sheet KUAT_73_R24.json", groups 44, 43, 41 and 42.
  The shapes are others than before (`assets/source/turrets-r24/replaced-models.json` has the old ones):

  | Model | Before: size (m), triangles | Now: size (m), triangles |
  | --- | --- | --- |
  | `rec_prow_heavy` | 160.6 × 14.3 × 33.7, 760 | 158.0 × 16.7 × 30.1, 1,214 |
  | `rec_keel_twin` | 31.6 × 2.0 × 7.6, 312 | 77.3 × 28.4 × 22.1, 1,295 |
  | `mun_bow_twin` | 86.3 × 31.7 × 31.3, 4,678 | 125.5 × 44.5 × 49.3, 3,575 |
  | `mun_ventral_twin50` | 20.5 × 18.8 × 14.3, 1,645 | 26.1 × 9.6 × 15.5, 1,158 |

- **The Recusant's parts against the old model**: the model was taken out of the repository's history, and the points of each of its
  412 connected pieces (12 points or more) were compared with those of each part, scaled to its own box, mirrored and
  turned in every way. Of the 13 parts of sheets 43 and 44 and the 313 such mesh parts of the bundled Recusant, none
  matches a piece of the model. As a control, 80 pieces of the model itself, stretched, mirrored, turned and
  disturbed by 0.01 %: 71 were found.
- **The Munificent's source model** is not kept, so its guns could only be compared by the records above.
- **The author's name on the design screen** (`SEPARATIST_EXAMPLES`) shows only on a design that carries `reference`. The
  bundled Recusant carries none. Older saved designs that do were measured on the model, so the name stays for them.
- **Not changed**: the `evidence` words of `recProw` and `recKeel` ("shape from the supplied Recusant-class model"). They are shown
  nowhere, and the rows of `FITS` are part of the key of the examples' stored figures: a changed word puts the figures of all
  bundled designs out of use. They are to be put right with the next change that has those rows made again (a new gun does).
