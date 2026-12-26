"""“先考考它”的独立核对：用 Python 另写一遍同样的规则，与网站的 JS 逐商品对账；并确认考试周的数据没有泄漏到参数里。"""
import json, subprocess, sys, numpy as np
from scipy.stats import norm
from core import *
c, D = load(); bad = 0
def ck(n, ok, i=''):
    global bad; bad += not ok; print('PASS' if ok else 'FAIL', n, i)
def lev(d, f, a):
    l = np.zeros(len(d)); m = d[f:f+4].mean(); v = 0.
    for t in range(f, len(d)): v = m if t < f+4 else a*d[t] + (1-a)*v; l[t] = v
    return l
def back(X, L, p):
    n = X.shape[1]; K = max(6, min(16, n//4)); nT = n-K; H = L+1; its = [(i, int(np.argmax(x > 0))) for i, x in enumerate(X) if (x[:nT] > 0).any()]
    def err(i, f, a):
        l = lev(X[i], f, a); r = range(max(f+3, nT//3), nT-H); e = [(X[i][t+1:t+1+H].sum() - l[t]*H)**2 for t in r]; return l, np.mean(e) if e else None, len(e)
    G = [.05, .1, .15, .2, .25, .3, .4, .5]; tot = [sum(e/X[i][:nT].mean()**2 for i, f in its if nT-f >= H+12 for _, e, k in [err(i, f, a)] if k) for a in G]; a = G[int(np.argmin(tot))]; out = {}
    for i, f in its:
        l, e, k = err(i, f, a)
        if nT-f < H+12 or k < 8: continue
        S = lambda t: max(np.ceil(l[t]*H + norm.ppf(p)*e**.5 - 1e-9), 0); t0 = nT-(L+4); on = S(t0-1); arr = {}; sold = dem = o = 0
        for t in range(t0, n):
            on += arr.pop(t, 0); x = min(on, X[i][t]); on -= x
            if t >= nT: sold += x; dem += X[i][t]; o += x < X[i][t]
            arr[t+L+1] = max(S(t) - on - sum(arr.values()), 0)
        out[c.sku[i]] = (sold, dem, int(o))
    return a, K, out
def js(X, L, p):
    rows = [[t*7+4, c.sku[i], X[i][t]] for i in range(len(X)) for t in range(X.shape[1]) if X[i][t] > 0]
    r = subprocess.run(['node', '-e', "const M=require('./web/model.js');let s='';process.stdin.on('data',x=>s+=x).on('end',()=>{const [r,L,p]=JSON.parse(s);console.log(JSON.stringify(M.backtestOwn(r,L,p,true)))})"], input=json.dumps([rows, L, p]), cwd=ROOT, capture_output=True, text=True, check=True); return json.loads(r.stdout)
for name, X, L, p in (('示例 5 件，2 周', D[[0, 3, 10, 60, 500], 53:105], 2, .95), ('300 件，1 周', D[:300, 40:105], 1, .9), ('300 件，4 周', D[600:900, :105], 4, .98)):
    a, K, o = back(X, L, p); r = js(X, L, p); q = {x['id']: (x['sold'], x['dem'], x['out']) for x in r['cur']['per']}
    ck(f'JS=Python {name}', a == r['alpha'] and K == r['K'] and q == o, f"系数 {a}，{len(o)} 件，满足 {r['cur']['fill']:.1%}，没断货 {r['cur']['nostock']:.1%}（设定 {p:.0%}）")
X = D[:200, 53:105].copy(); r1 = js(X, 2, .95); K = r1['K']; X2 = X.copy(); X2[:, -K:] = X2[:, -K:]*7 + 3; r2 = js(X2, 2, .95)
ck('改动考试周的销量，平滑系数不变', r1['alpha'] == r2['alpha'])
first = lambda r: {x['id']: x['wk'][0][1] for x in r['cur']['per']}; big = X.copy(); big[:, -K] = 1e7; Y = big.copy(); Y[:, -K+1:] = Y[:, -K+1:]*9 + 5
ck('考试开始时的库存不受考试周数据影响', first(js(big, 2, .95)) == first(js(Y, 2, .95)))
X = D[:, 53:105]; r = js(X, 2, .95); q = dict(K=r['K'], items=r['items'], fill=r['cur']['fill'], nostock=r['cur']['nostock']); (ROOT/'results/backtest.json').write_text(json.dumps(q)); print('参考：全部商品只给最近 52 周数据', q)
print('失败', bad); sys.exit(bool(bad))
