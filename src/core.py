"""预测与库存仿真的核心函数。看板 app.js 里有同一套公式的 JS 版，由 step4_checks 逐 SKU 对账。"""
import numpy as np, pandas as pd, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[1]
T, TR, W0 = 106, 90, 50     # 总周数 / 训练周数 / 误差估计起点
WARM = 12                   # 仿真预热周数，不计分

def load():
    c = pd.read_csv(ROOT/'results/classes.csv', dtype={'sku': str})
    w = pd.read_csv(ROOT/'results/weekly_pool.csv', dtype={'sku': str})
    D = w.pivot(index='sku', columns='wk', values='qty').reindex(index=c.sku, columns=range(T)).fillna(0).to_numpy(float)
    return c, D

def season(D):
    """季节指数：只用前 52 周全体入选 SKU 总量，三周居中平滑（首尾相接），均值归一。"""
    s = D[:, :52].sum(0); s = (np.roll(s, 1) + s + np.roll(s, -1)) / 3
    s = np.maximum(s / s.mean(), .3); s /= s.mean()
    return s[np.arange(T + 8) % 52]

def ses(D, first, a, s=None):
    """返回 L[:, t] = 用到第 t 周为止数据的水平值。首四周均值作初值；上市前为 0。"""
    X = D if s is None else D / s[:T]
    L = np.zeros_like(D); l = np.zeros(len(D))
    init = np.array([X[i, f:f+4].mean() for i, f in enumerate(first)])
    for t in range(T):
        l = np.where(t < first, 0, np.where(t < first + 4, init, a * X[:, t] + (1 - a) * l)); L[:, t] = l
    return L

def cum(L, H, s=None):
    """F[:, t] = 第 t 周末对未来 H 周累计需求的预测"""
    if s is None: return L * H
    return L * np.array([s[t+1:t+1+H].sum() for t in range(T)])

def actual(D, H):
    A = np.full(D.shape, np.nan)
    for t in range(T - H): A[:, t] = D[:, t+1:t+1+H].sum(1)
    return A

def sigma(F, D, H, scale=None, lo=W0, end=TR):
    """H 周累计误差的均方根，只用目标期完全落在 end 之前的起点"""
    sc = np.ones(T) if scale is None else scale
    o = np.arange(lo, end - H); e = (actual(D, H)[:, o] - F[:, o]) / sc[o]
    return np.sqrt((e**2).mean(1))

def simulate(D, F, sg, z, L, price, start=TR, stop=T, scale=None):
    """每周盘点、补到目标水平 S=F+z·σ；周末下单，L 周后到货，缺货即流失。返回逐 SKU 指标。"""
    n = len(D); sc = np.ones(T) if scale is None else scale; z = np.broadcast_to(z, n)
    t0 = start - WARM
    S = lambda t: np.maximum(np.ceil(F[:, t] + z * sg * sc[t] - 1e-9), 0)
    on = S(t0 - 1); pipe = np.zeros((n, T + L + 2)); r = dict(sold=0., dem=0., inv=0., ok=0.)
    for t in range(t0, stop):
        on = on + pipe[:, t]; sold = np.minimum(on, D[:, t]); on = on - sold
        if t >= start:
            r['sold'] += sold; r['dem'] += D[:, t]; r['inv'] += on; r['ok'] += (sold >= D[:, t])
        ip = on + pipe[:, t+1:t+1+L].sum(1)
        pipe[:, t+L+1] += np.maximum(S(t) - ip, 0)
    k = stop - start
    return dict(sold=r['sold'], dem=r['dem'], inv=r['inv']/k, ok=r['ok']/k, val=r['inv']/k*price)

def kpi(r, price, m=None):
    m = np.ones(len(price), bool) if m is None else m
    return dict(fill=r['sold'][m].sum()/r['dem'][m].sum(), fill_val=(r['sold']*price)[m].sum()/(r['dem']*price)[m].sum(),
                nostock=r['ok'][m].mean(), inv=r['val'][m].sum(), units=r['inv'][m].sum())
