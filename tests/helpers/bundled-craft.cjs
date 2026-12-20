// 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): the built-in fighter and
// bomber types (Rts.CRAFT xwing, tie_ln, …) are retired; tests that flew one fly the bundled design of the same craft instead. The keys are
// the design keys Rts gives the bundled designs (a hash of the design, Rts.exampleCraftKeys); tests/bundled-craft-keys.cjs checks them.
const EXAMPLE={tie_ln:'tie_ln_remodel',tie_in:'tie_in_remodel',tie_sa:'tie_sa',xwing:'x_wing_remodel',ywing:'btl_a4',awing:'a_wing_remodel',bwing:'a_sf_01_b_wing',
 vwing:'v_wing_remodel',arc170:'arc_170',btlb:'btl_b',v19:'v_19_torrent_remodel',z95:'clone_z_95_remodel',vulture:'vulture_droid_remodel',tri:'droid_tri_fighter',
 hyena:'hyena_bomber_remodel',uwing:'u_wing'};
const KEY={tie_ln:'dsn1yogry_6z6zf9',tie_in:'dsnizsxi4_15swz2h',tie_sa:'dsn1thfkvb_128a2cw',xwing:'dsn10g3g3e_smzdvn',ywing:'dsnfb72pk_19mibz',awing:'dsn1bhzexj_1i1r31i',
 bwing:'dsnf90h8t_14t129q',vwing:'dsnmp4zyh_8089cc',arc170:'dsnpbniwg_8ckq8t',btlb:'dsn1g200xs_1xyjow3',v19:'dsntnvk57_1gonwem',z95:'dsnhsfwnv_1fdh1hc',
 vulture:'dsn2pi3v9_19gf3u2',tri:'dsn1sgf8o6_14jhdpf',hyena:'dsn15n40y9_1ikldcu',uwing:'dsntirtto_10btl5t'};
module.exports={...KEY,EXAMPLE,KEY};
