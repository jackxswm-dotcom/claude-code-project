"""把看板需要的数据写成一个 JS 文件，再和 web/ 下的源码拼成单文件 dist/index.html（双击可开，无外部依赖）。"""
import json, numpy as np, pandas as pd
from core import *
c, D = load(); meta = json.loads((ROOT/'results/meta.json').read_text()); P = json.loads((ROOT/'results/params.json').read_text())
G = np.load(ROOT/'results/forecast.npz'); s = season(D); o0 = TR - WARM - 1        # 仿真要用的最早起点
tot = pd.read_csv(ROOT/'results/weekly_total.csv').set_index('wk').reindex(range(T), fill_value=0)   # 圣诞停业周没有记录，补零
gb = {}
for L in (1, 2, 3, 4):
    H = L + 1; F = G[f'G{H}']; sc = np.array([s[t+1:t+1+H].mean() for t in range(T)])
    gb[L] = dict(f=[[round(float(v), 2) for v in r] for r in F[:, o0:T-1]], s=[round(float(v), 3) for v in sigma(F, D, H, sc)])
data = dict(meta=meta, params={k: P[k] for k in ('alpha', 'alpha_season', 'season', 'lift', 'lift_yoy', 'curve', 'curve_season')}, o0=o0,
    total=dict(qty=tot.qty.astype(int).tolist(), rev=tot.rev.round(0).astype(int).tolist()), pool_total=D.sum(0).astype(int).tolist(),
    metrics=pd.read_csv(ROOT/'results/forecast_metrics.csv').round(4).replace({np.nan: None}).to_dict('records'), inv=json.loads((ROOT/'results/inventory.json').read_text()),
    sku=[dict(id=r.sku, n=(r['name'] if isinstance(r['name'], str) else '').strip(), a=r.abc, x=r.xyz, p=round(r.price, 2), f=int(r.first_wk), r=round(r.rev90), cv=round(r.cv, 2), aw=int(r.active_weeks)) for _, r in c.iterrows()],
    d=[' '.join(str(int(v)) if v else '' for v in r) for r in D], gb=gb)
js = json.dumps(data, ensure_ascii=False, separators=(',', ':'), default=float).replace('</', '<\\/')
(ROOT/'results/db.json').write_text(js.replace('<\\/', '</'))      # 新版网站 site/ 读取同一份数据
W = ROOT/'web'; h = (W/'index.src.html').read_text()
h = h.replace('/*CSS*/', (W/'style.css').read_text()).replace('/*DATA*/', 'const DB=' + js + ';').replace('/*MODEL*/', (W/'model.js').read_text()).replace('/*APP*/', (W/'app.js').read_text())
(ROOT/'dist').mkdir(exist_ok=True); (ROOT/'dist/index.html').write_text(h); print('index.html', round(len(h.encode())/1e6, 2), 'MB')
