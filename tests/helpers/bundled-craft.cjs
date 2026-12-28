// 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): the built-in fighter and
// bomber types (Rts.CRAFT xwing, tie_ln, …) are retired; tests that flew one fly the bundled design of the same craft instead. The keys are
// the design keys Rts gives the bundled designs (a hash of the design, Rts.exampleCraftKeys); tests/bundled-craft-keys.cjs checks them.
// 2026-12-27 #191: every key renewed: the designs' kept records of volume and outer area were worked out again (「体積の数え間違いもここで一緒に直す」; docs/solids-2026-12-26.md).
// 2026-12-28: every key renewed again: each craft has its era's generation (user「年代どおり」, docs/no-unset-generation-2026-12-28.md).
const EXAMPLE={tie_ln:'tie_ln_remodel',tie_in:'tie_in_remodel',tie_sa:'tie_sa',xwing:'x_wing_remodel',ywing:'btl_a4',awing:'a_wing_remodel',bwing:'a_sf_01_b_wing',
 vwing:'v_wing_remodel',arc170:'arc_170',btlb:'btl_b',v19:'v_19_torrent_remodel',z95:'clone_z_95_remodel',vulture:'vulture_droid_remodel',tri:'droid_tri_fighter',
 hyena:'hyena_bomber_remodel',uwing:'u_wing'};
const KEY={tie_ln:'dsnqljl28_qyc3ml',tie_in:'dsn1te66ih_fo6f7s',tie_sa:'dsnxun13z_whwt5w',xwing:'dsn11mg0i7_dk9drc',ywing:'dsnw13m11_ofuu4s',awing:'dsn1w64e9o_1lz38yz',
 bwing:'dsn171yvnv_w8jfwm',vwing:'dsnpfegx3_usq932',arc170:'dsnm8fjx5_11lcu1y',btlb:'dsn1c1hft2_1bfgodb',v19:'dsn9m1plt_4ev1di',z95:'dsnnfio56_ywa9ql',
 vulture:'dsnotuamm_1t7nlox',tri:'dsnouzcfe_pm0651',hyena:'dsn17j6483_uhed2a',uwing:'dsnkxnbdq_re8ygj'};
module.exports={...KEY,EXAMPLE,KEY};
