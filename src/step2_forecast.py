"""滚动起点预测对比：基线、平滑类、间断需求法、梯度提升。参数全部在第 50~89 周（训练期后段）上选，测试期只算一次。"""
import json, numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor as HGB
from core import *
c, D = load(); first = c.first_wk.to_numpy(); s = season(D); n = len(D)
one = np.ones(T + 8)
def scale(H, se): return np.array([se[t+1:t+1+H].mean() for t in range(T)])

def score(F, H, lo, hi):              # 起点 t 的目标为 t+1..t+H，全部落在 [lo, hi)
    o = np.arange(lo - 1, hi - H); A = actual(D, H)[:, o]; P = F[:, o]
    return dict(wape=np.abs(A - P).sum()/A.sum(), bias=(P - A).sum()/A.sum())

def croston(a, sba):
    F = np.zeros_like(D); z = np.zeros(n); p = np.ones(n); q = np.ones(n); on = np.zeros(n, bool)
    for t in range(T):
        x = D[:, t]; hit = x > 0; new = hit & ~on
        z = np.where(new, x, np.where(hit, a*x + (1-a)*z, z)); p = np.where(hit & on, a*q + (1-a)*p, p)
        q = np.where(hit, 1, q + 1); on |= hit; F[:, t] = z / p * (1 - a/2 if sba else 1)
    return F
def ma(k): 
    C = np.cumsum(np.pad(D, ((0,0),(k,0))), 1); return (C[:, k:] - C[:, :-k]) / k
def tune(f, grid, se=None):
    e = {float(a): score(cum(f(a), 3, se), 3, W0, TR)['wape'] for a in grid}; a = min(e, key=e.get); return a, e
grid = np.round(np.arange(.02, .51, .02), 2)
aS, eS = tune(lambda a: ses(D, first, a), grid); aD, eD = tune(lambda a: ses(D, first, a, s), grid, s)
aC, _ = tune(lambda a: croston(a, True), grid)
print('alpha', aS, aD, aC)

def feats(t, H):
    past = D[:, :t+1]; age = t + 1 - first; al = np.maximum(age, 0)
    m = lambda k: past[:, -k:].sum(1) / np.maximum(np.minimum(k, al), 1)
    b = m(26); sc = np.maximum(b, .5); f = [np.log(sc), np.log(c.price), al, np.full(n, (t+1) % 52)]
    f += [past[:, -k]/sc for k in (1, 2, 3, 4)] + [m(k)/sc for k in (4, 8, 13, 52)]
    f += [(past[:, -13:] > 0).mean(1), past[:, -13:].std(1)/sc]
    f.append(np.full(n, s[t+1:t+1+H].mean() / s[max(t-12, 0):t+1].mean()))
    ly = D[:, t-51:t-51+H].mean(1)/sc if t >= 52 else np.full(n, np.nan)
    f.append(np.where(first <= t - 52, ly, np.nan))
    return np.column_stack(f), sc
def gbm(H, loss):
    A = actual(D, H); F = np.full_like(D, np.nan)
    for lo, hi in ((50, 70), (70, 89), (89, T)):       # 每折只用目标期早于 lo+1 的样本训练
        X, y, w = [], [], []
        for t in range(12, lo + 1 - H):
            ok = first <= t - 4; f, sc = feats(t, H); X.append(f[ok]); y.append(A[ok, t]/sc[ok]/H); w.append(sc[ok])
        g = HGB(loss=loss, learning_rate=.05, max_iter=250, max_leaf_nodes=15, min_samples_leaf=200, l2_regularization=5, random_state=0)
        g.fit(np.vstack(X), np.concatenate(y), sample_weight=np.concatenate(w))
        for t in range(lo, hi): f, sc = feats(t, H); F[:, t] = np.maximum(g.predict(f), 0)*sc*H
    return F
HS = (1, 2, 3, 4, 5); G = {H: gbm(H, 'poisson') for H in HS}; GA = {H: gbm(H, 'absolute_error') for H in (1, 3)}
Ls, Ld, Cr, Sb = ses(D, first, aS), ses(D, first, aD, s), croston(aC, False), croston(aC, True)
def snaive(H):
    F = np.zeros_like(D)
    for t in range(52, T): F[:, t] = D[:, t-51:t-51+H].sum(1)
    return F
M = {'上周值': lambda H: D*H, '去年同期': snaive, '4周移动平均': lambda H: ma(4)*H, 'Croston': lambda H: Cr*H, 'SBA': lambda H: Sb*H,
     '指数平滑': lambda H: Ls*H, '季节指数平滑': lambda H: cum(Ld, H, s), '梯度提升': lambda H: G[H], '梯度提升(绝对误差)': lambda H: GA[H]}
rows = []
for k, f in M.items():
    r = dict(method=k)
    for H in (1, 3):
        F = f(H); x = score(F, H, TR, T); r |= {f'wape{H}': x['wape'], f'bias{H}': x['bias'], f'val{H}': score(F, H, W0+1, TR)['wape']}
    F = f(3); o = np.arange(TR-1, T-3); A = actual(D, 3)[:, o]; E = np.abs(A - F[:, o])
    for g in ('abc', 'xyz'):
        for v in 'ABC' if g == 'abc' else 'XYZ':
            q = (c[g] == v).to_numpy(); r['w_'+v+('' if g=='abc' else '')] = E[q].sum()/A[q].sum() if q.any() else None
    rows.append(r)
tab = pd.DataFrame(rows); tab.to_csv(ROOT/'results/forecast_metrics.csv', index=False); print(tab.round(3).to_string())
np.savez_compressed(ROOT/'results/forecast.npz', A3=GA[3], **{f'G{H}': G[H] for H in HS})
(ROOT/'results/params.json').write_text(json.dumps(dict(alpha=aS, alpha_season=aD, alpha_croston=aC, curve=eS, curve_season=eD, season=s.tolist(),
    lift=float(D[:, TR:].mean()/D[:, W0:TR].mean() - 1), lift_yoy=float(D[:, TR:104].sum()/D[:, TR-52:52].sum() - 1))))
