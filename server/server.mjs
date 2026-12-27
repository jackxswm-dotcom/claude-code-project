// 波点货架 · 服务器版：注册、登录、数据库。只用 Node 自带模块，不需要安装任何东西。
//   node server/server.mjs                 启动，然后打开 http://localhost:3000
//   node server/server.mjs --reset 用户名   忘记密码时，由管理员生成一个新密码
// 环境变量：PORT 端口；DB 数据库文件；HTTPS=1 表示前面有 HTTPS（登录凭证只走加密连接）
//   PROXY=1   前面有且只有一层反向代理（如 Caddy），从它给的 X-Forwarded-For 里取访客地址；没有代理时千万别开
//   CONTACT   写在隐私说明里的联系方式；INVITE 设了就要邀请码才能注册；MAX_USERS、MAX_DB_MB 人数和容量上限
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url'; import { promisify } from 'node:util'; import zlib from 'node:zlib'; import { DatabaseSync } from 'node:sqlite';
const here = path.dirname(fileURLToPath(import.meta.url)), DB = process.env.DB || path.join(here, 'data', 'retrospot.db'), HTTPS = process.env.HTTPS === '1', DAYS = 30, MAX_BODY = 25e6, MAX_SHOPS = 20, MAX_ROWS = 300000, USER_ROWS = 600000, PROXY = process.env.PROXY === '1', CONTACT = (process.env.CONTACT || '').slice(0, 100), INVITE = process.env.INVITE || '', MAX_USERS = +process.env.MAX_USERS || 1000, MAX_DB_MB = +process.env.MAX_DB_MB || 2000;
fs.mkdirSync(path.dirname(DB), { recursive: true }); const db = new DatabaseSync(DB); try { fs.chmodSync(DB, 0o600); } catch {}
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, salt BLOB NOT NULL, hash BLOB NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token BLOB PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS shops(pk INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, id TEXT NOT NULL, name TEXT NOT NULL, lead INTEGER NOT NULL, level REAL NOT NULL, drop_last INTEGER NOT NULL, rev INTEGER NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, UNIQUE(user_id, id));
CREATE TABLE IF NOT EXISTS sales(shop INTEGER NOT NULL REFERENCES shops ON DELETE CASCADE, sku TEXT NOT NULL, day INTEGER NOT NULL, qty REAL NOT NULL, PRIMARY KEY(shop, sku, day)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS stock(shop INTEGER NOT NULL REFERENCES shops ON DELETE CASCADE, sku TEXT NOT NULL, onhand REAL NOT NULL, transit REAL NOT NULL, PRIMARY KEY(shop, sku)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS orders(shop INTEGER NOT NULL REFERENCES shops ON DELETE CASCADE, id TEXT NOT NULL, at INTEGER NOT NULL, got INTEGER NOT NULL, PRIMARY KEY(shop, id)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS order_items(shop INTEGER NOT NULL, order_id TEXT NOT NULL, sku TEXT NOT NULL, qty REAL NOT NULL, PRIMARY KEY(shop, order_id, sku), FOREIGN KEY(shop, order_id) REFERENCES orders ON DELETE CASCADE) WITHOUT ROWID;`);
const q = s => db.prepare(s), scrypt = promisify(crypto.scrypt), hash = (pw, salt) => scrypt(pw.normalize('NFKC'), salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }), sha = t => crypto.createHash('sha256').update(t).digest();   // 库里只存密码和登录凭证的哈希
if (process.argv[2] === '--reset') { const n = (process.argv[3] || '').normalize('NFKC').toLowerCase(), u = q('SELECT id FROM users WHERE name=?').get(n); if (!u) { console.error('没有这个用户'); process.exit(1); } const pw = crypto.randomBytes(9).toString('base64url'), salt = crypto.randomBytes(16); q('UPDATE users SET salt=?, hash=? WHERE id=?').run(salt, await hash(pw, salt), u.id); q('DELETE FROM sessions WHERE user_id=?').run(u.id); console.log('新密码：' + pw); process.exit(0); }
const at = (...p) => path.join(here, '..', ...p, '波点货架.html'), page = [at('dist'), ...(fs.existsSync(path.join(here, '../versions')) ? fs.readdirSync(path.join(here, '../versions')).sort((a, b) => b.localeCompare(a, 'en', { numeric: true })).map(v => at('versions', v)) : [])].find(f => fs.existsSync(f));      // 没有重新生成过网页，就用 versions 里最新的一版
if (!page) { console.error('没找到网页文件。请先运行 site/build.mjs，或从仓库下载 versions 文件夹。'); process.exit(1); }
 const att = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), plain = Buffer.from(fs.readFileSync(page, 'utf8').replace('<title>', () => `<meta name="retrospot-api" content="1" data-contact="${att(CONTACT)}" data-invite="${INVITE ? 1 : ''}"><title>`)), gz = zlib.gzipSync(plain, { level: 9 }), etag = '"' + crypto.createHash('sha256').update(plain).digest('base64url').slice(0, 20) + '"';
const dbMB = () => { try { return (fs.statSync(DB).size + (fs.existsSync(DB + '-wal') ? fs.statSync(DB + '-wal').size : 0)) / 1e6; } catch { return 0; } };
// 每天自动备份一次，留最近 7 份
function backup() { const d = path.join(path.dirname(DB), 'backups'), f = path.join(d, new Date().toISOString().slice(0, 10) + '.db'); try { fs.mkdirSync(d, { recursive: true, mode: 0o700 }); if (fs.existsSync(f)) return; db.prepare('VACUUM INTO ?').run(f); fs.chmodSync(f, 0o600); for (const o of fs.readdirSync(d).filter(x => /^\d{4}-\d\d-\d\d\.db$/.test(x)).sort().slice(0, -7)) fs.unlinkSync(path.join(d, o)); } catch (e) { console.error('自动备份失败：', e.message); } }
class E extends Error { constructor(code, msg) { super(msg); this.code = code; } }
// 限速：同一来源或同一用户名 15 分钟内失败 10 次就要等；注册每小时 20 次
const hits = new Map(), limit = (k, max, ms) => { const now = Date.now(), h = (hits.get(k) || []).filter(t => now - t < ms); hits.set(k, h); if (h.length >= max) throw new E(429, '尝试次数太多，请过一会儿再试。'); return () => h.push(now); };
setInterval(() => { for (const [k, h] of hits) if (!h.length || Date.now() - h.at(-1) > 36e5) hits.delete(k); q('DELETE FROM sessions WHERE expires<?').run(Date.now()); }, 6e5).unref(); if (process.env.BACKUP !== '0') { backup(); setInterval(backup, 36e5).unref(); }
const cookie = (t, age) => `sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${HTTPS ? '; Secure' : ''}`, sid = req => /(?:^|;\s*)sid=([\w-]{43})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
const who = req => { const t = sid(req); return t ? q('SELECT u.id, u.name FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?').get(sha(t), Date.now()) : null; };
const login = (res, id) => { const t = crypto.randomBytes(32).toString('base64url'); q('INSERT INTO sessions VALUES(?,?,?)').run(sha(t), id, Date.now() + DAYS * 864e5); res.setHeader('set-cookie', cookie(t, DAYS * 86400)); };
const read = (req, max = MAX_BODY) => new Promise((ok, no) => { if (!/^application\/json\b/.test(req.headers['content-type'] || '')) return no(new E(415, '请求格式不对。')); let n = 0; const c = []; req.on('data', d => { n += d.length; if (n > max) { no(new E(413, '数据太大了，放不下。')); req.destroy(); } else c.push(d); }).on('end', () => { try { const v = JSON.parse(Buffer.concat(c)); v && typeof v === 'object' ? ok(v) : no(new E(400, '内容不完整。')); } catch { no(new E(400, '内容不完整。')); } }).on('error', no); });
const str = (v, n) => typeof v === 'string' && v.length > 0 && v.length <= n, num = v => typeof v === 'number' && Number.isFinite(v) && v >= 0, int = v => Number.isSafeInteger(v), rows = (a, max, f) => Array.isArray(a) && a.length <= max && a.every(f);
const valid = d => str(d.id, 40) && /^[\w-]+$/.test(d.id) && str(d.name, 40) && [1, 2, 3, 4, 6, 8].includes(d.L) && [.8, .9, .95, .98, .99].includes(d.p) && typeof d.drop === 'boolean' && int(d.rev) && int(d.created)
  && rows(d.sales, MAX_ROWS, r => Array.isArray(r) && str(r[0], 200) && int(r[1]) && num(r[2])) && rows(d.stock, MAX_ROWS, r => Array.isArray(r) && str(r[0], 200) && num(r[1]) && num(r[2])) && rows(d.orders, 5000, o => o && str(o.id, 40) && int(o.at) && int(o.got) && rows(o.items, 20000, i => Array.isArray(i) && str(i[0], 200) && num(i[1])));
const weak = (pw, name) => (pw.length < 8 ? '密码至少 8 位。' : pw.toLowerCase() === name || /^(.)\1+$/.test(pw) || ['12345678', '123456789', '1234567890', 'password', '11111111', 'qwertyui', '88888888'].includes(pw.toLowerCase()) ? '这个密码太容易被猜到，请换一个。' : '');
const meta = s => ({ id: s.id, name: s.name, L: s.lead, p: s.level, drop: !!s.drop_last, rev: s.rev, created: s.created, updated: s.updated });
const tx = f => { db.exec('BEGIN IMMEDIATE'); try { const v = f(); db.exec('COMMIT'); return v; } catch (e) { db.exec('ROLLBACK'); throw e; } };
function save(uid, d) {
  if (dbMB() > MAX_DB_MB) throw new E(507, '网站的存储空间满了，暂时不能保存。请先点“备份”存一份到自己电脑。');
  return tx(() => {
    const old = q('SELECT pk, rev FROM shops WHERE user_id=? AND id=?').get(uid, d.id), now = Date.now(); if (old ? old.rev !== d.rev : d.rev !== 0) throw new E(409, '另一台设备刚改过这家店。');
    if (!old && q('SELECT count(*) n FROM shops WHERE user_id=?').get(uid).n >= MAX_SHOPS) throw new E(400, `一个账号最多 ${MAX_SHOPS} 家店。`);
    const pk = old ? old.pk : Number(q('INSERT INTO shops(user_id,id,name,lead,level,drop_last,rev,created,updated) VALUES(?,?,?,?,?,?,0,?,?)').run(uid, d.id, d.name, d.L, d.p, +d.drop, d.created, now).lastInsertRowid);
    q('UPDATE shops SET name=?, lead=?, level=?, drop_last=?, rev=rev+1, updated=? WHERE pk=?').run(d.name, d.L, d.p, +d.drop, now, pk);
    if (d.sales.length + q('SELECT count(*) n FROM sales WHERE shop IN (SELECT pk FROM shops WHERE user_id=? AND pk<>?)').get(uid, pk).n > USER_ROWS) throw new E(400, '一个账号最多保存 60 万条销量。');
    for (const t of ['order_items', 'orders', 'stock', 'sales']) q(`DELETE FROM ${t} WHERE shop=?`).run(pk);
    let s = q('INSERT OR REPLACE INTO sales VALUES(?,?,?,?)'); for (const r of d.sales) s.run(pk, r[0], r[1], r[2]); s = q('INSERT OR REPLACE INTO stock VALUES(?,?,?,?)'); for (const r of d.stock) s.run(pk, r[0], r[1], r[2]);
    const o = q('INSERT INTO orders VALUES(?,?,?,?)'), i = q('INSERT OR REPLACE INTO order_items VALUES(?,?,?,?)'); for (const r of d.orders) { o.run(pk, r.id, r.at, r.got); for (const x of r.items) i.run(pk, r.id, x[0], x[1]); }
    return d.rev + 1;
  });
}
function load(uid, id) {
  const s = q('SELECT * FROM shops WHERE user_id=? AND id=?').get(uid, id); if (!s) throw new E(404, '没有找到这家店。'); const it = new Map(); for (const r of q('SELECT order_id o, sku, qty FROM order_items WHERE shop=?').all(s.pk)) (it.get(r.o) || it.set(r.o, []).get(r.o)).push([r.sku, r.qty]);
  return { ...meta(s), sales: q('SELECT sku, day, qty FROM sales WHERE shop=?').all(s.pk).map(r => [r.sku, r.day, r.qty]), stock: q('SELECT sku, onhand o, transit t FROM stock WHERE shop=?').all(s.pk).map(r => [r.sku, r.o, r.t]), orders: q('SELECT id, at, got FROM orders WHERE shop=? ORDER BY at DESC').all(s.pk).map(r => ({ ...r, items: it.get(r.id) || [] })) };
}
async function api(req, res, url) {
  const ip = (PROXY && String(req.headers['x-forwarded-for'] || '').split(',').at(-1).trim()) || req.socket.remoteAddress, M = req.method;
  if (M !== 'GET') { const o = req.headers.origin; if (o && new URL(o).host !== req.headers.host) throw new E(403, '请求来源不对。'); }     // 防止别的网站冒充用户提交
  if (url === '/api/health') return { ok: q('SELECT 1 v').get().v === 1 };
  if (url === '/api/me' && M === 'GET') { const u = who(req); return { user: u ? { name: u.name } : null }; }
  if ((url === '/api/register' || url === '/api/login') && M === 'POST') {
    const b = await read(req, 2000), name = typeof b.name === 'string' ? b.name.normalize('NFKC').trim().toLowerCase() : '', pw = b.password; if (typeof pw !== 'string' || pw.length > 200) throw new E(400, '请输入密码。');
    if (url === '/api/register') {
      if (!/^[\p{L}\p{N}_-]{2,20}$/u.test(name)) throw new E(400, '用户名要 2～20 个字，可以用中文、字母、数字。'); const bad = weak(pw, name); if (bad) throw new E(400, bad);
      if (b.agree !== true) throw new E(400, '请先阅读并同意隐私说明。'); if (INVITE && !(typeof b.invite === 'string' && sha(b.invite.trim()).equals(sha(INVITE)))) { limit('v' + ip, 10, 9e5)(); throw new E(403, '邀请码不对。'); }
      if (q('SELECT count(*) n FROM users').get().n >= MAX_USERS || dbMB() > MAX_DB_MB) throw new E(503, '注册人数已满，暂时不能注册。不登录也可以使用。');
      limit('r' + ip, 20, 36e5)(); const salt = crypto.randomBytes(16), h = await hash(pw, salt); let id; try { id = Number(q('INSERT INTO users(name,salt,hash,created) VALUES(?,?,?,?)').run(name, salt, h, Date.now()).lastInsertRowid); } catch { throw new E(409, '这个用户名已经有人用了。'); } login(res, id); return { user: { name } };
    }
    const f1 = limit('i' + ip, 30, 9e5), f2 = limit('n' + name, 10, 9e5), u = q('SELECT * FROM users WHERE name=?').get(name), h = await hash(pw, u ? u.salt : Buffer.alloc(16));   // 用户不存在也照样算一遍，不泄露谁注册过
    if (!u || !crypto.timingSafeEqual(h, Buffer.from(u.hash))) { f1(); f2(); throw new E(401, '用户名或密码不对。'); } login(res, u.id); return { user: { name: u.name } };
  }
  const u = who(req); if (!u) throw new E(401, '登录已经过期，请重新登录。');
  const as = req.headers['x-user']; if (as && as !== encodeURIComponent(u.name)) throw new E(401, '这个浏览器已经换了账号登录，请刷新页面。');     // 防止把甲的店存进乙的账号
  if (url === '/api/logout' && M === 'POST') { q('DELETE FROM sessions WHERE token=?').run(sha(sid(req))); res.setHeader('set-cookie', cookie('', 0)); return {}; }
  if (url === '/api/account' && M === 'DELETE') { const b = await read(req, 2000), r = q('SELECT * FROM users WHERE id=?').get(u.id), f = limit('n' + u.name, 10, 9e5); if (typeof b.password !== 'string' || b.password.length > 200 || !crypto.timingSafeEqual(await hash(b.password, r.salt), Buffer.from(r.hash))) { f(); throw new E(403, '密码不对，账号没有删除。'); } q('DELETE FROM users WHERE id=?').run(u.id); res.setHeader('set-cookie', cookie('', 0)); return {}; }
  if (url === '/api/password' && M === 'POST') {
    const b = await read(req, 2000), r = q('SELECT * FROM users WHERE id=?').get(u.id), f = limit('n' + u.name, 10, 9e5); if ([b.old, b.password].some(x => typeof x !== 'string' || x.length > 200)) throw new E(400, '请输入密码。'); const bad = weak(b.password, u.name); if (bad) throw new E(400, bad);
    if (!crypto.timingSafeEqual(await hash(b.old, r.salt), Buffer.from(r.hash))) { f(); throw new E(403, '现在的密码不对。'); } if (b.old === b.password) throw new E(400, '新密码和原来的一样。');
    const salt = crypto.randomBytes(16); q('UPDATE users SET salt=?, hash=? WHERE id=?').run(salt, await hash(b.password, salt), u.id); q('DELETE FROM sessions WHERE user_id=? AND token<>?').run(u.id, sha(sid(req))); return {};     // 别的设备要用新密码重新登录
  }
  if (url === '/api/shops' && M === 'GET') return { shops: q('SELECT * FROM shops WHERE user_id=? ORDER BY updated DESC').all(u.id).map(meta) };
  const id = /^\/api\/shops\/([\w-]{1,40})$/.exec(url)?.[1]; if (id && M === 'GET') return { shop: load(u.id, id) }; if (id && M === 'DELETE') { q('DELETE FROM shops WHERE user_id=? AND id=?').run(u.id, id); return {}; }
  if (id && M === 'PUT') { const d = await read(req); if (d.id !== id || !valid(d)) throw new E(400, '内容不完整，没有保存。'); return { rev: save(u.id, d) }; }
  throw new E(404, '没有这个地址。');
}
export const server = http.createServer(async (req, res) => {
  res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('x-frame-options', 'DENY'); res.setHeader('referrer-policy', 'no-referrer');
  const url = (req.url || '/').split('?')[0];
  try {
    if (url.startsWith('/api/')) { const v = await api(req, res, url); res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); return res.end(JSON.stringify(v)); }
    if (url === '/' && (req.method === 'GET' || req.method === 'HEAD')) { if (req.headers['if-none-match'] === etag) return res.writeHead(304, { etag }).end(); const z = /\bgzip\b/.test(req.headers['accept-encoding'] || ''); if (HTTPS) res.setHeader('strict-transport-security', 'max-age=15552000'); res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', etag, vary: 'accept-encoding', ...(z ? { 'content-encoding': 'gzip' } : {}), 'cache-control': 'no-cache', 'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" }); return res.end(req.method === 'HEAD' ? undefined : z ? gz : plain); }
    res.writeHead(404).end('没有这个页面');
  } catch (e) { if (!(e instanceof E)) console.error(e); if (!res.headersSent) { res.writeHead(e.code >= 400 && e.code < 600 ? e.code : 500, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ error: e instanceof E ? e.message : '服务器出了点问题，请稍后再试。' })); } }
});
const port = process.env.PORT ?? 3000; server.listen(port, () => console.log(`波点货架已启动：http://localhost:${server.address().port}`));
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(() => { db.close(); process.exit(0); }); server.closeIdleConnections(); setTimeout(() => process.exit(0), 5000).unref(); });
