# Kuat Shipwright: how the game calculates things

A reference for testers. It describes the code on branch `claude/inspiring-faraday-kn13yq` (head `02175413`, 2026-11-28). All calculation lives in `js/core.js`, shared by the page (`js/app.js`) and the worker (`js/engine.js`). Constant names are in backticks so you can search for them. Where a design doc and the code disagree, this follows the code and adds a note.

**Physics or game choice?** The code marks implementer-chosen values with "★" or "ours". Provisional game assumptions carry `assumption:true`. Calibrations against reference ships (TIE/ln, Venator, ISD, X-wing) are game choices, not physics.

## 1. Units and scale

| Quantity | Value | Constant |
| --- | --- | --- |
| 1 TT (teraton of TNT) | 4.184e21 J | `TT` |
| kilotons per TT | 1e9 | `KT_PER_TT` |
| Reference ISD reactor output | 1.0e25 W ≈ 2,390 TT/s | `ISD_W` |
| Speed unit | 1 MGLT = 20 m/s (game conversion, not canon SI) | `MGLT.ms` |

- The ISD plant has a main reactor sphere of 151 m, a backup of 48 m and two auxiliaries of 36 m (`ISD_PLANT`), 1.909e6 m³ in all. Every reactor in the game shares this density: 5.24e18 W/m³ (`REACTOR_POWER_DENSITY`). Output = volume × density.

## 2. Energy and power

- **Reactor heat:** 4% of what is drawn (`HEAT.waste.reactor`).
- **Fuel:** follows actual generation, at a fictional 1.2e25 J/m³ (`FUEL_MODEL`).
- **Distribution loss:** there is no cable model. The straight-line distance L between source and device sets efficiency = exp(−1e-5 × L) (`ENGINE_FEED_LOSS_PER_M`). That is about 1% per km, and all of the loss becomes heat. The same rule applies to engines, guns, shields and coolers.
- **Engine-to-nozzle shaft:** a real solid part, rated at 2e21 W/m² (`ENGINE_SHAFT_FLUX`, a stated design assumption).

**Power order** is fixed in flight and battle, whatever an old save says (`FLIGHT_POWER_POLICY.order`): `fixed` (hotel) → `cooling` → `shields` (only what is missing) → `weapons` → `engines`. Firing or recharging therefore takes power from the engines, which lowers acceleration and top speed. A ship whose sources fail (heat shutdown, fuel, dead feed) is disabled. Throttle 0 is not a power loss.

## 3. Propulsion

```
load L      = received W ÷ (engine volume × 3.4e17 W/m³)     (PROPULSION.referenceInputDensity)
engine heat = 0.05 × √L of input, max 60%                     (ENGINE_HEAT_CURVE)
thrust N    = input × (1 − heat share) ÷ (0.95 × K(M))
K(M)        = 7.61e9 W/N × (M ÷ 1.18e10 kg)^0.0941             (ENGINE_CONVERSION)
```

- **Conversion constant K(M):** 2e9 W/N for an 8,081 kg craft, 7.61e9 W/N for an 11.8-million-tonne ship. Moving a kilogram costs a small craft less. This is a game calibration on the TIE/ln and Venator.
- **Engine size:** a small engine overfed with power runs hot. A big engine runs cool but takes space.
- **Note:** `docs/whole-vessel-energy-model.md` gave an older formula, 0.95/(1+0.05·max(0,P/P₀−1)). The code uses √L (`engineWasteFraction`). The docs were corrected on 2026-11-30 (`docs/engine-density-thermal.md` too).
- **Structure limits:** framing, longitudinal strength and inertial compensation can cap acceleration before power does.
- **Battle scale:** design acceleration × 0.002 (`FLEET_RULES.accelScale`), a pure game-scale choice. The ISD example's battle acceleration is 41.1 m/s².

**Drag and top speed.** Drag is linear, and the docs openly frame it as a game rule. The in-universe story is that the ship's artificial-gravity origin lags behind it and pulls it back.

```
dv/dt = a − k(M) × v,   k(M) = 0.0392/s × (M ÷ 8,081 kg)^0.0279   (MOTION_RESISTANCE),   v_max = a ÷ k(M)
```

