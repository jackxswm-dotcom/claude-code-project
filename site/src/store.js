// 一家店 = 一份文档：{id,name,L,p,drop,rev,created,updated, sales:[[商品,日,件数]], stock:[[商品,现有,在途]], orders:[{id,at,got,items:[[商品,件数]]}]}
// 几种后端接口相同：浏览器数据库 IndexedDB、都不行时的内存、登录后的云端（自己的服务器或 Supabase）
import { readTable } from './model.gen.js';
import { readConfig, supabase } from './cloud.js';
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
export const MAX = 300000;
export const newShop = name => ({ id: uid(), name, L: 2, p: .95, drop: true, rev: 0, created: Date.now(), updated: Date.now(), sales: [], stock: [], orders: [] });
export const newOrder = items => ({ id: uid(), at: Date.now(), got: 0, items });
export const rowsOf = d => d.sales.map(([s, t, q]) => [t, s, q]);
// 合并新销量：同一商品同一天以新表为准，所以重复导入不会重复计算
export function merge(sales, rows) {
  const K = (s, t) => t + '\u0000' + s, m = new Map(sales.map(r => [K(r[0], r[1]), r])), add = new Map(); let fresh = 0, changed = 0;
  for (const [t, s, q] of rows) { const k = K(s, t), r = add.get(k); r ? r[2] += q : add.set(k, [s, t, q]); }
  for (const [k, r] of add) { const o = m.get(k); if (!o) fresh++; else if (o[2] !== r[2]) changed++; m.set(k, r); }
  if (m.size > MAX) throw Error(`一家店最多保存 ${MAX.toLocaleString('en-US')} 条记录。可以先按“商品 + 日期”汇总，或分成两家店。`);
  return { sales: [...m.values()], fresh, changed, same: add.size - fresh - changed };
}
const str = (v, n) => typeof v === 'string' && v.length > 0 && v.length <= n, num = v => typeof v === 'number' && Number.isFinite(v) && v >= 0, day = v => Number.isInteger(v) && Math.abs(v) < 1e5;
export function valid(d) {
  return !!d && str(d.id, 40) && /^[\w-]+$/.test(d.id) && str(d.name, 40) && [1, 2, 3, 4, 6, 8].includes(d.L) && [.8, .9, .95, .98, .99].includes(d.p) && typeof d.drop === 'boolean' && [d.sales, d.stock, d.orders].every(Array.isArray) && d.sales.length <= MAX && d.stock.length <= MAX && d.orders.length <= 5000
    && d.sales.every(r => Array.isArray(r) && str(r[0], 200) && day(r[1]) && num(r[2])) && d.stock.every(r => Array.isArray(r) && str(r[0], 200) && num(r[1]) && num(r[2])) && d.orders.every(o => str(o?.id, 40) && num(o.at) && num(o.got) && Array.isArray(o.items) && o.items.length <= 20000 && o.items.every(i => Array.isArray(i) && str(i[0], 200) && num(i[1])));
}
export const backupText = shops => JSON.stringify({ app: '波点货架', v: 1, at: new Date().toISOString(), shops });
export function readBackup(text) {
  let j; try { j = JSON.parse(text); } catch { throw Error('这不是完整的备份内容。请重新选择备份文件，或检查有没有复制全。'); }
  if (j?.app !== '波点货架' || !Array.isArray(j.shops) || !j.shops.length || !j.shops.every(valid)) throw Error('这份备份的内容不对，没有恢复任何数据。');
  return j.shops.map(s => ({ id: uid(), name: s.name, L: s.L, p: s.p, drop: s.drop, rev: 0, created: Date.now(), updated: Date.now(), sales: s.sales, stock: s.stock, orders: s.orders }));   // 恢复成新的店，不覆盖现有的
}
const memMap = new Map(), copy = v => JSON.parse(JSON.stringify(v)), meta = ({ sales, stock, orders, ...m }) => m;
export const mem = { kind: 'mem', list: async () => [...memMap.values()].map(meta), get: async id => copy(memMap.get(id)), put: async d => { memMap.set(d.id, copy(d)); return d.rev; }, del: async id => { memMap.delete(id); } };
const wrap = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
// 只有浏览器明确拒绝时才算“不能存”；打开得慢就一直等，绝不当成没有数据
const opened = new Promise(ok => { const end = ok; try { const r = indexedDB.open('retrospot', 1); r.onupgradeneeded = () => r.result.createObjectStore('shops', { keyPath: 'id' }); r.onsuccess = () => end(r.result); r.onerror = () => end(null); } catch { end(null); } });
const os = async mode => (await opened).transaction('shops', mode).objectStore('shops');
const idb = { kind: 'local', list: async () => (await wrap((await os('readonly')).getAll())).map(meta), get: async id => wrap((await os('readonly')).get(id)),
  put: async d => { const s = await os('readwrite'); s.put(d); await new Promise((ok, no) => { s.transaction.oncomplete = ok; s.transaction.onabort = s.transaction.onerror = () => no(s.transaction.error); }); return d.rev; }, del: async id => { await wrap((await os('readwrite')).delete(id)); } };
