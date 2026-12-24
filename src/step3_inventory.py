"""库存仿真：安全库存有无、三种预测、统一/分级服务水平、提前期与平滑系数敏感性。"""
import json, numpy as np, pandas as pd
from scipy.stats import norm
from core import *
c, D = load(); first = c.first_wk.to_numpy(); price = c.price.to_numpy(); s = season(D); abc = c.abc.to_numpy()
P = json.loads((ROOT/'results/params.json').read_text()); G = np.load(ROOT/'results/forecast.npz')
Ls, Ld = ses(D, first, P['alpha']), ses(D, first, P['alpha_season'], s)
def model(k, L):
    H = L + 1
    if k == '指数平滑': return cum(Ls, H), None
    sc = np.array([s[t+1:t+1+H].mean() for t in range(T)])
    return (cum(Ld, H, s) if k == '季节指数平滑' else G['A3'] if k == '梯度提升(绝对误差)' else G[f'G{H}']), sc
def run(k, z, L=2, start=TR, stop=T, sg_end=TR, detail=False):
    F, sc = model(k, L); sg = sigma(F, D, L+1, sc, end=sg_end); r = simulate(D, F, sg, z, L, price, start, stop, sc)
    return r if detail else kpi(r, price)
Z = lambda p: norm.ppf(p); KS = ['指数平滑', '季节指数平滑', '梯度提升']; out = {}
out['base'] = [dict(method=k, level=p, **run(k, 0 if p == .5 else Z(p))) for k in KS for p in (.5, .8, .9, .95, .98, .99)]
out['curve'] = [dict(method=k, z=float(z), **run(k, z)) for k in KS for z in np.arange(0, 4.01, .1)]
def at(k, col, v):               # 曲线上插值：达到同样满足率要多少库存
    q = [r for r in out['curve'] if r['method'] == k]; return float(np.interp(v, [r['fill'] for r in q], [r[col] for r in q]))
out['same_fill'] = [dict(target=f, **{k: at(k, 'inv', f) for k in KS}) for f in (.80, .85, .90, .95)]
out['lead'] = [dict(L=L, method=k, **run(k, Z(.95), L)) for L in (1, 2, 3, 4) for k in KS]
# 分级 vs 统一：在验证期（第 74~89 周）挑组合，σ 只用第 74 周前；测试期只检验一次
K = '季节指数平滑'; lv = [.80, .85, .90, .95, .975, .99]
vec = lambda a, b, d: np.select([abc == 'A', abc == 'B'], [Z(a), Z(b)], Z(d))
ub = run(K, Z(.95), start=74, stop=TR, sg_end=74)
g = [(a, b, d, run(K, vec(a, b, d), start=74, stop=TR, sg_end=74)) for a in lv for b in lv for d in lv]
best = max((x for x in g if x[3]['inv'] <= ub['inv']*1.001), key=lambda x: x[3]['fill_val'])
def pair(z, k=K):
    r = run(k, z, detail=True); a = kpi(r, price)
    F, sc = model(k, 2); sg = sigma(F, D, 3, sc)
    lo, hi = 0., 5.                     # 找到库存金额相同的统一水平
    for _ in range(40):
        m = (lo + hi)/2
        if kpi(simulate(D, F, sg, m, 2, price, scale=sc), price)['inv'] < a['inv']: lo = m
        else: hi = m
    u = simulate(D, F, sg, lo, 2, price, scale=sc); rng = np.random.default_rng(0); d = []
    for _ in range(1000):
        i = rng.integers(0, len(D), len(D)); f = lambda q: (q['sold'][i]*price[i]).sum()/(q['dem'][i]*price[i]).sum(); d.append(f(r) - f(u))
    return dict(graded=a, uniform=kpi(u, price), uniform_level=float(norm.cdf(lo)), diff=a['fill_val']-kpi(u, price)['fill_val'], ci=np.percentile(d, [2.5, 97.5]).tolist(),
                by={v: dict(graded=kpi(r, price, abc == v), uniform=kpi(u, price, abc == v)) for v in 'ABC'})
out['grade'] = dict(chosen=best[:3], valid=dict(graded=best[3], uniform=ub), test_chosen=pair(vec(*best[:3])),
                    test_common=pair(vec(.98, .95, .90)), test_reverse=pair(vec(.90, .95, .98)))
out['cls'] = [dict(cell=a+x, n=int(m.sum()), **{k: float(v) for k, v in kpi(run(K, Z(.95), detail=True), price, m).items()})
              for a in 'ABC' for x in 'XYZ' if (m := (abc == a) & (c.xyz == x).to_numpy()).any()]