- **Fixed reference points:** 8,081 kg at 3,999 G reaches 100 MGLT (2,000 m/s). 1.18e10 kg at 2,972 G reaches 50 MGLT (1,000 m/s).
- **No speed clipping:** top speed comes only from thrust and drag. At 25% thrust the equilibrium speed is 25%.
- **ISD example:** 5.21e10 kg and 41.1 m/s² give 677 m/s, which is 33.8 MGLT (`data/fleet.js`).
- **Venator example:** it computes 33.9 MGLT, not its 50 MGLT reference, because the built ship accelerates less than the reference point.
- **Design targets:** about 2,000 G for military examples, 2,300 G for the ISD I/II and 3,000 G for the Venator (`docs/military-engine-acceleration.md`). These are targets, not canon.
- **Sliding:** velocity follows the bow with a half-life of 0.3 s for small craft and 90 s for the large reference (`INERTIA_MOVEMENT`), so big ships slide.

## 4. Heat

**One shared store per ship:** Q_limit = mass (kg) × 3.1931e13 J/kg (`HEAT.qAllowJPerKg`).

- **Calibration:** the worst of 23 designs in 600 s of unhit combat peaks just under 70% (69.3%).
- **What it means for an ISD:** about 398 TT, a sixth of a second of reactor output. Heat is a flow problem, not a storage problem.

**Waste shares** (`HEAT.waste`, share of drawn power left aboard):

| reactor | weapon | shield | engine | hotel | superweapon |
| --- | --- | --- | --- | --- | --- |
| 4% | 5% (turbolasers: §5) | 30% (running only; absorbing hits makes none) | √L curve | 100% | 12% + 2% of each shot |

**Heat removal.** Only the fictional "heat-energy converters" remove heat. The hull skin removes nothing (`HEAT.skinW` = 0).

- **Internal converter (`hdis`):** 0.5 × reactor density = 2.62e18 W per m³ (`HEAT.disK.hdis`).
- **Wings and panels:** 5.0e15 W/m² of exposed surface, calibrated on the X-wing so S-foils matter. Stowed foils keep 35% (`WING.stowK.wing`).
- **Converter power:** converters draw 1.5% of the heat they actually convert (`HEAT.disPowerK`).
- **Pooling:** all heat and all converter capacity are summed, with no heat paths (since 2026-11-20).
- **Sizing:** example converters are sized for the cruise, so a warship cannot fire, fly and recharge at full at once.

**Thermal governor** (`heatGovernor`, fill projected to the next solve):

| Fill | Thrust | Gun charging and shield recharge |
| ---: | ---: | ---: |
| ≤ 55% (`HEAT.governStart`) | 100% | 100% |
| 55–68% | → 10% (`governEngineFloor`) | → 0% |
| ≥ 68% (`governEnd`) | 10% | 0% |

- **Balanced running (default):** holds the heat produced at 97% of rejection (`balanceTarget`).
- **Full running:** ignores heat until 50% fill (`fullWarnAt`), then reverts to balanced.
- **Above 70% (`limitAt`):** the output cap falls linearly to 60% (`minOut`). The lowest cap reached stays until the ship is repaired.
- **At 100%:** the ship blacks out. Restart needs crew repair work (crew share ÷ 300 s per second) and a fill of 90% or less (`restartAt`). A dead ship cannot cool itself, so only a friendly tractor tow can drain it.

## 5. Guns

`GUN_RULES` (decided 2026-11-24 to 26) derives every ship gun from its model's barrels, using bore and length.

**Lasers** (under 1 MT a shot):

```
shot kt = 20 + 780 × (bore² − 0.10²) ÷ (0.40² − 0.10²)
range m = 860 + 125 × (barrel − 1) × ln(kt)
```

The bolt fades as exp(−d/(range ÷ ln kt)) and is gone at 1 kt. Lasers fire about once a second per barrel.

**Turbolasers** (1 MT a shot and up, bore at least 0.45 m):

```
least coil = 1 m × (1 + 0.5 × ln((laser bore for E ÷ bore)²))
hold       = 860 m + 25,300 m × ln(1 + (barrel − least coil) ÷ 4.51 m)
past hold  : exp(−(d − hold)/171 m), gone at 1 MT
shot charge = E × (1 + barrel ÷ 19.0 m) × feedK
charge rate = 0.0631 TT/s/m³ × (volley ÷ 0.05 TT/m³) × feedK
```

