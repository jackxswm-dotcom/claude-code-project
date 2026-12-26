import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import RubberSegment from './components/RubberSegment.jsx';
import Dots from './Dots.jsx';
import { Term } from './Help.jsx';
import { Weeks } from './Exam.jsx';
import { Curve } from './charts.jsx';
import { BASE, DB, NAME, S0, curveOf, levels, nf, pc, gbReady, fits, zOf, D, simulate, wan } from './lib.js';
import { TR, simOne } from './model.gen.js';
const IDS = { A: [], B: [], C: [] }; DB.sku.forEach((s, i) => IDS[s.a].push(i));
export const Seg = p => <RubberSegment size="lg" radius={22} inset={4} trackColor="var(--seg)" thumbColor="var(--thumb)" textColor="var(--segink)" activeTextColor="var(--thumbink)" {...p} />;
const PRE = [[80, '少压货'], [95, '均衡'], [99, '少断货']], HOW = { ses: '只看最近卖得怎样，最简单。', season: '再加上一年里的淡旺季。', gbm: '机器学习，这次测试里最省库存。' };
const Slider = ({ k, v, set, label }) => <div className="slide"><div className="sl"><label htmlFor={'sl-' + k}>{label}</label><Term w="服务水平" /><output htmlFor={'sl-' + k}>{v}%</output></div><input id={'sl-' + k} type="range" min="50" max="99.5" step="0.5" value={v} style={{ '--p': (v - 50) / 49.5 * 100 + '%' }} onChange={e => set({ [k]: +e.target.value })} /></div>;
export default function Shelf({ st, setSt, open, onDot, help }) {
  const d = useDeferredValue(st), cur = useMemo(() => simulate(d), [d]), g = cur.g.all, lv = levels(d), [pick, setPick] = useState(null);
  const last = useRef(d), key = d.model + d.L + d.mode, wave = useRef(false); if (last.current !== d) { wave.current = last.current.model + last.current.L + last.current.mode !== key; last.current = d; }
  const set = o => setSt(s => ({ ...s, ...o })), hollow = cur.per.filter(r => r.sold < r.dem).length;
  const worst = useMemo(() => cur.per.map((r, i) => [i, (r.dem - r.sold) * DB.sku[i].p, r]).sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => { const s = DB.sku[x[0]]; return [...x, simOne(D[x[0]], fits(d.model, d.L)[x[0]], zOf(d)[s.a], d.L, true).tr.filter(t => t.t >= TR).map(t => [D[x[0]][t.t], D[x[0]][t.t] - t.lost])]; }), [cur]);
  const [gb, setGb] = useState(!!DB.gb), [wait, setWait] = useState(''); useEffect(() => { gbReady.then(ok => setGb(ok)); }, []);
  const setModel = v => { if (v !== 'gbm' || DB.gb) { setWait(''); return set({ model: v }); } setWait('正在下载这个方法的数据，好了会自动切换…'); gbReady.then(ok => { setWait(ok ? '' : '数据没有下载完整，请刷新后再试。'); if (ok) set({ model: v }); }); };
  const [cs, setCs] = useState(null); useEffect(() => { const t = setTimeout(() => setCs({ L: d.L, c: ['ses', 'season', 'gbm'].filter(k => k !== 'gbm' || d.L === 2 || gb).map(k => ({ k, p: curveOf(k, d.L) })) }), 30); return () => clearTimeout(t); }, [d.L, gb]);
  const p = pick != null && DB.sku[pick], pr = pick != null && cur.per[pick], diff = (a, b) => { const x = (a - b) * 100; return Math.abs(x) < .05 ? '与默认方案相同' : `比默认方案${x > 0 ? '高' : '低'} ${Math.abs(x).toFixed(1)} 个百分点`; };
  return <>
    <section className="field"><div className="in">
      <h1>按 <em>{st.mode === 'u' ? st.u + '%' : `${st.A} / ${st.B} / ${st.C}%`}</em> 备货，<br />满足 <em>{pc(g.fill)}</em> 的需求</h1>
      <p className="sub">这是一家礼品网店的货架，一个圆点就是一件商品。拖动滑块决定备多少货，看看圣诞旺季里哪些商品会断货。<button className="link" onClick={help}>第一次来？跟我做一遍</button></p>
      <div className={'sliders ' + st.mode}>{st.mode === 'u' ? <Slider k="u" v={st.u} set={set} label="有多大把握不断货" /> : ['A', 'B', 'C'].map(k => <Slider key={k} k={k} v={st[k]} set={set} label={`${k} 类有多大把握不断货`} />)}</div>
      <div className="quick"><div className="row" role="group" aria-label="现成方案">{PRE.map(([v, n]) => <button key={v} className="btn" aria-pressed={st.mode === 'u' && st.u === v} onClick={() => set({ mode: 'u', u: v })}>{n} {v}%</button>)}</div>
        <p>现在 <b>{nf(hollow)}</b> 件商品断过货，平均压着 <b>{wan(g.val)}</b> 库存</p></div>
      <ul className="key"><li><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" /></svg>没断过货</li><li><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" className="o" /><circle cx="8" cy="8" r="4.6" /></svg>断过，缺得不多</li><li><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" className="o" /><circle cx="8" cy="8" r="1.8" /></svg>断过，缺得很多</li></ul>
      <div className="fields">{['A', 'B', 'C'].map(k => <div key={k}><p className="fh"><b>{k} 类</b>{nf(IDS[k].length)} 件{k === 'A' && <Term w="类别" />}<span>满足 {pc(cur.g[k].fill)}</span></p>
        <Dots ids={IDS[k]} per={cur.per} picked={pick} onPick={(i, click) => { setPick(i); if (click) onDot(); }} wave={wave.current} label={`${k} 类商品圆点，满足率 ${pc(cur.g[k].fill)}。用方向键逐个查看`} /></div>)}</div>
      <div className={p ? 'pick' : 'pick none'} aria-live="polite">{p ? <><span><b>{p.id}</b> {p.n}</span><span>{pr.dem ? `满足 ${pc(pr.sold / pr.dem)}，流失 ${nf(pr.dem - pr.sold)} 件` : '测试期没有需求'}</span><button className="btn pri" onClick={() => open(pick)}>查看这件商品</button></> : <span>点一个圆点，看看它是什么商品。</span>}</div>
      <div className="ctl"><div><span>下单后几周到货<Term w="提前期" /></span><Seg aria-label="供货提前期" value={String(st.L)} onChange={v => set({ L: +v })} items={['1', '2', '3', '4'].map(v => ({ value: v, label: v + ' 周' }))} /></div><button className="btn" onClick={() => setSt(S0)}>恢复默认</button></div>
      <details className="more"><summary>更多设置：换预测方法，或给不同商品定不同标准</summary><div className="ctl"><div><span>怎么预测销量</span><Seg aria-label="预测方法" value={st.model} onChange={setModel} items={Object.entries(NAME).map(([value, label]) => ({ value, label }))} equalSlots={false} /><small role="status">{wait || HOW[st.model]}</small></div>
        <div><span>把握定多高</span><Seg aria-label="服务水平模式" value={st.mode} onChange={v => set({ mode: v })} items={[{ value: 'u', label: '全部一样' }, { value: 'g', label: '按类别分开' }]} /><small>{st.mode === 'u' ? '所有商品用同一个滑块。' : '上方会出现 A、B、C 三个滑块。'}</small></div></div></details>
    </div></section>
    <section className="in"><dl className="figs">
      <div><dt>满足的需求（件数）<Term w="满足率" /></dt><dd>{pc(g.fill)}</dd><small>{diff(g.fill, BASE.fill)}</small></div><div><dt>满足的需求（金额）</dt><dd>{pc(g.fillv)}</dd><small>{diff(g.fillv, BASE.fillv)}</small></div>
      <div><dt>没缺货的商品周</dt><dd>{pc(g.nostock)}</dd><small>{diff(g.nostock, BASE.nostock)}</small></div><div><dt>平均库存</dt><dd>{wan(g.val)}</dd><small>{Math.abs(g.val / BASE.val - 1) < 5e-4 ? '与默认方案相同' : `比默认方案${g.val > BASE.val ? '多' : '少'} ${pc(Math.abs(g.val / BASE.val - 1), 0)}`}</small></div></dl>
      <div className="two"><div><h2>再多备一点货，值不值</h2><p className="note">越靠左上越好。拖动上面的滑块，圆点会沿曲线移动。</p>{cs && cs.L === d.L ? <Curve cs={cs.c} pt={{ k: d.model, x: g.val, y: g.fill }} text="当前方案" label="平均库存与需求满足率的关系" /> : <div className="chart" style={{ height: 340 }} />}</div>
        <div><h2>损失最大的 8 件商品</h2><p className="note">按流失件数 × 售价排序。一个圆点是一周，空心是断货。</p><ul className="rank">{worst.map(([i, v, r, wk]) => <li key={i}><button onClick={() => open(i)}><span><b>{DB.sku[i].id}</b> {DB.sku[i].n}</span><span>£{nf(v)}</span><Weeks wk={wk} label={`16 周里断货 ${wk.filter(w => w[1] < w[0]).length} 周`} /><small>满足 {pc(r.sold / r.dem, 0)}</small></button></li>)}</ul></div></div>
      <p className="note">规则：每周末盘点，补到“未来 {d.L + 1} 周预测 + 安全库存”，{d.L} 周后到货，缺货即流失。提前期是假设值。默认方案是指数平滑、2 周、统一 95%。当前服务水平：A {lv.A}%、B {lv.B}%、C {lv.C}%。</p></section></>;
}
