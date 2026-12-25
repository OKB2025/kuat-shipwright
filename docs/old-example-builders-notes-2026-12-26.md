# 削除した旧作例の組み立てコードの説明文（2026-12-26）

2026-12-25 に `js/core.js` から削除した組み立てコードと未使用の関数の、直前にあった説明文をそのまま移したもの（[unused-heat-links-and-old-builders-2026-12-26.md](unused-heat-links-and-old-builders-2026-12-26.md)）。測定した模型の出典・作者・ライセンスと、当時のユーザーの決定を残すため。コードそのものは、コミット `ccb3b1d5` の `js/core.js` にある（行番号は第 2 段の直前の版 `42b3066d` のもの）。

## CRAFT_LASER_MEASURED（427 行）

```text
Measured barrels of the example craft (bore, length in metres; user 2026-11-24 table).
/* 2026-11-26 (user「測った口径をそのまま使う」): the B-wing's and the droid tri-fighter's lasers take the apertures measured for them (the designs' credits.muzzleCalibration.visibleApertureMm, by fitting id), not the 100 mm their files round up to for the input limit of the time */
```

## bridgeLooseStructures（4105 行）

```text
v24 A measured structure whose shape touches nothing grounded (a layer that floats over the one below it) gets
a strut to the nearest grounded structure or the hull below it (or above it, for one hanging under the ship), so example ships pass the grounding check
without moving the fittings that sit on it. Contact here is between shapes, as in groundingStats.
```

## EXAMPLE_CLASS_NAMES（4134 行）

```text
User decision 2026-11-24「作例の艦は全て艦級名のみで」: an example ship is named by its class alone (a variant that is a class of its own keeps
its name; the generic designs and the Death Star have no class and keep theirs). A ship known by a model number takes no 級 (user
「MC-80のような型番系は級は無し。ホームワンはMC-80Aで」), written with a hyphen in capitals (「ハイフン入れて大文字」).
```

## isdFireDirectorPart（4152 行）

```text
The Imperial class's fire-control device as a part: the structure the design carries it as (#670, 前部張出甲板・鍔付き中央円筒機器, of the user's remodels) becomes
the equipment of the same shape (isd_fire_director, built from that structure's mesh), the same part where it stood. A design without the structure is left as it is.
```

## surfacePatchAreaCache（5667 行）

```text
The total patch area of a profile is fixed for a battle; summing it again
for every damaged patch made each armour sync O(patches²). Same sum, same order.
```

## detachOwnedHatches（6071 行）

```text
The hull structure's hatches become ship hatches: the handle keeps its place, the baked opening box (cut, in the hull's
frame) is carried into the ship's frame (its corners' bounds), and the skin area measured into it (openArea) is kept.
```

## exampleSeatRoom（8721 行）

```text
2026-11-25 The seats of the examples' guns were chosen where a column under the gun was free: 12 m deep, as wide as the gun's
charging room of that time (volley ÷ CHARGE_TT_M3; a laser's was a needle). That is how the authored positions were found, so
the builders keep asking the same question whatever a gun's feed compartment is now (a laser has none, a turbolaser's is at
least 50 m³): otherwise the point defence guns of five examples moved 8 to 27 m to seats the rule had passed over.
```

## settleMissileMounts（8847 行）

```text
Examples only: a launcher whose cells cannot fit below deck stands on the
hull in a box instead (a player's own design keeps the mount chosen for it).
```

## aircraftCapacity（9001 行）

```text
Compatibility for integrations that previously asked for a hangar's number
of aircraft. This now returns a size budget, including fractional units.
```

## referenceDesign（9412 行）

```text
Authored compartment layouts. Every visible form is an editable hull, structure, room or fitting.
```

## カタログの登録（9611 行）

```text
This shared catalog drives design, fleet and review selectors. Retired
builders remain callable for older integrations, but are not selectable.
```

## カタログの登録（9645 行）

```text
Keep the historical ISD-II model provenance available to saved designs.
Its current public example is registered from the supplied layout below.
```

## trenchBattery（10310 行）

```text
Broadside batteries. In a trench they sit on its inner wall (the trench of
the design, or the first one); without one, on the outer side wall met by a
ray in from the beam at height y. Mounts that would land on armour plating
or float are left out.
```

## batteryPoint（10323 行）

```text
A battery position clear of the mounts already on the hull (their bases and
the turrets on their pedestals), moved a little fore or aft where one is in the way.
```

## casemateRows（10358 行）

```text
v22 Exactly n casemates of one kind in rows along the flanks (sideBattery), kept in mirrored pairs. rows:
[[level,[x0,x1],...],...] with stations every `pitch` metres (a level above 1 is a height in metres);
rows are filled in turn, surplus casemates
come off the end of the last row used, and too few is an error.
```

## IMPERIAL_REMODEL_BRIDGE, IMPERIAL_REMODEL_ANTENNA（10413 行）

```text
2026-11-23 The Imperial I and II are the user's 1,600 m remodels (IMPERIAL_REMODEL in data/imperial2.js), taken as they are
(user: 「これをベースにインペリアル2艦を変更」「そのままパーツを部品化して」), with the command equipment made parts:
the bridge body and its own armour, windows, bulkheads, rear panels, mast plinth, pod mount and dome mounts become the
大型統合艦橋 (isd_bridge, the body part keeping its id), the domes the ISD-72x, the centre antenna the tractor beam
control unit of its class. The designs carry their systems already, so no systems refit follows.
```

## venatorRemodelDesign（10448 行）

```text
2026-11-24 The Venator is the user's 1,137 m design (VENATOR_REMODEL in data/imperial2.js; user「ヴェネターはこの作例を使って」), taken as
it is: it carries its own systems, so no systems refit follows, and the older reference build (referenceDesign) is not used.
```

## rayStructs（10472 行）

```text
The structure (not the hull) a pod meets first along a ray: pods mount on structure walls.
```

## sliceHull（10477 行）