- **Hold:** a turbolaser keeps all its energy to its hold distance, and longer coils hold farther.
- **feedK:** the penalty for a barrel or bore under the minimum: (least coil ÷ barrel) × (0.45 ÷ bore)², each part at least 1 (★). The CR-90's drawn single light turbolaser pays 7.7×.
- **Heat:** 5% of the extra compression energy stays aboard (`heatFrac`), 2.5% for the ISD octuple. There is no turret cooling.

**Ion cannons** charge and hold like turbolasers but disperse right after the hold. Their charge rate is 0.00062 TT/s/m³ × (turret volume + charge volume) (`GUN_RULES.ion`).

**Firing gas.** A turbolaser barrel changes its gas after each shot: 1 s per 10 km of gun range, added to the charge time (`GUN_RULES.gas.baseS`, `baseRangeM`).

- **Cartridges:** some rapid-fire guns hold a cartridge instead (`gas.cartridge`): the CIS 1 TT quad 80 shots, the Munificent twin and the 200 GT vertical twin 40 each. Changing it takes as long as the shots' gas changes added together.

**Point defence** fires every 0.1 s for 15 s, then changes its cartridge for 30 s. It cannot fire while recharging. The mean is one volley per 0.3 s (`GUN_RULES.pointDefense`).

**Charging rooms.**

- **Volume:** max(50 m³, volley × feedK × salvos ÷ 0.05 TT/m³). That is 20 m³ per TT (`feedMinM3`, `CHARGE_TT_M3`).
- **Who gets one:** the 50 m³ floor applies to every turbolaser and ion gun, which keeps turbolasers off almost all craft. Lasers have no room, and PD gets a gas room for 15 s of fire.

**Efficiency.**

- **Loss:** guns lose 5% of their input as heat (`ENERGY_MODEL.eta` = 0.95; superweapons 0.88). Input = yield × charge factor ÷ 0.95.
- **Why 0.95:** it was raised from 0.75 on 2026-11-18 so that "a large ship can choose to fire or to move", a balance choice (`docs/weapon-heat-share.md`).

| Gun (computed by the code) | Shot | Holds to | Range | Mount cycle | Notes |
| --- | --- | ---: | ---: | ---: | --- |
| 800 kt twin PD (0.40 m, 6 m) | 0.8 MT | — | 5.04 km | 0.3 s mean | 15 s burst / 30 s change |
| Craft laser, X-wing (0.112 m, 3.5 m) | 136.5 kt | — | 2.40 km | see §10 | |
| CR-90 single light TL | 100 MT | 0.86 km | 1.65 km | 1.08 s | feedK 7.74 |
| 200 GT quad | 0.2 TT | 16.2 km | 18.3 km | 3.07 s | |
| DBY-827 (Venator) | 70 TT | 15.4 km | 18.5 km | 3.18 s | |
| ISD 40 TT octuple (19 m) | 40 TT, charged 80 TT | 30.0 km | 33.0 km | 4.89 s | 131 TT/s mean |
| 175 TT twin | 175 TT | 40.0 km | 43.2 km | 6.21 s | |
| 720 TT twin | 720 TT | 52.0 km | 55.5 km | 7.98 s | |
| 175 TT ion twin | 175 TT | 40.3 km | 40.3 km | 26.2 s | |
| CIS 1 TT rapid quad | 1 TT | 25.7 km | 28.0 km | 80-shot cartridge | 224 s change |

## 6. Accuracy

**Scatter** (`GUN_ACCURACY`, `gunHitChance`): one angular Gaussian against the target's projected ellipsoid.

- **Reference:** a broadside 1,600 m ISD, with quality 0.704 and working fire control, is hit 50% of the time at the gun's nominal range (`GUN_REFERENCE_SPREAD`).
- **Spread scale:** since 2026-11-15 every gun's spread is half that (`spreadScale` = 0.5). The spread is set by the larger of reach and band range (40 / 22 / 9 km, `GUN_BANDS`).
- **No hits beyond reach.**
- **Control factor:** clamp(quality ÷ 0.704, 0.15, 1.25) × (0.42 + 0.58 × fire-control state) (`uncontrolled` = 0.42).

| Reference ISD, 40 km gun | 40 km | 20 km | 10 km |
| --- | ---: | ---: | ---: |
| fire control working | 85.3% | 99.7% | 100% |
| no fire control | 41.1% | 77.2% | 98.6% |

