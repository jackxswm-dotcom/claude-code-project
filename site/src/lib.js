import DB from './db.json';
import { Z, parseD, fit, simAll } from './model.gen.js';
import gsap from 'gsap';
export { DB };
export const D = parseD(DB.d);
export const S0 = { model: 'ses', L: 2, mode: 'u', u: 95, A: 98, B: 95, C: 90 };
export const NAME = { ses: '指数平滑', season: '季节指数平滑', gbm: '梯度提升' };
export const COLOR = { ses: 'var(--gray)', season: 'var(--blue)', gbm: 'var(--red)' };
export const DASH = { ses: '6 4', season: '', gbm: '' };
export const pc = (v, n = 1) => (v * 100).toFixed(n) + '%';
export const nf = v => Math.round(v).toLocaleString('en-US');
export const wan = v => '£' + (v / 1e4).toFixed(1) + ' 万';
export const day = k => new Date(Date.UTC(2009, 10, 30) + k * 6048e5).toISOString().slice(0, 10);   // 固定的历史周次，与访问者时区无关
export const levels = st => (st.mode === 'u' ? { A: st.u, B: st.u, C: st.u } : { A: st.A, B: st.B, C: st.C });
export const zOf = st => { const l = levels(st); return { A: Z(l.A / 100), B: Z(l.B / 100), C: Z(l.C / 100) }; };
const fc = {}, cc = {};
export const fits = (m, L) => (fc[m + L] ??= D.map((_, i) => fit(DB, D, i, m, L)));
const sc = new Map();
export const simulate = st => { const k = [st.model, st.L, ...Object.values(levels(st))].join(); if (!sc.has(k)) { if (sc.size > 40) sc.clear(); sc.set(k, simAll(DB, D, fits(st.model, st.L), zOf(st), st.L)); } return sc.get(k); };
// 梯度提升的数据在网页末尾，下载完才可用
export const gbReady = new Promise(ok => { const f = () => { try { DB.gb = JSON.parse(document.getElementById('gb').textContent); ok(true); } catch { ok(false); } }; document.readyState === 'loading' ? addEventListener('DOMContentLoaded', f) : f(); });
export const cn = { ses: '指数平滑', season: '季节指数平滑', gbm: '梯度提升' };
export const curveOf = (m, L) => (cc[m + L] ??= L === 2 ? DB.inv.curve.filter(r => r.method === cn[m]).map(r => [r.inv, r.fill])
  : [0, .2, .4, .8, 1.2, 1.6, 2, 2.5, 3, 3.6].map(z => { const g = simAll(DB, D, fits(m, L), { A: z, B: z, C: z }, L).g.all; return [g.val, g.fill]; }));
export const base = (k, l) => DB.inv.base.find(r => r.method === k && r.level === l);
export const BASE = simulate(S0).g.all, BASEOUT = simulate(S0).per.filter(r => r.sold < r.dem).length;
// 动画只在页面可见、且访问者没有要求减少动态效果时播放
export const motionOK = () => document.visibilityState === 'visible' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
gsap.defaults({ duration: .45, ease: 'power2.out' });
export { gsap };