```text
v24 Measured CIS hulls: the hull structure is only one measured body of the ship, not a full-length
hull stretched with thread-thin sections. sliceHull returns the part of a measured hull profile between
t0 and t1 (fractions of L) as a profile of its own; centralHullShip starts a design from such a slice
and moves its hull structure to x0 in the ship's frame, so every other part keeps its measured place.
```

## acclamator（10552 行）

```text
Acclamator-class assault ship, measured from the STL file the user supplied
(Acclamator.stl, exported from Blender 2.82; no author or licence came with
it). Ship frame: x from the stern (0) to the bow (752 m), y up from the
lowest point (the V keel amidships), z to starboard. The hull is fitted
station by station: the tail block, the body (V-bottomed amidships, the
brim slab's band taken at the body's own width) and, forward, the body
above the ventral box. The brim slab and its lip, the ventral box, the
tail's lower block, the dorsal terrace block, the bridge tower module and
the conning-tower housing are ordinary structures measured from the model.
Interior after the DK cut-away (Republic Assault Ship).
```

## arquitens（10691 行）

```text
Native construction example based on the supplied Arquitens silhouette.
Hull, forked bow, bridge and drive pods use editable structure primitives;
standard independent quad turrets and ISD bells supply the equipment.
```

## cr90（10809 行）

```text
User-supplied 3-CR90_Corvette_Standard.STL, uniformly scaled to 150 m.
The six source gun copies and eleven printed nozzle closing disks are
replaced by independent functional equipment. Authorship/license were not
supplied; this source replaces the previous model and its attribution.
```

## craft_arc170（10879 行）

```text
Aggressive ReConnaissance-170 (ARC-170) starfighter, measured from "ARC-170 Starfighter" by DrEgguin
on Sketchfab (CC BY 4.0) and scaled to the canon length of 12.71 m (the model's wingspan then comes
to 20.5 m, canon 19.85-20 m). Ship frame: x from the stern (0) to the bow, y up from the lowest
point of the model, z to starboard.
The hull is the fuselage core (tail plate, cockpit spine with the keel below, nose), measured
section by section; shoulders, winglets, ventral feet, engine nacelles, main wings (inner panel and
red tip), upper and lower S-foils, wingtip cannon housings and barrels, the tail gun mounts and the
torpedo housing are structures measured from the model.
Canon (Wookieepedia "Aggressive ReConnaissance-170 starfighter", StarWars.com Databank): 12.71 m,
pilot, co-pilot/forward gunner and tail gunner plus an astromech, two IGP-440a ion turbines in the
wings, deflector shields, a hyperdrive (Legends: class 1.5, five days of consumables), two medium
laser cannons under the outer wings, two rear twin blaster cannons and proton torpedo launchers.
Built: three one-seat cockpits, the two wing cannons as heavy fixed lasers under the wingtip
housings, the tail guns as small turrets above and below the tail plate, one torpedo launcher under
the nose, shields 10 %, hyperdrive class 1.5 and 3 mm armour. Neither canon nor Legends gives an
acceleration; the build reaches 3,551 G (118 MGLT), slower than the V-wing as in the RTS table.
```

## craft_awing（10967 行）

```text
RZ-1 A-wing interceptor, measured from the STL file the user supplied
(RZ1AWing.STL; no author or licence came with it). Ship frame: x from the
stern (0, the tail fins) to the nose (6.9 m; the STL's 93.6 units scaled by
0.0737), y up from the lowest point (the ventral fin tips), z to starboard.
Length: canon sources disagree (Wookieepedia's canon article 9.6 m, the
Wikipedia's RZ-1 infobox 6.9 x 4.47 x 2.47 m). At 6.9 m the model spans 4.58 m
and stands 2.40 m, matching the 4.47 x 2.47 m pair, so 6.9 m is used.
The STL is one closed mesh with no colours and no canopy glazing, so every
feature was measured by slicing: the wedge body (24 'warship' sections
fitted, IoU 0.95-0.99) from the central tail to the split nose, the two
engines (circle fits: 0.87 m, centres |z| 1.197 m, y 1.044 m, exhausts at
x 0.62 m), the fairing behind the cockpit, the four tail fins, and the
wingtip cannons on their swivel mounts (pods |z| 2.19 m, x 2.55-3.70 m).
The tinted canopy is added over the cockpit opening. Machinery: a fusion
reactor behind the cockpit, the two engines from the stern through the body,
deflector shield generators in the flanks, class 1.0 hyperdrive, inertial
compensators, reactant tank, power cells; no astromech (the RZ-1 is flown
without one). Weapons: two laser cannons fixed forward on the swivel pods
(game craft guns do not swivel), two concussion missile launchers at the
model's ventral doors.
```

## craft_btlb（11063 行）

```text
BTL-B Y-wing starfighter/bomber (Clone Wars), measured from "BTL-B Y-Wing" by A308 Digital
(Sketchfab, CC BY 4.0). Ship frame: x from the rear of the engine nacelles (0) to the gun muzzles
at the bow (23.4 m, the official length; the model is scaled by 0.776), y up from the lowest point,
z to starboard (the model's glTF axes, bow +x). Measured: the fuselage and cockpit module (warship
sections: flat keel and deck, vertical side band; the core hull from x = 8.2 m), the engine nacelles
(round lofts), the wing plates joining them to the fuselage (plan outline from the model), the
canopy, the ventral keel pod and the nose cannon housings. The four small L-section rails along each
nacelle are left out (they change no silhouette and would add 70 m² of skin to shield).
Each nacelle holds an ion jet engine (1.6 m across, the model's exhaust ring; its length gives the
canon 100 MGLT, about 3,000 G) and the reactor that feeds it; the fuselage holds the main reactor
(most of the shield power), the shield generator, the hyperdrive (sized for class 1), fuel, power
cells and the inertial compensator. The cockpit seats the pilot and the tail gunner; the astromech socket is
directly behind the turret, its dome showing as in the model.
```

## craft_hyena（11167 行）

