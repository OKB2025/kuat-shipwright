/* The proposed performance hexagon, drawn over the real screen (pictures only). window.RD = radar-data.json */
(()=>{const css=`
.rd2{font-family:var(--font-ui,"Zen Kaku Gothic New","Noto Sans JP",sans-serif);color:var(--fg,#dbe5e8);--a:var(--accent,#f0a03a);--c:#68c2db}
.rd2 *{box-sizing:border-box}
.rd2-h{display:flex;align-items:baseline;gap:8px;margin:0}
.rd2-h b{font-size:16px;line-height:1.25}.rd2-h small{color:#8fa2ab;font-size:12px}
.rd2 button{font:600 13px/1.2 inherit;font-family:inherit;color:#dbe5e8;background:#142027;border:1px solid #2e404b;border-radius:10px;min-height:44px;padding:0 12px;display:flex;width:100%;justify-content:center;align-items:center;margin:0 0 8px;gap:6px;white-space:nowrap}
.rd2 button.on{border-color:#68c2db;color:#bfe9f5}
.rd2 svg{display:block;width:100%;height:auto;margin:0 auto}
.rd2 .g{fill:none;stroke:#2e404b;stroke-width:1}.rd2 .mid{fill:rgba(170,190,200,.13);stroke:#8fa2ab;stroke-width:1.3;stroke-dasharray:4 3}
.rd2 .me{fill:rgba(240,160,58,.24);stroke:#f0a03a;stroke-width:2.4;stroke-linejoin:round}.rd2 .ot{fill:rgba(104,194,219,.10);stroke:#68c2db;stroke-width:2;stroke-linejoin:round}
.rd2 text{font-family:inherit}.rd2 .k{fill:#dbe5e8;font-size:15px;font-weight:700}.rd2 .v{fill:#9db0b8;font-size:12.5px}.rd2 .sel .k{fill:#f0a03a}.rd2 .sel .v{fill:#f6cf97}.rd2 .sl{fill:rgba(240,160,58,.12);stroke:#f0a03a;stroke-width:1.2}
.rd2-l{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12.5px;color:#b9c8ce;justify-content:center;margin:2px 0 8px}.rd2-l i{display:inline-block;width:18px;height:0;border-top:3px solid var(--x);vertical-align:middle;margin-right:5px}.rd2-l i.d{border-top-style:dashed;border-top-width:2px}
.rd2-d{border:1px solid #f0a03a88;border-radius:12px;background:#121c22;padding:10px 12px;margin:0 0 10px}
.rd2-d h5{margin:0;font-size:15px;color:#f0a03a;display:flex;justify-content:space-between;align-items:baseline}.rd2-d h5 span{color:#b9c8ce;font-size:12.5px;font-weight:500}
.rd2-d table{width:100%;border-collapse:collapse;font-size:13px;margin:6px 0 4px}.rd2-d td,.rd2-d th{padding:4px 0;border-top:1px solid #21303a;text-align:right;font-weight:500}.rd2-d th{color:#8fa2ab;font-size:12px;border:0}.rd2-d td:first-child,.rd2-d th:first-child{text-align:left}.rd2-d td b{font-size:14.5px;color:#fff}.rd2-d td.c{color:#9adcef}
.rd2-d .r{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 10px;border-top:1px solid #21303a;padding:5px 0;font-size:12.5px;color:#a9bac1}.rd2-d .r small{flex:1 0 100%;font-size:12px;color:#8fa2ab}.rd2-d .r b{font-size:16px;color:#fff}.rd2-d .r .c{color:#9adcef}.rd2-d .r.one small{flex:1 1 auto}.rd2-d .r.one b{font-size:14px}.rd2-d p{margin:6px 0 0;font-size:12.5px;line-height:1.55;color:#a9bac1}
.rd2.wide{display:grid;grid-template-columns:minmax(0,1.12fr) minmax(0,1fr);gap:4px 16px;align-items:start}.rd2.wide .rd2-h{grid-column:1/3}
`;
const HOW={火力:'反応炉の出力から艦内設備の分を引き、残りを全部砲で撃つ量の60秒分に、ミサイルと魚雷の斉射1回を足した値。砲の数や大きさでは変わりません。',防御:'シールドは反応炉の出力の10秒分。装甲は外板と集中防御を足した厚さに、板の密度を掛けた値。2つの位置の平均です。',機動:'推力の上限で出せる加速と、艦の向きを変える速さ。2つの位置の平均です。',航空:'格納区画に入る機数（TIE/LNの大きさで数える）と、甲板と発着口から1分に出せる数。2つの位置の平均です。',対空:'点防御の砲を全部合わせた1秒あたりの火力。',継戦:'全力で撃ち続けた時に、レーザーガスと燃料のどちらかが先に切れるまでの時間。',
 空戦:'レーザーを全部合わせた1秒あたりの火力。',速力:'積む物を積んだ時の最高速度と加速。',旋回:'機首を向け変える速さ。',対艦:'魚雷、ミサイル、爆弾を全部合わせた威力。',輸送:'乗せられる兵員の数。',射程:'いちばん遠くへ届く砲の射程。',貫通:'いちばん貫く砲が抜ける装甲の厚さ。',速度:'平地で出せる最高の速さ。'};
const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
const pt=(k,r,cx,cy)=>[cx+Math.sin(k/6*Math.PI*2)*r,cy-Math.cos(k/6*Math.PI*2)*r];
window.rdSvg=(m,{sel=-1,cmp=null,vals=true,v=m.v,mid=true,W=250}={})=>{const R=vals?Math.min(92,W*.262):88,fs=vals?(W>330?15:13):15,fv=W>330?12.5:12,gap=vals?fv+3:0,top=fs+gap+7,H=Math.round(2*R+2*top+10),cx=W/2,cy=H/2+1,P=(vs)=>vs.map((x,k)=>pt(k,R*Math.max(.03,x),cx,cy).map(q=>q.toFixed(1)).join(',')).join(' ');
 let s='';for(const f of [.25,.75,1])s+=`<polygon class="g" points="${P(Array(6).fill(f))}"/>`;for(let k=0;k<6;k++){const q=pt(k,R,cx,cy);s+=`<line class="g" x1="${cx}" y1="${cy}" x2="${q[0]}" y2="${q[1]}"/>`;}
 s+=mid?`<polygon class="mid" points="${P(Array(6).fill(.5))}"/>`:'';if(cmp)s+=`<polygon class="ot" points="${P(cmp.v)}"/>`;s+=`<polygon class="me" points="${P(v)}"/>`;
 const dx=R*.866+(W>330?12:5),at=[[cx,cy-R-gap-6,'middle'],[cx+dx,cy-R*.5-6,'start'],[cx+dx,cy+R*.5+4,'start'],[cx,cy+R+fs+5,'middle'],[cx-dx,cy+R*.5+4,'end'],[cx-dx,cy-R*.5-6,'end']],wd=t=>[...String(t)].reduce((n,c)=>n+(c.charCodeAt(0)>255?1:.58),0);
 m.axes.forEach((a,k)=>{const [x,y,an]=at[k],w=Math.max(wd(a.k)*fs,vals?wd(a.val)*fv:0)+12;if(k===sel){const x0=an==='middle'?x-w/2:an==='start'?x-6:x-w+6;s+=`<rect class="sl" x="${Math.max(1,Math.min(W-w-1,x0)).toFixed(1)}" y="${(y-fs-2).toFixed(1)}" width="${w.toFixed(1)}" height="${fs+gap+7}" rx="8"/>`;}
  s+=`<g class="${k===sel?'sel':''}"><text class="k" style="font-size:${fs}px" x="${x}" y="${y}" text-anchor="${an}">${a.k}</text>${vals?`<text class="v" style="font-size:${fv}px" x="${x}" y="${y+gap}" text-anchor="${an}">${a.val}</text>`:''}</g>`;});
 return `<svg viewBox="0 0 ${W} ${H}">${s}</svg>`;};
window.rdLegend=(m,cmp)=>`<div class="rd2-l"><span style="--x:#f0a03a"><i></i>${m.name}</span><span style="--x:#8fa2ab"><i class="d"></i>${m.cls}${m.n}${m.unit}の真ん中</span>${cmp?`<span style="--x:#68c2db"><i></i>${cmp.name}</span>`:''}</div>`;
const VH={防御:'正面装甲と車体の耐久。2つの位置の平均です。',火力:'全部の武装を続けて撃った時に、1秒に与える損害。'},CH={防御:'シールドの容量と、機体の頑丈さ。2つの位置の平均です。'};
window.rdDetail=(m,k,cmp)=>{const a=m.axes[k],c=cmp?.axes?.[k],how=(m.unit==='両'?VH:m.unit==='機'?CH:{})[a.k]||HOW[a.k];return `<div class="rd2-d"><h5>${a.k}<span>${a.rows[0].x!=null?`${a.rows[0].has}${m.unit}の中で${a.rows[0].rank}番目`:''}</span></h5>${a.rows.map((r,i)=>`<div class="r"><small>${r.l}</small><b>${r.v}</b><span>真ん中 ${r.med}</span>${c?`<span class="c">${cmp.short||cmp.name} ${c.rows[i].v}</span>`:''}</div>`).join('')}${(a.more||[]).map(r=>`<div class="r one"><small>${r[0]}</small><b>${r[1]}</b></div>`).join('')}<p>${how}</p></div>`;};
window.rdHTML=(m,{sel=0,cmp=null,W=250}={})=>{const u={隻:'艦',機:'機体',両:'車両'}[m.unit];return `<div class="rd2"><div class="rd2-h"><b>${m.head||m.cls}</b><small>${m.sub||''}</small></div>${rdSvg(m,{sel,cmp,W})}${rdLegend(m,cmp)}<button class="${cmp?'on':''}">${cmp?cmp.name+'と比べています　×':'比べる'+u+'を選ぶ　▾'}</button>${rdDetail(m,sel,cmp)}</div>`;};
})();
