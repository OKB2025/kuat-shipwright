// 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): the built-in fighter and
// bomber types (Rts.CRAFT xwing, tie_ln, …) are retired; tests that flew one fly the bundled design of the same craft instead. The keys are
// the design keys Rts gives the bundled designs (a hash of the design, Rts.exampleCraftKeys); tests/bundled-craft-keys.cjs checks them.
// 2026-12-27 #191: every key renewed: the designs' kept records of volume and outer area were worked out again (「体積の数え間違いもここで一緒に直す」; docs/solids-2026-12-26.md).
// 2026-12-28: every key renewed again: each craft has its era's generation (user「年代どおり」, docs/no-unset-generation-2026-12-28.md).
const EXAMPLE={tie_ln:'tie_ln_remodel',tie_in:'tie_in_remodel',tie_sa:'tie_sa',xwing:'x_wing_remodel',ywing:'btl_a4',awing:'a_wing_remodel',bwing:'a_sf_01_b_wing',
 vwing:'v_wing_remodel',arc170:'arc_170',btlb:'btl_b',v19:'v_19_torrent_remodel',z95:'clone_z_95_remodel',vulture:'vulture_droid_remodel',tri:'droid_tri_fighter',
 hyena:'hyena_bomber_remodel',uwing:'u_wing'};
const KEY={tie_ln:'dsn1dv8ug3_dczyyi',tie_in:'dsn1t39iry_1gziyvx',tie_sa:'dsn1r0w6jy_30422j',xwing:'dsnyre6ko_1rzbenn',ywing:'dsn1as8x4k_y9pgkt',awing:'dsndr8v3o_1neys87',
 bwing:'dsn10yvdnr_2blkfg',vwing:'dsn121xdd5_nauye',arc170:'dsn1gehssx_1vrvlrs',btlb:'dsn6jbymb_1oy84d6',v19:'dsnisq10f_oi59hi',z95:'dsn1mx0p1u_13uy0b1',
 vulture:'dsna7rmhf_d171za',tri:'dsn3uzzx4_r12zld',hyena:'dsn1fxb7w3_ublspi',uwing:'dsn16m21za_1gymw8z'};
module.exports={...KEY,EXAMPLE,KEY};