```text
Hyena-class bomber in flight form, measured from "Hyena Bomber" by Dakata_123 (Sketchfab, CC BY 4.0).
Ship frame: x from the rear tips of the lower wings (0) to the bow (12.48 m, the official flight
length; the model is scaled by 0.726), y up from the lowest point, z to starboard. The model's long
axis is its glTF z axis and the bow is +z: the pair of red photoreceptors sits on the front of the
starboard hull unit, facing forward and up (the databank puts them on the starboard unit), and the
violet engine glows on the trailing edges of the body plate face aft. Measured: the body plate
(flat with bevelled edges and a lens-shaped bow: warship sections, the core hull), the two hull units (ellipsoids: the larger starboard one holds the
central processor, the port one the ordnance bay), the split wings (the upper plates run further
forward, the lower ones further aft; curved plates from the model's sections), the wing-root
knuckles and the gun blades at the wing fronts. The drives in the wing-root knuckles have their
exhausts at the same station as the model's engine glows, each fed by a reactor ahead of it. The
knuckles hold nothing larger, and those drives alone gave about 860 G (MGLT 29): slower than every
CIS capital ship in the yard, the bomber's carriers among them, and far below canon bombers (MGLT
70-100). So the main drives sit in the rear of the two hull units, each with its own reactor just
ahead of it, their nozzles hidden inside the units' tails; the model shows no exhaust there, and
canon gives no engine count. About 2,250 G (MGLT 75).
```

## craft_tie_in（11270 行）

```text
TIE/in interceptor, measured from "Star Wars: TIE/in Interceptor" by Daniel
(https://sketchfab.com/DanielAndersson, CC BY 4.0; glTF). The model was scaled to the canon length of
9.6 m (the wing's fore-and-aft extent, dagger tips and cannons included) and turned into the ship
frame: x from the stern to the bow, y up, z to starboard. The cockpit ball is the hull, a 3.11 m
sphere (least-squares fit; centre at y 1.555); model x maps to x - 1.37. Measured and rebuilt as
structures: each bent wing as a vertical middle section (the side-view outline with the forward notch
between the two dagger prongs, 0.42 m thick) and an upper and a lower plate in the plane fitted to the
model (41.5 degrees from vertical, 0.2 m thick, outline from the measured leading edge), with the rim,
the arm's strut band, the dark rear panel and the outer hub; the wing arms (round lofts through
thirteen measured sections), the domed viewport and the rear hatch. Inside the ball: one pilot's seat,
the reactor, the twin P-s5.6 ion engines, the fuel tank and the inertial compensator, packed without
overlap. Four laser cannons at the wingtips (on the outer faces of the prongs, muzzles at the model's
cannon tips). The cockpit hardpoints stay empty, no shield generator and no hyperdrive (canon).
```

## craft_tie_ln（11330 行）

```text
TIE/ln space superiority starfighter, measured from "Star Wars: TIE/ln Fighter" by Daniel
(https://sketchfab.com/DanielAndersson, CC BY 4.0; glTF). The model was scaled to the canon length
of 7.24 m (its hexagonal wing's fore-and-aft extent) and turned into the ship frame: x from the
stern to the bow, y up, z to starboard. The cockpit ball is the hull, a 2.472 m sphere (least-squares
fit to the model; the ball starts at x 0 and its centre is at y 1.236). Model x maps to x - 2.385.
The two collectors use the native hexagonal solar-panel preset, one editable part per wing.
Its outline follows the measured model; the part supplies its own solar and thermal functions
and integrated detailing. Separate structural rims, spars, spokes and hubs are unnecessary.
The wing pylons (round lofts through ten measured sections), front viewport, its frame and the
rear hatch remain measured structures. Inside the ball: one pilot's seat, reactor, twin engines
(their nozzles lie in the middle band of the ball and exhaust through the stern), the fuel tank and
the inertial compensator, packed without overlap. The two laser cannons hang under the chin with
their muzzles where the model's cannon tips are. No shield generator and no hyperdrive (canon).
```

## craft_tie_sa（11392 行）

```text
TIE/sa bomber, measured from "Star Wars: TIE/sa Bomber" by Daniel (https://sketchfab.com/DanielAndersson,
CC BY 4.0; glTF). The model was scaled to the canon length of 7.9 m (the wing's fore-and-aft extent)
and turned into the ship frame: x from the stern to the bow, y up, z to starboard (the cockpit pod is
to starboard, as in canon). A hull has to be centred, so the hull is the connecting section between
the pods (2.12 x 1.23 x 2.08 m box, x 0 at its after face, y 0 at its keel); model x maps to x - 3.77
and model y to y + 1.14. Measured and rebuilt as structures: the two pods (round lofts through the
measured radii, axes 1.6 m off the centreline), the cockpit pod's dorsal and ventral ridges, its domed
window, the ordnance pod's missile port, the engine housings at the pods' sterns, the wing arms with
their gussets, and each bent wing as a vertical middle section and an upper and a lower plate in the
plane fitted to the model (39.2 degrees from vertical), with the rim and the vertical beam. Inside:
one pilot's seat forward in the cockpit pod, and in the rear of each pod a reactor and an ion engine;
the fuel tank and the inertial compensator between them. Armament after the canon load-out: two laser
cannons under the cockpit pod's nose, one launch tube (the forward ordnance bay, firing through the
missile port: canon eight concussion missiles or four proton torpedoes) under the ordnance pod's nose,
and the bomb bay (the main ordnance bay and its chute: canon eight proton bombs among other loads)
under the ordnance pod (v22: the rounds are stores chosen in the order of battle; TIE Fighter Deluxe
Book and Model Set).
No shield generator and no hyperdrive.
```

## craft_v19（11463 行）

