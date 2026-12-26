import { useEffect, useRef } from 'react';
import { useWidth } from './charts.jsx';
import { gsap, motionOK } from './lib.js';
const lerp = (a, b, t) => a + (b - a) * t;
// 一个商品一个圆点。hollow=1 表示测试期缺过货，实心部分的面积 = 需求满足率
export default function Dots({ ids, per, picked, onPick, label, wave }) {
  const [ref, w] = useWidth(), cv = useRef(null), cur = useRef(null), tw = useRef(null), geo = useRef(null), sel = useRef(picked); sel.current = picked;
  const cell = w < 340 ? 14.6 : Math.max(14, Math.min(19, w / 24)), cols = Math.max(8, Math.floor((w - cell / 2) / cell)), rows = Math.ceil(ids.length / cols), H = Math.ceil(rows * cell * .88 + cell * .3);
  const draw = () => {
    const el = cv.current; if (!el || !cur.current || !geo.current) return; const { cell, cols, w, H } = geo.current, x = el.getContext('2d'), k = Math.min(devicePixelRatio || 1, 2), R = cell * .37;
    if (el.width !== Math.round(w * k) || el.height !== Math.round(H * k)) { el.width = Math.round(w * k); el.height = Math.round(H * k); }
    x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, H); const c = getComputedStyle(el).color; x.fillStyle = x.strokeStyle = c; x.lineWidth = 1.4;
    const { f, h, s } = cur.current;
    ids.forEach((id, i) => {
      const row = Math.floor(i / cols), cx = (i % cols + .5 + (row % 2 ? .5 : 0)) * cell, cy = row * cell * .88 + cell * .55, z = s[i]; if (z <= .01) return;
      const r = lerp(R, (R - 2.4) * Math.sqrt(f[i]), h[i]) * z; if (r > .2) { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); }
      if (h[i] > .02) { x.globalAlpha = h[i] * .85; x.beginPath(); x.arc(cx, cy, (R - .5) * z, 0, 7); x.stroke(); x.globalAlpha = 1; }
      if (id === sel.current) { x.lineWidth = 2.4; x.beginPath(); x.arc(cx, cy, R + 3, 0, 7); x.stroke(); x.lineWidth = 1.4; }
    });
  };
  geo.current = w ? { cell, cols, w, H } : null;
  useEffect(() => { if (!w) return;                       // 目标变化：从眼前的样子过渡过去
    const n = ids.length, F = ids.map(i => (per[i].dem ? per[i].sold / per[i].dem : 1)), Hh = ids.map(i => (per[i].sold < per[i].dem ? 1 : 0)), first = !cur.current;
    tw.current?.kill(); if (first) cur.current = { f: Float32Array.from(F), h: new Float32Array(n), s: new Float32Array(n) };
    const a = { f: cur.current.f.slice(), h: cur.current.h.slice(), s: cur.current.s.slice() }, o = { t: 0 }, W = first ? .7 : wave ? .5 : 0;
    const step = () => { for (let i = 0; i < n; i++) { const t = Math.max(0, Math.min(1, o.t * (1 + W) - W * i / n)); cur.current.f[i] = lerp(a.f[i], F[i], t); cur.current.h[i] = lerp(a.h[i], Hh[i], t); cur.current.s[i] = lerp(a.s[i], 1, t); } draw(); };
    if (!motionOK()) { o.t = 1; step(); return; }
    tw.current = gsap.to(o, { t: 1, duration: first ? .9 : wave ? .6 : .25, ease: 'power1.out', onUpdate: step });
  }, [per, !!w]);
  useEffect(draw, [w, picked]);
  useEffect(() => { const m = matchMedia('(prefers-color-scheme: dark)'), f = () => draw(), mo = new MutationObserver(f); m.addEventListener('change', f); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); return () => { m.removeEventListener('change', f); mo.disconnect(); tw.current?.kill(); }; }, []);
  const hit = e => { const b = cv.current.getBoundingClientRect(), row = Math.max(0, Math.min(rows - 1, Math.floor((e.clientY - b.top - cell * .11) / (cell * .88)))), col = Math.max(0, Math.min(cols - 1, Math.floor((e.clientX - b.left) / cell - (row % 2 ? .5 : 0)))); return ids[Math.min(ids.length - 1, row * cols + col)]; };
  const key = e => { const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key]; if (!d) return; e.preventDefault(); const i = ids.indexOf(picked); onPick(ids[Math.max(0, Math.min(ids.length - 1, (i < 0 ? 0 : i + d)))], true); };
  return <div ref={ref} className="dots" style={{ height: H || 380 }}><canvas ref={cv} role="application" tabIndex={0} aria-label={label} style={{ width: '100%', height: '100%' }} onPointerMove={e => e.pointerType === 'mouse' && onPick(hit(e))} onClick={e => onPick(hit(e), true)} onKeyDown={key} /></div>;
}