Note: `docs/gunnery-accuracy.md` showed 50% / 85.3% / 14.8%, figures from before `spreadScale`. The current figures, 85.3% / 99.7% / 41.1%, were added on 2026-11-30.

**Hits in space** (v27):

- Bolts fly at 4,500 m/s (`GUN_BOLT_MPS`). An arriving bolt was aimed one flight time earlier, at where the target would be if it kept its velocity.
- A ship that turned or changed speed has left the aim point and catches only the edge of the spread. Each ship's track is 10 s long.

**Aim convergence** (`AIM_MODEL`):

- **Spread factor:** 1.6 when fully thrown off (aim 0), 0.6 when settled (aim 1). Battle starts at aim 0.5.
- **Settling:** 0.25 × √ratio per second, with the ratio clamped to 0.05–4. The ratio is fire-control volume ÷ (1,000 m³ × guns).
- **Bridge:** adds 10% of its volume, worth 0.25 to 0.5 of the ratio.
- **Examples:** only ISD I/II have fire-control rooms. The ISD's ratio is 1.58, the Venator's 0.25.
- **Upsets:** each volley costs 0.35 (`kick`). Manoeuvring costs 0.5 × motion per second, where motion = turn ÷ max turn + 0.7 × accel ÷ max accel, capped at 1.5.

## 7. Shields

**Capacity:** generator volume × 5.85e20 J/m³ (`SHIELD_ENERGY_DENSITY` = `ISD_W` × 10 ÷ ISD generator volume).

- **ISD:** 23,900 TT, ten seconds of its reactor.
- **Design recharge:** capacity ÷ 20 s (`SHIELD_BUFFER_SECONDS`).

**Field scale** in battle: a power law in generator volume (`SHIELD_CURVE`, exponent ≈ 0.989).

- **Anchors:** X-wing 0.333 m³ → 6.158e-6. Venator 61,561 m³ → 1. Anything larger is 1.
- **X-wing point:** set so its field equals what a TIE/in's six lasers deliver in 4 s at the 413 m mean hit distance.

**Recharge and wear** (`shieldRechargeStep`):

- **Ship fields** come back 6.5× faster for the same power (`returnK`). Craft get no boost.
- **Under fire,** 70% of generator output recharges (`COMBAT.fireGen`).
- **Wear:** each TT a standing field turns aside or absorbs lowers its ceiling by 0.05 TT (`wear`, ★). The ceiling recovers over 600 s once fire stops.

**One beam hit** (`shieldPacketEnergyJ`), with f = field energy ÷ capacity:

1. **Deflect** 0.82 × f of the hit, free (`deflectMax`).
2. **Absorb** the rest. The field loses debit × absorbed (`shieldDebitK`).
   - Ships: debit is 0.25 at any size (`SHIELD_MODEL.debit`).
   - Craft: 2 at 1e-6 TT or less, falling straight in log-log to 0.25 at 1 TT. That gives 1 at 1e-4 TT. All three figures are ★.
3. **Route the absorbed energy:** 88% leaves the ship (`beamExternal`) and 12% enters a transient store (`beamStore`). The store holds up to 35% of capacity and drains with a 2 s time constant.
4. **Hold:** while f > 0 nothing else passes (`holdWhileUp: true`). Only what the field's energy or store cannot take reaches the hull.

Notes: `docs/shield-deflection-v24.md` still shows a partial-strength leak of (1−f)², which `holdWhileUp` overrides. The 82/12/6% split in `docs/whole-vessel-energy-model.md` is outdated; the code uses 88/12/0. (Both docs were corrected on 2026-11-30.)

**Other rules.**

- **Ion vs shield:** B = min(E, S). 95% of B goes away, the shield loses 5% of B, and only E − S reaches the ship (`ION_MODEL`).
- **Shell:** an ellipsoid of each hull semi-axis × 1.2 + 20 m (`SHIELD_SHELL`). Craft inside it hit the hull directly.
- **Ordnance:** missiles, torpedoes and bombs pass shields and land whole.
- **Planned, not in code:** a shield capacity curve was tried and withdrawn on 2026-11-28. The record names a planned rework: capacity 10× reactor output, little recovery in battle, and a directional main shield (`docs/benchmarks/shield-capacity-curve-2026-11-28/`).