```text
V-19 Torrent starfighter, measured from "V-19 Torrent Starfighter" by A308 Digital on Sketchfab
(CC BY 4.0) and scaled to the canon length of 6 m, with the S-foils down in flight position (the
model then spans 13.5 m and stands 5.9 m tall). Ship frame: x from the stern (0) to the bow, y up
from the bottom of the fuselage keel (the ventral fin reaches 4.3 m below it), z to starboard.
The hull is the keel under the fuselage plate and the nose spine; the fuselage plate, the canopy
fairing, the two turbine nacelles, the gull wings (red root and outer panel), the ventral S-foil
with its turbine pod, the wingtip barrels and the missile launcher bases are structures.
Canon (Wookieepedia "V-19 Torrent starfighter", StarWars.com Databank): 6 m, one pilot, no shield
generators (thick armour and a sturdy hull instead), two ion engines in the nacelles and a third in
the aft stabilizer, a large domed canopy far aft, wingtip laser cannons and two hull-mounted
concussion missile launchers. Legends adds a class 1 hyperdrive fitted later to some fighters; this
is the early Clone Wars build without one, and without an astromech (none is mentioned).
Built: 4 mm armour, no shields, three ion drives with their own reactors, 4,696 G (157 MGLT; no
canon figure). The tilted wingtip mounts are placed one side at a time at click points that are
exact fixed points of remount, and the launchers sit on small bases with exact top faces, so a
saved design reloads to identical numbers.
```

## craft_vulture（11543 行）

```text
Vulture droid (Variable Geometry Self-Propelled Battle Droid, Mark I) in flight form, measured from
"Vulture Droid" by DrEgguin (Sketchfab, CC BY 4.0). Ship frame: x from the rear wingtips (0) to the
gun tips at the bow (6.96 m, the official flight length; the model is scaled by 0.658), y up from the
lowest point, z to starboard. The model's long axis is its glTF z axis; the bow is +z (the round
leading edge of the body plate, the wingtip guns and the forward-and-up facing photoreceptors of its
sister model, the Hyena, all point that way). Measured: the body plate, its belly keel and lens-shaped
front (bevelled-plate sections, the core hull), the head pod (a dome), the split wings (upper and lower curved plates each side, the
model's sections), the wing-root knuckles and the gun housings at the wingtips. The wing plates are
2-3 cm thick in the model; the yard's curved plates are at least 0.2 m thick, so they are built as
light structures (the canon hull is light alclad plating) and take a little of the wing gap. The
armour is that plating: about 1 mm of alclad (aluminium) has the mass of 0.35 mm of the yard's
steel-density armour.
The two drives sit in the wing-root knuckles beside the trailing-edge vents and share a compact
reactor clipped to the body plate. The droid brain, power cells, fuel slugs and inertial compensator
are in the head pod. Guns and torpedo launchers are the yard's standard craft fits (they outweigh the light
airframe, so the inertial compensator is sized for them: 0.24 m across, 0.5 m long). The canon buzz
droid missile launcher has no shape on the model and the yard has no buzz-droid payload, so the
nearest craft fit, a concussion-missile launcher, hangs under the body plate on the centreline.
```

## craft_vwing（11642 行）

```text
Alpha-3 Nimbus-class V-wing starfighter, measured from "Republic V-wing Starfighter" by DrEgguin
on Sketchfab (CC BY 4.0) and scaled to the canon length of 7.9 m. Ship frame: x from the stern (0)
to the bow, y up from the bottom of the fuselage (the lower wings reach 2.54 m below it), z to
starboard.
The hull is the wedge fuselage, measured section by section; the upper and lower radiator wings,
the wing hubs and their caps, the chevron frames behind the hubs and the rear dorsal fins are
structures measured from the model.
Canon (Wookieepedia, "Alpha-3 Nimbus-class V-wing starfighter"): 7.9 x 3.8 x 5.84 m, 5,200 G,
no hyperdrive ("too compact"), deflector shields, two swivelling twin laser cannons on the wing
hubs, one pilot and a Q7 astromech. Built: two stacked ion drives, each with its own reactor, and
three small auxiliary reactors for the shields, with 1.1 mm armour, give 5,192 G (canon 5,200 G).
The swivelling twin cannons are small turrets on the hub caps; the turret is larger than the
model's guns and stands about 0.56 m proud of each cap. Shields 10 %.
```

## craft_xwing（11713 行）

```text
T-65B X-wing starfighter, measured from "Star Wars: X-Wing" by Daniel
(https://sketchfab.com/DanielAndersson, CC BY 4.0; glTF). Ship frame: x from
the stern (0, the engine exhausts) to the nose (13.4 m, the canon length; the
model is scaled by 1.2551), y up from the lowest point (the lower wingtip
cannons), z to starboard. The model has its S-foils closed (the two wing
plates of each side lie on each other at y 1.31 m in the closed frame); the
build opens them to attack position: each S-foil (plate, engine, cannon)
turns 13 deg about a hinge line along the fuselage side (closed frame y 1.31 m,
|z| 1.05 m), which gives an 11.83 m span against the canon 11.76 m.
xwFoil() maps a closed-frame point of the starboard upper (w=1) or lower
(w=-1) S-foil into the ship frame; the port S-foils are mirrors.
Measured and built: the fuselage as the hull (23 'warship' sections fitted to
the model, IoU 0.95-0.99, without the canopy), the tinted canopy as its own
structure, the four wing plates (outline slabs), the nacelle intake bodies, the
S-foil actuator fairings, the wingtip cannon housings and barrels (round
lofts), the astromech socket at the model's R2 unit. Machinery: a fusion
reactor in the rear fuselage, four engine nozzles along the nacelles (the
model's 0.6 m exhaust tubes), deflector shield, class 1.0
hyperdrive, inertial compensator, reactant tank, power cells. Weapons as
canon: four laser cannons on the wingtip barrels, two proton torpedo
launchers on the nose flanks. Livery from the model: grey with dark nacelles,
red squadron panels near the wingtips, yellow barrel bands, yellow exhaust glow.
```

## craft_z95（11848 行）

