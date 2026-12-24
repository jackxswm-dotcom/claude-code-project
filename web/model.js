// 与 src/core.py 同一套公式的浏览器版；src/step4_checks.py 会用 Node 跑它并与 Python 逐 SKU 对账
const T = 106, TR = 90, W0 = 50, WARM = 12;
const Z = p => { // 标准正态分位数（Acklam 近似 + 一步 Halley 修正）
  if (p <= 0) return -8; if (p >= 1) return 8; if (p === .5) return 0;
  const a=[-39.69683028665376,220.9460984245205,-275.9285104469687,138.357751867269,-30.66479806614716,2.506628277459239],b=[-54.47609879822406,161.5858368580409,-155.6989798598866,66.80131188771972,-13.28068155288572],
  c=[-.007784894002430293,-.3223964580411365,-2.400758277161838,-2.549732539343734,4.374664141464968,2.938163982698783],d=[.007784695709041462,.3224671290700398,2.445134137142996,3.754408661907416];
  let x,q,r; const f=q=>(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5])/((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  if(p<.02425)x=f(Math.sqrt(-2*Math.log(p)));else if(p>.97575)x=-f(Math.sqrt(-2*Math.log(1-p)));
  else{q=p-.5;r=q*q;x=(((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q/(((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1)}
  return x;
};
const parseD = rows => rows.map(r => { const a = r.split(' '), o = new Float64Array(a.length); for (let i=0;i<a.length;i++) o[i] = +a[i]; return o; });
function ses(d, first, a, s) {           // 水平值；首四周均值作初值
  const n = d.length, L = new Float64Array(n), x = t => s ? d[t]/s[t] : d[t];
  let k = Math.min(4, n - first), m = 0; for (let j=0;j<k;j++) m += x(first+j); m /= k; let l = 0;
  for (let t=0;t<n;t++) { l = t<first ? 0 : t<first+4 ? m : a*x(t)+(1-a)*l; L[t]=l; } return L;
}
const sumS = (s,t,H) => { let v=0; for (let h=1;h<=H;h++) v+=s[t+h]; return v; };
// 返回 {F(t), sc(t), sg}：累计预测、季节放大系数、误差均方根
function fit(DB, D, i, model, L) {
  const H=L+1, P=DB.params, d=D[i], sk=DB.sku[i]; let F, sc;
  if (model==='gbm') { const g=DB.gb[L]; return { F:t=>g.f[i][t-DB.o0], sc:t=>sumS(P.season,t,H)/H, sg:g.s[i] }; }
  if (model==='ses') { const l=ses(d,sk.f,P.alpha); F=t=>l[t]*H; sc=()=>1; }
  else { const l=ses(d,sk.f,P.alpha_season,P.season); F=t=>l[t]*sumS(P.season,t,H); sc=t=>sumS(P.season,t,H)/H; }
  let e=0,n=0; for (let t=W0;t<TR-H;t++) { let A=0; for (let h=1;h<=H;h++) A+=d[t+h]; e+=((A-F(t))/sc(t))**2; n++; }
  return { F, sc, sg:Math.sqrt(e/n) };
}
function simOne(d, m, z, L, trace) {     // 周末盘点补到 S=F+z·σ，L 周后到货，缺货流失
  const t0=TR-WARM, S=t=>Math.max(Math.ceil(m.F(t)+z*m.sg*m.sc(t)-1e-9),0), pipe=new Float64Array(T+L+2);
  let on=S(t0-1), sold=0, dem=0, inv=0, ok=0; const tr=trace?[]:null;
  for (let t=t0;t<T;t++) {
    on+=pipe[t]; const start=on, x=Math.min(on,d[t]); on-=x;
    if (t>=TR) { sold+=x; dem+=d[t]; inv+=on; ok+=x>=d[t]?1:0; }
    let ip=on; for (let k=t+1;k<=t+L;k++) ip+=pipe[k];
    const s=t<T-1?S(t):0, q=t<T-1?Math.max(s-ip,0):0; pipe[t+L+1]+=q;
    if (tr) tr.push({t,start,end:on,lost:d[t]-x,S:s,ip,q});
  }
  return { sold, dem, inv:inv/(T-TR), ok:ok/(T-TR), tr };
}
function simAll(DB, D, fits, zs, L) {    // zs: {A,B,C} 的 z 值
  const g={}; for (const k of ['all','A','B','C']) g[k]={sold:0,dem:0,sv:0,dv:0,val:0,units:0,ok:0,n:0}; const per=[];
  for (let i=0;i<D.length;i++) { const s=DB.sku[i], r=simOne(D[i],fits[i],zs[s.a],L); per.push(r);
    for (const k of ['all',s.a]) { const o=g[k]; o.sold+=r.sold;o.dem+=r.dem;o.sv+=r.sold*s.p;o.dv+=r.dem*s.p;o.val+=r.inv*s.p;o.units+=r.inv;o.ok+=r.ok;o.n++; } }
  for (const k in g) { const o=g[k]; o.fill=o.sold/o.dem; o.fillv=o.sv/o.dv; o.nostock=o.ok/o.n; }
  return { g, per };
}
// —— 自己的数据 ——
function parseDate(v) { const m=String(v).trim().match(/^(\d{4})[-\/.年]?(\d{1,2})[-\/.月]?(\d{1,2})/); if(!m) return null;
  const u=Date.UTC(+m[1],m[2]-1,+m[3]), x=new Date(u); return x.getUTCMonth()===m[2]-1&&x.getUTCDate()===+m[3]?u/864e5:null; }
function splitLine(l, sep) { const o=[]; let c='',q=false; for (let i=0;i<l.length;i++) { const h=l[i]; if(q){ if(h==='"'){ if(l[i+1]==='"'){c+='"';i++}else q=false } else c+=h } else if(h==='"'&&c==='') q=true; else if(h===sep){o.push(c);c=''} else c+=h } o.push(c); return o.map(x=>x.trim()); }
function readTable(text) {
  const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/).filter(l=>l.trim()); if (lines.length<2) throw Error('至少需要一行表头和一行数据。');
  const sep=lines[0].includes('\t')?'\t':lines[0].includes(',')?',':lines[0].includes('，')?'，':';', h=splitLine(lines[0],sep).map(x=>x.toLowerCase());
  const find=(...k)=>h.findIndex(x=>k.some(y=>x===y))>=0?h.findIndex(x=>k.some(y=>x===y)):h.findIndex(x=>k.some(y=>x.includes(y)));
  const iD=find('日期','date','时间','invoicedate'), iS=find('商品编码','编码','sku','stockcode','商品','货号','产品'), iQ=find('数量','销量','qty','quantity');
  if (iD<0||iS<0||iQ<0) throw Error('没找到需要的列。表头要包含：日期、商品编码、数量（英文 date / sku / qty 也可以）。');
  const rows=[]; let bad=0, neg=0;
  for (const l of lines.slice(1)) { const c=splitLine(l,sep), d=parseDate(c[iD]), q=parseFloat(String(c[iQ]).replace(/,/g,'')); if(d===null||!c[iS]||!isFinite(q)){bad++;continue} if(q<=0){neg++;continue} rows.push([d,c[iS],q]); }
  if (!rows.length) throw Error('没有读到有效的数据行。请检查日期格式（如 2024-03-15）和数量是否为数字。');
  return { rows, bad, neg };
}
// 把流水汇总成 商品 × 周
function weekTable(rows, dropLast) {
  const wk=d=>Math.floor((d+3)/7); let lo=Infinity,hi=-Infinity,last=-Infinity; for (const r of rows){const w=wk(r[0]);if(w<lo)lo=w;if(w>hi)hi=w;if(r[0]>last)last=r[0]}
  const weekly=rows.every(r=>(r[0]-rows[0][0])%7===0), partial=!weekly && (last+3)%7<4 && hi>lo; if (partial&&dropLast) hi--;
  const n=hi-lo+1, M=new Map(); for (const [d,s,q] of rows){const w=wk(d)-lo;if(w>=n)continue;if(!M.has(s))M.set(s,new Float64Array(n));M.get(s)[w]+=q}
  return { n, lo, partial:partial&&dropLast, items:[...M].map(([id,d])=>({id,d,first:d.findIndex(x=>x>0)})) };
}
// 只用前 n 周：选平滑系数，并估计每件商品 H 周累计误差的均方根。历史不够的商品 sg 为 null
function tuneOwn(items, n, L) {
  const H=L+1, minHist=H+12;
  const err=(it,a)=>{const l=ses(it.d,it.first,a);let e=0,k=0;for(let t=Math.max(it.first+3,Math.floor(n/3));t<n-H;t++){let A=0;for(let h=1;h<=H;h++)A+=it.d[t+h];e+=(A-l[t]*H)**2;k++}return{l,e,k}};
  const okItems=items.filter(it=>n-it.first>=minHist); let best=.2,be=Infinity;
  for (const a of [.05,.1,.15,.2,.25,.3,.4,.5]) { let e=0; for(const it of okItems){let v=0;for(let t=0;t<n;t++)v+=it.d[t];v/=n;const r=err(it,a);if(r.k)e+=r.e/r.k/(v*v)} if(e<be){be=e;best=a} }
  return { alpha:best, minHist, est:items.map(it=>{const r=err(it,best);return{l:r.l,sg:n-it.first>=minHist&&r.k>=8?Math.sqrt(r.e/r.k):null}}) };
}
function planOwn(rows, L, level, dropLast) {
  const { n, lo, partial, items }=weekTable(rows,dropLast), { alpha, minHist, est }=tuneOwn(items,n,L), H=L+1, z=Z(level);
  const out=items.map((it,i)=>{const {l,sg}=est[i], m=l[n-1]*H; return {id:it.id,d:it.d,week:l[n-1],F:m,ss:sg==null?null:Math.max(0,z*sg),S:sg==null?null:Math.max(0,Math.ceil(m+z*sg-1e-9)),hist:n-it.first}});
  out.sort((a,b)=>b.F-a.F); return { items:out, n, alpha, start:lo*7-3, partial, minHist };
}
// 先考考它：留出最近 K 周，只用更早的数据定参数，再逐周模拟订货、到货、卖货
function backtestOwn(rows, L, level, dropLast) {
  const { n, lo, items:all }=weekTable(rows,dropLast), K=Math.max(6,Math.min(16,Math.floor(n/4))), nT=n-K, H=L+1;
  const items=all.filter(it=>it.first<nT); if (nT<H+12) return { why:'short', need:H+18, n };
  const { alpha, est }=tuneOwn(items,nT,L), use=items.map((it,i)=>({...it,...est[i]})).filter(x=>x.sg!=null); if (!use.length) return { why:'short', need:H+18, n };
  const run=p=>{ const z=Z(p), t0=nT-(L+4); let sold=0,dem=0,ok=0,inv=0; const per=use.map(it=>{
      const S=t=>Math.max(Math.ceil(it.l[t]*H+z*it.sg-1e-9),0), pipe=new Float64Array(n+L+2), wk=[]; let on=S(t0-1), a=0,b=0;
      for(let t=t0;t<n;t++){ on+=pipe[t]; const x=Math.min(on,it.d[t]); on-=x; if(t>=nT){wk.push([it.d[t],x]);a+=x;b+=it.d[t];ok+=x>=it.d[t]?1:0;inv+=on} let ip=on; for(let k=t+1;k<=t+L;k++)ip+=pipe[k]; pipe[t+L+1]+=Math.max(S(t)-ip,0); }
      sold+=a;dem+=b; return {id:it.id,wk,sold:a,dem:b,out:wk.filter(w=>w[1]<w[0]).length}; });
    return { p, per, fill:dem?sold/dem:1, nostock:ok/(use.length*K), inv:inv/K }; };
  let a=0,b=0; for(const it of use)for(let t=0;t<n;t++)t<nT?a+=it.d[t]:b+=it.d[t];
  return { K, n, alpha, start:(lo+nT)*7-3, lift:(b/K)/(a/nT)-1, items:use.length, skipped:all.length-use.length, cur:run(level), levels:[.8,.9,.95,.98,.99].map(p=>{const {per,...r}=run(p);return r}) };
}
if (typeof module!=='undefined') module.exports={Z,parseD,ses,fit,simOne,simAll,readTable,planOwn,backtestOwn,parseDate,T,TR};
