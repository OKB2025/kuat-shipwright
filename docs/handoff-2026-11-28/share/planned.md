# Planned redesign (decided, not yet implemented)

These are design decisions taken on 2026-11-28. None of this is in the game yet; the figures are first estimates from the current examples and will change during implementation.

## Guns: rate of fire from power and heat

**Today** a gun's interval is its charging time (set by the volume of its charging room) plus a gas-change time (1 s per 10 km of the gun's range).

**Planned**
- **Power**: the reactor's spare output (after life support and cooling) is converted to TT/s and shared among the guns that are firing *now*, in proportion to each gun's power. Guns under fire control are served first.
- **Shot energy**: bolt energy plus a *compression* surcharge that grows with the gun's range (placeholder: +10% of the bolt per 10 km).
- **Heat loss rising with heat**: each turret keeps its own heat. Its loss is the gun's normal loss when cold and rises as the turret heats (placeholder: up to 50% when full). Loss means each shot costs more power. The reactor is used in full, and the extra heat flows into the ship's cooling.
- **Charging rooms are retired**: each turret gets a turret compartment of a fixed size.
- **Gas-change time is removed.**
- **Fighters use the same formulas.** Some guns will become slower; ship cooling will be rebuilt larger afterwards.

**What the first calculations showed**
- If all spare power goes to the guns, the capital turrets of the examples fire close to today's rates (ISD 175 TT turret 5.5 s against 6.2 s today).
- Turret heat then exceeds the ships' current cooling by roughly 10×. This is why the cooling will be rebuilt.
- Guns with tiny bolts are no longer absurdly fast once power is shared by gun power: the CR90 100 MT single goes from 0.002 s to 0.12 s.

## Fire control

- **Uncontrolled guns fire by eye**: guns beyond a ship's fire-control capacity fire unaided at visual range (about 2 km). In close fights they open fire on their own.
- **The unit of capacity is the turret.** The aim is that a ship's largest gun can always fire under control. The ISD is the deliberate exception: it controls all 19 of its non-point-defence turrets.
- **The ISD's 19 turrets break down as follows:**
  - the bridge, strengthened by its fire-control room: 8;
  - the two ISD-72x domes: 4 each, 8 in all;
  - a flanged cylindrical device on the forward deck, now treated as a fire director: 3.
- **The CR-90's radar** becomes a working fire-control and radar device with 2 slots, and acts as an airborne warning and control (AW&C) platform for fighters.
- **Ion guns** can be fired separately from turbolasers and switched off. The AI uses them when the enemy tries to flee, during a capture attempt, or when the enemy's shield is clearly down.

## Shields: a directional main shield and local shields

**Capacity and recovery**
- **Capacity = 10 × the reactor output.** In other words, the shield holds 10 seconds of the reactor's output. For example, an ISD with 1.0e25 W holds 1.0e26 J.
  - Today most capital examples already match this. Rebel ships carry 2–3 times more, and the Acclamator about 8 times less.
- **Essentially no recovery in battle.** While guns have priority, a shield recovers only at its dissipation rate, which is proportional to its total load: 2,390 W for 1.0e26 J.
- **The refill**: the shield is dropped to zero and refilled with whatever output the engines and thrusters leave over. That takes 10 s when stationary and longer when moving.
  - For a ship this is too risky in battle.
  - For an agile fighter that can avoid fire for those seconds, it is a real option.
- **Generator size**: a small generator makes the refill run hot. Below some size, no amount of cooling saves it and the ship destroys itself. An oversized generator gains nothing.
- **The extra debit curve for small craft shields is dropped.**

**Main shield**
- A hemisphere, strongest where it points and weaker towards its rim. Spreading the same energy over half the area doubles the average strength.
- It points where the ship's target tracking points.
- A fighter points it at whatever its evasion treats as the top threat: the craft locking it, or the incoming missile.
- So coordinated attackers who come from the side a shield is not facing are the intended counter.

**Local shields**
- Spheres with a fixed capacity and slow recovery.
- The ISD bridge carries two of them, one in a cylindrical compartment under each ISD-72x dome.
  - Each is about 150 m in radius, so together they just cover the bridge.
  - Each holds 30 TT. Fighter lasers cannot break them; three or four heavy 175 TT volleys can.
  - Missiles pass shields. A missile that destroys an ISD-72x dome takes that local shield down with it.

**Combat consequence**: battles become a question of how to manage and concentrate the shield that is left.

## Open questions
- How strongly the main shield concentrates its strength towards the direction it points.
- How fast the main shield can swing to a new direction.
- The generator-size versus refill-heat curve.
- The fire-control capacity of the other examples' bridges and sensors.
- The placeholder compression and heat-loss figures.
