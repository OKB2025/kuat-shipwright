// 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): the built-in fighter and
// bomber types (Rts.CRAFT xwing, tie_ln, …) are retired; tests that flew one fly the bundled design of the same craft instead. The keys are
// the design keys Rts gives the bundled designs (a hash of the design, Rts.exampleCraftKeys); tests/bundled-craft-keys.cjs checks them.
const EXAMPLE={tie_ln:'tie_ln_remodel',tie_in:'tie_in_remodel',tie_sa:'tie_sa',xwing:'x_wing_remodel',ywing:'btl_a4',awing:'a_wing_remodel',bwing:'a_sf_01_b_wing',
 vwing:'v_wing_remodel',arc170:'arc_170',btlb:'btl_b',v19:'v_19_torrent_remodel',z95:'clone_z_95_remodel',vulture:'vulture_droid_remodel',tri:'droid_tri_fighter',
 hyena:'hyena_bomber_remodel',uwing:'u_wing'};
const KEY={tie_ln:'dsnrlltxm_14misvb',tie_in:'dsnq1h2fe_s6o201',tie_sa:'dsn33au6u_12zggvl',xwing:'dsn5ay37m_13nbkhp',ywing:'dsn1pj1aub_b2uex8',awing:'dsntokzz3_rl4uw0',
 bwing:'dsn18kqxuj_n70ysa',vwing:'dsno4eima_1eagbg9',arc170:'dsn1n6ihiz_nz1k24',btlb:'dsnbuzfbb_orvp9g',v19:'dsn1ney8qq_1xkoyyj',z95:'dsn1onqyf3_148qshq',
 vulture:'dsn1dxgzdk_uc5fbt',tri:'dsnag5vkc_1xeinmj',hyena:'dsn91nd4m_1ifdwm9',uwing:'dsndnkhcb_eg7c9m'};
module.exports={...KEY,EXAMPLE,KEY};
