import { useEffect, useState } from 'react';
import { remote } from './store.js';
import { forget } from './Mine.jsx';
import { settle } from './saver.js';
const cloud = remote?.where === 'supabase', contact = remote?.contact;
export const Privacy = () => <ul id="privacy">
  <li><b>会存什么：</b>用户名、加密处理过的密码，以及你放进来的销量、库存和订货记录。{cloud ? '为了保护账号，每次登录的时间、网络地址和浏览器类型也会记下来。' : '为防止有人乱猜密码，会在内存里短暂记录访问地址，不写进数据库。'}</li>
  {cloud && <li><b>存在哪里：</b>Supabase 公司的数据库里，机房不在中国大陆。</li>}
  <li><b>用来做什么：</b>只用来让你在不同设备上打开自己的店，不做分析，不给别人，不放广告。</li>
  <li><b>谁能看到：</b>别的用户看不到。网站管理员有技术上的能力接触数据库，所以请不要放顾客姓名、电话等个人信息。</li>
  <li><b>怎么删除：</b>在“账号”页删除账号，数据立即从数据库清除；{cloud ? 'Supabase 自己的运行日志大约再留 1 天。' : '自动备份里的副本最多再留 7 天。'}</li>
  <li><b>这是课程作品：</b>不保证一直开放，{cloud && '太久没人用时云端还会暂停，'}请定期备份。</li>{contact && <li><b>联系：</b>{contact}</li>}</ul>;
const VS = [['存在哪里', '这台设备', '你的账号'], ['换手机、换电脑', '看不到', '能打开'], ['清除浏览器数据', '会丢', '还在'], ['用到一半断网', '不影响', '联网后自动补存']];

export default function Account({ user, setUser }) {
  const [mode, setMode] = useState('login'), [name, setName] = useState(''), [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [err, setErr] = useState(''), [ok, setOk] = useState(''), [busy, setBusy] = useState(false), [ask, setAsk] = useState(''), [agree, setAgree] = useState(false), [inv, setInv] = useState(''), [todo, setTodo] = useState(''), [sure, setSure] = useState(false), reg = mode === 'register';
  const go = async f => { setErr(''); setOk(''); setBusy(true); try { await f(); setPw(''); setPw2(''); } catch (e) { setErr(e.message); } setBusy(false); }, toggle = k => { setAsk(ask === k ? '' : k); setPw(''); setPw2(''); setErr(''); setOk(''); };
  useEffect(() => { if (!user) remote.check?.().then(setTodo, () => {}); }, [user]);
  const leave = async () => { if (!sure) try { await settle(); } catch { setSure(true); throw Error('刚才的修改还没有存上。再点一次就直接退出，这些修改会丢掉。'); } await remote.logout(); forget(); setUser(null); };
  if (user) return <section className="in deck"><div className="panel"><h1>{user.name}，你好</h1><p className="sub">你的店铺存在账号里，换一台设备登录也能看到。</p></div><div className="plate"><div className="row"><a className="btn pri" href="#mine">打开我的货架</a><button className="btn" disabled={busy} onClick={() => go(leave)}>退出登录</button><button className="btn" aria-expanded={ask === 'pw'} onClick={() => toggle('pw')}>改密码</button><button className="btn" aria-expanded={ask === 'del'} onClick={() => toggle('del')}>删除账号</button></div>
    {ask === 'pw' && <form className="sheet bare" onSubmit={e => { e.preventDefault(); go(async () => { await remote.changePassword(pw, pw2); setAsk(''); setOk('密码改好了。别的设备要用新密码重新登录。'); }); }}><label htmlFor="c-old">现在的密码</label><input id="c-old" type="password" autoComplete="current-password" maxLength={200} value={pw} onChange={e => setPw(e.target.value)} /><label htmlFor="c-new">新密码（至少 8 位）</label><input id="c-new" type="password" autoComplete="new-password" maxLength={200} value={pw2} onChange={e => setPw2(e.target.value)} /><div className="row"><button className="btn pri" disabled={busy || !pw || !pw2}>{busy ? '请稍等…' : '改密码'}</button></div></form>}
    {ask === 'del' && <form className="sheet bare" onSubmit={e => { e.preventDefault(); go(async () => { await remote.deleteAccount(pw); forget(); setUser(null); }); }}><p><b>账号和里面的全部店铺都会删掉，不能找回。</b>需要的话请先备份。</p><label htmlFor="d-pw">输入密码确认</label><input id="d-pw" type="password" autoComplete="current-password" maxLength={200} value={pw} onChange={e => setPw(e.target.value)} /><div className="row"><button className="btn pri" disabled={busy || !pw}>{busy ? '请稍等…' : '确认删除'}</button></div></form>}
    {ok && <p className="toast" role="status">{ok}</p>}{err && <p className="toast bad" role="alert">{err}</p>}</div></section>;
  return <><section className="in deck"><div className="panel"><h1>{reg ? '注册一个账号' : '登录'}</h1><p className="sub">登录后，店铺存在账号里，换设备也能打开。不登录也能用，数据只留在这台设备上。</p></div>
    <div className="plate gate"><form className="sheet bare" onSubmit={e => { e.preventDefault(); go(async () => { const u = reg ? await remote.register({ name, password: pw, agree, invite: inv }) : await remote.login(name, pw); setUser(u); location.hash = 'mine'; }); }}>
      {todo && <p className="toast bad" role="alert" id="todo">{todo}</p>}
      <label htmlFor="u-name">用户名</label><input id="u-name" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={20} value={name} onChange={e => setName(e.target.value)} /><label htmlFor="u-pw">密码{reg && '（至少 8 位）'}</label><input id="u-pw" type="password" autoComplete={reg ? 'new-password' : 'current-password'} maxLength={200} value={pw} onChange={e => setPw(e.target.value)} />
      {reg && remote.needInvite && <><label htmlFor="u-inv">邀请码</label><input id="u-inv" autoComplete="off" value={inv} onChange={e => setInv(e.target.value)} /></>}{reg && <label className="ck"><input id="u-ok" type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} />我看过并同意下方的隐私说明</label>}{reg && <p className="note">没有绑定手机和邮箱，忘记密码只能找网站管理员重置，请记好。不要用你在别处用过的密码。</p>}{err && <p className="toast bad" role="alert">{err}</p>}
      <div className="row"><button className="btn pri" disabled={busy || !name.trim() || !pw || (reg && !agree)}>{busy ? '请稍等…' : reg ? '注册并登录' : '登录'}</button><button type="button" className="link" onClick={() => { setMode(reg ? 'login' : 'register'); setErr(''); }}>{reg ? '已有账号，去登录' : '还没有账号，去注册'}</button></div></form>
      <table className="vs"><thead><tr><th scope="col"><span className="sr">比较</span></th><th scope="col">不登录</th><th scope="col">登录</th></tr></thead><tbody>{VS.map(r => <tr key={r[0]}><th scope="row">{r[0]}</th><td>{r[1]}</td><td>{r[2]}</td></tr>)}</tbody></table></div></section><section className="in spec"><h2>隐私说明</h2><Privacy /></section></>;
}
