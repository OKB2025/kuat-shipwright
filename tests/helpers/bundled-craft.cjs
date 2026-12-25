// 2026-12-20 #163 C (user「何故設計にない機体の機種表が存在するのか」「機種表と航空機の価格表の後始末も進めて」): the built-in fighter and
// bomber types (Rts.CRAFT xwing, tie_ln, …) are retired; tests that flew one fly the bundled design of the same craft instead. The keys are
// the design keys Rts gives the bundled designs (a hash of the design, Rts.exampleCraftKeys); tests/bundled-craft-keys.cjs checks them.
const EXAMPLE={tie_ln:'tie_ln_remodel',tie_in:'tie_in_remodel',tie_sa:'tie_sa',xwing:'x_wing_remodel',ywing:'btl_a4',awing:'a_wing_remodel',bwing:'a_sf_01_b_wing',
 vwing:'v_wing_remodel',arc170:'arc_170',btlb:'btl_b',v19:'v_19_torrent_remodel',z95:'clone_z_95_remodel',vulture:'vulture_droid_remodel',tri:'droid_tri_fighter',
 hyena:'hyena_bomber_remodel',uwing:'u_wing'};
const KEY={tie_ln:'dsn19xv0uh_1ipilgu',tie_in:'dsn1x5l8mq_dfuu4n',tie_sa:'dsn1s63jez_58bhvu',xwing:'dsn1uebt7m_1ogyh9p',ywing:'dsn1wp6j37_poxb4s',awing:'dsng1vayd_uslvuc',
 bwing:'dsn1kq7ytx_b15flm',vwing:'dsn6twcaf_19zzc3o',arc170:'dsnct6huu_egmyp9',btlb:'dsnywchln_9ktsfu',v19:'dsn8yomsz_1y7aaeq',z95:'dsnchcfqg_iuu15x',
 vulture:'dsnjemrcx_2f0i18',tri:'dsn121jtos_1o579lj',hyena:'dsnti90u4_165aeg7',uwing:'dsn190ggmd_170isy4'};
module.exports={...KEY,EXAMPLE,KEY};