```text
Z-95 Headhunter (the Republic's clone variant), measured from "Z-95 Headhunter"
by A308 Digital (https://sketchfab.com/A308, CC BY 4.0; glTF). The model's
Sketchfab root rolls it 22 deg for display; that root is dropped. Ship frame:
x from the stern (0, the engine exhausts) to the nose (16.74 m, the canon
length; scale 0.6934), y up from the lowest point (the nacelle bottoms), z to
starboard. Measured and built: the fuselage as the hull (rear block, central
box, cockpit, nose: 23 'warship' sections fitted to the model, IoU 0.96-1.0),
the dorsal hump behind the cockpit, the bubble canopy, the dark side intakes,
the canards, the flat wings (plates y 0.714-0.812 m), the two engine nacelles
(axis y 0.763 m, |z| 2.857 m: exhaust cone, neck, 1.53 m body, intake ring)
and the wingtip cannon pods. Machinery: a fusion reactor at the front of each
nacelle feeding the engine behind it (one per nacelle, as the model's two
exhausts; canon speaks of two pairs), inertial compensator, reactant tank,
power cells. No astromech socket or hyperdrive (canon: none; a hyperdrive was
a later retrofit) and no shield (canon does not mention one). Weapons as canon: two
wingtip blaster cannons, the centre-mounted ion cannon (under the nose) and
concussion missile launchers (two, under the fuselage). Canon gives no
acceleration; the engines are sized for about 90% of the X-wing's 3,700 G
(the Z-95 is Incom's earlier fighter). Livery from the model's textures:
off-white with Republic red (nose stripe, intake rings, cannon pods,
canards), dark-blue side intakes, dark exhausts, violet exhaust glow (the
model's emissive map).
```

## liftRoomBad（12190 行）

```text
A hull proper too small for the lifts (Heraklon: the hull structure is 5% of the ship's structures) takes what fits; the rest
goes into the other structures (ship._liftAnywhere, set while the ship is built).
```

## dreadnaught（13080 行）

```text
v25 The user's Dreadnaught armament (40 mounts, exact placements from their design file). Mounts on the
file's hull structure name host 'hull' here; ensurePrimaryHull attaches them to this build's hull structure.
```

## カタログの登録（13088 行）

```text
Dreadnaught-class heavy cruiser, measured from flannelandfilm's Sketchfab
model scaled to 600 m (x0.98620). Ship frame: x stern 0 -> bow 600, y up
from the keel of the main hull, z starboard.
v22 Armament as Legends gives it (Wookieepedia, "Dreadnaught-class heavy cruiser/Legends", after the
Imperial Sourcebook and The Thrawn Trilogy Sourcebook): 20 quad laser cannons (6 at the bow, 7 a side;
the four-barrel quad200 mount), 10 turbolaser cannons in the flank blisters (200 GT twin turbolasers) and 10
laser cannons (5 at the bow, 5 at the stern; point-defence mounts). The v14 broadside casemates went.
```

## gozanti（13159 行）

```text
Imperial Gozanti-class cruiser, measured from "Star Wars: Gozanti-Class
Cruiser" by Daniel (DanielAndersson) on Sketchfab, CC BY 4.0. Ship frame:
x from the stern (0) to the bow (63.8 m), y up from the lowest point, z to
starboard. The hull is a single rod, the dorsal spine and nose; the delta
wing, engine pods, docking clamps and fittings are ordinary structures.
```

## gr75（13240 行）

```text
GR-75 medium transport, measured from "Star Wars: GR-75 Medium Transport"
by Daniel (DanielAndersson) on Sketchfab, CC BY 4.0. Ship frame: x from
the stern (0) to the bow (90 m), y up from the lowest point, z to starboard.
The armoured upper shell is an ordinary fitted hull (station table); the
open cargo cradle beneath it, the engines and the cockpit are structures.
```

## hammerhead（13330 行）

```text
Sphyrna-class corvette. The supplied STL is an ordinary selectable physical
reference structure, with a separate closed union for occupancy. Its three
weapon assemblies are detached from that structure and mounted independently
at their original poses. Plant, machinery, feeds, shafts and cooling are
ordinary finite installed hardware; the source mesh grants none of them.
```

## heraklon（13396 行）

```text
Heraklon-class transport (Star Wars: The Old Republic), measured from
Daniel's Sketchfab model at its own metric scale (272.4 m). Ship frame:
x stern 0 -> bow 272.4, y up from the keel, z starboard. The hull is a
single slender rod hidden in the spine; every visible body is a structure.
```

## lucrehulk（13471 行）

```text
Lucrehulk-class battleship (droid control ship), measured from "Lucrehulk" by
Professor E12^2 on Sketchfab (CC BY 4.0). Ship frame: x from the stern (0)
to the bow (3,170 m), y up from the lowest point, z to starboard. The hull is
the core sphere (elliptical sections; a thin keel line runs fore and aft of
it). The C-shaped ring is an arc structure open at the bow; the engine block,
the spine to the core, the three drive nacelles, the forward arm claws and
the keel spike under the core are ordinary structures.
```

## mandator2（13620 行）

```text
Mandator II-class Star Dreadnought. Since 2026-11-20 the example stands on the user's own exterior design
(「マンデイターIIはこれをベースに使って」: assets/source/mandator2-user-exterior/; since 2026-11-21 the user's second model, 372 structures and three sensors, saved
from the yard; sha256 in that folder's manifest). MAN2_EXTERIOR is that file, unchanged. What this builder adds to it:
 - the interior equipment of the previous example (MAN2_INTERIOR: reactors, shields, hyperdrive, hangars and their hatches,
   stores, automation, command rooms), at the places it had, with the plant and the shields sized to SHIP_REFERENCE;
 - one engine in each of the user's eleven nozzle bells, its forward end on the bell's back face;
 - the armament on the positions measured from the source model (docs/benchmarks/mandator2-rebuild-2026-11-19/mounts.json,
   MAN2_MOUNTS; user instructions 2026-11-19): twin 720 TT on the 47 octagonal pads, quad 175 TT on the 24 square recesses,
   quad 175 TT ion ball turrets on the 16 boxed spheres, point defence on the small bases in pairs, heavy launchers (6 by 2)
   on the rack blocks of the side trench; the ventral battery (14 twin 720 TT, 24 quad 175 TT) where the previous example had
   it (the source model has no ventral mounts; user decision 2026-11-19「下面の砲は今と同じ感じに搭載」).
Every mount is seated on the user's surface under its measured position. The earlier designs (v19.1 builder, the v20.5
saved design and the v24 bridge) are in git history.
```

