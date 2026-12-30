// 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): the built-in fighter and
// bomber types (Rts.CRAFT xwing, tie_ln, …) are retired; tests that flew one fly the bundled design of the same craft instead. The keys are
// the design keys Rts gives the bundled designs (a hash of the design, Rts.exampleCraftKeys); tests/bundled-craft-keys.cjs checks them.
// 2026-12-27 #191: every key renewed: the designs' kept records of volume and outer area were worked out again (「体積の数え間違いもここで一緒に直す」; docs/solids-2026-12-26.md).
// 2026-12-28: every key renewed again: each craft has its era's generation (user「年代どおり」, docs/no-unset-generation-2026-12-28.md).
const EXAMPLE={tie_ln:'tie_ln_remodel',tie_in:'tie_in_remodel',tie_sa:'tie_sa',xwing:'x_wing_remodel',ywing:'btl_a4',awing:'a_wing_remodel',bwing:'a_sf_01_b_wing',
 vwing:'v_wing_remodel',arc170:'arc_170',btlb:'btl_b',v19:'v_19_torrent_remodel',z95:'clone_z_95_remodel',vulture:'vulture_droid_remodel',tri:'droid_tri_fighter',
 hyena:'hyena_bomber_remodel',uwing:'u_wing'};
const KEY={tie_ln:'dsnewchvi_vnw4zf',tie_in:'dsnicw0k9_qul9mk',tie_sa:'dsnj4tln1_yyl2my',xwing:'dsn168woh5_b3iek4',ywing:'dsn1yimhcv_rrs91o',awing:'dsno5xy9f_i8vakm',
 bwing:'dsnk205m2_1rq4lwt',vwing:'dsn1huwd3w_o4kalz',arc170:'dsn16rd1vy_r971p3',btlb:'dsn11pdvfg_1myvs55',v19:'dsn1dad8iq_y155mv',z95:'dsnthq9wd_bx6fqk',
 vulture:'dsn1tcj7zu_shimdj',tri:'dsn1nmuxq3_1a8k2fk',hyena:'dsn8yof08_sjirud',uwing:'dsnpg46bp_1ufbt9e'};
module.exports={...KEY,EXAMPLE,KEY};
