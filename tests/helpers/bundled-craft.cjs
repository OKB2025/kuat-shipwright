// 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): the built-in fighter and
// bomber types (Rts.CRAFT xwing, tie_ln, …) are retired; tests that flew one fly the bundled design of the same craft instead. The keys are
// the design keys Rts gives the bundled designs (a hash of the design, Rts.exampleCraftKeys); tests/bundled-craft-keys.cjs checks them.
// 2026-12-27 #191: every key renewed: the designs' kept records of volume and outer area were worked out again (「体積の数え間違いもここで一緒に直す」; docs/solids-2026-12-26.md).
const EXAMPLE={tie_ln:'tie_ln_remodel',tie_in:'tie_in_remodel',tie_sa:'tie_sa',xwing:'x_wing_remodel',ywing:'btl_a4',awing:'a_wing_remodel',bwing:'a_sf_01_b_wing',
 vwing:'v_wing_remodel',arc170:'arc_170',btlb:'btl_b',v19:'v_19_torrent_remodel',z95:'clone_z_95_remodel',vulture:'vulture_droid_remodel',tri:'droid_tri_fighter',
 hyena:'hyena_bomber_remodel',uwing:'u_wing'};
const KEY={tie_ln:'dsnrlltxm_14misvb',tie_in:'dsnq1h2fe_s6o201',tie_sa:'dsn10gj0nd_17ha8ry',xwing:'dsn5ay37m_13nbkhp',ywing:'dsn1fw5mkf_ykha0e',awing:'dsn1f34fbm_1f9pm9r',
 bwing:'dsn15jkcu6_ch2aof',vwing:'dsn1lscpyx_q0xbi4',arc170:'dsn13rom1e_7053lr',btlb:'dsn11oygsr_al8jbi',v19:'dsn17i4se9_1p6e89w',z95:'dsn1onqyf3_148qshq',
 vulture:'dsn1blo6sl_n1rsn0',tri:'dsnwv4if9_1j6pfz4',hyena:'dsnic8hsq_1vqwf05',uwing:'dsna05m2d_99fun8'};
module.exports={...KEY,EXAMPLE,KEY};