## 8. Damage

v30 has no hit points. A shot past the field bores, in order, through the struck face's armour, the section structure, the modules on its path, and the far structure (`PEN`, `boreLayer`):

```
hole area A = (E ÷ (ε × 1 t/m³))^(2/3);   cost of a layer = ε × ρ × length × A;   ε = 1e-9 TT per tonne
```

- **ε** means one kiloton of TNT destroys one tonne. A craft bolt of about 6e-9 TT destroys about 6 t. A 1 TT shot destroys 1e9 t, so an unshielded ship dies to TT-class fire, which was the intended outcome.
- **Destruction:** a module or section structure is destroyed at 50% of its volume (`PEN.destroyed`).
- **Densities** in t/m³ (`PEN.dens`): reactor 1.8, weapon 2.2, capacitor 1.4, engine 1.1, bridge 0.6, shield 0.5, quarters 0.12, hangar 0.05. Armour is 7.8.
- **Section structure** is ship mass minus modules, spread by section volume.
- **Outcomes:**
  - Losing a reactor, fuel or magazine makes the ship explode.
  - Losing the bridge, all reactors or the crew puts it out of action.
  - Two broken sections, or the central one, break the hull.
  - Hit internal modules start fires.
  - A shot entering a compartment with 1 TT left kills its occupants (`COMBAT.penCrewTT`).
- **Warheads** do not bore (`BLAST`). A section takes 4.7e-4 × its density of the burst (all of it at most), loses that TNT tonnage and catches fire. This was tuned so 4–5 anti-ship torpedoes sink an ISD.
- **Note:** `docs/damage-penetration.md` first states ε = 1e10 J/t. The code has used 4.184e12 J/t since 2026-11-19. The old "50% kill per hit" craft rule (`CRAFT_HIT`, `docs/craft-as-ships.md`) is gone. (Both docs were corrected on 2026-11-30.)

**Ion rule** (`ION_RULE` v3). This covers ship ion guns past the field, ion torpedoes and bombs, and craft ion guns.

- **Spread:** ion lands on one part and spreads with weight 1/(1+(d/R)²), where R is 10% of length and at least 5 m (★).
- **Instant heat:** each part turns density/(density+0.5) of what it takes into heat.
- **Held charge:** the rest is held. A powered part may hold 53 kt × (its feed ÷ PD twin feed)^0.4. Over that, it stops for 30 s × (1 + the share it is over).
- **Drain:** held charge drains to ship heat at 20 kt/s.

## 9. Missiles and torpedoes

**Designed rounds** (`ROUND_DESIGN`; read `docs/missile-design-spec-2026-11-27.md`). Since 2026-11-27 every non-ion missile and torpedo is built from its body (1 t/m³). The body is shared by volume between:

- **Warhead:** 0.03 TT per tonne. The code notes this is 1.4× E = mc², "a figure of the game, not of physics".
- **Control propellant:** at least 5% of mass.
- **Main propellant.**
- **Optional core:** 7.87–19.3 t/m³, iron to tungsten.

**Flight.**

- **Launch:** carrier velocity + 200 m/s along the launcher (`launchDv`). The old fixed speeds were 1,200 m/s for torpedoes and 220 m/s for missiles.
- **Turning:** lateral acceleration is 90 m/s² × (control share ÷ 5%) (`latPer5`). Turning spends control propellant (Ve 43,685 m/s) in proportion to speed × angle. Turning stays at full strength until the propellant is gone; then the round flies straight.
- **Heading:** pointing the body is free, and thrust acts along the body (2026-11-28).
- **Main propellant** (Ve 4,519 m/s, 1.74 s burn) is used one of two ways:
  - `accel` (missiles) speeds the round up.
  - `sustain` (torpedoes) replaces losses of 5% per km and 20% per radian (`TORPEDO_FLIGHT`). An unsupported torpedo stops at 100 m/s.

**Presets.**

- **Torpedo:** 95% warhead, 5% control, sustain.
- **Missile:** 50 / 25 / 25, accel. It reaches about 1,500 m/s.
- **Ship torpedo:** 7 × 50 m, 1,924 t, 54.8 TT (`SHIP_TORPEDO`). The same body as a missile carries 28.9 TT.
- **★ values:** Ve, burn time and the lateral rule are implementer values derived from the spec.
- **Ion rounds and bombs** keep the old model (`MISSILE_FLIGHT`: 220 m/s launch, 650 m/s², 2,600 m/s, 0.6 rad/s).

