// 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): the built-in fighter and
// bomber types (Rts.CRAFT xwing, tie_ln, …) are retired; tests that flew one fly the bundled design of the same craft instead. The keys are
// the design keys Rts gives the bundled designs (a hash of the design, Rts.exampleCraftKeys); tests/bundled-craft-keys.cjs checks them.
// 2026-12-27 #191: every key renewed: the designs' kept records of volume and outer area were worked out again (「体積の数え間違いもここで一緒に直す」; docs/solids-2026-12-26.md).
const EXAMPLE={tie_ln:'tie_ln_remodel',tie_in:'tie_in_remodel',tie_sa:'tie_sa',xwing:'x_wing_remodel',ywing:'btl_a4',awing:'a_wing_remodel',bwing:'a_sf_01_b_wing',
 vwing:'v_wing_remodel',arc170:'arc_170',btlb:'btl_b',v19:'v_19_torrent_remodel',z95:'clone_z_95_remodel',vulture:'vulture_droid_remodel',tri:'droid_tri_fighter',
 hyena:'hyena_bomber_remodel',uwing:'u_wing'};
const KEY={tie_ln:'dsnqohh7n_nocs5y',tie_in:'dsn15qfoyj_24xlzq',tie_sa:'dsn1q8dmf4_1xsnz25',xwing:'dsn1oy1smx_1r2cewc',ywing:'dsnhktxf8_19zifc3',awing:'dsn1qdeywq_z652zx',
 bwing:'dsnj8qm32_56lhfz',vwing:'dsn373rnl_1hqnbt2',arc170:'dsn1l5zct1_axt630',btlb:'dsnhlv282_fu8fxn',v19:'dsn19rt1rr_7v63ck',z95:'dsn1e97rl4_nallnp',
 vulture:'dsn1xxly2f_1v3lb7c',tri:'dsn1qg956e_zwrcsr',hyena:'dsn1eaetby_176i4wn',uwing:'dsn93s3fd_fbqne'};
module.exports={...KEY,EXAMPLE,KEY};
