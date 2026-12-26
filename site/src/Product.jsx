import { useMemo, useState } from 'react';
import { Legend, Lines } from './charts.jsx';
import { Term } from './Help.jsx';
import Read, { Dot } from './Read.jsx';
import { D, DB, NAME, day, fits, levels, nf, pc, simulate, zOf } from './lib.js';
import { T, TR, W0, simOne } from './model.gen.js';
const P = 12;
export default function Product({ st, sel, setSel, flt, setFlt }) {
  const { q, a, x, o } = flt, [page, setPage] = useState(0), per = useMemo(() => simulate(st).per, [st]);
  const upd = v => { setFlt({ ...flt, ...v }); setPage(0); };
  const hits = useMemo(() => { const k = q.trim().toUpperCase(), fr = i => (per[i].dem ? per[i].sold / per[i].dem : 2); const h = DB.sku.map((_, i) => i).filter(i => { const s = DB.sku[i]; return (!a || s.a === a) && (!x || s.x === x) && (!k || s.id.includes(k) || s.n.toUpperCase().includes(k)); }); if (o === 'cv') h.sort((i, j) => DB.sku[j].cv - DB.sku[i].cv); if (o === 'fill') h.sort((i, j) => fr(i) - fr(j)); return h; }, [q, a, x, o, per]);
  const pages = Math.max(1, Math.ceil(hits.length / P)), pg = Math.min(page, pages - 1);
  const s = DB.sku[sel], d = D[sel], f = fits(st.model, st.L)[sel], z = zOf(st)[s.a], r = useMemo(() => simOne(d, f, z, st.L, true), [d, f, z, st.L]), H = st.L + 1, xs = [...Array(T).keys()], y0 = st.model === 'gbm' ? DB.o0 : W0;
  const tr = r.tr.filter(t => t.t >= TR), adv = tr.at(-2);
  const ser = [{ n: '实际需求', c: 'var(--ink)', y: [...d] }, { n: `预测（前一周末做出，未来 ${H} 周的周均）`, c: 'var(--red)', y: xs.map(k => (k > y0 && k > s.f + 3 ? f.F(k - 1) / H : null)) }];
  const inv = [{ n: '目标水平', c: 'var(--blue)', dash: '6 4', y: tr.map(t => (t.t < T - 1 ? t.S : null)) }, { n: '周末库存', c: 'var(--ink)', y: tr.map(t => t.end) }, { n: '缺货流失', c: 'var(--red)', y: tr.map(t => t.lost) }];
  const show = i => { setSel(i); if (innerWidth <= 860) scrollTo(0, 0); };
  const outs = tr.filter(t => t.lost > 0), bad = outs.length && tr.reduce((a, b) => (b.lost > a.lost ? b : a));
  return <><section className="in deck"><div className="panel"><h1 className="pname">{s.n}</h1><p className="note">{s.id}，{s.a + s.x} 类，售价中位数 £{s.p}</p>
      {r.dem ? <Read as="p" a="旺季 16 周里，满足了" n={pc(r.sold / r.dem)} b="的顾客需求" /> : <p className="sub">旺季 16 周里没有人买它。</p>}
      {r.dem > 0 && <p className="sub">{outs.length ? <><b>{outs.length} 周断货</b>，少卖了 {nf(r.dem - r.sold)} 件。最严重的是 {day(bad.t)} 那一周。</> : '一次都没断过货。'}</p>}<button className="btn onlym" onClick={() => document.querySelector('.find').scrollIntoView()}>找别的商品</button></div>
    <div className="plate"><div className="ph"><h2>16 周旺季里，库存怎么走</h2></div><ul className="key"><li>上排一个点是一周</li><li><Dot r={2.8} />没断货</li><li><Dot r={6} bad />断货，越大缺得越多</li></ul><Lines k={'b' + sel} xs={tr.map(t => t.t)} series={inv} h={330} lamps={tr.map(t => (d[t.t] ? 1 - t.lost / d[t.t] : 1))} label={`测试期库存模拟，16 周里断货 ${outs.length} 周`} /><Legend items={inv} /></div></section>
  <section className="in split"><div className="find"><h2>找一件商品</h2>
    <label htmlFor="q">编码或英文名称</label><input id="q" type="search" value={q} placeholder="如 85123A 或 RETROSPOT" autoComplete="off" onChange={e => upd({ q: e.target.value })} />
    <div className="row"><label>重要度<select id="q-a" value={a} onChange={e => upd({ a: e.target.value })}><option value="">全部</option><option>A</option><option>B</option><option>C</option></select></label><label>波动<select id="q-x" value={x} onChange={e => upd({ x: e.target.value })}><option value="">全部</option><option>X</option><option>Y</option><option>Z</option></select></label><label>排序<select id="q-o" value={o} onChange={e => upd({ o: e.target.value })}><option value="r">销售额</option><option value="cv">波动最大</option><option value="fill">满足率最低</option></select></label></div>
    <p className="note" aria-live="polite">{hits.length ? `共 ${nf(hits.length)} 件，第 ${pg + 1} / ${pages} 页` : '没有匹配的商品。试试更短的关键词，或把筛选改回“全部”。'}</p>
    <ul className="rank">{hits.slice(pg * P, pg * P + P).map(i => <li key={i}><button aria-current={i === sel ? 'true' : undefined} onClick={() => show(i)}><span><b>{DB.sku[i].id}</b> {DB.sku[i].n}</span><span>{per[i].dem ? pc(per[i].sold / per[i].dem, 0) : '—'}</span><small>{DB.sku[i].a + DB.sku[i].x} 类</small></button></li>)}</ul>
    <div className="row"><button className="btn" disabled={pg <= 0} onClick={() => setPage(pg - 1)}>上一页</button><button className="btn" disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)}>下一页</button></div></div>
  <div className="det" id="det"><p className="note">前 90 周有 {s.aw} 周售出。当前参数：{NAME[st.model]}，提前期 {st.L} 周，服务水平 {levels(st)[s.a]}%。</p>
    <dl className="figs"><div><dt>旺季需求</dt><dd>{nf(r.dem)} 件</dd></div><div><dt>没缺货的周</dt><dd>{Math.round(r.ok * 16)} / 16</dd></div><div><dt>平均库存</dt><dd>{nf(r.inv)} 件</dd><small>£{nf(r.inv * s.p)}</small></div><div><dt>安全库存<Term w="安全库存" /></dt><dd>{nf(Math.max(0, z * f.sg))} 件</dd>{st.model !== 'ses' && <small>季节系数为 1 时</small>}</div></dl>
    <h3>每周卖多少，预测得准不准</h3><Lines k={'a' + sel} xs={xs} series={ser} split={TR} label="每周需求与预测" /><Legend items={ser} />
    <p className="note">以最后一个完整周（{day(adv.t)} 起）的周末为例：目标 {nf(adv.S)} 件，手上加在途 {nf(adv.ip)} 件，应下单 {nf(adv.q)} 件。</p>
    <details><summary>逐周数据表</summary><div className="scroll"><table><thead><tr>{['周', '期初可用', '需求', '流失', '周末库存', '目标', '下单'].map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{tr.map(t => <tr key={t.t}><td>{day(t.t)}</td>{[t.start, d[t.t], t.lost, t.end].map((v, i) => <td key={i}>{nf(v)}</td>)}<td>{t.t < T - 1 ? nf(t.S) : '—'}</td><td>{t.t < T - 1 ? nf(t.q) : '—'}</td></tr>)}</tbody></table></div></details></div></section></>;
}