export const local = async () => ((await opened) ? idb : mem);
// 两份店铺内容是不是一样：没收到云端回音时，用来判断其实存上了没有
const sorted = a => [...a].sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1] - y[1])), sign = d => JSON.stringify([d.name, d.L, d.p, d.drop, sorted(d.stock), sorted(d.orders.map(o => [o.id, o.at, o.got, sorted(o.items)])), sorted(d.sales)]);
export const same = (a, b) => sign(a) === sign(b);
// —— 登录和云端 —— 有两种来源，都没有就不出现登录入口（单文件版就是这样）：
//   1. server/server.mjs 发出的网页里带有标记，数据存在那台服务器上
//   2. 网页旁边的 config.js 里填了 Supabase 的地址，数据存在 Supabase
const tag = document.querySelector('meta[name=retrospot-api]');
async function api(method, url, body, who) {
  const text = body && JSON.stringify(body); let r; try { r = await fetch(url, { method, keepalive: method === 'PUT' && text.length < 20000, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(who ? { 'x-user': encodeURIComponent(who) } : {}) }, body: text, credentials: 'same-origin' }); } catch { throw Object.assign(Error('连不上服务器。请检查网络，稍后再试。'), { status: 0 }); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(Error(j.error || '服务器出了点问题，请稍后再试。'), { status: r.status }); return j;
}
const node = () => ({
  where: 'server', contact: tag.dataset.contact || '', needInvite: !!tag.dataset.invite, me: async () => (await api('GET', '/api/me')).user, login: async (name, password) => (await api('POST', '/api/login', { name, password })).user, register: async f => (await api('POST', '/api/register', f)).user,
  logout: () => api('POST', '/api/logout', {}), changePassword: (old, password) => api('POST', '/api/password', { old, password }), deleteAccount: password => api('DELETE', '/api/account', { password }),
  as: who => ({ kind: 'cloud', list: async () => (await api('GET', '/api/shops', undefined, who)).shops, get: async id => (await api('GET', '/api/shops/' + id, undefined, who)).shop, put: async d => (await api('PUT', '/api/shops/' + d.id, d, who)).rev, del: async id => { await api('DELETE', '/api/shops/' + id, undefined, who); } }),
});
const cfg = readConfig(window.RETRO_CLOUD), missed = !tag && !window.RETRO_CLOUD && document.querySelector('script[src="config.js"]');
export const remote = tag ? node() : cfg && !cfg.error ? supabase(cfg) : null, cfgError = tag ? '' : cfg?.error || (missed ? '登录功能这次没有加载出来，请刷新页面。账号里的数据没有丢。' : '');
export { readTable };
