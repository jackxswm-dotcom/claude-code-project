{
const $=id=>document.getElementById(id), D=parseD(DB.d), S0={model:'ses',L:2,mode:'u',u:95,A:98,B:95,C:90}, st={...S0};
const esc=v=>String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'), pc=(v,n=1)=>(v*100).toFixed(n)+'%', nf=v=>Math.round(v).toLocaleString('en-US'), wan=v=>'£'+(v/1e4).toFixed(1)+' 万';
const NM={ses:'指数平滑',season:'季节指数平滑',gbm:'梯度提升'}, COL={ses:'var(--gray)',season:'var(--blue)',gbm:'var(--hot)'}, DASH={ses:'6 4',season:'',gbm:''};
const wd=k=>{const d=new Date(Date.UTC(2009,10,30)+k*6048e5);return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}-${String(d.getUTCDate()).padStart(2,'0')}`};
const m=DB.meta, inv=DB.inv, base=(k,l)=>inv.base.find(r=>r.method===k&&r.level===l), rc=Object.fromEntries(m.recon.map(r=>[r.reason[0],r.n]));
// —— 图表工具 ——
const tip=$('tip'), showTip=(e,h)=>{tip.innerHTML=h;tip.hidden=false;const w=tip.offsetWidth,x=e.clientX,y=e.clientY;tip.style.left=Math.max(8,Math.min(innerWidth-w-8,x+14))+'px';tip.style.top=Math.max(8,y-tip.offsetHeight-12)+'px'}, hideTip=()=>tip.hidden=true;
const nice=mx=>{const p=10**Math.floor(Math.log10(mx||1));return [1,2,2.5,5,10].map(k=>k*p).find(k=>mx/k<=4)||p*10};
const charts=new Map(), ro=new ResizeObserver(es=>es.forEach(e=>charts.get(e.target)?.()));
const chart=(id,f)=>{const el=$(id);charts.set(el,()=>{if(el.clientWidth)f(el,el.clientWidth,el.clientHeight)});ro.observe(el);charts.get(el)()};
const path=(p)=>p.map((q,i)=>(i?'L':'M')+q[0].toFixed(1)+' '+q[1].toFixed(1)).join('');
// 折线图：series=[{n,c,dash,y:[..],from}]，x 为周序号
function line(id,xs,series,opt={}) { chart(id,(el,w,h)=>{
  const l=52,r=10,t=14,b=26,mx=Math.max(1,...series.flatMap(s=>s.y.filter(v=>v!=null))),sp=nice(mx),top=Math.ceil(mx/sp)*sp,X=k=>l+(k-xs[0])/(xs.at(-1)-xs[0])*(w-l-r),Y=v=>h-b-v/top*(h-t-b);
  let o=''; if(opt.split!=null)o+=`<rect x="${X(opt.split-.5)}" y="${t}" width="${w-r-X(opt.split-.5)}" height="${h-t-b}" fill="var(--soft)"/><text x="${X(opt.split)+4}" y="${t+13}">测试期</text>`;
  for(let v=0;v<=top+1e-9;v+=sp)o+=`<line x1="${l}" x2="${w-r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${l-7}" y="${Y(v)+4}" text-anchor="end">${v>=1e4?v/1e4+'万':nf(v)}</text>`;
  const n=Math.max(2,Math.floor((w-l)/110));for(let i=0;i<n;i++){const k=Math.round(xs[0]+(xs.at(-1)-xs[0])*i/(n-1));o+=`<text x="${X(k)}" y="${h-6}" text-anchor="${i===0?'start':i===n-1?'end':'middle'}">${wd(k).slice(2,7)}</text>`}
  for(const s of series){let seg=[],P='';xs.forEach((k,i)=>{if(s.y[i]==null){P+=path(seg);seg=[]}else seg.push([X(k),Y(s.y[i])])});P+=path(seg);o+=`<path d="${P}" fill="none" stroke="${s.c}" stroke-width="2" stroke-linejoin="round" stroke-dasharray="${s.dash||''}"/>`}
  o+=`<line class="cx" y1="${t}" y2="${h-b}" stroke="var(--ink)" visibility="hidden"/>`; el.innerHTML=o; const cx=el.querySelector('.cx');
  el.onpointermove=e=>{const k=Math.max(xs[0],Math.min(xs.at(-1),Math.round(xs[0]+(e.clientX-el.getBoundingClientRect().left-l)/(w-l-r)*(xs.at(-1)-xs[0])))),i=k-xs[0];cx.setAttribute('x1',X(k));cx.setAttribute('x2',X(k));cx.setAttribute('visibility','visible');showTip(e,`<b>${wd(k)} 当周</b><br>`+series.filter(s=>s.y[i]!=null).map(s=>`${s.n}：${nf(s.y[i])}`).join('<br>')+(opt.extra?opt.extra(k):''))};
  el.onpointerleave=()=>{hideTip();cx.setAttribute('visibility','hidden')};
})}
// 效率曲线：x 库存金额，y 满足率
function curve(id,cs,pts) { chart(id,(el,w,h)=>{
  const l=48,r=16,t=16,b=44,all=[...cs.flatMap(c=>c.p),...pts.map(p=>[p.x,p.y])],mx=Math.max(...all.map(p=>p[0]))*1.03,y0=Math.floor(Math.min(...all.map(p=>p[1]))*20)/20,X=v=>l+v/mx*(w-l-r),Y=v=>h-b-(v-y0)/(1-y0)*(h-t-b),sx=nice(mx);let o='';
  for(let v=y0;v<=1.001;v+=.05)o+=`<line x1="${l}" x2="${w-r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${l-7}" y="${Y(v)+4}" text-anchor="end">${Math.round(v*100)}%</text>`;
  for(let v=0;v<=mx;v+=sx)o+=`<text x="${X(v)}" y="${h-24}" text-anchor="middle">${v/1e4}</text>`; o+=`<text x="${w-r}" y="${h-5}" text-anchor="end">平均库存（万英镑）→</text>`;
  for(const c of cs)o+=`<path d="${path(c.p.map(p=>[X(p[0]),Y(p[1])]))}" fill="none" stroke="${COL[c.k]}" stroke-width="2.5" stroke-dasharray="${DASH[c.k]}"/>`;
  for(const p of pts)o+=`<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="7" fill="${COL[p.k]}" stroke="var(--bg)" stroke-width="2"/><text class="b" x="${X(p.x)+(X(p.x)>w*.62?-12:12)}" y="${Y(p.y)+22}" text-anchor="${X(p.x)>w*.62?'end':'start'}">${esc(p.t)}</text>`;
  el.innerHTML=o; el.onpointermove=e=>{const x=(e.clientX-el.getBoundingClientRect().left-l)/(w-l-r)*mx;if(x<0)return hideTip();showTip(e,`<b>库存 ${wan(x)}</b><br>`+cs.map(c=>{const i=c.p.findIndex(p=>p[0]>=x);if(i<1)return `${NM[c.k]}：—`;const [a,b2]=[c.p[i-1],c.p[i]];return `${NM[c.k]}：满足 ${pc(a[1]+(b2[1]-a[1])*(x-a[0])/(b2[0]-a[0]||1))}`}).join('<br>'))};el.onpointerleave=hideTip;
})}
const legend=(id,a)=>$(id).innerHTML=a.map(s=>`<span><i class="${s.dash?'d':''}" style="border-color:${s.c}"></i>${esc(s.n)}</span>`).join('');
const LGM=Object.keys(NM).map(k=>({n:NM[k],c:COL[k],dash:DASH[k]}));
const figs=(id,a)=>$(id).innerHTML=a.map(([t,v,s])=>`<div><dt>${t}</dt><dd>${v}${s?`<small>${s}</small>`:''}</dd></div>`).join('');
const seg=(id,get,set)=>{const u=()=>$(id).querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(get())===b.dataset.v));$(id).onclick=e=>{const b=e.target.closest('button');if(b){set(b.dataset.v);u()}};u();return u};
// —— 总览 ——
const b95=base('指数平滑',.95), b0=base('指数平滑',.5), sf=t=>inv.same_fill.find(r=>r.target===t), sv=t=>1-sf(t)['梯度提升']/sf(t)['指数平滑'], ge=inv.equal_inv.find(r=>r.method==='梯度提升'), gc=inv.grade.test_common, ea=inv.equal_inv.find(r=>r.method.includes('绝对'));
const drawOverview=()=>{
  $('h-fill').textContent=pc(b95.fill);$('h-rows').textContent=nf(m.clean);$('h-sku').textContent=nf(m.pool);
  chart('c-total',(el,w,h)=>{const q=DB.total.qty,mx=Math.max(...q)*1.06,X=k=>k/105*w,Y=v=>h-v/mx*(h-26);const p=q.map((v,k)=>[X(k),Y(v)]);
    el.innerHTML=`<path d="${path(p)}L${w} ${h}L0 ${h}Z" fill="var(--mass)"/><path d="${path(p.slice(90))}L${w} ${h}L${X(90)} ${h}Z" fill="#111"/><path d="${path(p.slice(90))}" fill="none" stroke="var(--mass)" stroke-width="3"/><text x="${X(6)}" y="${h-14}" style="fill:#111;font-size:15px;font-weight:700">前 90 周：定参数</text><text x="${w-14}" y="${h-14}" text-anchor="end" style="fill:#fff;font-size:15px;font-weight:700">${w<700?'16 周测试':'后 16 周：测试'}</text>`;
    el.onpointermove=e=>{const k=Math.max(0,Math.min(105,Math.round((e.clientX-el.getBoundingClientRect().left)/w*105)));showTip(e,`<b>${wd(k)} 当周</b><br>销量 ${nf(q[k])} 件<br>销售额 £${nf(DB.total.rev[k])}`)};el.onpointerleave=hideTip});
  figs('o-figs',[['需求满足率',pc(b95.fill),`指数平滑，95% 服务水平，提前期 2 周`],['不设安全库存时',pc(b0.fill),`平均库存 ${wan(b0.inv)}`],['未缺货的商品周',pc(b95.nostock),'名义 95% 指的是这个指标'],['梯度提升可省库存',pc(sv(.9),0),'同样满足 90% 需求时']]);
  const cv=Object.entries(NM).map(([k])=>({k,p:inv.curve.filter(r=>r.method===({ses:'指数平滑',season:'季节指数平滑',gbm:'梯度提升'})[k]).map(r=>[r.inv,r.fill])}));
  $('o-curve-note').textContent='每条线从左到右是逐步加大安全库存。越靠左上越好。圆点是指数平滑、95% 服务水平。';curve('c-curve',cv,[{k:'ses',x:b95.inv,y:b95.fill,t:`95% 服务水平 → ${pc(b95.fill)}`}]);legend('lg-curve',LGM);
  const f=(a,b)=>`<li><b>${a}</b>${b}</li>`;
  $('o-finds').innerHTML=f('服务水平不等于需求满足率',`${pc(b95.nostock)} 的商品周没有缺货，但缺货集中在需求暴增的时候：缺货那一周的需求，中位数是该商品平时的 ${inv.stockout.median_ratio.toFixed(1)} 倍。所以按件数算只满足了 ${pc(b95.fill)}。对外承诺前先说清是哪个指标。`)
   +f('安全库存值得花钱',`把平均库存从 ${wan(b0.inv)} 加到 ${wan(b95.inv)}，满足率从 ${pc(b0.fill)} 升到 ${pc(b95.fill)}。越往后越贵：再到 99% 服务水平，库存多 ${pc(base('指数平滑',.99).inv/b95.inv-1,0)}，满足率只多 ${((base('指数平滑',.99).fill-b95.fill)*100).toFixed(1)} 个百分点。`)
   +f('梯度提升更省库存，但目标越高省得越少',`满足 80%、90%、95% 需求时，比指数平滑分别少用 ${pc(sv(.8),0)}、${pc(sv(.9),0)}、${pc(sv(.95),0)} 库存。库存金额相同时，满足率高 ${(ge.diff*100).toFixed(1)} 个百分点（95% 区间 ${(ge.ci[0]*100).toFixed(1)}～${(ge.ci[1]*100).toFixed(1)}）。`)
   +f('“A 类 98%、B 类 95%、C 类 90%”没有胜过统一水平',`花同样的库存，分级后按金额算的满足率反而低 ${(-gc.diff*100).toFixed(2)} 个百分点（区间 ${(gc.ci[0]*100).toFixed(2)}～${(gc.ci[1]*100).toFixed(2)}）。差距很小，说明 ABC 分级适合安排盘点精力，不必指望它省库存。`);
};
// —— 数据与分类 ——
const drawProducts=()=>{
  $('d-lead').textContent=`原始 ${nf(m.raw)} 行，清洗后保留 ${nf(m.clean)} 行（${pc(m.clean/m.raw)}），覆盖 ${m.countries} 个国家和地区、${nf(m.skus_all)} 个商品编码，销售额 £${(m.rev/1e6).toFixed(1)} 百万。`;
  const mx=Math.max(...m.recon.slice(1).map(r=>r.n));$('d-recon').innerHTML=m.recon.slice(1).map((r,i)=>`<div class="${i?'':'hot'}"><span>${r.reason.slice(2)}</span><div class="t"><i style="width:${r.n/mx*100}%"></i></div><span class="v">${nf(r.n)}</span></div>`).join('');
  $('d-note').textContent=`两张年度表在 2010 年 12 月 1～9 日重叠，直接拼接会重复计算 ${nf(rc[1])} 行。同一张表内另有 ${nf(m.within_dups)} 行内容完全相同，无法判断是重复录入还是顾客分两次扫码，予以保留。`;
  const n={};DB.sku.forEach(s=>n[s.a+s.x]=(n[s.a+s.x]||0)+1);const mm=Math.max(...Object.values(n));
  $('d-matrix').innerHTML='<span></span><span>X 平稳</span><span>Y 波动</span><span>Z 剧烈</span>'+[...'ABC'].map(a=>`<span><b>${a}</b></span>`+[...'XYZ'].map(x=>{const k=n[a+x]||0,rv=DB.sku.filter(s=>s.a===a&&s.x===x).reduce((v,s)=>v+s.r,0)/DB.sku.reduce((v,s)=>v+s.r,0);return `<button data-c="${a+x}" style="--k:${(k/mm*62).toFixed(0)}%" ${k?'':'disabled'} aria-label="${a+x} 类 ${k} 个商品"><b>${k}</b><span>销售额 ${pc(rv,0)}</span></button>`}).join('')).join('');
  const z=DB.sku.filter(s=>s.x==='Z').length;$('d-matrix-note').textContent=`${pc(z/m.pool,0)} 的商品属于 Z 类，只有 ${DB.sku.filter(s=>s.x==='X').length} 个属于 X 类。通用的 0.5 / 1.0 阈值在这批数据上几乎不起区分作用。`;
  $('d-matrix').onclick=e=>{const b=e.target.closest('button');if(b){$('q-a').value=b.dataset.c[0];$('q-x').value=b.dataset.c[1];$('q').value='';page=0;listSku(true);location.hash='sku'}};
};
// —— 预测 ——
let fh='3'; const drawForecast=()=>{
  const M=DB.metrics,ab=M.find(r=>r.method.includes('绝对')),go=M.find(r=>r.method==='梯度提升');
  $('f-lead').textContent=`按绝对误差训练的梯度提升，单周 WAPE 最低（${pc(ab.wape1)}），代价是总量少报 ${pc(-ab.bias1,0)}。直接按它的 3 周预测订货、不留安全库存，只能满足 ${pc(inv.abs[0].fill)} 的需求，按均值训练的版本是 ${pc(base('梯度提升',.5).fill)}。但安全库存若按它自己的误差来定，低估会被补回来：库存金额相同时两者满足 ${pc(ea.got.fill)} 和 ${pc(ge.got.fill)}，几乎没有差别。`;
  const u=()=>{const w='wape'+fh,b='bias'+fh,R=[...M].sort((x,y)=>x[w]-y[w]),mx=Math.max(...M.map(r=>r[w])),bm=Math.max(...M.map(r=>Math.abs(r[b])));
    $('f-wape').innerHTML=R.map(r=>`<div class="${r===ab?'hot':''}"><span>${r.method}</span><div class="t"><i style="width:${r[w]/mx*100}%"></i></div><span class="v">${pc(r[w])}</span></div>`).join('');
    $('f-bias').innerHTML=R.map(r=>{const p=Math.abs(r[b])/bm*50;return `<div class="${r===ab?'hot':''}"><span>${r.method}</span><div class="t"><i class="${r[b]<0?'l':''}" style="width:${p}%;left:${r[b]<0?50-p:50}%"></i><u style="left:50%"></u></div><span class="v">${r[b]>0?'+':''}${pc(r[b])}</span></div>`}).join('')};
  seg('f-h',()=>fh,v=>{fh=v;u()});u();
  $('f-class').innerHTML='<thead><tr><th>方法</th><th>A</th><th>B</th><th>C</th><th>X</th><th>Y</th><th>Z</th><th>验证期</th></tr></thead><tbody>'+M.map(r=>`<tr><td>${r.method}</td>${['A','B','C','X','Y','Z'].map(k=>`<td>${pc(r['w_'+k],0)}</td>`).join('')}<td>${pc(r.val3,0)}</td></tr>`).join('')+'</tbody>';
  $('f-note').textContent='X 列只有 1 个商品，仅供参考。验证期（第 50～89 周）里季节指数平滑最好、梯度提升较差，到了测试期次序反过来。只有两年数据，方法排名并不稳固。';
};
// —— 模拟 ——
const cache={}, fits=(k,L)=>cache[k+L]??=D.map((_,i)=>fit(DB,D,i,k,L)), cc={};
const zs=()=>st.mode==='u'?{A:Z(st.u/100),B:Z(st.u/100),C:Z(st.u/100)}:{A:Z(st.A/100),B:Z(st.B/100),C:Z(st.C/100)};
const curveOf=(k,L)=>cc[k+L]??=[0,.2,.4,.8,1.2,1.6,2,2.5,3,3.6].map(z=>{const g=simAll(DB,D,fits(k,L),{A:z,B:z,C:z},L).g.all;return [g.val,g.fill]});
let cur, baseR; const drawSim=()=>{
  cur=simAll(DB,D,fits(st.model,st.L),zs(),st.L);baseR??=simAll(DB,D,fits('ses',2),{A:Z(.95),B:Z(.95),C:Z(.95)},2);
  const g=cur.g.all,b=baseR.g.all,df=(x,u='个百分点')=>Math.abs(x)<.05?'与默认方案相同':`比默认方案${x>0?'高':'低'} ${Math.abs(x).toFixed(1)} ${u}`;
  figs('s-figs',[['需求满足率（件数）',pc(g.fill),df((g.fill-b.fill)*100)],['需求满足率（金额）',pc(g.fillv),df((g.fillv-b.fillv)*100)],['未缺货的商品周',pc(g.nostock),df((g.nostock-b.nostock)*100)],['平均库存',wan(g.val),Math.abs(g.val/b.val-1)<5e-4?'与默认方案相同':`比默认方案${g.val>b.val?'多':'少'} ${pc(Math.abs(g.val/b.val-1),0)}`]]);
  curve('c-sim',Object.keys(NM).map(k=>({k,p:curveOf(k,st.L)})),[{k:st.model,x:g.val,y:g.fill,t:'当前方案'}]);legend('lg-sim',LGM);
  $('s-table').innerHTML='<thead><tr><th>类别</th><th>满足率</th><th>未缺货</th><th>平均库存</th><th>流失件数</th></tr></thead><tbody>'+[['A','A'],['B','B'],['C','C'],['all','合计']].map(([k,n])=>{const o=cur.g[k];return `<tr><td>${n}（${o.n}）</td><td>${pc(o.fill)}</td><td>${pc(o.nostock)}</td><td>${wan(o.val)}</td><td>${nf(o.dem-o.sold)}</td></tr>`}).join('')+'</tbody>';
  $('s-note').textContent=`规则：每周末盘点，补到“未来 ${st.L+1} 周预测 + 安全库存”，${st.L} 周后到货，缺货即流失。默认方案为指数平滑、2 周、统一 95%。`;
  if(!$('p-sku').hidden){listSku();drawSku()}
};
let raf;const later=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(drawSim)};
const sliders=()=>{$('s-sl').innerHTML=(st.mode==='u'?[['u','全部商品']]:[['A','A 类商品'],['B','B 类商品'],['C','C 类商品']]).map(([k,n])=>`<div><label for="sl-${k}">${n}<output id="so-${k}">${st[k]}%</output></label><input type="range" id="sl-${k}" data-k="${k}" min="50" max="99.5" step="0.5" value="${st[k]}"></div>`).join('')};
$('s-sl').oninput=e=>{const k=e.target.dataset.k;st[k]=+e.target.value;$('so-'+k).textContent=st[k]+'%';later()};
const us=[seg('s-model',()=>st.model,v=>{st.model=v;later()}),seg('s-L',()=>st.L,v=>{st.L=+v;later()}),seg('s-mode',()=>st.mode,v=>{st.mode=v;sliders();later()})];
$('s-reset').onclick=()=>{Object.assign(st,S0);us.forEach(f=>f());sliders();drawSim()};
// —— 单品 ——
let sel=0,page=0,hits=[];
const listSku=(pick)=>{const q=$('q').value.trim().toUpperCase(),a=$('q-a').value,x=$('q-x').value,o=$('q-s').value;
  hits=DB.sku.map((s,i)=>i).filter(i=>{const s=DB.sku[i];return(!a||s.a===a)&&(!x||s.x===x)&&(!q||s.id.includes(q)||s.n.toUpperCase().includes(q))});
  const fr=i=>{const p=cur.per[i];return p.dem?p.sold/p.dem:2};if(o==='cv')hits.sort((i,j)=>DB.sku[j].cv-DB.sku[i].cv);if(o==='fill')hits.sort((i,j)=>fr(i)-fr(j));
  const P=20;page=Math.max(0,Math.min(page,Math.ceil(hits.length/P)-1));if(pick&&hits.length)sel=hits[0];
  $('q-n').textContent=hits.length?`共 ${nf(hits.length)} 个，第 ${page+1} / ${Math.ceil(hits.length/P)} 页`:'没有匹配的商品。试试更短的关键词，或把筛选改回“全部”。';
  $('q-list').innerHTML=hits.slice(page*P,page*P+P).map(i=>{const s=DB.sku[i],p=cur.per[i];return `<button data-i="${i}" ${i===sel?'aria-current="true"':''}><b>${esc(s.id)}</b><b>${p.dem?pc(p.sold/p.dem,0):'—'}</b><span>${esc(s.n)}</span><span>${s.a+s.x} 类</span></button>`}).join('');
  $('q-prev').disabled=page<=0;$('q-next').disabled=(page+1)*P>=hits.length};
const drawSku=()=>{const s=DB.sku[sel],d=D[sel],f=fits(st.model,st.L)[sel],z=zs()[s.a],r=simOne(d,f,z,st.L,true),H=st.L+1;
  $('k-name').textContent=`${s.id}　${s.n}`;$('k-meta').textContent=`${s.a+s.x} 类，售价中位数 £${s.p}，前 90 周有 ${s.aw} 周售出，变异系数 ${s.cv}。以下按当前模拟参数：${NM[st.model]}，提前期 ${st.L} 周，服务水平 ${st.mode==='u'?st.u:st[s.a]}%。`;
  figs('k-figs',[['测试期满足率',r.dem?pc(r.sold/r.dem):'无需求',`需求 ${nf(r.dem)} 件，流失 ${nf(r.dem-r.sold)} 件`],['未缺货周',Math.round(r.ok*16)+' / 16',''],['平均库存',nf(r.inv)+' 件','£'+nf(r.inv*s.p)],['安全库存',nf(Math.max(0,z*f.sg))+' 件',st.model==='ses'?'':'季节系数为 1 时']]);
  const xs=[...Array(T).keys()],y0=st.model==='gbm'?DB.o0:W0;const ser=[{n:'实际需求',c:'var(--ink)',y:[...d]},{n:`预测（此前一周末做出，未来 ${H} 周的周均）`,c:'var(--hot)',y:xs.map(k=>k>y0&&k>s.f+3?f.F(k-1)/H:null)}];line('c-sku',xs,ser,{split:TR});legend('lg-sku',ser);
  const tr=r.tr.filter(t=>t.t>=TR),iv=[{n:'补货后目标水平',c:'var(--blue)',dash:'6 4',y:tr.map(t=>t.t<T-1?t.S:null)},{n:'周末库存',c:'var(--ink)',y:tr.map(t=>t.end)},{n:'缺货流失',c:'var(--hot)',y:tr.map(t=>t.lost)}];line('c-inv',tr.map(t=>t.t),iv);legend('lg-inv',iv);
  const a=tr.at(-2);$('k-adv').textContent=`以最后一个完整周（${wd(a.t)} 起）的周末为例：目标水平 ${nf(a.S)} 件，手上加在途 ${nf(a.ip)} 件，应下单 ${nf(a.q)} 件。`;
  $('k-table').innerHTML='<thead><tr><th>周</th><th>期初可用</th><th>需求</th><th>流失</th><th>周末库存</th><th>目标水平</th><th>下单</th></tr></thead><tbody>'+tr.map(t=>`<tr><td>${wd(t.t)}</td>${[t.start,d[t.t],t.lost,t.end].map(v=>`<td>${nf(v)}</td>`).join('')}<td>${t.t<T-1?nf(t.S):'—'}</td><td>${t.t<T-1?nf(t.q):'—'}</td></tr>`).join('')+'</tbody>'};
$('q').oninput=$('q-a').onchange=$('q-x').onchange=$('q-s').onchange=()=>{page=0;listSku(true);drawSku()};
$('q-prev').onclick=()=>{page--;listSku()};$('q-next').onclick=()=>{page++;listSku()};
$('q-list').onclick=e=>{const b=e.target.closest('button');if(b){sel=+b.dataset.i;listSku();drawSku();if(innerWidth<=820)$('k-det').scrollIntoView()}};
// —— 自己的数据 ——
let plan,stock={}; const demo=()=>{const ids=[0,3,10,60,500],o=['日期,商品编码,数量'];for(const i of ids)for(let k=T-53;k<T-1;k++)if(D[i][k])o.push(`${wd(k)},${DB.sku[i].id},${D[i][k]}`);return o.join('\n')};
const order=it=>{const s=stock[it.id]||{};return it.S==null?null:Math.max(0,it.S-(+s.o||0)-(+s.p||0))};
const runOwn=isDemo=>{const g=$('m-msg');try{const t=readTable($('m-text').value);plan=planOwn(t.rows,+$('m-L').value,+$('m-p').value,$('m-drop').checked);
    const x=[`读入 ${nf(t.rows.length)} 行，${nf(plan.items.length)} 个商品，${plan.n} 周。`];if(isDemo)x.unshift('当前是示例：本数据集里 5 个商品最近一年的周销量。');if(t.neg)x.push(`${t.neg} 行数量不大于 0，已跳过。`);if(t.bad)x.push(`${t.bad} 行格式有误，已跳过。`);if(plan.partial)x.push('最后一周未过完，未计入。');const w=plan.items.filter(i=>i.S==null).length;if(w)x.push(`${w} 个商品历史太短，只给预测，不给订货量。`);
    g.className='';g.textContent=x.join('');$('m-out').hidden=false;drawOwn()}catch(e){g.className='err';g.textContent=e.message;$('m-out').hidden=true}};
const drawOwn=()=>{const H=+$('m-L').value+1;$('m-h').textContent=`建议订货量（平滑系数 ${plan.alpha}）`;const show=plan.items.slice(0,300);
  $('m-table').innerHTML=`<thead><tr><th>商品</th><th>现有库存</th><th>在途</th><th>建议订货</th><th>目标水平</th><th>安全库存</th><th>未来 ${H} 周需求</th><th>周均预测</th></tr></thead><tbody>`+show.map((it,i)=>{const s=stock[it.id]||{},q=order(it);return `<tr><td class="nm">${esc(it.id)}</td><td><input type="number" min="0" inputmode="numeric" id="so${i}" data-i="${i}" data-k="o" value="${esc(s.o??'')}" placeholder="0" aria-label="${esc(it.id)} 现有库存"></td><td><input type="number" min="0" inputmode="numeric" id="sp${i}" data-i="${i}" data-k="p" value="${esc(s.p??'')}" placeholder="0" aria-label="${esc(it.id)} 在途"></td><td class="big">${q==null?'—':nf(q)}</td><td>${it.S==null?'—':nf(it.S)}</td><td>${it.ss==null?'历史不足':nf(it.ss)}</td><td>${nf(it.F)}</td><td>${it.week.toFixed(1)}</td></tr>`}).join('')+'</tbody>'+(plan.items.length>300?`<caption style="caption-side:bottom" class="note">表格显示需求最大的 300 个，复制结果包含全部 ${plan.items.length} 个。</caption>`:'')};
$('m-table').oninput=e=>{const t=e.target,it=plan.items[t.dataset.i];(stock[it.id]??={})[t.dataset.k]=t.value;const q=order(it);t.closest('tr').querySelector('.big').textContent=q==null?'—':nf(q)};
$('m-run').onclick=()=>runOwn();$('m-L').onchange=$('m-p').onchange=$('m-drop').onchange=()=>runOwn($('m-text').value===demo());$('m-demo').onclick=()=>{$('m-text').value=demo();runOwn(true)};$('m-clear').onclick=()=>{$('m-text').value='';$('m-out').hidden=true;$('m-msg').className='';$('m-msg').textContent='已清空，等待粘贴数据。';$('m-text').focus()};
$('m-file').onchange=async e=>{const f=e.target.files[0];if(!f)return;const b=await f.arrayBuffer();let t;try{t=new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{t=new TextDecoder('gb18030').decode(b)}
  if(/^PK/.test(t)){$('m-msg').className='err';$('m-msg').textContent='这是 Excel 工作簿。请在 Excel 或 WPS 里另存为 CSV，或直接复制单元格粘贴到左侧。';e.target.value='';return}$('m-text').value=t;runOwn();e.target.value=''};
$('m-copy').onclick=async()=>{const t=[['商品','周均预测','保护期需求','安全库存','目标水平','现有库存','在途','建议订货'],...plan.items.map(i=>{const s=stock[i.id]||{};return [i.id,i.week.toFixed(1),Math.round(i.F),i.ss==null?'':Math.round(i.ss),i.S??'',s.o||0,s.p||0,order(i)??'']})].map(r=>r.map(v=>/^[=+\-@]/.test(String(v))?"'"+v:v).join('\t')).join('\n');
  try{await navigator.clipboard.writeText(t);$('m-copied').textContent='已复制，可粘贴到 Excel。'}catch{const a=document.createElement('textarea');a.value=t;document.body.append(a);a.select();const ok=document.execCommand('copy');a.remove();$('m-copied').textContent=ok?'已复制，可粘贴到 Excel。':'浏览器不允许复制，请直接选中表格复制。'}};
// —— 方法 ——
$('x-body').innerHTML=`<h2>怎么算的</h2><ul><li>商品：前 90 周里至少 51 周有销量的 ${nf(m.pool)} 个。选品、分类、参数、安全库存都只用前 90 周。</li><li>预测：每周末滚动更新。平滑系数在第 50～89 周选出，指数平滑 ${DB.params.alpha}，季节指数平滑 ${DB.params.alpha_season}。</li><li>补货：每周盘点一次，目标水平 = 未来（提前期 + 1）周需求预测 + z × 同跨度累计误差的均方根。</li><li>缺货按流失处理，不补单。正式计分前先预热 12 周。</li><li>满足率 = 卖出件数 ÷ 需求件数。未缺货比例 = 没有流失的商品周 ÷ 全部商品周。</li></ul>
<h2>安全库存最常见的一个坑</h2><p>不少教材把“一周误差 × √周数”当作多周误差。这批数据里各周误差同向累加，这样算会低估风险：同样写着 95%，满足率从 ${pc(b95.fill)} 掉到 ${pc(inv.sqrt.fill)}。</p>
<h2>使用前要知道的局限</h2><ul><li>测试期只有 16 周，而且全在圣诞旺季。入选商品的周均销量比前 40 周高 ${pc(DB.params.lift,0)}，结论不能直接推到淡季。</li><li>入选商品只占测试期销售额的 ${pc(m.test_rev_share,0)}。2010 年 12 月以后首次出现的新品占 ${pc(m.test_rev_new,0)}，需要另外的方法。</li><li>数据只有销量，看不到当时是否缺货，真实需求可能更高。</li><li>没有成本和供货记录。提前期是假设值，库存金额按售价折算，不是占用资金。</li><li>取消单整单剔除，没有回头冲减原订单，个别大单会抬高需求。</li><li>最后一周只到周五，销量偏低。</li></ul>`;
// —— 路由 ——
const V=['overview','products','forecast','simulator','sku','mydata','method'], go=(first)=>{let h=location.hash.slice(1);if(h.startsWith('sku-')){const i=DB.sku.findIndex(s=>s.id===h.slice(4));if(i>=0)sel=i;h='sku'}if(!V.includes(h))h='overview';hideTip();
  V.forEach(v=>$('p-'+v).hidden=v!==h);$('nav').querySelectorAll('a').forEach(a=>{const on=a.hash==='#'+h;on?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');if(on)a.parentNode.scrollLeft=a.offsetLeft-a.parentNode.offsetLeft-60});
  if(h==='sku'){listSku();drawSku()}if(!first)scrollTo(0,0)};
const start=s=>{if(s?.st){Object.assign(st,s.st);us.forEach(f=>f());sel=s.sel;stock=s.stock}sliders();drawOverview();drawProducts();drawForecast();$('m-text').value=s?.text??demo();if(s?.own){$('m-L').value=s.own[0];$('m-p').value=s.own[1];$('m-drop').checked=s.own[2]}drawSim();runOwn($('m-text').value===demo());go(true)};
addEventListener('hashchange',()=>go());const hot=window.claude?.hot;hot?.snapshot?.(()=>({st,sel,stock,text:$('m-text').value,own:[$('m-L').value,$('m-p').value,$('m-drop').checked]}));hot?.ready?hot.ready(start):start(hot?.data);
}
