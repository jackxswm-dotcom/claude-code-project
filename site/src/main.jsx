import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { DB, S0, gbReady, gsap, motionOK } from './lib.js';
import { Guide, Safe } from './Help.jsx';
import Shelf from './Shelf.jsx'; import Product from './Product.jsx'; import Mine, { draft } from './Mine.jsx'; import Account from './Account.jsx'; import Manual from './Manual.jsx'; import { cfgError, remote } from './store.js'; import Study from './Study.jsx';
const V = { shelf: '货架', product: '单品', mine: '我的数据', study: '备货研究', help: '使用说明' };
const route = () => { const h = location.hash.slice(1); if (h.startsWith('product-')) { const i = DB.sku.findIndex(s => s.id === h.slice(8)); return ['product', i < 0 ? null : i]; } return [h in V || (h === 'account' && remote) ? h : 'shelf', null]; };
const hot = window.claude?.hot;
function App({ init }) {
  const [st, setSt] = useState(init.st || S0), [sel, setSel] = useState(route()[1] ?? init.sel ?? 0), [user, setUser] = useState(undefined), [flt, setFlt] = useState(init.flt || { q: '', a: '', x: '', o: 'r' }), [view, setView] = useState(route()[0]), main = useRef(null), first = useRef(true);
  useEffect(() => { const f = () => { const [v, i] = route(); setView(v); if (i != null) setSel(i); scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  useLayoutEffect(() => { if (first.current) { first.current = false; return; } if (!motionOK()) return; const t = gsap.from(main.current, { y: 10, opacity: 0, duration: .28, clearProps: 'all' }); return () => t.revert(); }, [view]);
  const [step, setStep] = useState(() => { try { return init.st || localStorage.getItem('dots-guide') || location.hash ? 0 : 1; } catch { return location.hash ? 0 : 1; } }), u0 = useRef(null);
  const end = () => { setStep(0); try { localStorage.setItem('dots-guide', '1'); } catch {} }, help = () => { location.hash = 'shelf'; u0.current = null; setStep(0); setTimeout(() => { scrollTo(0, 0); setStep(1); }, 60); };
  // 引导靠真实操作推进：拖滑块 → 点圆点 → 打开商品
  useEffect(() => { if (step !== 1) return; const k = [st.u, st.A, st.B, st.C].join(); if (u0.current == null) { u0.current = k; return; } if (u0.current === k) return; const t = setTimeout(() => setStep(2), 900); return () => clearTimeout(t); }, [st, step]);
  useEffect(() => { if (!step || step === 4 || view === 'shelf') return; if (step === 3 && view === 'product') setStep(4); else end(); }, [view]);
  const snap = useRef(); snap.current = { st, sel, flt, text: draft.text };
  useEffect(() => { if (!remote) return setUser(null); remote.me().then(setUser, () => setUser(null)); return remote.onChange?.(n => setUser(u => (u?.name === n?.name ? u : n))); }, []); useEffect(() => { hot?.snapshot?.(() => snap.current); }, []);
  const login = () => { setUser(null); setView('account'); location.hash = 'account'; };      // 没登录，或登录过期时重新登录
  const open = i => { setSel(i); location.hash = 'product-' + DB.sku[i].id; };
  return <><header><div className="in"><a className="brand" href="#shelf"><svg viewBox="0 0 18 18" aria-hidden="true">{[3, 9, 15].flatMap(y => [3, 9, 15].map(x => <circle key={x + '-' + y} className={x === 15 && y === 9 ? 'd1' : 'dk'} cx={x} cy={y} r={x === 15 && y === 9 ? 2.9 : 1.7} />))}</svg>波点货架</a><nav aria-label="页面">{Object.entries(V).map(([k, n]) => <a key={k} href={'#' + k} className={k === 'help' ? 'hp' : undefined} aria-label={n} aria-current={view === k ? 'page' : undefined}>{n}</a>)}{remote && <a className="acc" href="#account" aria-current={view === 'account' ? 'page' : undefined}>{user ? user.name : '登录'}</a>}</nav></div></header>
    {cfgError && <p className="toast bad" role="alert" id="cfg">{cfgError}</p>}<main ref={main}><Safe k={view}>{view === 'shelf' && <Shelf st={st} setSt={setSt} open={open} help={help} onDot={() => setStep(s => (s === 2 ? 3 : s))} />}{view === 'product' && <Product st={st} sel={sel} setSel={setSel} flt={flt} setFlt={setFlt} />}{view === 'help' && <Manual guide={help} />}{view === 'mine' && user !== undefined && <Mine key={user?.name || ''} user={user} goLogin={login} />}{view === 'account' && user !== undefined && <Account user={user} setUser={setUser} />}{view === 'study' && <Study filter={(a, x) => { setFlt({ q: '', a, x, o: 'r' }); setSel(DB.sku.findIndex(s => s.a === a && s.x === x)); location.hash = 'product'; }} />}</Safe></main>
    <footer><div className="in"><p>一个孔是一种商品，共 {DB.sku.length.toLocaleString('en-US')} 种。</p><p>数据：Chen, D. (2012). Online Retail II. UCI Machine Learning Repository. DOI 10.24432/C5CG6D，CC BY 4.0。库存金额按售价中位数折算。界面用到 GSAP、React Bits 和 Barlow 字体。</p></div></footer><Guide step={step} end={end} /></>;
}
let began = false;
const start = async d => { if (began) return; began = true; if (d?.text) draft.text = d.text; if (d?.st?.model === 'gbm' && !(await gbReady)) d.st.model = 'ses'; createRoot(document.getElementById('root')).render(<Safe><App init={d || {}} /></Safe>); };
// 平台会把更新前的状态交回来；最多等 0.8 秒，没有回应就直接打开，绝不卡在加载画面
if (hot?.ready) { setTimeout(() => start(hot.data), 800); try { hot.ready(start); } catch { start(); } } else start(hot?.data);
