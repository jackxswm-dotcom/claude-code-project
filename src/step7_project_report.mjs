// 生成项目报告 report/项目报告.pdf：开发历程、功能、理论、数据。
// 先跑完 step1～step5 和 `node site/build.mjs`，再运行：NODE_PATH=$(npm root -g) node src/step7_project_report.mjs
// 结果数字读自 results/ 或当场重算；开发过程的数字用 log() 和 CHANGELOG.md 核对，对不上就报错。需要 Playwright、python3（pypdf）和思源黑体。
// 可选：CJK=目录，里面放静态的 NotoSansSC-Regular.ttf 和 NotoSansSC-Bold.ttf，PDF 会内嵌 TrueType 字体，文件更小，各种阅读器里都清楚。
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url';
import * as M from '../site/src/model.gen.js';
const { chromium } = createRequire(import.meta.url)('playwright'), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'report-')), at = (...p) => path.join(ROOT, ...p);
const json = f => JSON.parse(fs.readFileSync(at('results', f))), csv = f => { const [h, ...r] = fs.readFileSync(at('results', f), 'utf8').trim().split(/\r?\n/).map(l => l.split(',')); return r.map(x => Object.fromEntries(h.map((k, i) => [k, x[i]]))); };
const url = f => pathToFileURL(f).href, CH = fs.readFileSync(at('CHANGELOG.md'), 'utf8'), log = t => { if (!CH.includes(t)) throw Error('CHANGELOG.md 里找不到：' + t); };

// —— 数据 ——
const meta = json('meta.json'), par = json('params.json'), inv = json('inventory.json'), bt = json('backtest.json'), DB = json('db.json'), D = M.parseD(DB.d), fcst = csv('forecast_metrics.csv'), week = csv('weekly_total.csv');
const n0 = x => Math.round(x).toLocaleString('en-US'), pc = (x, d = 1) => (x * 100).toFixed(d) + '%', wan = (x, d = 1) => '£' + (x / 1e4).toFixed(d) + ' 万', pp = (x, d = 2) => (x * 100).toFixed(d).replace('-', '−'), day = k => new Date(Date.UTC(2009, 10, 30) + k * 6048e5);
const L = 2, fits = D.map((_, i) => M.fit(DB, D, i, 'ses', L)), LV = [.5, .8, .9, .95, .98, .99];
const sim = Object.fromEntries(LV.map(p => { const z = M.Z(p), r = M.simAll(DB, D, fits, { A: z, B: z, C: z }, L), g = r.g.all; return [p, { ...g, per: r.per, lost: g.dv - g.sv, lostU: g.dem - g.sold, out: r.per.filter(x => x.ok < 1).length }]; }));
for (const p of LV) { const b = inv.base.find(x => x.method === '指数平滑' && x.level === p); if (Math.abs(b.fill - sim[p].fill) > 5e-4 || Math.abs(b.inv - sim[p].val) > 1) throw Error('网站公式和 Python 的结果对不上：' + p); }
const S0 = sim[.5], S = sim[.95], S8 = sim[.8], S99 = sim[.99], so = inv.stockout, gc = inv.grade.test_common, gr = inv.grade.test_reverse, eq = Object.fromEntries(inv.equal_inv.map(x => [x.method, x])), sf = Object.fromEntries(inv.same_fill.map(x => [x.target, x])), save = t => 1 - sf[t]['梯度提升'] / sf[t]['指数平滑'], F = Object.fromEntries(fcst.map(x => [x.method, x]));
const lead = Object.fromEntries(inv.lead.filter(x => x.method === '指数平滑').map(x => [x.L, x])), cut = meta.raw - meta.clean, dup = meta.recon.find(x => x.reason.startsWith('1')).n, cls = k => DB.sku.filter(s => s.a === k).length, X = DB.sku.reduce((o, s) => ((o[s.x] = (o[s.x] || 0) + 1), o), {}), N = DB.sku.length;
const byLoss = S.per.map((x, i) => (x.dem - x.sold) * DB.sku[i].p).sort((a, b) => b - a), top50 = byLoss.slice(0, 50).reduce((a, b) => a + b, 0) / S.lost;
// 例子：蛋糕架第 97 周末的那张订单，毛毡娃娃断货的三周
const one = (id, t) => { const i = DB.sku.findIndex(s => s.id === id), m = fits[i], r = M.simOne(D[i], m, M.Z(.95), L, true), w = r.tr.find(x => x.t === t); return { ...DB.sku[i], i, r, w, d: D[i][t], lv: m.F(t) / (L + 1), prev: m.F(t - 1) / (L + 1), f3: m.F(t), sg: m.sg, ss: M.Z(.95) * m.sg }; };
const ck = one('22423', 96), doll = one('22273', 96), way = ck.w.ip - ck.w.end; if (Math.abs(par.alpha * ck.d + (1 - par.alpha) * ck.prev - ck.lv) > 1e-6 || ck.r.ok !== 1) throw Error('例子的数字对不上');
const dollOut = doll.r.tr.filter(x => x.t >= 90 && x.lost > 0);
const CHECKS = [['网页：点按、拖动、保存、手机尺寸', 74], ['云端登录与存储：在浏览器里操作', 57], ['云端登录与存储：接口和权限', 50], ['自建服务器版：接口和安全', 33], ['数据、公式与报告', 27], ['自建服务器版：在浏览器里操作', 15], ['“先考考它”用 Python 复算', 5]], total = CHECKS.reduce((s, x) => s + x[1], 0);
['接口核对 50 项、浏览器操作 57 项', '网页 74 项、服务器 33 项和 15 项、数据核对 27 项', '考试功能复算 5 项', '网页测试 43 项', '从 5.0 秒降到 2.7 秒', '从 11.9 秒降到 6.5 秒', '要等 2 MB 数据', '最多 0.8 秒', '服务器 21 项、登录流程 11 项', '服务器 30 项、登录流程 11 项', '超过 1.5 秒', '8 秒还没打开', '网页测试 69 项', '网页测试 74 项', '约 0.6 秒', '仍有 53% 会缺货', '从 7 个减到 4 个', '86.6% 和 65.4%', '网页测试 51 项', '网页测试 66 项', '3 组数据逐商品一致', '四步上手引导', '最近 6～16 周'].forEach(log);

// —— 截图 ——
const V = v => url(at('versions', v, v === 'v2.0' ? '需求预测与库存看板.html' : '波点货架.html')), br = await chromium.launch(), text = {};
async function shot(name, href, { w = 1040, h = 640, act, box, scale = 2 } = {}) {
  const x = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, colorScheme: 'light', reducedMotion: 'reduce' }), p = await x.newPage(); await p.addInitScript(() => localStorage.setItem('dots-guide', '1'));
  await p.goto(href); await p.waitForTimeout(1500); const skip = p.getByRole('button', { name: '跳过' }); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(300); }
  if (act) text[name] = await act(p); const clip = box && await p.evaluate(box); await p.screenshot({ path: path.join(TMP, name + '.jpg'), type: 'jpeg', quality: 90, ...(clip ? { clip, fullPage: true } : {}) }); await x.close();
}
const PLATE = `({ x: 0, y: 0, width: innerWidth, height: Math.round(document.querySelector('.plate').getBoundingClientRect().bottom) + 18 })`;
await Promise.all([shot('v20', V('v2.0'), { w: 1280, h: 800, scale: 1.5 }), shot('v30', V('v3.0'), { w: 1280, h: 800, scale: 1.5 }), shot('v41', V('v4.1'), { w: 1280, h: 731, scale: 1.6 }),
  ...['少压货', '均衡', '少断货'].map((t, i) => shot('ph' + i, V('v4.1'), { w: 390, h: 745, act: async p => { await p.getByRole('button', { name: new RegExp(t) }).first().click(); await p.waitForTimeout(700); return p.evaluate(() => document.body.innerText); } })), shot('doll', V('v4.1') + '#product-22273', { w: 1220, h: 700, scale: 1.8, box: PLATE }), shot('mine', V('v4.1') + '#mine', { w: 1180, h: 700, scale: 1.8, box: PLATE }), shot('study', V('v4.1') + '#study', { h: 700, box: PLATE }), shot('help', V('v4.1') + '#help', { h: 700, box: `({ x: 0, y: 0, width: innerWidth, height: 528 })` }),
  shot('exam', V('v4.1') + '#mine', { act: p => p.evaluate(() => document.querySelector('#m-exam').innerText), box: `(() => { const a = document.querySelector('#exam p + *').getBoundingClientRect(), t = document.querySelector('#exam table').getBoundingClientRect(); return { x: a.x - 14, y: a.y + scrollY - 10, width: Math.min(620, innerWidth - a.x), height: t.bottom - a.y + 24 }; })()` })]);
[S8, S, S99].forEach((x, i) => { if (!text['ph' + i].replace(/\s/g, '').includes(pc(x.fill))) throw Error('手机截图和计算结果对不上：' + pc(x.fill)); });
const ex = text.exam.replace(/\s+/g, ' '), exOk = ex.match(/([\d.]+%) 的商品周没断货/)[1], exN = ex.match(/一共考了 (\d+) 件商品 × (\d+) 周 = (\d+) 个商品周，断货 (\d+) 次/); if (!ex.includes('没达到你设的把握')) throw Error('示例店的考试结果变了，正文要跟着改');

