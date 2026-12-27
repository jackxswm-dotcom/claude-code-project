// 自动保存：排队写、断网重试、冲突判断。不属于任何一个页面，所以切换页面时也会接着存完
import { same } from './store.js';
const SAVED = { cloud: '已保存到你的账号', local: '已保存在这台设备上', mem: '没有保存：这个浏览器不允许网站存数据，请用备份' };
const fresh = () => ({ doc: null, dirty: false, lost: [], wait: 0, mail: null });     // lost：发出去了、但没收到回音的内容；mail：人不在“我的数据”页时发生的事，回来再说
let slots = {}, s = fresh(), be = null, ui = {}, chain = Promise.resolve(), timer = 0, busy = false; const revs = new Map();
export const attach = (backend, who, callbacks) => { be = backend; s = slots[who] ||= fresh(); ui = callbacks; };    // 每个账号各有一格，没存上的内容不会串到别人那里
export const detach = () => { flush(); ui = {}; };
export const pending = () => (s.dirty ? s.doc : null);
export const takeMail = () => { const m = s.mail; s.mail = null; return m; };
export const loaded = d => { revs.set(d.id, d.rev); return d; };
export const revOf = id => revs.get(id);
export const forget = () => { clearTimeout(timer); slots = {}; s = fresh(); revs.clear(); };
export const discard = async () => { clearTimeout(timer); s.dirty = false; await chain; clearTimeout(timer); s.dirty = false; s.lost = []; };
export const settle = async () => { await flush(); if (s.dirty) throw Error('刚才的修改还没有存上。请等它存好；不想要这些修改的话，刷新页面就行。'); };
export function commit(d) { s.doc = d; s.dirty = true; clearTimeout(timer); timer = setTimeout(flush, be?.kind === 'cloud' ? 1000 : 350); }
// 新建一家店。没收到回音时，用同一个编号再试一次，免得建出两家一样的
export async function add(b, d) {
  for (let again = false; ; again = true) try { d.rev = await b.put(d); return loaded(d); } catch (e) {
    if (again && e.status === 409) { const n = await b.get(d.id); if (same(n, d)) { d.rev = n.rev; return loaded(d); } }
    if (again || e.status !== 0) throw e; await new Promise(ok => setTimeout(ok, 1500));
  }
}
export function flush() {
  clearTimeout(timer); if (!s.dirty || !be) return chain; const q = s, b = be, tell = (k, d) => (ui[k] ? ui[k](d) : (q.mail = [k, d]));
  return (chain = chain.then(async () => {
    if (!q.dirty) return; const d = q.doc; q.dirty = false; busy = true; ui.status?.('正在保存…');
    try {
      revs.set(d.id, await b.put({ ...d, rev: revs.get(d.id) ?? d.rev })); q.lost = []; q.wait = 0;
      ui.status?.(q.dirty ? '正在保存…' : SAVED[b.kind]); ui.okay?.();
    } catch (e) {
      let n = null, x = e; if (e.status === 409) try { n = await b.get(d.id); } catch (y) { if (y.status !== 404) x = y; }
      if (n && q.lost.some(l => same(l, n))) { revs.set(d.id, n.rev); q.lost = []; q.dirty = true; timer = setTimeout(flush, 0); }     // 其实上次存上了，只是没收到回音：接着存就行，不算冲突
      else if (n) { revs.set(d.id, n.rev); q.dirty = false; q.lost = []; ui.status?.(''); tell('replace', n); }                          // 另一台设备真的改过
      else if (x.status === 409) { q.dirty = false; q.lost = []; ui.status?.('没有保存'); tell('gone', d); }                               // 另一台设备上已经删掉
      else {
        q.dirty = true; if (x.status === 0 || x.status >= 500) q.lost = [...q.lost, d].slice(-4);
        if (b.kind === 'cloud' && (x.status === 0 || x.status === 429 || (x.status >= 500 && x.status !== 507))) { q.wait = Math.min(60, (q.wait || 3) * 2); timer = setTimeout(flush, q.wait * 1000); ui.status?.('还没存上，会自动再试'); ui.fail?.('刚才的修改还没有存上，请先别关页面。' + x.message, { retry: true }); }
        else { ui.status?.('没有保存成功'); ui.fail?.(x.name === 'QuotaExceededError' ? '这台设备的存储空间不够，刚才的修改没有保存。' : x.status === 401 ? x.message + '登录后会接着保存刚才的修改。' : x.message, { login: x.status === 401 }); }
      }
    } finally { busy = false; }
  }));
}
addEventListener('online', () => flush()); addEventListener('pagehide', () => flush()); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
addEventListener('beforeunload', e => { if (be?.kind === 'cloud' && (busy || s.dirty)) { flush(); e.preventDefault(); e.returnValue = ''; } });     // 还没存上就关页面：浏览器会先问一句
