// 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): the built-in fighter and
// bomber types (Rts.CRAFT xwing, tie_ln, …) are retired; tests that flew one fly the bundled design of the same craft instead. The keys are
// the design keys Rts gives the bundled designs (a hash of the design, Rts.exampleCraftKeys); tests/bundled-craft-keys.cjs checks them.
const EXAMPLE={tie_ln:'tie_ln_remodel',tie_in:'tie_in_remodel',tie_sa:'tie_sa',xwing:'x_wing_remodel',ywing:'btl_a4',awing:'a_wing_remodel',bwing:'a_sf_01_b_wing',
 vwing:'v_wing_remodel',arc170:'arc_170',btlb:'btl_b',v19:'v_19_torrent_remodel',z95:'clone_z_95_remodel',vulture:'vulture_droid_remodel',tri:'droid_tri_fighter',
 hyena:'hyena_bomber_remodel',uwing:'u_wing'};
const KEY={tie_ln:'dsn1n8tshs_1wewne5',tie_in:'dsn2hdoyj_o71gp2',tie_sa:'dsn1ko1hw_53niqz',xwing:'dsn1movron_14pe9v0',ywing:'dsn2strc8_b330jh',awing:'dsn197pq0e_csngyd',
 bwing:'dsnrgo5f0_15y9l2x',vwing:'dsn9em3kg_n23s9x',arc170:'dsnbc3p53_17df418',btlb:'dsnmb2phc_1cxm6sb',v19:'dsn1klwkl6_1arx44x',z95:'dsn1xz2ae5_6tv544',
 vulture:'dsn1v4hacg_13cnscr',tri:'dsndvtjed_1h4n7iu',hyena:'dsneqosb_1tst3c',uwing:'dsn1pg88dw_16f9u17'};
module.exports={...KEY,EXAMPLE,KEY};
