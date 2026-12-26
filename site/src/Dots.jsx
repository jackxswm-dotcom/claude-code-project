import { useEffect, useRef } from 'react';
import { useWidth } from './charts.jsx';
import { gsap, motionOK } from './lib.js';
const lerp = (a, b, t) => a + (b - a) * t;
// 冲孔板：一个孔一种商品。h=1 表示测试期缺过货，变成橙色，越大缺得越多
export default function Dots({ ids, per, picked, onPick, label, wave, intro, name }) {
  const [ref, w] = useWidth(), cv = useRef(null), cur = useRef(null), tw = useRef(null), geo = useRef(null), sel = useRef(picked); sel.current = picked;
  const small = typeof innerWidth === 'number' && innerWidth <= 860, cols = Math.max(12, Math.round(w / (small ? 15.5 : 16))), cell = w / cols || 16, rows = Math.ceil(ids.length / cols), H = Math.ceil(rows * cell);
  const draw = () => {
    const el = cv.current; if (!el || !cur.current || !geo.current) return; const { cell, cols, w, H } = geo.current, x = el.getContext('2d'), k = Math.min(devicePixelRatio || 1, 2);
    if (el.width !== Math.round(w * k) || el.height !== Math.round(H * k)) { el.width = Math.round(w * k); el.height = Math.round(H * k); }
    x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, H); const cs = getComputedStyle(el), hole = cs.color, acc = cs.borderTopColor, ink = cs.borderBottomColor, { f, h, s } = cur.current;
    for (const pass of [0, 1]) { x.fillStyle = pass ? acc : hole; ids.forEach((id, i) => {
      const cx = (i % cols + .5) * cell, cy = (Math.floor(i / cols) + .5) * cell, r = pass ? cell * (.18 + .3 * (1 - f[i]) ** .6) * h[i] : cell * .16 * (1 - h[i]); if (r * s[i] < .15) return;
      x.beginPath(); x.arc(cx, cy, r * s[i], 0, 7); x.fill(); }); }
    const q = ids.indexOf(sel.current); if (q >= 0) { x.strokeStyle = ink; x.lineWidth = 1.5; x.strokeRect((q % cols) * cell + .75, Math.floor(q / cols) * cell + .75, cell - 1.5, cell - 1.5); }
  };
  geo.current = w ? { cell, cols, w, H } : null;
  useEffect(() => { if (!w) return;                       // 目标变化：从眼前的样子过渡过去
    const n = ids.length, F = ids.map(i => (per[i].dem ? per[i].sold / per[i].dem : 1)), Hh = ids.map(i => (per[i].sold < per[i].dem ? 1 : 0)), first = !cur.current;
    tw.current?.kill(); if (!first) intro?.end(); if (first) cur.current = { f: Float32Array.from(F), h: new Float32Array(n), s: new Float32Array(n) };
    const a = { f: cur.current.f.slice(), h: cur.current.h.slice(), s: cur.current.s.slice() }, o = { t: 0 }, W = wave ? .5 : 0;
    const step = () => { for (let i = 0; i < n; i++) { const t = Math.max(0, Math.min(1, o.t * (1 + W) - W * i / n)); cur.current.f[i] = lerp(a.f[i], F[i], t); cur.current.h[i] = lerp(a.h[i], Hh[i], t); cur.current.s[i] = lerp(a.s[i], 1, t); } draw(); };
    if (!motionOK() || (first && (!intro || intro.skip))) { o.t = 1; step(); return; }
    if (first) { cur.current.h.fill(0); intro.add(name, (p, q) => { for (let i = 0; i < n; i++) { cur.current.s[i] = Math.max(0, Math.min(1, p * 1.7 - .7 * i / n)); cur.current.h[i] = Hh[i] * Math.max(0, Math.min(1, q * 1.6 - .6 * i / n)); } draw(); }); return; }
    tw.current = gsap.to(o, { t: 1, duration: wave ? .6 : .25, ease: 'power1.out', onUpdate: step });
  }, [per, !!w]);
  useEffect(draw, [w, picked]);
  useEffect(() => { const m = matchMedia('(prefers-color-scheme: dark)'), f = () => draw(), mo = new MutationObserver(f); m.addEventListener('change', f); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); return () => { m.removeEventListener('change', f); mo.disconnect(); tw.current?.kill(); }; }, []);
  const hit = e => { const b = cv.current.getBoundingClientRect(), row = Math.max(0, Math.min(rows - 1, Math.floor((e.clientY - b.top) / cell))), col = Math.max(0, Math.min(cols - 1, Math.floor((e.clientX - b.left) / cell))); return ids[Math.min(ids.length - 1, row * cols + col)]; };
  const key = e => { const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key]; if (!d) return; e.preventDefault(); const i = ids.indexOf(picked); onPick(ids[Math.max(0, Math.min(ids.length - 1, (i < 0 ? 0 : i + d)))], true); };
  return <div ref={ref} className="dots" style={{ height: H || 380 }}><canvas ref={cv} role="application" tabIndex={0} aria-label={label} style={{ width: '100%', height: '100%' }} onPointerMove={e => e.pointerType === 'mouse' && onPick(hit(e))} onClick={e => onPick(hit(e), true)} onKeyDown={key} /></div>;
}
