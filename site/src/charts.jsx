import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { gsap, motionOK, COLOR, DASH, NAME, day, nf, pc, wan } from './lib.js';

export function useWidth() {
  const ref = useRef(null), [w, setW] = useState(0);
  useLayoutEffect(() => { const el = ref.current, f = () => setW(el.clientWidth); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, []);
  return [ref, w];
}
const nice = mx => { const p = 10 ** Math.floor(Math.log10(mx || 1)); return [1, 2, 2.5, 5, 10].map(k => k * p).find(k => mx / k <= 4) || p * 10; };
const path = p => p.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('');
export const Legend = ({ items }) => <div className="legend">{items.map(s => <span key={s.n}><i style={{ borderColor: s.c, borderTopStyle: s.dash ? 'dashed' : 'solid' }} />{s.n}</span>)}</div>;
const Tip = ({ x, w, children }) => <div className="tip" style={x > w / 2 ? { right: w - x + 12 } : { left: x + 12 }}>{children}</div>;

// 周序列折线。series: {n, c, dash, y[]}
export function Lines({ xs, series, split, h = 250, label, k, lamps }) {
  const [ref, w] = useWidth(), [hi, setHi] = useState(null), clip = useRef(null);
  const l = 50, r = lamps ? 16 : 8, t = lamps ? 56 : 12, b = 26, mx = Math.max(1, ...series.flatMap(s => s.y.filter(v => v != null))), sp = nice(mx), top = Math.ceil(mx / sp) * sp;
  const X = v => l + (v - xs[0]) / (xs.at(-1) - xs[0]) * (w - l - r), Y = v => h - b - v / top * (h - t - b);
  useLayoutEffect(() => { if (!w || !motionOK()) return; const c = gsap.fromTo(clip.current, { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: .6, clearProps: 'clipPath' }); return () => c.revert(); }, [k, !!w]);
  const seg = y => { let P = '', s = []; xs.forEach((v, i) => { if (y[i] == null) { P += path(s); s = []; } else s.push([X(v), Y(y[i])]); }); return P + path(s); };
  const n = Math.max(2, Math.floor((w - l) / 110)), ticks = [...Array(n)].map((_, i) => Math.round(xs[0] + (xs.at(-1) - xs[0]) * i / (n - 1)));
  const move = e => { const i = Math.round((e.clientX - ref.current.getBoundingClientRect().left - l) / (w - l - r) * (xs.length - 1)); setHi(Math.max(0, Math.min(xs.length - 1, i))); };
  return <div className="chart" ref={ref} style={{ height: h }}>{w > 0 && <svg width={w} height={h} role="img" aria-label={label} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHi(null)}>
    {split != null && <><rect x={X(split - .5)} y={t} width={w - r - X(split - .5)} height={h - t - b} fill="var(--tint)" /><text x={X(split) + 3} y={t + 14}>测试期</text></>}
    {[...Array(Math.round(top / sp) + 1)].map((_, i) => <g key={i}><line x1={l} x2={w - r} y1={Y(i * sp)} y2={Y(i * sp)} stroke="var(--line)" /><text x={l - 7} y={Y(i * sp) + 4} textAnchor="end">{i * sp >= 1e4 ? i * sp / 1e4 + '万' : nf(i * sp)}</text></g>)}
    {ticks.map((v, i) => <text key={i} x={X(v)} y={h - 6} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>{day(v).slice(2, 7)}</text>)}
    {lamps?.map((v, i) => <circle key={i} className={v < 1 ? 'd1' : 'd0'} cx={X(xs[i])} cy={20} r={Math.min(w / 40, v < 1 ? 5 + 7 * Math.sqrt(1 - v) : 3.4)} />)}
    <g ref={clip}>{series.map(s => <path key={s.n} d={seg(s.y)} fill="none" stroke={s.c} strokeWidth="2" strokeLinejoin="round" strokeDasharray={s.dash} />)}</g>
    {hi != null && <line x1={X(xs[hi])} x2={X(xs[hi])} y1={t} y2={h - b} stroke="var(--ink)" />}
  </svg>}{hi != null && <Tip x={X(xs[hi])} w={w}><b>{day(xs[hi])} 当周</b>{series.filter(s => s.y[hi] != null).map(s => <div key={s.n}>{s.n}：{nf(s.y[hi])}</div>)}</Tip>}</div>;
}

