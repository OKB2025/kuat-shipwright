'use strict';
// 2026-12-28 (docs/orbital-bombardment-2026-12-28.md) The ships that fire for a landing really go to a place over the field and fire from there. A test that runs the landing's clock alone, without the fleets, has nobody to steer them:
// this puts each at its place, at rest and with its bow as told (tests/orbital-support-2026-12-28.cjs flies it for real).
module.exports = w => { for (const u of w.units.values()) if (u.fireMission && !u.dead) { u.pos = [...u.fireMission.post];u.yaw = u.fireMission.yaw;u.velocity = [0, 0, 0];u.speed = 0;u.cruising = false; } };
