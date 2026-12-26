// 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): the built-in fighter and
// bomber types (Rts.CRAFT xwing, tie_ln, …) are retired; tests that flew one fly the bundled design of the same craft instead. The keys are
// the design keys Rts gives the bundled designs (a hash of the design, Rts.exampleCraftKeys); tests/bundled-craft-keys.cjs checks them.
const EXAMPLE={tie_ln:'tie_ln_remodel',tie_in:'tie_in_remodel',tie_sa:'tie_sa',xwing:'x_wing_remodel',ywing:'btl_a4',awing:'a_wing_remodel',bwing:'a_sf_01_b_wing',
 vwing:'v_wing_remodel',arc170:'arc_170',btlb:'btl_b',v19:'v_19_torrent_remodel',z95:'clone_z_95_remodel',vulture:'vulture_droid_remodel',tri:'droid_tri_fighter',
 hyena:'hyena_bomber_remodel',uwing:'u_wing'};
const KEY={tie_ln:'dsnrlltxm_14misvb',tie_in:'dsn14e18on_1fe9g0',tie_sa:'dsn33au6u_12zggvl',xwing:'dsn1p71knu_uj8asp',ywing:'dsn1pj1aub_b2uex8',awing:'dsn1kf4kxq_1189q23',
 bwing:'dsn2r26n9_1kzh7a6',vwing:'dsn3usld_7jx8y8',arc170:'dsn83o1ru_90ojsh',btlb:'dsn1lpy1fe_jjxqx',v19:'dsn1kz97jz_182m6fa',z95:'dsn19vyous_8otnyh',
 vulture:'dsn1wu6fws_1ede3jr',tri:'dsn1hvofcz_xircl8',hyena:'dsn91nd4m_1ifdwm9',uwing:'dsn1o7bc2w_19d20qp'};
module.exports={...KEY,EXAMPLE,KEY};