const at = (p, x) => { if (x <= p[0][0]) return p[0][1]; const i = p.findIndex(q => q[0] >= x); if (i < 0) return p.at(-1)[1]; const [a, b] = [p[i - 1], p[i]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0] || 1); };
// 库存—满足率曲线。pt 变化时圆点沿曲线移动
export function Curve({ cs, pt, h = 340, label, text }) {
  const [ref, w] = useWidth(), [hx, setHx] = useState(null), g = useRef(null), pos = useRef(null), tw = useRef(null);
  const l = 46, r = 14, t = 14, b = 44, all = [...cs.flatMap(c => c.p), [pt.x, pt.y]], mx = Math.max(...all.map(p => p[0])) * 1.03, y0 = Math.floor(Math.min(...all.map(p => p[1])) * 20) / 20;
  const X = v => l + v / mx * (w - l - r), Y = v => h - b - (v - y0) / (1 - y0) * (h - t - b), sx = nice(mx), line = cs.find(c => c.k === pt.k)?.p;
  const place = () => g.current?.setAttribute('transform', `translate(${X(pos.current.x)} ${Y(pos.current.y)})`);
  useLayoutEffect(() => {
    if (!w) return; tw.current?.kill(); const from = pos.current;
    if (!from || !line || !motionOK()) { pos.current = { x: pt.x, y: pt.y }; place(); return; }
    const a = { ...from }, da = a.y - at(line, a.x), db = pt.y - at(line, pt.x), o = { t: 0 }; place();
    tw.current = gsap.to(o, { t: 1, duration: .4, onUpdate() { const x = a.x + (pt.x - a.x) * o.t; pos.current = { x, y: at(line, x) + da + (db - da) * o.t }; place(); } });
  }, [pt.x, pt.y, pt.k, w, mx, y0]);
  useEffect(() => () => tw.current?.kill(), []);
  const right = X(pt.x) > w * .6, hv = hx == null ? null : (hx - l) / (w - l - r) * mx, move = e => { const x = e.clientX - ref.current.getBoundingClientRect().left; setHx(x > l && x < w - r ? x : null); };
  return <><div className="chart" ref={ref} style={{ height: h }}>{w > 0 && <svg width={w} height={h} role="img" aria-label={label} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHx(null)}>
    {[...Array(Math.round((1 - y0) * 20) + 1)].map((_, i) => { const v = y0 + i * .05; return (1 - y0 < .45 || i % 2 === 0) && <g key={i}><line x1={l} x2={w - r} y1={Y(v)} y2={Y(v)} stroke="var(--line)" /><text x={l - 7} y={Y(v) + 4} textAnchor="end">{Math.round(v * 100)}%</text></g>; })}
    {[...Array(Math.floor(mx / sx) + 1)].map((_, i) => <text key={i} x={X(i * sx)} y={h - 24} textAnchor="middle">{i * sx / 1e4}</text>)}<text x={w - r} y={h - 5} textAnchor="end">平均库存（万英镑）→</text>
    {cs.map(c => <path key={c.k} d={path(c.p.map(p => [X(p[0]), Y(p[1])]))} fill="none" stroke={COLOR[c.k]} strokeWidth="2.5" strokeDasharray={DASH[c.k]} />)}
    {hv != null && <line x1={hx} x2={hx} y1={t} y2={h - b} stroke="var(--ink)" />}
    <g ref={g}><circle r="9" fill={COLOR[pt.k]} stroke="var(--bg)" strokeWidth="3" /><text className="b" x={right ? -14 : 14} y="24" textAnchor={right ? 'end' : 'start'}>{text}</text></g>
  </svg>}{hv != null && <Tip x={hx} w={w}><b>库存 {wan(hv)}</b>{cs.map(c => <div key={c.k}>{NAME[c.k]}：{hv < c.p[0][0] || hv > c.p.at(-1)[0] ? '—' : '满足 ' + pc(at(c.p, hv))}</div>)}</Tip>}</div>
  <Legend items={cs.map(c => ({ n: NAME[c.k], c: COLOR[c.k], dash: DASH[c.k] }))} /></>;
}
export const Bars = ({ rows, hot }) => { const mx = Math.max(...rows.map(r => r[1])); return <div className="bars">{rows.map(([n, v, t]) => <div key={n} className={hot === n ? 'hot' : ''}><span>{n}</span><i><b style={{ width: v / mx * 100 + '%' }} /></i><span>{t}</span></div>)}</div>; };
export const Bias = ({ rows, hot }) => { const mx = Math.max(...rows.map(r => Math.abs(r[1]))); return <div className="bars bias">{rows.map(([n, v]) => { const p = Math.abs(v) / mx * 50; return <div key={n} className={hot === n ? 'hot' : ''}><span>{n}</span><i><b style={{ width: p + '%', left: (v < 0 ? 50 - p : 50) + '%' }} /></i><span>{v > 0 ? '+' : ''}{pc(v)}</span></div>; })}</div>; };
