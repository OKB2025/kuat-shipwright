// 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): the built-in fighter and
// bomber types (Rts.CRAFT xwing, tie_ln, …) are retired; tests that flew one fly the bundled design of the same craft instead. The keys are
// the design keys Rts gives the bundled designs (a hash of the design, Rts.exampleCraftKeys); tests/bundled-craft-keys.cjs checks them.
const EXAMPLE={tie_ln:'tie_ln_remodel',tie_in:'tie_in_remodel',tie_sa:'tie_sa',xwing:'x_wing_remodel',ywing:'btl_a4',awing:'a_wing_remodel',bwing:'a_sf_01_b_wing',
 vwing:'v_wing_remodel',arc170:'arc_170',btlb:'btl_b',v19:'v_19_torrent_remodel',z95:'clone_z_95_remodel',vulture:'vulture_droid_remodel',tri:'droid_tri_fighter',
 hyena:'hyena_bomber_remodel',uwing:'u_wing'};
const KEY={tie_ln:'dsntmpbws_1chdtgt',tie_in:'dsn90qv2m_1qwmlp5',tie_sa:'dsn1ltsmgt_1qx5g12',xwing:'dsn1b4frpl_1gixqug',ywing:'dsn13dzxn_1fxrd4e',awing:'dsnh3l5dy_4zzzgz',
 bwing:'dsn1ew6o23_35czak',vwing:'dsnue8k36_x2yjt',arc170:'dsn1hdm35d_gw087k',btlb:'dsnpnaa8s_bsm5rv',v19:'dsn1ap0mw2_95j4qd',z95:'dsn1bds5x9_w2i9yo',
 vulture:'dsn17pe2re_1p90nwh',tri:'dsn6lfa63_16wejhq',hyena:'dsnbg1fcs_14cdi9p',uwing:'dsn1jhz9ub_1q8lgvw'};
module.exports={...KEY,EXAMPLE,KEY};