## mc30c（13731 行）

```text
MC30c frigate, measured from the STL file the user supplied
(MC30CFrigate.STL; no author or licence came with it). Ship frame: x from
the stern (0) to the bow (380 m), y up from the lowest point (the ventral
sensor under the bow), z to starboard. The hull is fitted station by
station: a thread inside the tail plane, the aft engine housing, the spine
and the large rounded head. The anhedral tail plane, fins, vanes, engine
pods, keel, dorsal ridge and turret blocks are ordinary structures
measured from the model.
The retired twelve laser windows and sixteen light-ion windows are replaced
by native single-ball turrets, with separate charging plants inside the head.
```

## mc75（13914 行）

```text
MC75 star cruiser (Profundity), measured from "MC75 Star Cruiser
(Profundity)" by Snickett on Thingiverse (thing:2806900; original model by
Warb Null), CC BY-NC. Ship frame: x from the stern (0) to the bow
(1,204.44 m), y up from the lowest point (the bridge pod under the ventral
outrigger fin), z to starboard. The hull is the long, flat-topped body with
its weapon collar, fitted station by station; the ventral outrigger fin, the
command bridge pod at its foot and the dorsal communications mast are
ordinary structures measured from the model.
The existing 12 turbolaser, 16 ion and 20 PD stations now use the shared
Mon Calamari spherical turret family, preserving the hull and weapon collar.
```

## mc80home（14038 行）

```text
MC80 Home One type star cruiser, measured from "Star Wars: MC80 Home One Type
Star Cruiser" by Daniel (DanielAndersson) on Sketchfab, CC BY 4.0. Ship frame:
x from the stern (0) to the bow (1,300 m), y up from the lowest point, z to
starboard. The hull is the elliptical main body fitted station by station;
the blisters, side lobes, dorsal ridge and dome, the tower and the engine
housings are ordinary structures measured from the model, asymmetric where
the original is.
Armament follows the user's annotated plan. Every coloured circle is one
spherical mount; PD circles are triple lasers. Matching stations are repeated
on the underside. The drawing is a placement reference, not a canon count.
```

## mc80liberty（14208 行）

```text
MC80 Liberty type star cruiser, measured from "Star Wars: MC80 Liberty" by
Daniel (DanielAndersson) on Sketchfab, CC BY 4.0. Ship frame: x from the
stern (0) to the bow (1,200 m), y up from the lowest point, z to starboard.
The hull is the elliptical main body fitted station by station (a slender
spine runs aft over the open engine bay); the upper deck shell, the two
swept wings with their trailing claws, the blisters (asymmetric as on the
model) and the engine housings are ordinary structures.
The user plan replaces the old recessed battery counts with spherical
mounts on the dorsal face and matching numbers on the ventral face.
```

## munificent（14349 行）

```text
Munificent-class star frigate, measured from "Munificent Class Star Frigate"
by SomeGuyUsingBlender on Sketchfab (CC BY 4.0). Ship frame: x from the
stern (0) to the bow (825 m), y up from the lowest point, z to starboard.
The hull is a single slender rod (elliptical section) along the spine; the
forward body under its pair of curved dorsal shell plates (v19), the forward
core and keel, the command tower, the neck, the broad wing, the two
hyperwave transceiver masts, the aft dorsal shells and the drive section are
ordinary structures.
v22 Armament as canon and Legends list it (Wookieepedia, "Munificent-class star frigate"; Revenge of
the Sith: Incredible Cross-Sections): 2 heavy turbolaser cannons and 2 long-range ion cannons at the
bow, 26 twin turbolaser cannons (13 a side), 20 light turbolaser turrets and 38 point-defence laser
cannons. At standard size the twin turbolasers are medium turrets (mtl) on the flanks and keels and the
light ones light turbolaser turrets (ltl) on the dorsal spine. The canon article's later 12 flak guns
and 40 retractable turrets are left out; the six broadside casemates of v14 (not in either list) went.
```

## nebulonb（14479 行）

```text
EF76 Nebulon-B escort frigate, measured from "Star Wars: Nebulon B Frigate"
by Daniel (DanielAndersson) on Sketchfab, CC BY 4.0. Ship frame: x from
the stern (0) to the bow (300 m), y up from the lowest point, z to
starboard. The hull is a single rod, the connecting spar; the engine block,
the forward hull, the lower tower and the fittings are ordinary structures.
```

## onager（14619 行）

```text
Onager-class Star Destroyer, measured from the STL file the user supplied
(onager_fixed.stl; no author or licence came with it). Ship frame: x from
the stern (0) to the bow (1,288 m, the canon length), y up from the lowest
point of the model, z to starboard (STL frame: game x = (69.184 - Y)·k,
y = (Z - 25.15)·k, z = -X·k, k = 7.5755 m per unit; the muzzles are at STL -Y,
the five engine nozzles at +Y). The hull is fitted station by station (32
warship sections): the two stern plates (the gap between them, where the
engines sit, is a set of solid cuts), the lens-shaped body (capped at its
own deck line under the citadel and above the ventral dome), the forward
half split by a 42 m centreline slot (a solid cut, as on the model) and the
bow jaws. The bow wing, the citadel's two tiers, the bridge pedestal, head,
nose and mast, the ventral dome, the block behind it, the keyhole-shaped
ventral frame and the barrel clamps are structures measured from the model.
The two superheavy composite-beam turbolasers ('sbeam', fixed size) are the
model's two barrels: axes y 64.9, z ±23.45, 38.2 m across, breech x 594.4,
muzzle x 1,260.2; each is wired to the main reactor directly behind the
breeches, and the muzzle channel between the jaws is a cylindrical cut.
```

## deathstar（14843 行）

