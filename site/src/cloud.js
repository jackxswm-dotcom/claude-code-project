// Supabase 云端：直接调用它的官方接口，不引入 SDK。cloud/test.mjs 核对时用的也是这一份代码
const DOMAIN = '@users.retrospot.invalid';                       // .invalid 是保留域名，永远不会有真的邮箱，所以不会给任何人发信
const err = (msg, status, code = '') => Object.assign(Error(msg), { status, code });
export const cleanName = s => String(s).normalize('NFKC').trim().toLowerCase();
export function checkPassword(pw, name = '') {
  const p = pw.toLowerCase();
  if (pw.length < 8) return '密码至少 8 位。'; if (new TextEncoder().encode(pw).length > 72) return '密码太长了，请控制在 72 个字母以内。';
  return p === name || /^(.)\1+$/.test(pw) || ['12345678', '123456789', '1234567890', 'password', '11111111', 'qwertyui', '88888888'].includes(p) ? '这个密码太容易被猜到，请换一个。' : '';
}
export const checkNew = (name, pw) => (/^[\p{L}\p{N}_-]{2,20}$/u.test(cleanName(name)) ? checkPassword(pw, cleanName(name)) : '用户名要 2～20 个字，可以用中文、字母、数字。');

// 读 config.js：没填返回 null；填错了返回 { error }，会直接显示在网页上，管理员一看就知道差在哪
export function readConfig(c) {
  const u = String(c?.url || '').trim(), key = String(c?.key || '').trim(); if (!u && !key) return null;
  const ref = /^https:\/\/([a-z0-9]{8,40})\.supabase\.co(?:\/|$)/.exec(u)?.[1] || /supabase\.com\/dashboard\/project\/([a-z0-9]{8,40})/.exec(u)?.[1], local = /^http:\/\/127\.0\.0\.1:\d+$/.test(u); let role = '';
  if (key.startsWith('eyJ')) try { role = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role; } catch {}
  if (/^sb_secret_/.test(key) || role === 'service_role') return { error: 'config.js 里填成了私密密钥，别人能用它看到所有数据。请马上到 Supabase 的 API Keys 里删掉它，换成 sb_publishable_ 开头的公开密钥。' };
  if (!/^sb_publishable_[\w-]+$/.test(key) && role !== 'anon') return { error: 'config.js 里的 key 不对，应该以 sb_publishable_ 开头。' };
  if (!ref && !local) return { error: 'config.js 里的 url 不对，应该像 https://xxxx.supabase.co。' };
  return { url: local ? u : `https://${ref}.supabase.co`, key, contact: String(c.contact || '').slice(0, 100) };
}

// 销量按商品打包再传，比一天一行小得多
const pack = rows => { const m = new Map(); for (const [s, t, q] of rows) { let r = m.get(s); if (!r) m.set(s, r = [s, [], []]); r[1].push(t); r[2].push(q); } return [...m.values()]; };
const unpack = list => list.flatMap(([s, d, q]) => d.map((t, i) => [s, t, q[i]]));
const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const browserBox = () => { try { const b = window.localStorage; b.setItem('retrospot-try', '1'); b.removeItem('retrospot-try'); return b; } catch { return memory(); } };   // 浏览器不许存时，登录只在这次打开期间有效

