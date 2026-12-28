// 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): the built-in fighter and
// bomber types (Rts.CRAFT xwing, tie_ln, …) are retired; tests that flew one fly the bundled design of the same craft instead. The keys are
// the design keys Rts gives the bundled designs (a hash of the design, Rts.exampleCraftKeys); tests/bundled-craft-keys.cjs checks them.
// 2026-12-27 #191: every key renewed: the designs' kept records of volume and outer area were worked out again (「体積の数え間違いもここで一緒に直す」; docs/solids-2026-12-26.md).
// 2026-12-27: renewed again: the craft's figures by calculation version 88 (docs/full-power-guns-2026-12-27.md).
const EXAMPLE={tie_ln:'tie_ln_remodel',tie_in:'tie_in_remodel',tie_sa:'tie_sa',xwing:'x_wing_remodel',ywing:'btl_a4',awing:'a_wing_remodel',bwing:'a_sf_01_b_wing',
 vwing:'v_wing_remodel',arc170:'arc_170',btlb:'btl_b',v19:'v_19_torrent_remodel',z95:'clone_z_95_remodel',vulture:'vulture_droid_remodel',tri:'droid_tri_fighter',
 hyena:'hyena_bomber_remodel',uwing:'u_wing'};
const KEY={tie_ln:'dsnugmx17_gbld9k',tie_in:'dsn135fg9p_f94y6w',tie_sa:'dsnafehd7_xgw6t2',xwing:'dsn1hlse7s_1kk92f7',ywing:'dsn9nha3_gta104',awing:'dsn12cg8za_3v8691',
 bwing:'dsn19qs058_169og09',vwing:'dsn3eydvy_17xr8ex',arc170:'dsn10bfgd7_1fu5hsm',btlb:'dsn11l0o8e_1dzt3l7',v19:'dsnm2fjt0_1oyaklp',z95:'dsn1u9m7op_cdeipe',
 vulture:'dsnq32u_c8qebf',tri:'dsn1lb54z3_15l4sks',hyena:'dsnwcsvin_1lgwr1u',uwing:'dsn13q59b8_1ifbvgz'};
module.exports={...KEY,EXAMPLE,KEY};
