import { nf, pc } from './lib.js';
import { Term } from './Help.jsx';
const Dot = ({ d, x }) => { const out = x < d, r = out ? 5.4 * Math.sqrt(x / d) : 7; return <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r={r} />{out && <circle cx="8" cy="8" r="7" className="o" />}</svg>; };
export const Weeks = ({ wk, label, big }) => <span className={big ? 'weeks big' : 'weeks'} role="img" aria-label={label}>{wk.map((w, i) => <Dot key={i} d={w[0]} x={w[1]} />)}</span>;
const date = k => new Date(k * 864e5).toISOString().slice(0, 10);
export function verdict(b) {
  const c = b.cur, N = b.items * b.K, tol = Math.max(.03, 2 * Math.sqrt(c.p * (1 - c.p) / N)), gap = c.nostock - c.p;
  return { N, k: gap < -tol ? 'low' : gap > tol ? 'high' : 'ok', t: gap < -tol ? '没达到你设的把握' : gap > tol ? '比你设的更稳，货可能备多了' : '和你设的把握差不多' };
}
export default function Exam({ b, setP }) {
  if (b.why) return <section className="exam"><h2>4. 先考考它：在你店里准不准</h2><p>你的记录有 {b.n} 周，还不够考。每件商品至少要有大约 {b.need} 周的记录，才能一部分用来学、一部分用来考。现在的建议订货只能当参考。</p></section>;
  const c = b.cur, v = verdict(b), rows = [...c.per].sort((x, y) => y.out - x.out || x.sold / (x.dem || 1) - y.sold / (y.dem || 1)).slice(0, 12), miss = c.per.reduce((s, x) => s + x.out, 0);
  return <section className="exam" id="exam"><h2>4. 先考考它：在你店里准不准</h2>
    <p>我们把你最近 <b>{b.K} 周</b>（{date(b.start)} 起）的销量藏起来，只用更早的记录学，再假装每周照它订货，最后和真实销量对答案。</p>
    <p className={'mark ' + v.k}><b>{pc(c.nostock)}</b> 的商品周没断货，你设的是 {Math.round(c.p * 100)}%。<strong>{v.t}。</strong></p>
    <p>顾客要 100 件，它能交出 <b>{(c.fill * 100).toFixed(0)} 件</b>。一共考了 {nf(b.items)} 件商品 × {b.K} 周 = {nf(v.N)} 个商品周，断货 {nf(miss)} 次。{Math.abs(b.lift) >= .1 && `这几周的销量比之前平均${b.lift > 0 ? '高' : '低'} ${pc(Math.abs(b.lift), 0)}，${b.lift > 0 ? '它事先不知道，所以更容易断货。' : '旺季时的表现可能不一样。'}`}{v.N < 200 && '题目不多，分数会有偶然性。'}</p>
    <div className="scroll"><table className="grid"><caption>{b.items > 12 ? '断货最多的 12 件商品' : '每件商品考得怎样'}：一个圆点是一周，空心是断货，右边是满足的需求</caption><tbody>{rows.map(r => <tr key={r.id}><th scope="row">{r.id}</th><td><Weeks wk={r.wk} label={`${b.K} 周里断货 ${r.out} 周`} /></td><td>{r.dem ? pc(r.sold / r.dem, 0) : '无需求'}</td></tr>)}</tbody></table></div>
    <h3>如果当时换一个把握<Term w="服务水平" /></h3><div className="scroll"><table><thead><tr><th>把握</th><th>没断货</th><th>满足需求</th><th>平均库存件数</th></tr></thead><tbody>{b.levels.map(l => <tr key={l.p}><td>{l.p === c.p ? <b>{Math.round(l.p * 100)}%（现在）</b> : <button className="btn" onClick={() => setP(l.p)}>改用 {Math.round(l.p * 100)}%</button>}</td><td>{pc(l.nostock)}</td><td>{pc(l.fill)}</td><td>{nf(l.inv)}</td></tr>)}</tbody></table></div>
    <p className="note">过去考得好，不保证以后一样好。{b.skipped > 0 && `另有 ${nf(b.skipped)} 件商品历史太短，没有参加考试。`}断货按卖不出去计算，不补单。</p></section>;
}