export function supabase({ url, key, contact = '' }, box = browserBox()) {
  const K = 'retrospot-session', known = new Map();                 // known：每家店上次同步过的销量，没变就不重复上传
  const load = () => { try { return JSON.parse(box.getItem(K)); } catch { return null; } };
  const keep = (j, name) => { const s = { at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, name }; box.setItem(K, JSON.stringify(s)); return s; };
  const drop = () => { box.removeItem(K); known.clear(); };
  const EXPIRED = '登录已经过期，请重新登录。';
  async function raw(method, path, body, token) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 60000), text = body === undefined ? undefined : JSON.stringify(body); let r;
    // 保存的内容小的话，交给浏览器在后台发：就算页面马上关掉，也会发完
    try { r = await fetch(url + path, { method, body: text, signal: ctl.signal, keepalive: path.endsWith('/shop_put') && text.length < 20000, headers: { apikey: key, ...(text ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) } }); }
    catch { throw err('连不上云端。可能是网络不好，也可能是云端太久没人用，暂停了。', 0); } finally { clearTimeout(t); }
    const j = await r.json().catch(() => null); if (r.ok) return j;
    const c = j?.error_code || j?.code || '', m = j?.message || j?.msg || '';
    if (r.status === 429) throw err('这个网络上登录或注册的次数太多了，请过几分钟再试。', 429, c);
    if (r.status === 540) throw err('云端太久没人用，暂停了，请联系网站管理员。', 0, c); if (r.status >= 502 && r.status <= 504) throw err('云端暂时没有响应，请稍后再试。', 0, c);
    if (c === 'PGRST202') throw err('云端还差一步：请管理员在 Supabase 的 SQL Editor 里运行安装脚本。', 500, c);
    if (r.status === 401 && /API key/i.test(m)) throw err('config.js 里的公开密钥不对，请管理员重新复制一次。', 500, c);
    throw err(/^PT/.test(c) ? m : '云端出了点问题，请稍后再试。', r.status, c);
  }
  // 登录凭证一小时过期，用长期凭证换新的；多个标签页同时换时排队，避免互相顶掉。who 防止同一浏览器换了账号后存错地方
  const lock = f => (globalThis.navigator?.locks ? navigator.locks.request(K, f) : f());
  const mine = who => { const s = load(); if (!s) throw err(EXPIRED, 401); if (s.name !== who) throw err('这个浏览器已经换了账号登录，请刷新页面。', 401); return s; };
  const token = (who, bad) => { const ok = s => s.at !== bad && s.exp - Date.now() > 60000, s = mine(who); if (ok(s)) return s.at;
    return lock(async () => { const s = mine(who); if (ok(s)) return s.at; try { return keep(await raw('POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: s.rt }), s.name).at; } catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 429) { drop(); throw err(EXPIRED, 401); } throw e; } }); };
  async function rpc(who, fn, args) { const at = await token(who), go = t => raw('POST', '/rest/v1/rpc/' + fn, args, t); try { return await go(at); } catch (e) { if (e.status !== 401) throw e; if (/^PT/.test(e.code)) { drop(); throw e; } return go(await token(who, at)); } }
  const mail = async name => { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cleanName(name)))); return 'u' + Array.from(h, b => b.toString(16).padStart(2, '0')).join('').slice(0, 40) + DOMAIN; };
  const signIn = async (name, password) => { try { return await raw('POST', '/auth/v1/token?grant_type=password', { email: await mail(name), password }); } catch (e) { throw e.status === 400 ? err('用户名或密码不对。', 401) : e; } };
  const CONFIRM = '云端还差一步：请管理员在 Supabase 的 Sign In / Providers 里关掉 Confirm email。';
  return {
    where: 'supabase', contact, needInvite: false,
    me: async () => { const s = load(); return s ? { name: s.name } : null; },
    login: async (name, password) => ({ name: keep(await signIn(name, password), cleanName(name)).name }),
    register: async ({ name, password, agree }) => {
      const bad = checkNew(name, password); if (bad) throw err(bad, 400); if (agree !== true) throw err('请先阅读并同意隐私说明。', 400); const n = cleanName(name); let j;
      try { j = await raw('POST', '/auth/v1/signup', { email: await mail(n), password, data: { name: n } }); }
      catch (e) { throw e.code === 'user_already_exists' ? err('这个用户名已经有人用了。', 409) : e.code === 'weak_password' ? err('这个密码太容易被猜到，请换一个。', 400) : /^(signup_disabled|email_provider_disabled)$/.test(e.code) ? err('现在不开放注册。不登录也可以使用。', 403) : /email/.test(e.code) ? err(CONFIRM, 500, 'confirm') : e; }
      if (!j?.access_token) throw err(CONFIRM, 500, 'confirm'); return { name: keep(j, n).name };
    },
    logout: async () => { const s = load(); try { if (s) await raw('POST', '/auth/v1/logout?scope=local', undefined, await token(s.name)); } catch {} drop(); },
    changePassword: async (old, password) => {
      const { name } = load() || {}, bad = !name ? EXPIRED : checkPassword(password, name); if (bad) throw err(bad, name ? 400 : 401); let j; try { j = await signIn(name, old); } catch (e) { throw e.status === 401 ? err('现在的密码不对。', 403) : e; }
      try { await raw('PUT', '/auth/v1/user', { password }, j.access_token); } catch (e) { throw e.code === 'same_password' ? err('新密码和原来的一样。', 400) : e.code === 'weak_password' ? err('这个密码太容易被猜到，请换一个。', 400) : e; } keep(j, name);
    },
    deleteAccount: async password => { const s = load(); if (!s) throw err(EXPIRED, 401); await rpc(s.name, 'account_delete', { password }); drop(); },
    // 同一个浏览器的别的标签页登录或退出时，这一页跟着变
    onChange: f => { const g = e => { if (e.key === K || e.key === null) { const s = load(); f(s ? { name: s.name } : null); } }; addEventListener('storage', g); return () => removeEventListener('storage', g); },
    // 打开登录页时检查一遍云端装好没有，把还差的一步直接写出来
    check: async () => { try { const s = await raw('GET', '/auth/v1/settings'); if (!s.mailer_autoconfirm) return CONFIRM; await raw('POST', '/rest/v1/rpc/shop_list', {}); } catch (e) { return e.status === 401 || e.status === 403 ? '' : e.message; } return ''; },   // 装好以后，没登录的人就该被拒绝
    as: who => ({
      kind: 'cloud', list: () => rpc(who, 'shop_list', {}),
      get: async id => { const d = await rpc(who, 'shop_get', { shop_id: id }); d.sales = unpack(d.sales); known.set(id, d.sales); return d; },
      put: async d => { const { sales, created, updated, sent, ...light } = d, same = known.get(d.id) === sales, rev = await rpc(who, 'shop_put', { doc: same ? light : { ...light, sales: pack(sales) } }); known.set(d.id, sales); return rev; },
      del: async id => { await rpc(who, 'shop_del', { shop_id: id }); known.delete(id); },
    }),
  };
}
