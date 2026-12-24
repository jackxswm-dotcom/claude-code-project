import { useState } from 'react';
import { Term } from './Help.jsx';
import CountUp from './components/CountUp.jsx';
import { Bars, Bias, Curve, Lines } from './charts.jsx';
import { DB, base, curveOf, motionOK, nf, pc, wan } from './lib.js';
import { Seg } from './Shelf.jsx';
const I = DB.inv, m = DB.meta, M = DB.metrics, b95 = base('指数平滑', .95), b0 = base('指数平滑', .5), b99 = base('指数平滑', .99), so = I.stockout, gc = I.grade.test_common, ge = I.equal_inv.find(r => r.method === '梯度提升'), ea = I.equal_inv.find(r => r.method.includes('绝对')), ab = M.find(r => r.method.includes('绝对')), go = M.find(r => r.method === '梯度提升');
const save = t => { const r = I.same_fill.find(x => x.target === t); return pc(1 - r['梯度提升'] / r['指数平滑'], 0); };
const Num = ({ to, d = 0, s = '' }) => (motionOK() ? <CountUp to={to} decimals={d} separator="," duration={1.1} suffix={s} /> : <span>{to.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}{s}</span>);
const Hundred = ({ on, label }) => <div className="hundred" role="img" aria-label={label}>{[...Array(100)].map((_, i) => <i key={i} className={i < on ? 'on' : ''} />)}</div>;
const by = {}; DB.sku.forEach(s => { const k = s.a + s.x; (by[k] ??= { n: 0, r: 0 }).n++; by[k].r += s.r; }); const RT = DB.sku.reduce((v, s) => v + s.r, 0), NM = Math.max(...Object.values(by).map(v => v.n));
export default function Study({ filter }) {
  const [h, setH] = useState('3'), rank = [...M].sort((a, b) => a['wape' + h] - b['wape' + h]), top = Math.round(so.lost_top10 * 100);
  return <article>
    <section className="field"><div className="in"><h1>说好的 95%，为什么到手只有 {pc(b95.fill)}</h1><p className="sub big">一家英国礼品网店两年的真实交易，{nf(m.pool)} 件长期在售的商品。用前 90 周定好所有参数，再到最后 16 周旺季里逐周补货，看看教科书的安全库存公式到底管不管用。</p>
      <dl className="figs"><div><dt>清洗后的交易行</dt><dd><Num to={m.clean} /></dd></div><div><dt>没缺货的商品周</dt><dd><Num to={b95.nostock * 100} d={1} s="%" /></dd></div><div><dt>满足的需求</dt><dd><Num to={b95.fill * 100} d={1} s="%" /></dd></div><div><dt>不设安全库存时</dt><dd><Num to={b0.fill * 100} d={1} s="%" /></dd></div></dl></div></section>
    <section className="tint"><div className="in"><h2>缺货不多，但专挑需求暴增的时候缺</h2><p>公式没有失灵：{pc(b95.nostock)} 的商品周确实没缺货。问题在剩下的那些周。缺货当周的需求，中位数是这件商品平时的 <b>{so.median_ratio.toFixed(1)} 倍</b>。</p>
      <div className="pair"><figure><Hundred on={10} label="100 个缺货的商品周中的 10 个" /><figcaption>缺得最多的 10% 商品周</figcaption></figure><figure><Hundred on={top} label={`流失件数的 ${top}%`} /><figcaption>造成了 {top}% 的流失件数</figcaption></figure></div>
      <p>所以对外承诺前，先说清楚是“不缺货的把握”还是“满足多少需求”。大单是重要原因，但不是全部：这 10% 的商品周里，最大一张订单占当周销量的 {pc(so.top_big, 0)}（中位数），去掉它之后仍有 {pc(so.top_still, 0)} 会缺货。提前和批发客户确认数量能缓解一部分，剩下的要靠库存。</p></div></section>
    <section className="in"><h2>多备货有用，但越来越贵</h2><p>从不设安全库存到 95%，平均库存从 {wan(b0.inv)} 加到 {wan(b95.inv)}，满足率从 {pc(b0.fill)} 升到 {pc(b95.fill)}。再到 99%，库存还要多 {pc(b99.inv / b95.inv - 1, 0)}，满足率只多 {((b99.fill - b95.fill) * 100).toFixed(1)} 个百分点。</p>
      <p>换用梯度提升，满足 80%、90%、95% 需求时，库存分别比指数平滑少 {save(.8)}、{save(.9)}、{save(.95)}。库存金额相同时，满足率高 {(ge.diff * 100).toFixed(1)} 个百分点（95% 区间 {(ge.ci[0] * 100).toFixed(1)}～{(ge.ci[1] * 100).toFixed(1)}）。</p>
      <Curve cs={['ses', 'season', 'gbm'].map(k => ({ k, p: curveOf(k, 2) }))} pt={{ k: 'ses', x: b95.inv, y: b95.fill }} text={`95% → ${pc(b95.fill)}`} label="三种预测方法的库存与满足率" /></section>
    <section className="in"><h2>误差最小，不等于可以直接照着订货</h2><p>按绝对误差训练的梯度提升，单周误差最低（{pc(ab.wape1)}），代价是总量少报 {pc(-ab.bias1, 0)}。直接照它的 3 周预测订货，只能满足 {pc(I.abs[0].fill)} 的需求。但安全库存若按它自己的误差来定，低估会被补回来：同样的库存金额，它满足 {pc(ea.got.fill)}，按均值训练的版本满足 {pc(ge.got.fill)}，几乎没有差别。</p>
      <Seg aria-label="预测跨度" value={h} onChange={setH} items={[{ value: '1', label: '未来 1 周' }, { value: '3', label: '未来 3 周累计' }]} />
      <div className="two"><div><h3>误差（越短越好）<Term w="误差" /></h3><Bars hot={ab.method} rows={rank.map(r => [r.method, r['wape' + h], pc(r['wape' + h])])} /></div><div><h3>偏差（左为低估，右为高估）</h3><Bias hot={ab.method} rows={rank.map(r => [r.method, r['bias' + h]])} /></div></div>
      <details><summary>按商品类别看误差</summary><div className="scroll"><table><thead><tr>{['方法', 'A', 'B', 'C', 'X', 'Y', 'Z', '验证期'].map(x => <th key={x}>{x}</th>)}</tr></thead><tbody>{M.map(r => <tr key={r.method}><td>{r.method}</td>{['A', 'B', 'C', 'X', 'Y', 'Z'].map(k => <td key={k}>{pc(r['w_' + k], 0)}</td>)}<td>{pc(r.val3, 0)}</td></tr>)}</tbody></table></div><p className="note">未来 3 周累计需求的 WAPE。X 类只有 1 件商品，仅供参考。</p></details>
      <p className="note">验证期（第 50～89 周）里季节指数平滑好于梯度提升，测试期次序反过来。只有两年数据，方法排名并不稳固。</p></section>
    <section className="tint"><div className="in"><h2>给 A 类更高的服务水平，没有更划算</h2><p>常见做法是 A 类 98%、B 类 95%、C 类 90%。花同样多的库存，和全部统一到 {pc(gc.uniform_level)} 相比，按金额算的满足率反而低 {(-gc.diff * 100).toFixed(2)} 个百分点（区间 {(gc.ci[0] * 100).toFixed(2)}～{(gc.ci[1] * 100).toFixed(2)}）。</p>
      <div className="scroll"><table><thead><tr><th>金额满足率</th><th>A 类</th><th>B 类</th><th>C 类</th><th>合计</th></tr></thead><tbody>{[['统一', 'uniform'], ['分级', 'graded']].map(([n, k]) => <tr key={k}><td>{n}</td>{['A', 'B', 'C'].map(c => <td key={c}>{pc(gc.by[c][k].fill_val)}</td>)}<td className="big">{pc(gc[k].fill_val, 2)}</td></tr>)}</tbody></table></div>
      <p>差距很小。ABC 分级适合用来安排谁多盘点、谁交给系统，不必指望它省库存。如果 A 类缺货的代价远高于售价，结论可能不同。</p></div></section>
    <section className="in"><h2>数据从哪来，怎么洗的</h2><p>原始 {nf(m.raw)} 行，保留 {nf(m.clean)} 行（{pc(m.clean / m.raw)}）。两张年度表在 2010 年 12 月初重叠，直接拼接会重复计算 {nf(m.recon[1].n)} 行。</p>
      <div className="two"><div><h3>剔除的行</h3><Bars hot={m.recon[1].reason.slice(2)} rows={m.recon.slice(1).map(r => [r.reason.slice(2), r.n, nf(r.n)])} /><p className="note">同一张表内另有 {nf(m.within_dups)} 行内容完全相同，无法判断是否重复录入，予以保留。</p></div>
        <div><h3>商品分类（点一格查看）</h3><div className="matrix"><span /><span>X 平稳</span><span>Y 波动</span><span>Z 剧烈</span>{['A', 'B', 'C'].flatMap(a => [<span key={a}><b>{a}</b></span>, ...['X', 'Y', 'Z'].map(x => { const v = by[a + x] || { n: 0, r: 0 }; return <button key={a + x} disabled={!v.n} style={{ '--k': Math.round(v.n / NM * 60) + '%' }} aria-label={`${a + x} 类 ${v.n} 件商品`} onClick={() => filter(a, x)}><b>{v.n}</b><span>销售额 {pc(v.r / RT, 0)}</span></button>; })])}</div><p className="note">A 占前 80% 销售额，B 到 95%，C 其余。波动按变异系数 0.5 和 1.0 划分，{pc(DB.sku.filter(s => s.x === 'Z').length / m.pool, 0)} 的商品落在 Z，这组通用阈值在这里几乎不起作用。</p></div></div>
      <h3>全店每周销量（件）</h3><Lines xs={[...Array(106).keys()]} series={[{ n: '销量', c: 'var(--red)', y: DB.total.qty }]} split={90} label="全店每周销量" k="tot" /></section>
    <section className="in prose"><h2>怎么算的</h2><ul><li>商品：前 90 周里至少 51 周有销量的 {nf(m.pool)} 件。选品、分类、参数、安全库存都只用前 90 周。</li><li>预测：每周末滚动更新。平滑系数在第 50～89 周选出，指数平滑 {DB.params.alpha}，季节指数平滑 {DB.params.alpha_season}。</li><li>补货：目标水平 = 未来（提前期 + 1）周需求预测 + z × 同跨度累计误差的均方根。缺货按流失处理，计分前先预热 12 周。</li><li>若改用教材常见的“一周误差 × √周数”，同样标称 95%，满足率会从 {pc(b95.fill)} 掉到 {pc(I.sqrt.fill)}。</li></ul>
      <h2>用之前要知道</h2><ul><li>测试期只有 16 周，全在圣诞旺季，入选商品的周均销量比前 40 周高 {pc(DB.params.lift, 0)}。结论不能直接推到淡季。</li><li>入选商品只占测试期销售额的 {pc(m.test_rev_share, 0)}。2010 年 12 月以后首次出现的新品占 {pc(m.test_rev_new, 0)}，需要另外的方法。</li><li>数据只有销量，看不到当时是否缺货，真实需求可能更高。</li><li>整套方法只在这一家店上检验过。换到别的店，参数会用那家店的数据重新算，但效果要用“我的数据”里的考试来确认。</li><li>没有成本和供货记录。提前期是假设值，库存金额按售价折算。</li><li>取消单整单剔除，没有冲减原订单。最后一周只到周五，销量偏低。</li></ul></section></article>;
}