// —— 图 ——
const C = { ink: '#15181a', mut: '#565d61', line: '#d3d7d8', plate: '#eef0f0', hole: '#868f92', acc: '#ff4f00', blue: '#2b6190' }, W = 612;
const T = (x, y, s, o = {}) => `<text x="${x}" y="${y}" text-anchor="${o.a || 'start'}" font-size="${o.s || 11.5}" font-weight="${o.b ? 700 : 400}" fill="${o.c || C.mut}">${s}</text>`, ln = (x1, y1, x2, y2, c = C.line, o = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" ${o}/>`;
const svg = (h, label, body, w = W) => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}" style="width:100%;display:block">${body}</svg>`;
const bar = (x, y, w, h, c, r = 4) => `<path d="M${x} ${y}h${w - r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 -${r} ${r}h-${w - r}z" fill="${c}"/>`, col = (x, y, w, h, c, r = 4) => `<path d="M${x} ${y + h}v-${h - r}a${r} ${r} 0 0 1 ${r} -${r}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - r}z" fill="${c}"/>`;
function matrix(cols) { const c = 10, rows = Math.ceil(N / cols); return `<svg viewBox="0 0 ${cols * c} ${rows * c}" role="img" aria-label="${N} 种商品，橙点断过货" style="width:100%;display:block">${S.per.map((x, i) => { const f = x.dem ? x.sold / x.dem : 1, bad = x.sold < x.dem; return `<circle cx="${(i % cols + .5) * c}" cy="${(Math.floor(i / cols) + .5) * c}" r="${(bad ? c * (.18 + .3 * (1 - f) ** .6) : c * .15).toFixed(2)}" fill="${bad ? C.acc : C.hole}"/>`; }).join('')}</svg>`; }
const logo = `<svg viewBox="0 0 18 18" aria-hidden="true">${[3, 9, 15].flatMap(y => [3, 9, 15].map(x => `<circle cx="${x}" cy="${y}" r="${x === 15 && y === 9 ? 2.9 : 1.7}" fill="${x === 15 && y === 9 ? C.acc : C.ink}"/>`)).join('')}</svg>`;
function weekly() {
  const q = Array(106).fill(0); for (const r of week) q[+r.wk] = +r.qty; const l = 44, r = 6, t = 30, h = 184, b = 26, x = k => l + (W - l - r) * k / 105, y = v => h - b - (h - b - t) * v / 25e4, pts = q.map((v, k) => `${x(k).toFixed(1)} ${y(v).toFixed(1)}`).join('L');
  const ticks = ['2010-01', '2010-07', '2011-01', '2011-07'].map(s => { const k = Math.round((Date.parse(s + '-01') - +day(0)) / 6048e5); return ln(x(k), h - b, x(k), h - b + 4, C.mut) + T(x(k), h - 8, s.replace('-0', ' 年 ') + ' 月', { a: 'middle' }); }).join('');
  return svg(h, '全部商品的周销量', `<rect x="${x(90)}" y="${t - 26}" width="${x(105) - x(90)}" height="${h - b - t + 26}" fill="#dfe3e3"/>` + [0, 1e5, 2e5].map(v => ln(l, y(v), W - r, y(v), v ? C.line : C.mut) + T(l - 7, y(v) + 4, v ? v / 1e4 + ' 万' : '0', { a: 'end' })).join('') + `<path d="M${x(0)} ${y(0)}L${pts}L${x(105)} ${y(0)}Z" fill="${C.ink}" opacity=".07"/><path d="M${pts}" fill="none" stroke="${C.ink}" stroke-width="1.6" stroke-linejoin="round"/>` + ticks + T(l + 6, t - 12, '前 90 周：学习，定好全部参数', { b: 1, c: C.ink }) + T(x(105) - 6, t - 12, '后 16 周：考试', { b: 1, c: C.ink, a: 'end' }) + T(x(4) + 6, y(0) - 6, '圣诞停业', { s: 10.5 }) + T(x(56) + 6, y(0) - 6, '圣诞停业', { s: 10.5 }));
}
function trade() {
  const h = 214, b = 40, t = 46, pw = 286, gap = W - 2 * pw, y = v => h - b - (h - b - t) * v / 8e5, step = pw / LV.length, bw = 24;
  const panel = (ox, name, k, c) => T(ox, 14, name, { b: 1, c: C.ink, s: 12.5 }) + `<rect x="${ox + step * 3 + 2}" y="26" width="${step - 4}" height="${h - 30}" fill="#dfe3e3" rx="3"/>` + LV.map((p, i) => { const v = sim[p][k], X = ox + step * (i + .5); return col(X - bw / 2, y(v), bw, y(0) - y(v), c) + T(X, y(v) - 6, (v / 1e4).toFixed(1), { a: 'middle', c: C.ink, b: p === .95 }) + T(X, h - b + 16, p === .5 ? '不多备' : Math.round(p * 100) + '%', { a: 'middle', b: p === .95, c: p === .95 ? C.ink : C.mut }); }).join('') + ln(ox, y(0), ox + pw, y(0), C.mut) + T(ox + step * 3.5, h - 8, '网站默认', { a: 'middle', s: 10.5 });
  return svg(h, '不同把握下，少卖的金额和平均库存', panel(0, '16 周里因断货少卖的金额（£ 万）', 'lost', C.acc) + panel(pw + gap, '平均压着的库存（£ 万）', 'val', C.hole));
}
function share() {
  const l = 142, w = W - l, r = (y, name, sub, v, txt) => T(0, y + 11, name, { b: 1, c: C.ink, s: 12.5 }) + T(0, y + 26, sub) + `<rect x="${l}" y="${y}" width="${w * v - 1}" height="24" fill="${C.acc}"/>` + bar(l + w * v + 1, y, w * (1 - v) - 1, 24, '#bcc3c5') + T(l + 2, y + 40, txt, { c: C.ink, b: 1 });
  return svg(122, '缺得最多的一成商品周，占了一半以上的损失', r(4, '断货的商品周', `共 ${n0(so.n)} 个`, .1, '缺得最多的 10%') + r(70, '少卖的件数', `共 ${n0(so.lost)} 件`, so.lost_top10, `就是这 10%，占了 ${pc(so.lost_top10, 0)}`));
}
function curves() {
  const h = 280, l = 40, r = 96, t = 14, b = 40, x0 = 15, x1 = 105, y0 = .65, y1 = .97, x = v => l + (W - l - r) * (v / 1e4 - x0) / (x1 - x0), y = v => h - b - (h - b - t) * (v - y0) / (y1 - y0), sty = { 指数平滑: [C.ink, ''], 季节指数平滑: [C.hole, '5 4'], 梯度提升: [C.blue, ''] };
  const path = k => { const p = inv.curve.filter(q => q.method === k && q.inv / 1e4 <= x1); return p.map((q, i) => (i ? 'L' : 'M') + x(q.inv).toFixed(1) + ' ' + y(q.fill).toFixed(1)).join(''); }, a = sf[.9]['梯度提升'], c = sf[.9]['指数平滑'], end = k => { const p = inv.curve.filter(q => q.method === k && q.inv / 1e4 <= x1).at(-1); return [x(p.inv), y(p.fill)]; };
  return svg(h, '库存和满足需求的关系', [.7, .8, .9].map(v => ln(l, y(v), W - r, y(v)) + T(l - 7, y(v) + 4, pc(v, 0), { a: 'end' })).join('') + ln(l, h - b, W - r, h - b, C.mut) + [20, 40, 60, 80, 100].map(v => ln(x(v * 1e4), h - b, x(v * 1e4), h - b + 4, C.mut) + T(x(v * 1e4), h - b + 18, v, { a: 'middle' })).join('') + T((l + W - r) / 2, h - 5, '平均库存（£ 万）', { a: 'middle' }) + T(l + 4, t + 2, '满足的需求', {})
    + ['季节指数平滑', '指数平滑', '梯度提升'].map(k => `<path d="${path(k)}" fill="none" stroke="${sty[k][0]}" stroke-width="2" stroke-dasharray="${sty[k][1]}" stroke-linejoin="round"/>`).join('')
    + T(W - r + 6, end('梯度提升')[1] - 5, '梯度提升', { c: C.ink, b: 1 }) + T(W - r + 6, end('指数平滑')[1] + 7, '指数平滑', { c: C.ink }) + T(W - r + 6, end('季节指数平滑')[1] + 21, '季节指数平滑', {})
    + `<circle cx="${x(a)}" cy="${y(.9)}" r="4.5" fill="${C.blue}" stroke="${C.plate}" stroke-width="2"/><circle cx="${x(c)}" cy="${y(.9)}" r="4.5" fill="${C.ink}" stroke="${C.plate}" stroke-width="2"/>` + ln(x(c) + 4, y(.9) + 8, x(c) + 26, y(.9) + 44, C.mut) + T(x(c) + 30, y(.9) + 50, `同样满足 90%：梯度提升 ${wan(a)}，指数平滑 ${wan(c)}`, { c: C.ink, b: 1 }) + T(x(c) + 30, y(.9) + 67, `少用 ${pc(save(.9), 0)}`, { c: C.ink }));
}
function order() {
  const l = 86, w = W - l, k = w / ck.w.S, y1 = 8, y2 = 66, H = 26, seg = (x, y, v, c, tx, dark, last) => (last ? bar(x, y, v * k, H, c) : `<rect x="${x}" y="${y}" width="${v * k - 2}" height="${H}" fill="${c}"/>`) + T(x + 9, y + 17.5, tx, { c: dark ? '#fff' : C.ink, b: 1, s: 12 });
  const f = Math.round(ck.f3), s = ck.w.S - f, x2 = l + ck.w.end * k, x3 = x2 + way * k;
  return svg(94, `应备到 ${n0(ck.w.S)} 件，已有 ${n0(ck.w.ip)} 件，要订 ${n0(ck.w.q)} 件`, T(0, y1 + 12, '应该备到', { b: 1, c: C.ink, s: 12.5 }) + T(0, y1 + 28, `${n0(ck.w.S)} 件`) + seg(l, y1, f, '#454c50', `三周预计卖 ${n0(f)} 件`, 1) + seg(l + f * k, y1, s, C.hole, `安全库存 ${n0(s)} 件`, 0, 1)
    + T(0, y2 + 12, '怎么凑够', { b: 1, c: C.ink, s: 12.5 }) + seg(l, y2, ck.w.end, '#bcc3c5', `手上有 ${n0(ck.w.end)} 件`, 0) + seg(x2, y2, way, '#d5dadb', `路上 ${n0(way)}`, 0) + seg(x3, y2, ck.w.q, C.acc, `这次订 ${n0(ck.w.q)} 件`, 0, 1));
}
const checks = () => { const l = 214, m = Math.max(...CHECKS.map(x => x[1])), k = (W - l - 40) / m; return svg(CHECKS.length * 27, `最终版 ${total} 项自动核对的构成`, CHECKS.map(([n, v], i) => T(l - 10, i * 27 + 16.5, n, { a: 'end', c: C.ink }) + bar(l, i * 27 + 4, v * k, 17, C.hole) + T(l + v * k + 7, i * 27 + 17, v, { b: 1, c: C.ink, s: 12.5 })).join('')); };