```text
Death Star battle station (user request 2026-11-15), measured from the STL the user supplied
(deathstar_1_5_10_5.stl, sha256 a1f8083f...1e1c; no author or licence came with it). The model is a sphere of
radius 160.75 units about (0.19, 0.18, 160.0) with its poles on z; at the canon diameter of 160 km one unit is
497.7 m. Station frame: x from one side of the equator (0) to the other (160 km), y up through the poles from the
south pole, z to starboard; the superlaser dish looks along +x, 27.0 degrees above the equator. The station is
two hemispheres (dome structures) on a drum: the gap between them is the equatorial trench.
 - The dish follows the model's own section (DS.dish: the surface's distance from the centre by angle from the dish
   axis, medians of sixteen azimuths, scripts/stl-check/deathstar_compare.py): the rim 20 degrees from the axis
   (27.4 km), the centre 11.1 km below the sphere, close to a cone between. An earlier version used a spherical
   bowl with its rim at 21 degrees, up to 2.4 km deeper than the model between 12 and 20 degrees.
 - The equatorial trench is 1.98 km wide and its floor 3.15 km below the sphere (measured at seven longitudes); it
   holds the engines and the docks (user).
 - Meridian trenches are not on the model: the user asked for several, wide enough for a fighter. Four great
   circles through the poles (eight meridians), 120 m across and 60 m deep.
 - The superlaser (53 ZT) and the reactor core it is wired to follow the user's cutaway drawing: the core at the
   centre, the superlaser's works between the core and the dish. Its exhaust port is put by ensureSuperlaserExhaust.
```

## providence（14997 行）

```text
Providence-class carrier/destroyer, measured from "Star Wars: The Clone Wars
Providence" by lolqeeeeeeeeee on Sketchfab (CC BY-NC 4.0). Ship frame: x from
the stern (0) to the bow (1,088 m), y up from the lowest point, z to
starboard. The hull is fitted to the main body (aft hangar section and the
forward prow); the dorsal shell, spine, command tower, its head, ventral fin,
forward ventral pod and the three engine housings are ordinary structures.
v18: the same builder makes the Providence-class dreadnought, every length
scaled to its 2,177.35 m (Legends: twice the carrier/destroyer).
v22 Armament. The carrier/destroyer (Wookieepedia, "Providence-class carrier/destroyer" and "Invisible
Hand"; Revenge of the Sith: Incredible Cross-Sections): 14 quad turbolaser turrets under the hull (twin
heavy turrets, htl), 34 dual laser cannons in dorsal and ventral turrets (ltl), 2 heavy ion cannons, 12
point-defence ion cannons, 102 proton torpedo launchers (34 launchers of three tubes), the canon 12 heavy
flak guns (ltl) and 4 tractor beam projectors (no count given). The dreadnought (canon "Providence-class
Dreadnought"): 14 heavy quad turbolasers "port and starboard" (stl, in port and starboard rows under the
hull: on the hull's flanks their conduits would leave no room for the stored droids), 34 dorsal and
ventral dual heavy laser cannons (htl), 2 battleship ion cannons, 102 proton torpedo launchers, 12 heavy
flak guns, 12 twin light ion cannons (pd) and 10 heavy tractor beam emitters. Neither list has broadside
casemates, so the v14 ones went.
The main bridge is the head at the top of the tall fin-like tower near the
stern, as The Clone Wars shows the class: canon Wookieepedia's
Providence-class Dreadnought article gives "a towering fin-like spire ...
which also supported its command bridge and observation platforms", "the
topmost level of the spire" holding the commander's quarters, and a bridge
with "a 180-degree view"
(https://starwars.fandom.com/wiki/Providence-class_Dreadnought). The model
agrees: its lit window texture runs round the forward end of the tower head
(x 148-176 m, y 309.5-314.8 m, the nose and both flanks). So the head is
rebuilt as the bridge deck with that viewport band, the narrower top level
above it (the general's quarters, briefing room and observation deck of
https://starwars.com/databank/separatist-dreadnought) and the mast, and the
bridge pod looks forward from its nose. The bow ridge's glazed dome is the
forward bridge of the Invisible Hand in Revenge of the Sith ("the forward
bridge", https://starwars.archivum.wiki/article/Invisible_Hand; the databank's
"platform resting atop the bow"): it keeps a command post, the combat pod.
```

## recusant（15177 行）

```text
Recusant-class light destroyer, measured from "Star Wars: The Clone Wars
Recusant (S3E2 style)" by lolqeeeeeeeeee on Sketchfab (CC BY-NC 4.0). Ship
frame: x from the stern (0) to the bow (1,187 m), y up from the lowest point,
z to starboard. The hull is fitted to the domed superstructure (mid dome and
prow); a thin keel line runs aft inside the spine and the core. The central
core under the domes, the aft spine, the aft command block, the two stern pods, the dorsal
ridges, the ventral shell, the nose keel and the ventral fins are structures.
v18: the same builder makes the Recusant-class dreadnought at twice the scale
(2,374 m), its fit list about three times the light destroyer's.
v22 The light destroyer carries the canon list (Wookieepedia, "Recusant-class light destroyer"; Revenge
of the Sith: Incredible Cross-Sections): 1 prow heavy turbolaser cannon (stl), 4 heavy turbolaser cannons
(htl), 6 heavy turbolaser turrets, 5 turbolaser cannons (mtl), 30 dual laser cannons (ltl), 12 dual
light laser cannons (the broadside twin light casemates) and 60 point-defence laser cannons. The six
heavy turrets are medium turrets: as twin heavy turrets their conduits leave no room for the crew.
The dreadnought has no canon list and keeps its game setting.
```

## reptransport（15344 行）

```text
Republic transport (Star Wars: The Old Republic era), measured from Daniel's
Sketchfab model. The 35.9 m source is scaled to the yard's 60 m minimum hull
length (x1.6696); every figure below is in that scaled ship frame
(x stern 0 -> bow 60, y up from the keel, z starboard).
```

## subjugator（15449 行）

