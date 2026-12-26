import { Component, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { gsap, motionOK } from './lib.js';
export const WORDS = {
  服务水平: '每次补货时，有多大把握不断货。95% 的意思是：100 次里大约 95 次够卖。',
  满足率: '顾客想买 100 件，店里有货、真正卖出去多少件。',
  提前期: '从下单到货进仓库要等几周。等得越久，手上就要备得越多。',
  安全库存: '在预计会卖的数量之外多放的一份，应付突然多卖的情况。',
  目标水平: '手上的货加上已经在路上的货，应该补到这个数。',
  误差: 'WAPE，预测总共差了多少。50% 表示每卖 100 件，各商品各周的预测合起来差 50 件。',
  类别: '按销售额分三档：A 合计占前 80%，B 占到 95%，C 是剩下的。',
};
// 术语旁的“?”：点开一句大白话，再点、按 Esc 或点别处关闭
export function Term({ w }) {
  const [pos, setPos] = useState(null), ref = useRef(null), id = useId();
  useEffect(() => { if (!pos) return; const f = e => { if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current.contains(e.target)) setPos(null); }, g = () => setPos(null); addEventListener('pointerdown', f); addEventListener('keydown', f); addEventListener('scroll', g, { passive: true }); return () => { removeEventListener('pointerdown', f); removeEventListener('keydown', f); removeEventListener('scroll', g); }; }, [pos]);
  const toggle = e => { e.preventDefault(); if (pos) return setPos(null); const r = ref.current.getBoundingClientRect(), W = Math.min(270, innerWidth - 24); setPos({ width: W, left: Math.max(12, Math.min(innerWidth - W - 12, r.left + r.width / 2 - W / 2)), ...(r.top > 200 ? { bottom: innerHeight - r.top + 6 } : { top: r.bottom + 6 }) }); };
  return <span className="term" ref={ref}><button type="button" aria-label={`${w}是什么意思`} aria-expanded={!!pos} aria-controls={id} onClick={toggle}>?</button>{pos && <span id={id} role="status" className="pop" style={pos}><b>{w}</b>{WORDS[w]}</span>}</span>;
}
const STEPS = [
  ['拖一下推杆', '往左少备货，往右多备货。看看有多少孔亮起橙色。', '.sliders'],
  ['点一个橙点', '橙色表示这种商品断过货。点一下，下方会出现它的名字。', '.fields'],
  ['点“查看这件商品”', '看看它每周卖多少，哪几周断过货。', '.pick'],
  ['学会了', '想算自己店里的货，放进销售记录就行。', null],
];
export function Guide({ step, end }) {
  const ref = useRef(null), s = STEPS[step - 1];
  useLayoutEffect(() => {
    if (!step) return; const root = document.documentElement; root.dataset.step = step; root.style.setProperty('--gh', ref.current.offsetHeight + 20 + 'px');
    const t = s[2] && document.querySelector(s[2]), r = t?.getBoundingClientRect(); const small = innerWidth <= 860, room = innerHeight - ref.current.offsetHeight - 32, far = step === 3 ? r?.bottom > innerHeight - 10 : !small ? r?.top > innerHeight * .75 : r?.height < room ? r.bottom > room : r?.top > innerHeight * .35;
    if (r && !(small && step === 3) && (r.top < 60 || far)) scrollTo({ top: r.top + scrollY - (step === 3 ? innerHeight * .6 : 84), behavior: motionOK() ? 'smooth' : 'auto' });
    const a = motionOK() && gsap.from(ref.current, { y: 24, opacity: 0, duration: .35, clearProps: 'all' });
    return () => { delete root.dataset.step; root.style.removeProperty('--gh'); a && a.revert(); };
  }, [step]);
  if (!step) return null;
  return <aside ref={ref} className="guide" aria-label="上手引导"><div aria-live="polite"><p className="gt"><b>{s[0]}</b><span role="img" aria-label={`第 ${step} 步，共 4 步`}>{STEPS.map((_, i) => <i key={i} className={i < step ? 'on' : ''} />)}</span>{step < 4 && <button className="skip" onClick={end}>跳过</button>}</p><p>{s[1]}</p></div>
    {step === 4 && <div className="row"><a className="btn pri" href="#mine" onClick={end}>去算我的货</a><button className="btn" onClick={end}>先随便看看</button></div>}</aside>;
}
export class Safe extends Component { state = { e: 0 }; static getDerivedStateFromError() { return { e: 1 }; } componentDidUpdate(p) { if (this.state.e && p.k !== this.props.k) this.setState({ e: 0 }); } render() { return this.state.e ? <p className="in err">这一部分没能显示。请刷新页面，或换一份数据再试。</p> : this.props.children; } }
