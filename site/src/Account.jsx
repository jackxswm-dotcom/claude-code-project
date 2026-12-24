import { useState } from 'react';
import { api } from './store.js';
export default function Account({ user, setUser }) {
  const [mode, setMode] = useState('login'), [name, setName] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [del, setDel] = useState(false), reg = mode === 'register';
  const go = async f => { setErr(''); setBusy(true); try { await f(); setPw(''); } catch (e) { setErr(e.message); } setBusy(false); };
  if (user) return <section className="field solo"><div className="in card"><h1>{user.name}，你好</h1><p className="sub">你的店铺存在账号里，换一台设备登录也能看到。</p><div className="row"><a className="btn pri" href="#mine">打开我的货架</a><button className="btn" disabled={busy} onClick={() => go(async () => { await api('POST', '/api/logout', {}); setUser(null); })}>退出登录</button><button className="btn" onClick={() => setDel(!del)}>删除账号</button></div>
    {del && <form className="sheet" onSubmit={e => { e.preventDefault(); go(async () => { await api('DELETE', '/api/account', { password: pw }); setDel(false); setUser(null); }); }}><p><b>账号和里面的全部店铺都会删掉，不能找回。</b>需要的话请先备份。</p><label htmlFor="d-pw">输入密码确认</label><input id="d-pw" type="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} /><div className="row"><button className="btn pri" disabled={busy || !pw}>删除账号</button></div></form>}
    {err && <p className="toast bad" role="alert">{err}</p>}</div></section>;
  return <section className="field solo"><div className="in card"><h1>{reg ? '注册一个账号' : '登录'}</h1><p className="sub">登录后，店铺存在账号里，换设备也能打开。不登录也能用，数据只留在这台设备上。</p>
    <form className="sheet" onSubmit={e => { e.preventDefault(); go(async () => { const r = await api('POST', '/api/' + mode, { name, password: pw }); setUser(r.user); location.hash = 'mine'; }); }}>
      <label htmlFor="u-name">用户名</label><input id="u-name" autoComplete="username" autoCapitalize="none" maxLength={20} value={name} onChange={e => setName(e.target.value)} /><label htmlFor="u-pw">密码{reg && '（至少 8 位）'}</label><input id="u-pw" type="password" autoComplete={reg ? 'new-password' : 'current-password'} maxLength={200} value={pw} onChange={e => setPw(e.target.value)} />
      {reg && <p>没有绑定手机和邮箱，忘记密码只能找网站管理员重置，请记好。不要用你在别处用过的密码。</p>}{err && <p className="toast bad" role="alert">{err}</p>}
      <div className="row"><button className="btn pri" disabled={busy || !name.trim() || !pw}>{busy ? '请稍等…' : reg ? '注册并登录' : '登录'}</button><button type="button" className="link" onClick={() => { setMode(reg ? 'login' : 'register'); setErr(''); }}>{reg ? '已有账号，去登录' : '还没有账号，去注册'}</button></div></form></div></section>;
}