out['alpha'] = []
for a in (.05, .1, .2, .3, .4):
    L_ = ses(D, first, a, s); F = cum(L_, 3, s); sc = model(K, 2)[1]; out['alpha'].append(dict(alpha=a, **kpi(simulate(D, F, sigma(F, D, 3, sc), Z(.95), 2, price, scale=sc), price)))
# 同等库存金额下，梯度提升 / 季节平滑 相对指数平滑的满足率差，按 SKU 自助抽样
def at_equal_inv(k, ref='指数平滑', L=2):
    a = run(ref, Z(.95), L, detail=True); tgt = a['val'].sum(); lo, hi = 0., 5.
    for _ in range(40):
        m = (lo + hi)/2; lo, hi = (m, hi) if run(k, m, L)['inv'] < tgt else (lo, m)
    b = run(k, lo, L, detail=True); rng = np.random.default_rng(0); d = []
    for _ in range(1000):
        i = rng.integers(0, len(D), len(D)); d.append(b['sold'][i].sum()/b['dem'][i].sum() - a['sold'][i].sum()/a['dem'][i].sum())
    return dict(method=k, ref=kpi(a, price), got=kpi(b, price), diff=kpi(b, price)['fill'] - kpi(a, price)['fill'], ci=np.percentile(d, [2.5, 97.5]).tolist())
out['equal_inv'] = [at_equal_inv(k) for k in KS[1:] + ['梯度提升(绝对误差)']]
out['abs'] = [dict(level=p, **run('梯度提升(绝对误差)', 0 if p == .5 else Z(p))) for p in (.5, .95)]
# 用“一周误差 × √H”代替累计误差会怎样
sq = sigma(Ls, D, 1)*np.sqrt(3); out['sqrt'] = kpi(simulate(D, Ls*3, sq, Z(.95), 2, price), price)
# 缺货周的需求是该商品平时的几倍（指数平滑、95%）
F, _ = model('指数平滑', 2); sg = sigma(F, D, 3); on = np.maximum(np.ceil(F[:, 77] + Z(.95)*sg), 0); pipe = np.zeros((len(D), T+4)); so = []
for t in range(78, T):
    on = on + pipe[:, t]; sold = np.minimum(on, D[:, t]); on = on - sold
    if t >= TR: so += [(i, t, D[i, t], D[i, t] - sold[i]) for i in np.where(sold < D[:, t])[0]]
    pipe[:, t+3] = np.maximum(np.maximum(np.ceil(F[:, t] + Z(.95)*sg - 1e-9), 0) - on - pipe[:, t+1:t+3].sum(1), 0)
mu = D[:, W0:TR].mean(1); so = np.array(so); ra = so[:, 2]/mu[so[:, 0].astype(int)]
out['stockout'] = dict(n=len(so), median_ratio=float(np.median(ra)), share_3x=float((ra >= 3).mean()), lost=float(so[:, 3].sum()),
    lost_top10=float(np.sort(so[:, 3])[::-1][:len(so)//10].sum()/so[:, 3].sum()), all_ratio=float(np.median((D[:, TR:]/mu[:, None]))))
# 缺货是不是大单造成的：最大一张订单占当周销量多少；去掉它之后是否仍会缺货
import duckdb
q = duckdb.connect(str(ROOT/'results/retail.duckdb'), read_only=True).sql("SELECT sku, wk, max(q) mx, sum(q) tot FROM (SELECT sku, wk, Invoice, sum(Quantity) q FROM clean WHERE wk >= 90 GROUP BY 1, 2, 3) GROUP BY 1, 2").df()
b = pd.DataFrame(dict(sku=c.sku.to_numpy()[so[:, 0].astype(int)], wk=so[:, 1].astype(int), lost=so[:, 3])).merge(q, on=['sku', 'wk']); b = b.sort_values('lost', ascending=False).head(len(so)//10)
out['stockout'] |= dict(top_big=float((b.mx/b.tot).median()), top_still=float((b.tot - b.mx > b.tot - b.lost).mean()))
(ROOT/'results/inventory.json').write_text(json.dumps(out, ensure_ascii=False, indent=1, default=float))
for k in ('base', 'same_fill', 'lead', 'cls', 'alpha'): print(k); print(pd.DataFrame(out[k]).round(3).to_string())
for k in ('equal_inv', 'sqrt', 'abs', 'stockout'): print(k, json.dumps(out[k], ensure_ascii=False, default=float))
g = out['grade']; print(g['chosen'], [(k, round(g[k]['uniform_level'], 4), round(g[k]['diff'], 5), g[k]['ci']) for k in g if k.startswith('test')])