// —— 排版小工具 ——
let nf = 0, nt = 0; const refs = {}, heads = [];
const md = s => String(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(.)\[\[([\d,]+)\]\]/g, '<span class="nb">$1<sup>[$2]</sup></span>'), p = (...a) => a.map(s => `<p>${md(s)}</p>`).join(''), h = (lv, t, id = 's' + heads.length) => { heads.push({ lv, t, id }); const m = t.match(/^([\d.]+)\s+(.*)$/); return `<h${lv} id="${id}">${m ? `<span class="no">${m[1]}</span> ${m[2]}` : t}</h${lv}>`; };
const fig = (id, body, cap, cl = '') => { refs[id] = `图 ${++nf}`; return `<figure class="${cl}">${body}<figcaption><b>${refs[id]}</b>${md(cap)}</figcaption></figure>`; }, plate = s => `<div class="plate">${s}</div>`, img = (f, alt, st = '') => `<img src="${url(path.isAbsolute(f) ? f : path.join(TMP, f + '.jpg'))}" alt="${alt}" style="${st}">`;
const table = (id, cap, head, rows, o = {}) => { refs[id] = `表 ${++nt}`; return `<div class="tb ${o.cl || ''}"><p class="cap"><b>${refs[id]}</b>${md(cap)}</p><table>${o.w ? `<colgroup>${o.w.map(x => `<col style="width:${x}%">`).join('')}</colgroup>` : ''}<thead><tr>${head.map((x, i) => `<th class="${o.num?.includes(i) ? 'r' : ''}">${md(x)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, k) => `${r.cl && k ? '</tbody><tbody>' : ''}<tr class="${r.cl || ''}">${r.map((x, i) => `<td class="${o.num?.includes(i) ? 'r' : ''}">${md(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>${o.note ? `<p class="note">${md(o.note)}</p>` : ''}</div>`; };
const lk = (u, t = u) => `<a class="lk" href="https://${u}">${t}</a>`;
const ul = (a, t = 'ul') => `<${t}>${a.map(x => `<li>${md(x)}</li>`).join('')}</${t}>`;
const item = (v, when, title, ask, q, fix, res) => `<section class="it"><div class="v"><b>${v}</b><span>${when}</span></div><div>${h(3, title)}${ask ? `<p class="ask">${md(ask)}</p>` : ''}<dl><dt>问题</dt><dd>${md(q)}</dd><dt>解决</dt><dd>${md(fix)}</dd><dt>结果</dt><dd>${md(res)}</dd></dl></div></section>`;

// —— 正文 ——
const cover = `<section class="cover"><div class="top"><span class="brand">${logo}波点货架</span><span>v4.1</span></div><div class="ti">多品类需求预测<br>与库存决策<small>项目报告</small></div><div class="mx">${matrix(38)}</div>
<p class="lg">一个点是一种商品，共 ${n0(N)} 种，都来自真实交易。<i class="d0"></i>16 周旺季里没断过货<i class="d1"></i>断过货，越大缺得越多</p><div class="who">${['姓名', '学号', '指导教师', '日期'].map(x => `<span>${x}</span>`).join('')}</div></section>`;
const abstract = `<section class="abs"><h2 class="big">摘要</h2>${p(`一家店要卖上千种商品，每种该订多少？订多了压钱，订少了断货。我用一家英国礼品网店两年的 ${n0(meta.clean)} 行真实交易，检验“先预测、再多备一份防断货”这套办法管不管用，并把它做成了一个谁都能打开的网站，取名“波点货架”。`,
  `用真实数据重演 16 周圣诞旺季：按 95% 的把握备货，能满足的顾客需求从 ${pc(S0.fill)} 升到 ${pc(S.fill)}，因断货少卖的金额从 ${wan(S0.lost)}降到 ${wan(S.lost)}。代价是平均库存从 ${wan(S0.val)}升到 ${wan(S.val)}。网站把得到的和付出的一起摆出来，让店主自己选。`,
  `项目走过四个阶段、十个版本，每一版都从我提出的一个要求或问题开始。这份报告先说明解决什么问题，再重点讲我做了什么、每一版遇到什么麻烦、怎么解决，然后介绍功能、理论和数据。`)}
<div class="kpi">${[[n0(meta.clean), '行真实交易'], [n0(N), '种商品逐一模拟'], ['10', '个版本'], [total, '项自动核对，全部通过']].map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('')}</div></section>`;

const ch1 = () => h(1, '1 解决什么问题') + h(2, '1.1 店主每周都要回答的问题')
  + p('开店的人每周都要决定：这种商品，这次订多少？下单时不知道接下来会卖多少，货还要等一两周才到。订多了，钱压在仓库里；订少了，顾客来了没货卖。商品一多，很难逐个凭感觉算准。', '我把用户定为自己管进货的中小零售店主，以及网店里负责补货的人。他们手上有销售记录，但没有专门的数据分析师。这个定位是按产品功能推断的，我还没有访谈过真实店主。')
  + h(2, '1.2 网站怎么帮上忙')
  + table('help', '店主的难处和网站给出的答案', ['店主的难处', '网站怎么帮', '用数据说话'], [
    ['不知道每种该订多少', '放进销售记录，直接给出每种商品的建议订货量', `一件蛋糕架，2011 年 10 月 3 日那周该订 ${n0(ck.w.q)} 件，怎么算的见 4.1 节`],
    ['想少断货，又怕压太多钱', '拖动推杆，马上看到多备货要多压多少库存', `把握从 80% 提到 99%，少卖的金额从 ${wan(S8.lost)}减到 ${wan(S99.lost)}，库存从 ${wan(S8.val)}升到 ${wan(S99.val)}`],
    ['商品太多，不知先管哪个', '橙点越大缺得越多，并列出损失最大的商品', `少卖的金额有 ${pc(top50, 0)} 集中在 50 种商品上，只占全部商品的 ${pc(50 / N)}`],
    ['以为 95% 的把握就能满足 95% 的需求', '把两个数字分开说清楚', `没断货的商品周确实有 ${pc(S.nostock)}，满足的需求却只有 ${pc(S.fill)}`]], { w: [25, 31, 44] })
  + h(2, '1.3 帮了多大的忙')
  + p(`把 2011 年 8 月 22 日起的 16 周重新演一遍，每周按同样的规则订货，只改变一件事：要不要多备一份安全库存。`)
  + `<div class="ba"><div class="hd"><span></span><span>不多备</span><span>按 95% 的把握备货</span><span>变化</span></div>${[['能满足的顾客需求', pc(S0.fill), pc(S.fill), `多 ${pp(S.fill - S0.fill, 1)} 个百分点`], ['断过货的商品', n0(S0.out) + ' 种', n0(S.out) + ' 种', `少 ${pc(1 - S.out / S0.out, 0)}`], ['因断货少卖的金额', wan(S0.lost), wan(S.lost), `少 ${pc(1 - S.lost / S0.lost, 0)}`], ['平均压着的库存', wan(S0.val), wan(S.val), `是原来的 ${(S.val / S0.val).toFixed(1)} 倍`]].map((r, i) => `<div><span>${r[0]}</span><b>${r[1]}</b><b>${r[2]}</b><span>${r[3]}</span></div>`).join('')}</div>`
  + p(`前三行是好处，最后一行是代价。网站不替店主决定，只把两边摆清楚。这些数字来自用历史数据做的模拟，还不是真实店铺用了以后的成绩。`);

const ch2 = () => h(1, '2 开发历程') + h(2, '2.1 我做了什么')
  + p('这个项目由我提要求、定方向、做取舍和拍板。代码、计算、自动测试和报告初稿由 AI 助手 Claude 按我的要求完成，GitHub 的提交记录里也写明了。我做的事可以归成七类。')
  + `<ol class="did">${[
    ['定方向和交付物', '项目从一份项目书开始。我决定下载真实数据，从头重算，再写回项目书。之后把交付物定为两样：一份课程报告，一个所有人都能用的网站。'],
    ['把产品想清楚', '界面做出来以后，我追问了几个问题：核心功能是什么？用户是谁，解决什么问题？原理是什么？凭什么用一家店的数据预测别的店？你觉得会有人用吗？后两个问题问出了当时的短板，直接带来了“先考考它”和自动保存。'],
    ['找工具', '我找来三套现成的工具：做动画的 GSAP、界面组件 React Bits、自动测试网页的工具，自己装好，要求用它们重新设计网站，后来还追问到底用上了没有。'],
    ['替使用者挑毛病', '第一次来的人会不会用，没有 Claude 账号能不能用，打开为什么要等很久，界面好不好看，看不看得懂在研究什么。这些都是我看成品时提出来的。'],
    ['做取舍', '不花钱租服务器；三张新风格样图都没选，改定简约工业科技风；先修好“店像丢了”的漏洞，再换风格；登录和云存储只用免费的办法。'],
    ['定规矩', '每次修改都存成一个版本，写清我提了什么、改了什么、怎么验证。阶段也由我划分：第一版确定 MVP，第二版优化功能和界面，第三版才是波点货架。'],
    ['管仓库和发布', '我建了公开的 GitHub 仓库，规定密钥、密码和安装包不能传上去，拿不准的要先问我。最后由我把 v4.1 定为最终版本。']].map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('')}</ol>`
  + h(2, '2.2 四个阶段，十个版本')
  + table('ver', '每一版的起因和成果', ['版本', '日期', '我提的要求', '做成了什么'], [
    Object.assign(['第一版：确定 MVP', '', '', ''], { cl: 'ph' }), ['v1.0', '未记录', '优化项目书，下载真实数据重算', '跑通最小流程：清洗、选商品、预测、安全库存、检验'],
    Object.assign(['第二版：优化功能和界面', '', '', ''], { cl: 'ph' }), ['v2.0', '12-24', '课程报告，加一个完成度高、谁都能用的网站', '全部代码重写；7 个页面的看板，16 页报告'],
    Object.assign(['第三版：波点货架', '', '', ''], { cl: 'ph' }), ['v3.0', '12-24', '换工具重做，第一次用的人也会用', '圆点首页，页面从 7 个减到 4 个，四步引导'], ['v3.1', '12-24', '凭什么用一家店的数据预测别的店', '“先考考它”：用使用者自己的数据考试'], ['v3.2', '12-24', '为什么打开要等很久', '慢网下打开时间从 5.0 秒降到 2.7 秒'], ['v3.3', '12-24', '要保存和登录，界面再好看些', '自动保存、订货记录、多家店；另做能登录的服务器版'], ['v3.4', '12-24', '要花钱就不上线', '登录版加固，留在自己电脑上运行'], ['v3.5', '12-26', '先修好“店像丢了”的漏洞', '打开慢时一直等，并说明数据没有丢'],
    Object.assign(['第四版：简约工业科技风', '', '', ''], { cl: 'ph' }), ['v4.0', '12-26', '审美要提高，讲清楚在研究什么', '全新界面，加了“使用说明”，重写“研究”'], ['v4.1', '12-27', '要登录和云存储，用免费的办法', '云端版写好并测过；定为最终版本']], { w: [15, 11, 34, 40], cl: 'ver', note: '日期都是 2026 年。v1.0 当时没有记下日期。' })
  + h(2, '2.3 界面怎么一步步变成现在这样')
  + fig('ui', `<div class="ui"><div>${img('v20', 'v2.0 看板')}<span><b>v2.0</b>功能齐全，但有 7 个页面，像一份摆在网上的报告</span></div><div>${img('v30', 'v3.0 波点货架')}<span><b>v3.0</b>一个圆点是一种商品，记得住，但分不出主次</span></div></div><div class="ui u3">${['方向A-安静留白', '方向B-圣诞橱窗', '方向C-糖果店'].map(x => `<div>${img(path.join(TMP, x + '.jpg'), x)}<span>${x.replace('方向', '样图 ').replace('-', '：')}</span></div>`).join('')}</div>`, '前两代界面，和三张没有选中的样图', 'uis') + p('三张样图我都没选，改定简约工业科技风：先看左边的大读数，再看右边的图；橙色只留给缺货和当前操作。') + fig('v41', img('v41', 'v4.1 最终版'), '最终版 v4.1 的首页', 'sh')
  + h(2, '2.4 每一版遇到的问题，怎么解决')
  + p('下面按版本顺序，逐个说明遇到了什么问题、怎么解决、结果如何。标题下面灰色小字引用的，是我当时的原话。')
  + item('v1.0', '第一版', '原始数据会重复计算，“考题”还提前泄漏了', '我的要求：“下载并重算”', '核对时发现两处隐患。两张年度表在 2010 年 12 月 1 日至 9 日重叠，直接拼起来，这几天的销量会算两遍。原来的项目书挑选商品时，还用到了测试期的信息，等于考试前先看了答案。',
    '先剔除跨表重复，再依次去掉取消单、报损、零价和邮费，每一行只归入一个原因，最后逐项对账。选商品、分类、定参数只用前 90 周，后 16 周只用来考试。', `${n0(meta.raw)} 行里留下 **${n0(meta.clean)} 行**，去掉的 ${n0(cut)} 行都有明确原因，其中跨表重复 ${n0(dup)} 行。现在有自动核对专门改动测试期的数据，确认前 90 周算出的参数不会跟着变。`)
  + item('v2.0', '第二版', '同一个问题，前后算出两组数', '我的要求：“我要课程报告和一个完成度极高的网站看板”“网站要能被所有人使用”', `重做时发现，按 95% 备货能满足的需求，项目书里写的是 86.6%，新算出来是 ${pc(S.fill)}。原因是旧的模拟设定没有保存下来，已经没法还原。`,
    '不迁就旧数字。代码全部重写，以能重新算出来的结果为准。报告里的结果由程序写入，不手抄。网站和 Python 各写一套计算，互相对账。', '**27 项**数据核对全部通过。3 种预测方法、4 种到货时间，共 12 种组合逐一对账，其中两种平滑方法每件商品都完全一致。')
  + item('v3.0', '第三版', '第一次来的人不知道从哪里开始', '我的要求：“如何让一个第一次使用的人都知道怎么使用”', '第二版有 7 个页面，专业词多，也没有引导。', '首页改成 1,362 个圆点，谁断过货一眼就能看出来。页面从 **7 个减到 4 个**。加了四步引导，使用者自己动手做完一步，才进入下一步。专业词旁边放“?”，点开是一句大白话。“少压货、均衡、少断货”三个方案点一下就行，复杂设置默认收起。',
    '自动测试在电脑和两种手机尺寸上照着引导走完全程，43 项全部通过。测试时发现，手机上的引导卡片会挡住圆点，也一起修好了。')
  + item('v3.0', '同一版', '报告里有一句结论说重了', '', '报告原来写“突发大单决定了损失的规模”。回头查数据，证据不够。', `挑出缺得最多的 10% 商品周，去掉当周最大的一张订单再算一次，仍有 **${pc(so.top_still, 0)}** 会缺货。结论改成：大单是重要原因，但不是唯一原因。`, '报告已经更正。“没有验证过的说法不写成结论”也写进了项目约定。')
  + item('v3.1', '第三版', '一家店的成绩，搬不到别的店', '我的要求：“你凭什么能用一家店的数据预测其他店”', '这个质疑成立。算出来的成绩只属于一家店、一个旺季，换一家店可能更好，也可能更差。', '分清方法和参数：使用者放进自己的记录后，近期销量占多大比重、以前估错多少，都用自己的数据重新算。再加一场“先考考它”：藏起最近 6 至 16 周的销量，只用更早的记录去学，逐周模拟订货，最后公布成绩。',
    `考砸了也照实说。示例店设 95%，实际只有 **${exOk}** 的商品周没断货，网站直接写“没达到你设的把握”。考试功能用 Python 另写了一遍，3 组数据逐商品一致，也确认了考试周的数据没有泄漏。`)
  + item('v3.2', '第三版', '加载画面要停很久', '我的要求：“为什么会在这个界面停很久”', '网页要等 2 MB 数据全部下载完才显示，其中一半以上是很少用到的梯度提升数据。它还会一直等平台交回上次的状态，平台不回应就卡住不动。', '核心部分先到先用，少用的数据最后下载。等平台最多 0.8 秒，之后直接打开。加载慢或出错时，画面会说明原因和办法。', '模拟手机加 1.5 Mbps 慢网，从 **5.0 秒降到 2.7 秒**；传输没有压缩时，从 11.9 秒降到 6.5 秒。')
  + item('v3.3', '第三版', '关掉网页，数据就没了', '我的要求：“你觉得你的网站会有人用吗”“增加保存功能和数据库”“如果还有登录功能就更好了”', '补货每周都要做。数据留不住，下周就得从头导入，很难让人用第二次。', '放进销售记录后自动建店、自动保存。每周只补新的几天，重复的日期不会重复计算，导错了可以撤销；还能管多家店、记下订货、备份和恢复。登录需要服务器保管账号，单个网页做不到，所以另做了一个能注册登录的服务器版。', '网页核对从 51 项增加到 **66 项**，另加服务器 21 项、登录流程 11 项，全部通过。密码只存加盐哈希，每人只能看到自己的店。')
  + item('v3.4', '第三版', '放到公网要花钱，还查出一个安全漏洞', '我的决定：问清“要给钱吗”之后，“好吧那就算了”', '让所有人都能登录，要长期租服务器。检查时还发现，服务器放在反向代理后面时，所有访客看起来来自同一个地址，一个人乱猜密码，所有人都登录不了。', '我决定不花这笔钱，登录版留在自己电脑上演示。漏洞照样修好：从代理给的信息里取真实来源，按来源和账号分别计数。', '服务器核对从 21 项增加到 **30 项**，其中一项专门检查：猜密码的人被限速，不连累别的访客。')
  + item('v3.5', '第三版', '保存的店看起来像丢了', '我的决定：先修好它，再换风格', '浏览器打开本地数据库超过 1.5 秒，网站就误以为不能保存，改为显示示例店。数据其实还在，看起来却像丢了；这时放进的新数据也不会保存。', '打开得慢就一直等，并写明“数据没有丢”。8 秒还没打开，给出“刷新再试”和“先看示例”两个选择。浏览器真的不让保存时，一打开就提醒。', '改之前可以稳定重现，改之后读出的是自己的店。网页核对 **69 项**全部通过。')
  + item('v4.0', '第四版', '不好看，也没说清楚在研究什么', '我的要求：“你的审美有待提高”“重新设计一版简约工业科技风”“这个研究是研究什么搞清楚”', '第三版整屏大红，每样东西一样抢眼，看不出重点。“研究”页直接摆结论，没有说研究什么。我追问工具到底用上没有，才知道动画是零散加的，没有编排。', '全站只用铝灰、石墨黑、安全橙三种颜色，橙色只留给缺货和当前操作。主要页面都是左边一个大读数，右边一块图。“研究”改名“备货研究”，先说研究什么，再列三个问题和答案。“怎么用”改成完整的“使用说明”页。开场动画重新编排：先冲孔，再亮灯。',
    '浅色和深色下，所有文字的对比度都达标。网页核对 **74 项**全部通过。10 万行数据导入并算完约 0.6 秒。')
  + item('v4.1', '第四版', '要登录和云存储，又不想花钱', '我的要求：“没有登录云储存功能吗”“用免费的办法做吧”', '原来想把网页放在 GitHub Pages，查规定才知道，那里的网站不应该用来传送密码。放到云端还会遇到单机没有的情况：断网、两台设备同时改、登录过期，处理不好就会悄悄丢数据。', '网页改放 Netlify，账号和数据放 Supabase，都用免费版。断网时保留修改，联网后自动补存；没存上就关页面会先问一句；两台设备同时改会提示；登录过期后重新登录，刚才的修改接着存。',
    '用 Supabase 官方的登录服务和数据库脚本，在本机搭了一套同样权限的环境，接口核对 **50 项**、浏览器操作 **57 项**全部通过。云端账号还没有开通，所以这个功能还没有上线。')
  + h(2, '2.5 怎么确认没有改坏')
  + p(`每改一版，都要把相关的自动核对重跑一遍，有一项不通过就不算完成。新功能和修好的漏洞都会变成新的核对项，所以网页核对从 v3.0 的 43 项增加到 v4.1 的 74 项。写这份报告时，最终版的 ${total} 项核对又全部重跑了一遍，全部通过（{{checks}}）。`)
  + fig('checks', plate(checks()), `最终版 ${total} 项自动核对的构成`)
  + p('核对主要靠三种做法。第一，**两套程序互相对账**：同一个公式，网站用 JavaScript 算，研究用 Python 算，对不上就说明有一边错了。第二，**故意捣乱**：把测试期的数据全改掉，看前面的参数会不会跟着变，用来抓“偷看答案”。第三，**模拟坏情况**：慢网、断网、两台设备同时改、浏览器不让保存，逐个试一遍。', '程序核对代替不了真人。网站好不好懂、好不好看，还要请没见过它的人来试，这一步我还没有做。');

const ch3 = () => h(1, '3 网站的具体功能') + p('网站是一个网页文件，用浏览器打开就能用，不用安装，断网也能运行，电脑和手机都适配。它有五个页面，用同一种读法：灰色小点表示正常，橙点越大缺得越多。')
  + h(2, '3.1 货架：备多备少，会有多少商品断货') + p(`首页就是一面货架，一个孔是一种商品。拖动推杆，或者点一个现成方案，改变“有多大把握不断货”，${n0(N)} 种商品马上重新模拟一遍。`)
  + fig('shelf', `<div class="ph3">${[['少压货 80%', S8], ['均衡 95%，网站默认', S], ['少断货 99%', S99]].map(([t, x], i) => `<div>${img('ph' + i, t)}<span><b>${t}</b><br>满足 ${pc(x.fill)} 的需求，${n0(x.out)} 种断过货<br>平均库存 ${wan(x.val)}</span></div>`).join('')}</div>`, '同一家店，点三个方案的手机画面。把握越大，橙点越少，压着的库存越多', 'sh')
  + table('act', '货架页上还能做什么', ['操作', '能看到什么'], [['改下单后几周到货，1 到 4 周', '到货慢了，要多压多少库存'], ['换预测方法，三种可选', '预测换一种算法，能省多少库存'], ['A、B、C 三类商品分开设把握', '重点保畅销商品，划不划算'], ['点任意一个孔', '商品名，满足了多少需求，少卖几件，再点一下就进单品页'], ['往下翻', '“再多备一点货，值不值”的曲线，和损失最大的 8 件商品']], { w: [38, 62] })
  + h(2, '3.2 单品：哪几周断货，少卖了多少') + fig('doll', img('doll', '单品页'), '单品页。一排点是 16 周，橙点是断货的周；曲线是目标水平、周末库存和缺货流失', 'sh')
  + p(`输入编码或英文名称，或者按重要度、波动筛选，就能看到一种商品每周卖多少、预测得准不准、库存怎么变、哪几周断了货。{{doll}} 里的 FELTCRAFT DOLL MOLLY 平时一周卖几十件，2011 年 10 月 3 日那周突然要 ${n0(doll.d)} 件，库存只有 ${n0(doll.w.start)} 件，接连断货 ${dollOut.length} 周，少卖 ${n0(doll.r.dem - doll.r.sold)} 件。`)
  + h(2, '3.3 我的数据：自己店里这周该订多少') + fig('mine', img('mine', '我的数据页'), '我的数据页。打开时是一家示例店，放进自己的记录就变成自己的店', 'sh')
  + p('放进销售记录，回答两个问题，网站就算出每种商品这周该订多少，并自动保存。每周的用法固定成六步：')
  + `<ol class="flow">${[['放进销售记录', '日期、商品编码、数量三列，粘贴或选 CSV 文件'], ['回答两个问题', '几周到货，要多大把握'], ['填现有库存', '还有已经在路上的货'], ['看建议订货', '每种商品该订几件'], ['记下这次订货', '自动计入在途'], ['到货后点一下', '在途转为库存，下周只补新销量']].map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('')}</ol>`
  + h(2, '3.4 先考考它：在自己店里准不准')
  + `<div class="side"><div>${p(`“我的数据”最下面有一场考试。网站藏起最近几周的销量，假装每周照它订货，再和真实销量对答案。`, `示例店考了 ${exN[1]} 种商品 × ${exN[2]} 周，共 ${exN[3]} 个商品周，断货 ${exN[4]} 次，${exOk} 没断货，没有达到设定的 95%。网站照实写出来，还能比较换一个把握会怎样。`, '记录太短的店，它会说“还不够考”，不硬给分数。')}</div>${fig('exam', img('exam', '先考考它'), '考试成绩。一个点是一周，橙点是断货', 'sh')}</div>`
  + h(2, '3.5 备货研究和使用说明')
  + `<div class="two">${fig('study', img('study', '备货研究页'), '备货研究：先说研究什么，再答三个问题', 'sh')}${fig('help3', img('help', '使用说明页'), '使用说明：四个页面各管一件事', 'sh')}</div>`
  + p('“备货研究”把研究讲给没学过的人听：研究什么、用什么数据、怎么检验，然后是三个问题和答案，每个答案都能点开看依据。“使用说明”讲清楚怎么看图、怎么一步步操作、数据存在哪、常见问题和名词解释，也可以点“跟我做一遍”照着走四步。')
  + h(2, '3.6 三种用法，数据放在哪')
  + p('三种用法的界面和算法完全一样，计算都在浏览器里完成。区别在要不要登录、数据放在哪。登录版每人只能看到自己的店。')
  + table('use', '三种用法的区别', ['', '网页版', '云端版', '服务器版'], [['打开', '双击文件或点链接，断网也能用', '打开网址，注册登录', '在自己电脑上启动'], ['数据在哪', '自己的浏览器（IndexedDB）', 'Supabase 的 PostgreSQL', '自己电脑上的 SQLite'], ['登录', '不需要', '用户名和密码', '用户名和密码'], ['换设备', '用备份文件搬过去', '登录就能看到', '登录就能看到'], ['现状', '**已公开**', '写好、在本机测过，还没上线', '可以在自己电脑上演示']], { w: [13, 31, 30, 26] });

const FM = ['指数平滑', '季节指数平滑', '梯度提升', '梯度提升(绝对误差)', '4周移动平均', 'SBA', 'Croston', '上周值', '去年同期'].map(k => F[k]).sort((a, b) => a.wape3 - b.wape3);
const ch4 = () => h(1, '4 运用的理论') + p('这一章先用一件真实商品从头算一遍，再逐条说明用到的理论、用在哪里、数据怎么说。')
  + h(2, '4.1 用一件真实商品算一遍')
  + p(`商品是三层蛋糕架 REGENCY CAKESTAND 3 TIER（编码 ${ck.id}，售价中位数 £${ck.p}）。时间是 2011 年 10 月 3 日那一周的周末，设定两周到货，要有 95% 的把握不断货。`)
  + ul([`**估计现在一周卖多少。**上周的估计是 ${ck.prev.toFixed(1)} 件，这周实际卖了 ${n0(ck.d)} 件。最近一周占 ${pc(par.alpha, 0)} 的比重：${par.alpha} × ${n0(ck.d)} + ${(1 - par.alpha).toFixed(2)} × ${ck.prev.toFixed(1)} = ${ck.lv.toFixed(1)} 件。`, `**估计下一批货到之前要卖多少。**每周订一次货，货要两周才到，这批货得撑到下一批到货，所以要覆盖 3 周：${ck.lv.toFixed(1)} × 3 ≈ ${n0(ck.f3)} 件。`, `**按以前估错的幅度多备一份。**在前 90 周里反复“预测三周、再对答案”，这件商品的误差大约是 ${ck.sg.toFixed(1)} 件。95% 的把握对应 ${M.Z(.95).toFixed(3)} 倍，所以多备 ${M.Z(.95).toFixed(3)} × ${ck.sg.toFixed(1)} ≈ ${n0(ck.ss)} 件，这就是安全库存。`, `**减去已有的货。**应该备到 ${n0(ck.w.S)} 件，手上有 ${n0(ck.w.end)} 件，路上有 ${n0(way)} 件，所以这次订 **${n0(ck.w.q)} 件**。`], 'ol')
  + fig('order', plate(order()), '订货量 = 预计要卖的 + 安全库存 − 手上的 − 路上的') + p('按这套规则每周订货，这件商品在 16 周旺季里一次都没断过货。')
  + h(2, '4.2 需求预测：越近的销量越重要')
  + p('网站默认用**指数平滑**，每周更新一次估计：') + `<p class="fm">新估计 = α × 本周销量 + (1 − α) × 旧估计</p>`
  + p(`α 越大，越看重最近的销量。在前 90 周里逐个试过，α 取 ${par.alpha} 时误差最小。为了知道简单方法够不够用，一共比较了 9 种方法：季节指数平滑会考虑淡旺季，Croston 和 SBA 专门对付断断续续的需求[[2,3]]，梯度提升是一种机器学习方法。`)
  + p(`误差最小的不一定最好用（{{fc}}）。按绝对误差训练的梯度提升误差最小，总量却少报 ${pc(-F['梯度提升(绝对误差)'].bias3)}。这是因为让绝对误差最小的预测是中位数[[4]]，而商品偶尔会有特别大的一周，中位数比平均数低。所以挑方法不能只看误差，要放进库存里检验（见 5.4 节）。`)
  + table('fc', '九种方法预测未来 3 周销量的表现（考试期）', ['方法', '误差（越短越好）', '总量偏差'], FM.map(r => [r.method === '指数平滑' ? '**指数平滑，网站默认**' : r.method.replace('4周', '4 周').replace('(', '（').replace(')', '）'), `<span class="wb"><i style="width:${(+r.wape3 / .9 * 78).toFixed(1)}%"></i>${pc(+r.wape3)}</span>`, `${+r.bias3 < 0 ? '少报' : '多报'} ${pc(Math.abs(r.bias3))}`]), { w: [34, 46, 20], num: [2], note: '误差是预测差的件数总和，除以实际需求总和（WAPE）。' })
  + h(2, '4.3 安全库存：按以前估错多少来多备') + `<p class="fm">目标水平 S = 未来 (L + 1) 周预计销量 + z × σ<br>订货量 = S − 现有库存 − 在途数量</p>`
  + p(`L 是到货要几周，z 由想要的把握决定（95% 对应 1.645），σ 是这几周合起来的预测误差。这就是库存管理里“每周盘点、补到目标水平”的做法[[5]]。`, `教材常把一周的误差乘以周数的平方根，来推算几周的误差。换成这种算法，同样设 95%，满足的需求会从 ${pc(S.fill)} 降到 ${pc(inv.sqrt.fill)}：销量一旦上了台阶，各周的误差会朝同一个方向累积。所以这里直接计算几周合起来的误差。`)
  + h(2, '4.4 服务水平不等于需求满足率')
  + p('**服务水平**看有没有断货：100 次里有几次够卖。**需求满足率**看缺了多少：顾客要 100 件，真正卖出去几件。一周缺 1 件和缺 1,000 件，算服务水平时都只记一次断货，算满足率时差很多。这是整个研究最重要的区分，5.3 节用数据说明。')
  + h(2, '4.5 ABC-XYZ：哪些重要，哪些难测')
  + p(`ABC 按销售额分：累计占到 80% 的是 A 类，到 95% 的是 B 类，其余是 C 类。XYZ 按销量波动分：变异系数不超过 0.5 是 X，不超过 1.0 是 Y，其余是 Z。${n0(N)} 种商品里，A 类 ${cls('A')} 种，B 类 ${cls('B')} 种，C 类 ${cls('C')} 种；${pc(X.Z / N, 0)} 落进波动最大的 Z 类，X 类只有 ${X.X} 种。这组通用界线在这家店几乎分不出差别，所以 XYZ 只用来描述，不用来决定预测方法。`)
  + h(2, '4.6 公平的检验：先学习，再闭卷考试')
  + p('前 90 周用来选商品、定参数，后 16 周只用来考试。考试时一周一周往前走：每个周末只看当时已经知道的销量，预测、盘点、下单，两周后到货，缺货就算卖不出去。计分前先空跑 12 周，免得初始库存影响成绩。两种方法差得不多时，用自助抽样看差别是不是碰巧：从全部商品里反复抽样 1,000 次，每次重算一遍。')
  + h(2, '4.7 做产品用到的方法')
  + table('prod', '产品设计用到的理论', ['理论', '在项目里怎么用'], [['最小可用产品与迭代[[7]]', '第一版只跑通最小流程，先用 Excel 验证“输入商品编码，就能看到逐周计算”，再做网站。每一版只解决眼前最要紧的问题，做完马上看效果，再决定下一步。'], ['可用性原则[[8]]', '**看得见状态**：存没存上、为什么慢，都写在画面上。**认得出，不用背**：术语旁边有解释，常用方案点一下就行。**预防出错**：没存上就关页面，会先问一句。**可以反悔**：导错了能撤销。'], ['无障碍对比度标准 WCAG 2.2[[9]]', '普通文字和背景的对比度至少 4.5:1，大字至少 3:1。程序逐屏检查，浅色和深色下全部达标。']], { w: [27, 73] })
  + h(2, '4.8 把理论落地的工具')
  + table('tech', '各环节用到的工具', ['环节', '工具', '做什么'], [['清洗和分类', 'DuckDB、SQL', `清洗 ${n0(meta.raw)} 行原始交易，汇总成每周销量，再分类`], ['预测和模拟', 'Python、scikit-learn', '比较 9 种预测方法，逐周模拟订货'], ['网页', 'React、Vite、GSAP、React Bits', '打包成一个网页文件，用 GSAP 做动画'], ['保存和登录', 'IndexedDB、Node.js 与 SQLite、Supabase', '分别对应网页版、服务器版和云端版'], ['自动核对', 'Playwright、Node.js、Python', '模拟真人点按网页，核对接口、数据和报告']], { w: [17, 35, 48] });

const ch5 = () => h(1, '5 用数据说明效果')
  + table('qa', '研究回答的三个问题', ['问题', '答案', '依据'], [['把握定在 95%，就能满足 95% 的需求吗？', '不能', `只满足了 ${pc(S.fill)}（5.3 节）`], ['预测得更准，能少备货吗？', '能，但有限', `满足 90% 的需求时，少用 ${pc(save(.9), 0)} 的库存（5.4 节）`], ['给畅销商品更高的标准，更划算吗？', '在这家店没有', `库存相同，按金额少满足 ${pp(-gc.diff)} 个百分点（5.5 节）`]], { w: [39, 15, 46] })
  + h(2, '5.1 数据从哪里来')
  + p(`数据来自 UCI 机器学习库公开的 Online Retail II[[1]]，是一家英国线上礼品零售商 2009 年 12 月 1 日至 2011 年 12 月 9 日的全部交易。清洗后有 ${n0(meta.clean)} 行、${n0(meta.skus_all)} 种商品，销售额 £${n0(meta.rev / 1e4)} 万。研究选出前 90 周里至少 51 周有销量的 ${n0(N)} 种商品。`)
  + fig('week', plate(weekly()), '全部商品的周销量（件）。考试期正好是圣诞旺季')
  + p(`考试期这 ${n0(N)} 种商品的周均销量，比之前 40 周高 ${pc(par.lift, 0)}，算是一张偏难的考卷。它们占考试期全部销售额的 ${pc(meta.test_rev_share)}；另有 ${pc(meta.test_rev_new)} 来自 2010 年 12 月及以后才出现的商品，历史太短，不适合这套方法。`)
  + h(2, '5.2 多备一点，能少断多少货') + fig('trade', plate(trade()), '把握越大，少卖得越少，库存压得越多（两周到货，指数平滑）')
  + p(`不多备时，${n0(N)} 种商品里有 ${n0(S0.out)} 种断过货，少卖 ${wan(S0.lost)}，相当于这 16 周需求金额 ${wan(S0.dv)}的 ${pc(S0.lost / S0.dv, 0)}。按 95% 备货，断过货的减到 ${n0(S.out)} 种，少卖的金额减到 ${wan(S.lost)}。`, `好处会越来越小。从不多备到 95%，每多压 £1 万库存，少丢 £${((S0.lost - S.lost) / (S.val - S0.val)).toFixed(2)} 万的生意；从 95% 到 99%，每多压 £1 万，只少丢 £${((S.lost - S99.lost) / (S99.val - S.val)).toFixed(2)} 万。所以网站默认停在 95%，要不要再往上加，由店主自己定。`)
  + h(2, '5.3 95% 的把握，为什么只满足 90.7%')
  + p(`公式没有失灵：${pc(S.nostock)} 的商品周确实没断货。差距出在断货的那 ${n0(so.n)} 个商品周：当周需求的中位数是平时的 ${so.median_ratio.toFixed(1)} 倍，缺得最多的 10% 占了少卖件数的 ${pc(so.lost_top10, 0)}。`) + fig('share', plate(share()), '少数几周，决定了大部分损失')
  + p(`前面提到的 FELTCRAFT DOLL MOLLY 就是例子。16 周里有 ${Math.round(doll.r.ok * 16)} 周没断货，满足的需求却只有 ${pc(doll.r.sold / doll.r.dem)}，因为一周就缺了 ${n0(doll.w.lost)} 件。`, `这说明两件事。向店主报成绩时，“没断货的比例”和“满足的需求”要一起说。旺季和大客户的订单，最好提前确认数量，不能全靠公式。`)
  + h(2, '5.4 预测得更准，能省多少库存') + fig('curve', plate(curves()), '库存和满足需求的关系。曲线越靠左上越好')
  + p(`要公平比较，就看满足同样多的需求各要多少库存。满足 80%，梯度提升比指数平滑少用 ${pc(save(.8), 0)}；满足 90%，少用 ${pc(save(.9), 0)}；满足 95%，只少用 ${pc(save(.95), 0)}。目标越高，库存越是为突发需求准备的，预测帮得越少。`, `反过来，库存金额相同时，梯度提升多满足 ${pp(eq['梯度提升'].diff)} 个百分点的需求，抽样区间是 ${pp(eq['梯度提升'].ci[0])} 到 ${pp(eq['梯度提升'].ci[1])}。差别可信，但不大。所以“我的数据”用的是指数平滑：记录少也能算，每一步都能讲清楚。`)
  + h(2, '5.5 畅销商品要不要更高的标准')
  + p(`常见的做法是 A 类 98%、B 类 95%、C 类 90%。预测都用季节指数平滑，把库存总额控制成一样再比：按金额算，这种分级反而比统一标准少满足 ${pp(-gc.diff)} 个百分点的需求（抽样区间 ${pp(gc.ci[0])} 到 ${pp(gc.ci[1])}）。反过来给 C 类更高的标准，也没有好处（${pp(gr.diff)}，区间包含零）。已有研究也发现，按销售额分级再给每级定一个标准，离成本最优差得很远[[6]]。`, '所以在这家店，ABC 更适合用来分配精力：A 类每周人工看一眼，C 类交给系统。')
  + h(2, '5.6 到货快慢的影响')
  + table('lead', '到货时间不同，结果差多少（95% 的把握，指数平滑）', ['下单后几周到货', '满足的需求', '平均库存', '和两周到货相比'], [1, 2, 3, 4].map(k => [`${k} 周`, pc(lead[k].fill), wan(lead[k].inv), k === 2 ? '基准' : `库存${lead[k].inv < lead[2].inv ? '少' : '多'} ${pc(Math.abs(lead[k].inv / lead[2].inv - 1), 0)}`]), { w: [28, 24, 24, 24], num: [1, 2, 3] })
  + p(`把握同样是 95%，满足的需求差不多，库存却随到货时间快速上升。到货从两周缩短到一周，库存能少 ${pc(1 - lead[1].inv / lead[2].inv, 0)}，满足的需求只少 ${pp(lead[2].fill - lead[1].fill, 1)} 个百分点。和供应商商量早点送货，值得放在换预测方法前面考虑。`);

const ch6 = () => h(1, '6 局限和下一步') + h(2, '6.1 现在还不能说的话')
  + ul([`**只在一家店、一个旺季检验过。**方法可以搬到别的店，成绩不能。同一家店如果只给最近 52 周的记录，设 95%，${n0(bt.items)} 种商品考 ${bt.K} 周，只有 ${pc(bt.nostock)} 的商品周没断货，满足 ${pc(bt.fill)} 的需求，比用更长的记录要差。`, '**这是历史重演，不是真实使用。**当时如果无货可卖，真实需求会比销售记录更高。', '**有几处是假设。**数据里没有供货信息，两周到货、缺货就流失都是设定的。库存按售价折算，没有进货成本，所以网站不会说哪个方案最赚钱。', '**它不知道淡旺季、促销和涨价。**“我的数据”只看销量，旺季前要自己加量。新品和记录太短的商品算不了。', '**没有真人数据。**我没有访谈过店主，也没有请人试用过。手机上的自动核对用的是模拟屏幕，不是真机。', '**云端登录还没有上线。**国内能不能顺畅打开，也没有测过。', '**旧文件没有同步。**最早的项目书和 Excel 里还是 86.6% 和 65.4%，以这份报告为准。'])
  + h(2, '6.2 下一步')
  + ul(['**请 3 位没见过网站的同学试用。**不给提示，只让他们做三件事：找出一件断货很严重的商品；说出想少断货要多压多少库存；用示例数据说出第一件商品该订多少。记下卡在哪里。', '**找 2 到 3 位真正管进货的人，用自己的数据试一次。**一周后看他们会不会自己再打开，有没有因为它改过订货量。', '**开通免费的 Supabase 和 Netlify 账号，**让登录和云存储上线，再用手机流量试试国内能不能打开。', '**给“我的数据”加上淡旺季，**解决最需要它的时候反而不准的问题。'], 'ol')
  + h(1, '附录') + h(2, '成品在哪里')
  + table('out', `全部成品和源代码都在 GitHub：${lk('github.com/jackxswm-dotcom/claude-code-project')}`, ['成品', '位置'], [['网站“波点货架” v4.1', 'versions/v4.1/波点货架.html，下载后双击打开'], ['课程报告（研究方法和完整结果）', 'versions/v4.1/课程报告.pdf'], ['本报告', 'versions/v4.1/项目报告.pdf'], ['每一版的记录和当时的网站', 'CHANGELOG.md，versions/'], ['数据处理、预测、网站和测试代码', 'sql/，src/，site/，server/，cloud/']], { w: [42, 58] })
  + h(2, '参考文献')
  + `<ol class="ref">${[`Chen D. Online Retail II[DB/OL]. UCI Machine Learning Repository, 2012. DOI: ${lk('doi.org/10.24432/C5CG6D', '10.24432/C5CG6D')}.`, 'Croston J D. Forecasting and stock control for intermittent demands[J]. Operational Research Quarterly, 1972, 23(3): 289-303.', 'Syntetos A A, Boylan J E. The accuracy of intermittent demand estimates[J]. International Journal of Forecasting, 2005, 21(2): 303-314.', 'Kolassa S. Why the “best” point forecast depends on the error or accuracy measure[J]. International Journal of Forecasting, 2020, 36(1): 208-211.', 'Silver E A, Pyke D F, Thomas D J. Inventory and Production Management in Supply Chains[M]. 4th ed. Boca Raton: CRC Press, 2017.', 'Teunter R H, Babai M Z, Syntetos A A. ABC classification: service levels and inventory costs[J]. Production and Operations Management, 2010, 19(3): 343-352.', 'Ries E. The Lean Startup[M]. New York: Crown Business, 2011.', `Nielsen J. 10 Usability Heuristics for User Interface Design[EB/OL]. Nielsen Norman Group, 1994. ${lk('www.nngroup.com/articles/ten-usability-heuristics')}`, `W3C. Web Content Accessibility Guidelines (WCAG) 2.2[S/OL]. 2023. ${lk('www.w3.org/TR/WCAG22')}`].map(x => `<li lang="en">${x}</li>`).join('')}</ol>`;

const cj = process.env.CJK ? [['400 500', 'Regular'], ['600 700', 'Bold']].map(([w, n]) => `@font-face{font-family:CJ;font-weight:${w};src:url(${url(path.join(path.resolve(process.env.CJK), `NotoSansSC-${n}.ttf`))})}`).join('') : '';
const css = `${cj}@font-face{font-family:Bw;font-weight:400 500;src:url(${url(at('site/src/fonts/b500.woff2'))});unicode-range:U+20-7E,U+A3,U+D7,U+2212}@font-face{font-family:Bw;font-weight:600 700;src:url(${url(at('site/src/fonts/b600.woff2'))});unicode-range:U+20-7E,U+A3,U+D7,U+2212}@font-face{font-family:Bl;src:url(${url(at('site/src/fonts/b500.woff2'))})}
@page{size:A4;margin:21mm 24mm 20mm;@bottom-left{content:"波点货架　项目报告";font:8pt Bw,CJ,"Noto Sans CJK SC";color:${C.mut};padding-bottom:6mm}@bottom-right{content:counter(page);font:500 9pt Bw,CJ,"Noto Sans CJK SC";color:${C.ink};padding-bottom:6mm}}
@page cover{margin:0;@bottom-left{content:none}@bottom-right{content:none}}
*{box-sizing:border-box}html{-webkit-print-color-adjust:exact}body{margin:0;font:400 10.4pt/1.78 Bw,CJ,"Noto Sans CJK SC",sans-serif;color:${C.ink};font-variant-numeric:tabular-nums;text-align:justify;text-justify:inter-character;line-break:strict;text-spacing-trim:trim-start;overflow-wrap:anywhere}
p{margin:0 0 7pt;orphans:2;widows:2}b{font-weight:700}sup{font-size:7pt;line-height:0;vertical-align:4pt;color:${C.mut}}.nb{white-space:nowrap}.lk{color:inherit;text-decoration:underline .5pt;text-underline-offset:2pt}ul,ol{margin:0 0 8pt;padding-left:15pt}li{margin:0 0 4pt;padding-left:2pt}li::marker{color:${C.mut};font-weight:500}
h1,h2,h3{text-align:left;break-after:avoid;line-height:1.35;font-weight:700;margin:0}h1{font-size:22pt;break-before:page;border-top:1.6pt solid ${C.ink};padding-top:9pt;margin-bottom:12pt;letter-spacing:.01em}h1.in{break-before:auto;margin-top:26pt}h2{font-size:13.5pt;margin:17pt 0 6pt}h1+h2{margin-top:0}h3{font-size:11.6pt;margin:0 0 3pt}.no{font-weight:500;margin-right:.18em}
.cover{page:cover;width:210mm;height:297mm;padding:17mm 20mm 15mm;background:#e4e7e7;position:relative;text-align:left;break-after:page;overflow:hidden}.cover .top{display:flex;justify-content:space-between;align-items:center;font-size:11.5pt;font-weight:600;border-bottom:1pt solid ${C.ink};padding-bottom:4mm}.brand{display:flex;align-items:center;gap:2.4mm;font-weight:700}.brand svg{width:5.4mm}.ti{font-size:33pt;line-height:1.24;font-weight:700;margin:11mm 0 10mm;position:relative;letter-spacing:.01em}.ti small{position:absolute;right:0;bottom:1.4mm;font-size:15pt;font-weight:400}.lg{font-size:9pt;color:${C.mut};margin:4mm 0 0;display:flex;align-items:center}.lg i{border-radius:50%;margin:0 1.6mm 0 5mm}.lg .d0{width:1.5mm;height:1.5mm;background:${C.hole}}.lg .d1{width:3mm;height:3mm;background:${C.acc}}.who{position:absolute;left:20mm;right:20mm;bottom:15mm;display:grid;grid-template-columns:repeat(4,1fr);gap:7mm}.who span{border-bottom:.8pt solid ${C.ink};padding-bottom:1.6mm;font-size:10pt;color:${C.mut}}
.big{font-size:18pt;margin:0 0 8pt}.abs{break-after:avoid}.kpi{display:grid;grid-template-columns:1.35fr 1fr .8fr 1.15fr;gap:5mm;margin:12pt 0 16pt;border-top:1.2pt solid ${C.ink};padding-top:7pt;text-align:left}.kpi b{display:block;font-size:22pt;font-weight:500;line-height:1.15;letter-spacing:-.01em}.kpi span{font-size:9pt;color:${C.mut}}
.toc{columns:2;column-gap:11mm;font-size:9.6pt;line-height:1.5;text-align:left}.toc a{display:flex;color:inherit;text-decoration:none;gap:2mm;padding:1.5pt 0;break-inside:avoid;align-items:baseline}.toc a.l1{font-weight:700;margin-top:7pt;font-size:10.4pt;break-after:avoid}.toc a.l1:first-child,.toc a.br{margin-top:0}.toc a.br{break-before:column}.toc a i{flex:1;border-bottom:.5pt dotted #a9b0b2}.toc a span:last-child{font-weight:500;white-space:nowrap}
figure{margin:7pt 0 11pt;break-inside:avoid}figcaption,.cap,.note{font-size:8.8pt;line-height:1.5;color:${C.mut};text-align:left}figcaption{margin-top:4pt}figcaption b,.cap b{color:${C.ink};margin-right:.7em;font-weight:600}.plate{background:${C.plate};border-radius:3pt;padding:11pt 12pt 9pt}.plate svg{font-family:Bw,CJ,"Noto Sans CJK SC"}img{display:block;width:100%}.sh img{border:.6pt solid #b9c0c2;border-radius:2.5pt}
.tb{margin:9pt 0 12pt;break-inside:avoid}.cap{margin:0 0 4pt;break-after:avoid}table{width:100%;border-collapse:collapse;font-size:9.2pt;line-height:1.55;text-align:left;table-layout:fixed;border-top:1.2pt solid ${C.ink};border-bottom:.8pt solid ${C.ink}}th{font-weight:400;color:${C.mut};font-size:8.8pt;border-bottom:.6pt solid ${C.mut};padding:3.6pt 9pt 3.6pt 0;vertical-align:bottom}td{padding:4.2pt 9pt 4.2pt 0;vertical-align:top;border-bottom:.5pt solid ${C.line}}tr:last-child td{border-bottom:0}th:last-child,td:last-child{padding-right:0}.r{text-align:right}.note{margin:4pt 0 0}
.tb.ver{break-inside:auto}.ver tbody,.ver .note{break-inside:avoid}.ver .note{break-before:avoid}.ver td:first-child{font-weight:600}.ver tr.ph td{background:${C.plate};font-weight:700;font-size:8.8pt;padding:2.6pt 0 2.6pt 5pt;white-space:nowrap;border-bottom:0}.ver td{padding-top:3.4pt;padding-bottom:3.4pt}
.ba{margin:8pt 0 10pt;border-top:1.2pt solid ${C.ink};border-bottom:.8pt solid ${C.ink};text-align:left;break-inside:avoid}.ba>div{display:grid;grid-template-columns:1.25fr 1fr 1.25fr 1fr;align-items:baseline;gap:4mm;padding:5pt 0;border-bottom:.5pt solid ${C.line}}.ba>div:last-child{border:0}.ba b{font-size:18pt;font-weight:500;line-height:1.2}.ba span{font-size:9.4pt}.ba .hd span,.ba>div>span:last-child{color:${C.mut};font-size:9pt}.ba .hd{padding:3.6pt 0;border-bottom:.6pt solid ${C.mut}}.ba>div:nth-last-child(2){border-bottom:.8pt solid ${C.ink}}
.did{list-style:none;padding:0;counter-reset:d;margin-top:2pt}.did li{counter-increment:d;display:grid;grid-template-columns:9mm 34mm 1fr;padding:6pt 0;margin:0;border-top:.5pt solid ${C.line};break-inside:avoid}.did li:first-child{border-top:.8pt solid ${C.ink}}.did li::before{content:counter(d);font-size:16pt;font-weight:500;line-height:1.1}.did span{font-size:9.9pt;line-height:1.7}
.it{display:grid;grid-template-columns:23mm 1fr;gap:5mm;border-top:.8pt solid ${C.ink};padding:8pt 0 9pt;break-inside:avoid;text-align:left}.it .v b{display:block;font-size:19pt;font-weight:500;line-height:1.05}.it .v span{font-size:8.8pt;color:${C.mut}}.ask{font-size:9.6pt;color:${C.mut};margin:0 0 4pt}.it dl{display:grid;grid-template-columns:9.5mm 1fr;margin:0;font-size:9.8pt;line-height:1.7;row-gap:2.5pt}.it dt{font-weight:700}.it dd{margin:0;text-align:justify}
.ui{display:grid;grid-template-columns:1fr 1fr;gap:4mm;margin-bottom:3.4mm}.u3{grid-template-columns:repeat(3,1fr);margin-bottom:0}.ui img{border:.6pt solid #b9c0c2;border-radius:2pt}.ui span{display:block;font-size:8.8pt;line-height:1.5;color:${C.mut};margin-top:2pt;text-align:left}.ui span b{color:${C.ink};margin-right:.6em;font-weight:600}
.fm{background:${C.plate};border-radius:3pt;padding:7pt 12pt;text-align:center;font-size:11pt;word-spacing:.16em;margin:3pt 0 9pt;break-inside:avoid}.wb{display:flex;align-items:center;gap:5pt}.wb i{height:8pt;background:${C.hole};border-radius:0 2.5pt 2.5pt 0}
.flow{list-style:none;padding:0;margin:4pt 0 12pt;display:grid;grid-template-columns:repeat(6,1fr);gap:3mm;counter-reset:f;text-align:left;break-inside:avoid}.flow li{counter-increment:f;padding:5pt 0 0;margin:0;border-top:1.2pt solid ${C.ink};line-height:1.5}.flow li::before{content:counter(f);display:block;font-size:15pt;font-weight:500;line-height:1.2}.flow b{display:block;font-size:9.4pt}.flow span{font-size:8.5pt;color:${C.mut}}
.side{display:grid;grid-template-columns:1fr 92mm;gap:7mm;break-inside:avoid;align-items:start}.side figure{margin-top:2pt}.ph3{display:grid;grid-template-columns:repeat(3,1fr);gap:7mm}.ph3 span{display:block;font-size:8.8pt;line-height:1.5;color:${C.mut};margin-top:3pt;text-align:left}.ph3 b{color:${C.ink};font-weight:600}.two{display:grid;grid-template-columns:1fr 1fr;gap:6mm;break-inside:avoid}
.ref{font-family:Bl,CJ,"Noto Sans CJK SC";padding-left:19pt;font-size:9.2pt;line-height:1.6;text-align:left}.ref li::marker{content:"[" counter(list-item) "] "}`;
const body = ch1() + ch2() + ch3() + ch4() + ch5() + ch6();
function html(pages) {
  const toc = `<h2 class="big">目录</h2><nav class="toc">${heads.map((x, i) => ({ ...x, pg: pages?.[i] ?? '00' })).filter(x => x.lv < 3).map(x => `<a class="l${x.lv}${x.t.startsWith('4 ') ? ' br' : ''}" href="#${x.id}"><span>${x.t.replace(/^([\d.]+)\s+/, '$1　')}</span><i></i><span>${x.pg}</span></a>`).join('')}</nav>`;
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>波点货架：多品类需求预测与库存决策 项目报告</title><style>${css}</style></head><body>${cover}${abstract}${toc}${body.replace(/\{\{(\w+)\}\}/g, (_, k) => refs[k] || (() => { throw Error('没有这张图：' + k); })())}</body></html>`;
}
// 三张样图很大，先缩小
{ const x = await br.newContext({ viewport: { width: 760, height: 487 }, deviceScaleFactor: 1 }); await Promise.all(['方向A-安静留白', '方向B-圣诞橱窗', '方向C-糖果店'].map(async f => { const q = await x.newPage(), t = path.join(TMP, f + '.html'); fs.writeFileSync(t, `<body style="margin:0"><img src="${url(at('design', f + '.png'))}" style="width:760px;display:block">`); await q.goto(url(t)); await q.screenshot({ path: path.join(TMP, f + '.jpg'), type: 'jpeg', quality: 90 }); })); await x.close(); }
const out = at('report', '项目报告.pdf'), page = await br.newPage(), file = path.join(TMP, 'r.html');
async function print(pages) { fs.writeFileSync(file, html(pages)); await page.goto(url(file)); await page.evaluate(() => document.fonts.ready); await page.pdf({ path: out, preferCSSPageSize: true, printBackground: true, outline: true, tagged: true }); }
// 目录页码取自 PDF 书签，再印一遍；两遍的页码必须相同
const where = () => { const o = JSON.parse(execFileSync('python3', ['-c', 'import sys,json\nfrom pypdf import PdfReader\nr=PdfReader(sys.argv[1]);o=[]\ndef w(x):\n  for i in x:\n    if isinstance(i,list): w(i)\n    else: o.append([i.title,r.get_destination_page_number(i)+1])\nw(r.outline);print(json.dumps(o))', out], { encoding: 'utf8' })), nm = s => s.replace(/\s/g, ''); let k = 0; return heads.map(x => { while (k < o.length && nm(o[k][0]) !== nm(x.t)) k++; if (k >= o.length) throw Error('书签里没有：' + x.t); return o[k++][1]; }); };
await print(); const a = where(); await print(a); if (where().join() !== a.join()) throw Error('目录页码没有稳定'); await br.close();
if (process.env.KEEP) console.log(TMP); else fs.rmSync(TMP, { recursive: true });
console.log(`report/项目报告.pdf，${(fs.statSync(out).size / 1e6).toFixed(1)} MB，图 ${nf} 张，表 ${nt} 张`); console.log(heads.map((x, i) => '  '.repeat(x.lv - 1) + x.t + '  ' + a[i]).join('\n'));
