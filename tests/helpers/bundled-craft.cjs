// 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): the built-in fighter and
// bomber types (Rts.CRAFT xwing, tie_ln, …) are retired; tests that flew one fly the bundled design of the same craft instead. The keys are
// the design keys Rts gives the bundled designs (a hash of the design, Rts.exampleCraftKeys); tests/bundled-craft-keys.cjs checks them.
// 2026-12-27 #191: every key renewed: the designs' kept records of volume and outer area were worked out again (「体積の数え間違いもここで一緒に直す」; docs/solids-2026-12-26.md).
// 2026-12-27: renewed again: the craft's figures by calculation version 88 (docs/full-power-guns-2026-12-27.md).
const EXAMPLE={tie_ln:'tie_ln_remodel',tie_in:'tie_in_remodel',tie_sa:'tie_sa',xwing:'x_wing_remodel',ywing:'btl_a4',awing:'a_wing_remodel',bwing:'a_sf_01_b_wing',
 vwing:'v_wing_remodel',arc170:'arc_170',btlb:'btl_b',v19:'v_19_torrent_remodel',z95:'clone_z_95_remodel',vulture:'vulture_droid_remodel',tri:'droid_tri_fighter',
 hyena:'hyena_bomber_remodel',uwing:'u_wing'};
const KEY={tie_ln:'dsnpiy464_fq033d',tie_in:'dsn1l2iu48_1obhr4z',tie_sa:'dsn19ynogr_1p1silo',xwing:'dsn1vskr18_1gldw0j',ywing:'dsnnutpen_18337yk',awing:'dsn12cg8za_3v8691',
 bwing:'dsn1i53izf_1qgn5rc',vwing:'dsn13ddqw3_rr0d8e',arc170:'dsn1priggj_n3zutk',btlb:'dsn1jrefs2_a2y27z',v19:'dsn1yp43o3_1su1vty',z95:'dsn1lkemkh_1rp77ls',
 vulture:'dsn1fwgly3_l11m0u',tri:'dsn1rhzg27_12j7eea',hyena:'dsnyiohko_33w6nn',uwing:'dsn1epwo2z_1m3yice'};
module.exports={...KEY,EXAMPLE,KEY};
