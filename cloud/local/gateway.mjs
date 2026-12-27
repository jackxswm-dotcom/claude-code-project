// 模拟 Supabase 的网关：检查公开密钥、处理跨域、把 /auth/v1 和 /rest/v1 转给对应的服务。监听 54320
import http from 'node:http'; import crypto from 'node:crypto';
const KEY = 'sb_publishable_localtest', b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), h = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ role: 'anon', iss: 'supabase', iat: 1, exp: 4102444800 }), ANON = h + '.' + crypto.createHmac('sha256', process.env.JWT).update(h).digest('base64url');
const app = (q, r) => {
  const cors = { 'access-control-allow-origin': '*' };
  if (q.method === 'OPTIONS') { r.writeHead(200, { ...cors, 'access-control-allow-headers': q.headers['access-control-request-headers'] || '*', 'access-control-allow-methods': 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS,TRACE,CONNECT', 'access-control-max-age': '3600' }); return r.end(); }
  const k = q.headers.apikey; if (k !== KEY && k !== ANON) { r.writeHead(401, { ...cors, 'content-type': 'application/json' }); return r.end(JSON.stringify({ message: k ? 'Invalid API key' : 'No API key found in request' })); }
  const auth = q.url.startsWith('/auth/v1'), rest = q.url.startsWith('/rest/v1'); if (!auth && !rest) { r.writeHead(404, cors); return r.end(); }
  const hd = { ...q.headers, host: '127.0.0.1' }; delete hd.apikey; if (rest && (!hd.authorization || hd.authorization === 'Bearer ' + KEY)) hd.authorization = 'Bearer ' + ANON;
  const p = http.request({ host: '127.0.0.1', port: auth ? 9998 : 9997, method: q.method, path: q.url.slice(8) || '/', headers: hd }, s => { const o = { ...s.headers }; for (const x of Object.keys(o)) if (x.startsWith('access-control')) delete o[x]; r.writeHead(s.statusCode, { ...o, ...cors, 'access-control-expose-headers': '*' }); s.pipe(r); });
  p.on('error', () => { r.writeHead(502, cors); r.end('{}'); }); q.pipe(p);
};
http.createServer(app).listen(54320, '127.0.0.1');
