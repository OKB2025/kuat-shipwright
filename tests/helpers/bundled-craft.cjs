// 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): the built-in fighter and
// bomber types (Rts.CRAFT xwing, tie_ln, …) are retired; tests that flew one fly the bundled design of the same craft instead. The keys are
// the design keys Rts gives the bundled designs (a hash of the design, Rts.exampleCraftKeys); tests/bundled-craft-keys.cjs checks them.
const EXAMPLE={tie_ln:'tie_ln_remodel',tie_in:'tie_in_remodel',tie_sa:'tie_sa',xwing:'x_wing_remodel',ywing:'btl_a4',awing:'a_wing_remodel',bwing:'a_sf_01_b_wing',
 vwing:'v_wing_remodel',arc170:'arc_170',btlb:'btl_b',v19:'v_19_torrent_remodel',z95:'clone_z_95_remodel',vulture:'vulture_droid_remodel',tri:'droid_tri_fighter',
 hyena:'hyena_bomber_remodel',uwing:'u_wing'};
const KEY={tie_ln:'dsnrlltxm_14misvb',tie_in:'dsnq1h2fe_s6o201',tie_sa:'dsnthmkeq_j3hswv',xwing:'dsn5ay37m_13nbkhp',ywing:'dsn1fw5mkf_ykha0e',awing:'dsn1f34fbm_1f9pm9r',
 bwing:'dsn15jkcu6_ch2aof',vwing:'dsniz0qfn_195dm6u',arc170:'dsn13rom1e_7053lr',btlb:'dsn11oygsr_al8jbi',v19:'dsn17i4se9_1p6e89w',z95:'dsn1onqyf3_148qshq',
 vulture:'dsn6826zv_19ye9uc',tri:'dsnwv4if9_1j6pfz4',hyena:'dsn91nd4m_1ifdwm9',uwing:'dsngmzok0_1kxdf3'};
module.exports={...KEY,EXAMPLE,KEY};
