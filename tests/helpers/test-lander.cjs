// 2026-12-29 (docs/real-landing-craft-2026-12-29.md) A landing craft for the tests alone: the figures of the Walker Landing Craft, which the game had until then (46.85 x 28.05 x 32.6 m, an AT-AT or 14
// AT-STs behind a flap door). The siege tests were measured with it, so they fly it still, under a name that is no craft of the game. testLander(R) enters it and gives its key.
'use strict';
const lander=require('./test-lander.json');
module.exports=R=>{const key=R.registerDesignCraft(structuredClone(lander));if(!key||!R.CRAFT[key])throw Error('the test lander was not taken');return key;};
module.exports.json=JSON.stringify(lander);