```text
Subjugator-class heavy cruiser (the Malevolence), measured from the STL file
the user supplied (Malevolence.stl, "Converted by 3D Object Converter"; no
author or licence came with it). Ship frame: x from the stern (0) to the bow
(4,845 m, the canon length; the model is scaled uniformly, 3.18886 m per model
unit, with the file's +Y (bow) to x, +Z (up) to y and +X to z), y up from the
lowest point, z to starboard. The hull starts at the stern hood (hull.start,
x 470.5 m; aft of it there are only the nozzle tubes and the spar) and is
fitted station by station (30 warship-octagon stations): the hood over the
nozzles, the long fuselage, the head (the shoulders and the
cannon section, without the cannon housings, the ring ports and the dorsal
blister), the upper body over the split prow's mouth and the upper prow to
the bow tip; the head's side trench (y 202-342 m) is carved back as a hull
trench. Structures measured from the model: the stern spar (the swept trunk,
the main bridge head on top and the communications boom aft of it), the
fourteen nozzle tubes, the raised dorsal band, the armoured dorsal
command-centre blister (plate), the vent stacks and antenna masts,
the ventral posts, the four cross-barred ring ports, the upper-lip wings and
the lower jaw, and the hyper-ion cannon housings (spherical caps, R 280.5 m
about |z| 362.1) with their collar rings (r 155.6-179.4 m, |z| 605-648).
The two hyper-ion cannons ('hion', fixed 310.8 m x 250 m) sit at x 3060.4,
y 289.4, |z| 546.2 with their dished faces at |z| 671.2 (the ship's beam),
wired to the spherical main reactor amidships between them (324 m across, sized
so the whole load, guns included, recharges at the full rate), as the cutaway
shows; the corridor between the reactor and each cannon is kept clear.
The existing 20 heavy, 20 medium, 200 light and 400 PD turret seats now
use the spherical Mon Calamari family. Five hundred more single 34 TT balls
replace the former casemates in the trench walls and fuselage flank rows.
Ten proton-torpedo launchers and two heavy tractor stations remain. The batteries are
mounted in one pass under a locked cache and frozen structure meshes, which
keeps the build time down; droid-control automation holds the crew at the
canon 23,530.
The main bridge is the head at the top of the stern spar, the tall fin-like
tower: on screen it is where Grievous commands the ship ("Rising
Malevolence", "Shadow of Malevolence", "Destroy Malevolence"), and
Wookieepedia's Legends article (from The Clone Wars: The Visual Guide and
those episodes) puts the command centre in "a multi-storied structure at the
top" of the tower near the stern, beside the communications array
(https://starwars.fandom.com/wiki/Subjugator-class_heavy_cruiser/Legends;
https://starwars.archivum.wiki/article/Malevolence calls it the "spire-like
command bridge"). The head is rebuilt from the STL's head (x 236-651 m,
y 705-857 m, 113 m across): the bridge decks step out at its forward face
(the lower prow deck to x 651, the middle deck, the bridge proper, to x 627,
the upper deck's face at x 606) and each step carries its viewports (dark
bands); the main bridge room sits behind the middle deck's windows. The canon
article (from Star Wars: Complete Vehicles; https://starwars.fandom.com/wiki/
Subjugator-class_heavy_cruiser) puts "the command center" in the armoured
dorsal blister amidships: it is kept there as the armoured command centre, a
windowless second command post.
Sublight speed (canon 1,050 km/h; the Imperial-class's 975 km/h is 60 MGLT):
the drives keep the model's nozzle exits and run forward into the hull
(SUBJ_DRIVE_K), the larger secondary plant ahead of them feeds them (x 1700),
the hyperdrive and the structural integrity field moved forward and up to
make room, and two girders carry the thrust past the feeds that break the keel.
```

## hullCarve（18766 行）

```text
A ship turning carries its way round with its bow: the velocity turns with
the hull, so it never slides along sideways.
```

## placementUncutParent（20616 行）

```text
keepIds: the parent's own removals that stay in the copy (those that existed when the child was
placed, placement.fitRemovalIds); null drops them all. keepShipCuts keeps the ship-level cuts too
(the fitting reference); otherwise every cut that carves structures is dropped (the severed test).
```

## placementHasCuts（20631 行）

```text
A child is severed by a cut when it does not touch its parent now but does touch the same parent
with the cuts' removals ignored, at its stored pose (user decision 2026-11-11: a warning, not a
repair state). Deterministic from the design alone, so the Worker, the editor and a reload agree.
```

## placementSeveredByCut（20636 行）

```text
A fitting whose host surface a cut removed: it is not on the host now but would be on the host with
the cuts ignored. Like a severed structure it is a warning with a select link, not a floating fitting.
2026-11-21: no body is saved with a weapon. A floating weapon that names none (a loaded design) is tried against each
structure whose box holds its seat: the one it would stand on with the cuts ignored is the body a cut took from it.
```

## PLACEMENT_FIT_KEEP_CODES（21468 行）

```text
Only contact-type failures: a geometry-validity failure (minimum thickness, an open or empty shape)
is never passed as a kept body.
```

## EXHAUST_PORT_LABEL（22070 行）

```text
The concentrated thermal exhaust port (user request 2026-11-15「スーパーレーザーは自動的集中排熱口が配置される仕組みにして子午線
トレンチに出現させて」): a heat converter sized for the superlaser's firing loss, put by the superlaser itself under
the floor of a meridian trench (a standing torus cut through the hull's centre), or under the hull's skin when
the design has none. One port serves one superlaser; it is found again by its label.
```

## solidCutVolume（24608 行）

```text
Signed volume of the cutter (union of its pieces; mirrored copies counted once each).
```

## aviationContactScan（25134 行）

```text
Samples the face on a grid and keeps the largest contiguous rectangle where
every corner and centre meets a surface belonging to the compartment.
```

## AERO_SOLAR_HEX（26836 行）

```text
Six corners, matching a TIE/ln collector in the part's own plane.
```

## presetStationPoint

```text
Built-in stations specify a ray column rather than a seated point. Resolve
their exterior face before a flush launcher's intentionally local mount probe.
Explicit local mounts and interactive placement retain their chosen surface.
```

## legacyVLSPanel

```text
Only the small panel beneath a migrated launcher becomes an equipment face;
the rest of its former armoured face retains its previous configuration.
```
