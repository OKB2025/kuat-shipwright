// 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): the built-in fighter and
// bomber types (Rts.CRAFT xwing, tie_ln, …) are retired; tests that flew one fly the bundled design of the same craft instead. The keys are
// the design keys Rts gives the bundled designs (a hash of the design, Rts.exampleCraftKeys); tests/bundled-craft-keys.cjs checks them.
// 2026-12-27 #191: every key renewed: the designs' kept records of volume and outer area were worked out again (「体積の数え間違いもここで一緒に直す」; docs/solids-2026-12-26.md).
const EXAMPLE={tie_ln:'tie_ln_remodel',tie_in:'tie_in_remodel',tie_sa:'tie_sa',xwing:'x_wing_remodel',ywing:'btl_a4',awing:'a_wing_remodel',bwing:'a_sf_01_b_wing',
 vwing:'v_wing_remodel',arc170:'arc_170',btlb:'btl_b',v19:'v_19_torrent_remodel',z95:'clone_z_95_remodel',vulture:'vulture_droid_remodel',tri:'droid_tri_fighter',
 hyena:'hyena_bomber_remodel',uwing:'u_wing'};
const KEY={tie_ln:'dsnc9zjqp_1rotgyw',tie_in:'dsn1nb3ll1_8qivky',tie_sa:'dsnzablc4_gqzcp9',xwing:'dsn1mqnwuh_162eiky',ywing:'dsnwwijpg_1to9qb1',awing:'dsnizmpmh_1fh7d3a',
 bwing:'dsn1q3fgqi_1hxdl7r',vwing:'dsnidzdvu_qvyud9',arc170:'dsn1xgrh3c_1d8xk2x',btlb:'dsnj9qrfx_jyv0f4',v19:'dsnqioqpa_rho12d',z95:'dsn1qjko7k_1fyz01r',
 vulture:'dsn1mupbci_1ljyqbh',tri:'dsn1gx5x5e_bcee75',hyena:'dsn1lg8v37_1yxybtg',uwing:'dsni63v1o_13t8fzz'};
module.exports={...KEY,EXAMPLE,KEY};
