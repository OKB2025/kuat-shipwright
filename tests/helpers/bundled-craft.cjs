// 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): the built-in fighter and
// bomber types (Rts.CRAFT xwing, tie_ln, …) are retired; tests that flew one fly the bundled design of the same craft instead. The keys are
// the design keys Rts gives the bundled designs (a hash of the design, Rts.exampleCraftKeys); tests/bundled-craft-keys.cjs checks them.
// 2026-12-27 #191: every key renewed: the designs' kept records of volume and outer area were worked out again (「体積の数え間違いもここで一緒に直す」; docs/solids-2026-12-26.md).
// 2026-12-28: every key renewed again: each craft has its era's generation (user「年代どおり」, docs/no-unset-generation-2026-12-28.md).
const EXAMPLE={tie_ln:'tie_ln_remodel',tie_in:'tie_in_remodel',tie_sa:'tie_sa',xwing:'x_wing_remodel',ywing:'btl_a4',awing:'a_wing_remodel',bwing:'a_sf_01_b_wing',
 vwing:'v_wing_remodel',arc170:'arc_170',btlb:'btl_b',v19:'v_19_torrent_remodel',z95:'clone_z_95_remodel',vulture:'vulture_droid_remodel',tri:'droid_tri_fighter',
 hyena:'hyena_bomber_remodel',uwing:'u_wing'};
const KEY={tie_ln:'dsn17mqcal_260d4q',tie_in:'dsn1pj9i5q_1sxednz',tie_sa:'dsn15pjkfd_1ryeeyw',xwing:'dsn1jveizh_1p6ib44',ywing:'dsn12yqocb_1wqses',awing:'dsno5xy9f_i8vakm',
 bwing:'dsn16pz7d9_c4zxea',vwing:'dsn1kx17ud_vvaln6',arc170:'dsn15es69y_wv7hrt',btlb:'dsnvo69t8_1coa09x',v19:'dsn1bcpp1_jmhf72',z95:'dsn1ycdpit_qdiqu6',
 vulture:'dsnfsasr1_mtv1yi',tri:'dsn1qo9np7_1m04o9m',hyena:'dsn182b001_17jo1au',uwing:'dsn1hiallq_4ednmb'};
module.exports={...KEY,EXAMPLE,KEY};