**Guidance in the game.**

- **Missiles:** lead pursuit within their turn limit.
- **Torpedoes:** proportional navigation at ships (N' = 3). Torpedo seekers see only ship mass, so a torpedo fired at a craft flies unguided.
- **Missile proportional navigation** (`KS_GUIDANCE=pn`) is simulator-only.

**Ship launchers** (`SHIP_MSL_GUIDE`):

- **Tracking slots:** one per 5,000 m³ of working sensor volume outside the hull. An ISD-72x dome gives 6.
- **Beyond 10 km:** radar-guided only, up to 50 km, and only with a free slot.
- **Within 10 km:** heat-seeking is allowed.
- **Hand-over:** a radar round aimed at a craft hands over to heat at 10 km and takes the hottest thing in its 30° cone, which may not be its target.

**Craft launchers** (`MISSILE_SEEK`):

- **Radar lock:** nose-fixed within 30°, and only craft with a sensor have it.
- **Heat lock:** within 60°. The seeker holds with chance 0.25 + 0.75 × (1 − cos aspect)/2: 1 from astern, 0.25 head-on.
- **Passive anti-radiation:** homes on whatever tracks its launcher and goes unguided once that track or its 3.5 s warning lapses.

**Lock warning and lock-on time.**

- **Warning:** a radar lock warns the target for 3.5 s (`warnS`).
- **Simulator-only options:** a 2.5 s lock-on time, an 8 s reload and friendly-fire risk (`ROUND_TRIAL`, `KS_MISSILE_LOCK`, `KS_MSL_FF`). The game never sets them.

**Evasion and lock rules.**

- **Missile evasion (on by default):** a craft turns square to a guided round's line of sight once the round is within 4.5 km and less than 5 s out (`MISSILE_EVADE`).
- **Lock break and lock reaction (built in, off by default; `KS_LOCK_BREAK`, `KS_LOCK_REACT`):**
  - Lock break: a craft drops its radar lock if a passive round will reach it within 8 s and before its own round lands (`LOCK_BREAK.tgo`).
  - Lock reaction: a warned craft evades whoever locked it.
  - Both were switched off because of the mirror bias in §13.

**Arrival and point defence.**

- **Damage on arrival only:** a round strikes if its path in a step passes within max(300 m, 0.4 × length) of a ship. Against a craft the radius is max(10 m, 0.4 × length); torpedoes have no proximity fuse. Rounds shot down or out of reach do nothing.
- **Close-in interception:** within 1.5 km of the hull, PD intercepts on its own (`ANTI_AIR.close`).
- **Beyond 1.5 km, and against craft,** PD needs tracking sensors. Each channel takes 8 missiles or 4 craft (`AA_CHANNELS`).
- **Two hits:** a round's first PD hit blows its propellant, leaving the warhead to coast unguided. The second destroys it (`pointDefenseRoundHits`).
- **PD pattern:** fire is split into 50 bolts in a pattern 6 rounds wide, with hit factor 0.85 (★) (`POINT_DEFENSE`).
- **Not yet implemented** (spec stages 3–5): hits by part, core durability, several rounds per cell, and core penetration.

## 10. Craft (fighters)

Craft fly as small ships in the same `fleetTick` and take damage by the same penetration rules.

- **Lasers** (`CRAFT_LASER_YIELD`):
  - Shot kt = 50 + 750 × (bore² − 0.05²) ÷ (0.30² − 0.05²), bore 0.02–0.40 m (32–1,400 kt). Range follows the ship laser formula.
  - Example craft fire 4 shots per second per gun, the A-wing 10. Wing-tip guns on the X-wing, TIE/in and TIE/D fire 1 (`CRAFT_LASER_RATE`).
  - Above 1 Hz a plain nozzle's hit chance falls as rate^−0.5. The X-wing's tracking nozzle bends bolts 3° toward a locked target but is capped at 1 Hz (★).
  - A cubic metre of laser gas holds 3,000 s of a 118.28 kt/s laser (`CRAFT_SYSTEMS.laserSeconds`).
- **Shields:** the volume curve and debit curve of §7, with no `returnK`.
- **Turning** (mass and thrust, default since 2026-11-24):
  - Turn rate = min(a ÷ v, bow rate). The bow rate is 0.24 rad/s × √(manoeuvre capacity ÷ mass) × √(12 m ÷ length), within 0.015–1 (`craftMassTurnRate`).
  - Turning bleeds 25% of kinetic energy per radian (ships 40%, `TURN_BLEED`).
- **Behaviour:**
  - Craft cruise at 70% of top speed (`CRUISE_SPEED_TARGET`), with top speed only for long chases or going home damaged.
  - Attack runs pass and extend (`CRAFT_PASS`). Dogfights use a 914 m gun range (`CRAFT_DOGFIGHT`).
  - Squadrons on "auto" intercept enemy strikes, escort their own and then join anti-ship attacks.

## 11. Fleet battle, trial and strategic map

- **Fleet battle** (`fleetTick`):
  - 0.25 s steps, 20 s player turns, up to 12 ships; battles start at 60 km and engage at 14 km (`FLEET_RULES`).
  - A seeded RNG (`fleetRandom`) makes battles replayable.
  - Gunfire is booked as energy × hit chance in space × shot share at range. Missiles, torpedoes and craft fly as objects.
  - Without orders, ships fire at the enemy ahead and keep firing while moving.
  - AI ships aim at the bridge of a ship 2.5× their length or more once its field falls below 92% (`COMBAT.bigAim`, `bigField`).
- **Trial** (the ship you fly, `js/app.js`): same Core. Enemy fire at you travels as visible bolts that count only if they actually reach your shield or hull (`spaceBoltDamage`).
- **Strategic map** (`Rts`):
  - 0.25 s ticks (`TICK`), with damage × 0.7 (`RULES.damage`).
  - The AI judges strength only from detected contacts, corrected 0.5–2× by its battle record. It raids below a ratio of 0.8 and seeks battle above 1.2.
  - Convoys can be intercepted.

## 12. Cost and build time

- **Cost** = Σ (part volume × rate) + install cost per part kind (`COST_INSTALL`: reactor 18,000, shield 12,000, hyperdrive 20,000 cr…) + weapon mounting (`COST_MOUNT_INSTALL`) + crew at 1,000 cr a head (`COST_K.crew`).
- **Status:** the code calls the formula provisional.
- **Craft prices** (`docs/craft-systems.md`, generated, not re-checked here): X-wing 178,920 cr, TIE/ln 95,225 cr.
- **Build time:** not defined in the code or the docs.

## 13. Known open issues for testers

- **Mirror-match bias with lock rules on** (`docs/benchmarks/craft-lock-break-2026-11-28/`). X-wing 4v4, 40 fights over a planet:
  - Lock break and lock reaction on: 0–38.
  - Both off: 20–18–2, the same as the earlier main.
  - The bias flips with the planet's position. The cause is unknown; processing order, firing order, side numbering and id tie-breaks were ruled out.
  - Both rules stay off until it is fixed.
- **Lopsided fighter matchups.** In the simulator record, X-wing 4 vs TIE/in 4 went 0–19 (1 undecided) on the pre-curve code and flipped to 16–0 with the withdrawn shield curve. Neither result is explained, and samples are 10–40 fights.
- **Stale figures-regression record.** `tests/helpers/example-figures.json` is outdated, so `tests/example-figures-regression.cjs` fails for every example on old and new code alike, and big ships time out. Figures were confirmed unchanged instead by a direct digest comparison of all 41 examples (`docs/benchmarks/missile-stage2-2026-11-28/`).
- **Slow ship torpedoes.** Fired from a stationary ship, a torpedo needs over 3 minutes for 40 km. In the Mandator II vs ISD duel, all 72 were still in flight when the ISD sank to gunfire at 104 s.
- **Unmeasured or outdated measurements:**
  - How often the shield's transient store overflows.
  - PD on a ship that is also firing (the 2026-11-18 record found it downed almost nothing because the guns drained its charge; not re-measured).
  - Safari (only Chromium was checked).
  - Frame-time stutter.
- **Doc vs code:** engine heat formula, beam split, shield leak table, accuracy table, and ε (see the notes above). Corrected in the docs on 2026-11-30.
