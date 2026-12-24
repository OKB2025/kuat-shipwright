// 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): the built-in fighter and
// bomber types (Rts.CRAFT xwing, tie_ln, …) are retired; tests that flew one fly the bundled design of the same craft instead. The keys are
// the design keys Rts gives the bundled designs (a hash of the design, Rts.exampleCraftKeys); tests/bundled-craft-keys.cjs checks them.
const EXAMPLE={tie_ln:'tie_ln_remodel',tie_in:'tie_in_remodel',tie_sa:'tie_sa',xwing:'x_wing_remodel',ywing:'btl_a4',awing:'a_wing_remodel',bwing:'a_sf_01_b_wing',
 vwing:'v_wing_remodel',arc170:'arc_170',btlb:'btl_b',v19:'v_19_torrent_remodel',z95:'clone_z_95_remodel',vulture:'vulture_droid_remodel',tri:'droid_tri_fighter',
 hyena:'hyena_bomber_remodel',uwing:'u_wing'};
const KEY={tie_ln:'dsn1agempl_1uk1a10',tie_in:'dsnh4khg4_qo2y67',tie_sa:'dsn1wqgbj0_1ga41cf',xwing:'dsn154uw3i_ootbqf',ywing:'dsnhjc3v2_1sartbx',awing:'dsn1gwfxl7_1247kok',
 bwing:'dsnwzz3ol_hp043o',vwing:'dsnpx2puf_1nydw8o',arc170:'dsn1s76pd8_csxkx3',btlb:'dsnjrba78_1oskuif',v19:'dsnbcxptl_jcezhi',z95:'dsn1xpisl3_gewbse',
 vulture:'dsnezga22_4rvp8h',tri:'dsn8g40qc_149c05d',hyena:'dsn1uvzuey_boxavj',uwing:'dsn1me77rq_f1ak8b'};
module.exports={...KEY,EXAMPLE,KEY};
