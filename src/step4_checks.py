"""自动核对：数据对账、无信息泄漏、Python 与浏览器 JS 仿真逐 SKU 一致。任一失败则退出码非 0。"""
import json, subprocess, sys, numpy as np, pandas as pd
from scipy.stats import norm
from core import *
c, D = load(); m = json.loads((ROOT/'results/meta.json').read_text()); I = json.loads((ROOT/'results/inventory.json').read_text()); P = json.loads((ROOT/'results/params.json').read_text())
bad = 0
def ck(name, ok, info=''):
    global bad; bad += not ok; print('PASS' if ok else 'FAIL', name, info)
r = {x['reason'][0]: x['n'] for x in m['recon']}
ck('原始行数 = 各原因之和', sum(r.values()) == m['raw'], m['raw']); ck('原始行数与 UCI 公布一致', m['raw'] == 1067371); ck('清洗后行数', r['0'] == m['clean'] == 1015071, m['clean'])
ck('入选 SKU', len(c) == 1362); ck('每个 SKU 前 90 周活跃 ≥51 周', ((D[:, :90] > 0).sum(1) >= 51).all()); ck('SKU 无重复', c.sku.is_unique)
tot = pd.read_csv(ROOT/'results/weekly_total.csv'); miss = sorted(set(range(T)) - set(tot.wk)); ck('缺失周只有圣诞停业周', set(miss) <= {4, 56}, miss); ck('周汇总销售额 = 明细销售额', abs(tot.rev.sum() - m['rev']) < 1)
D2 = D.copy(); D2[:, 90:] = 999; f = c.first_wk.to_numpy(); s = season(D)
ck('篡改测试期不影响第 90 周末预测（平滑）', np.array_equal(ses(D, f, P['alpha'])[:, :90], ses(D2, f, P['alpha'])[:, :90]))
ck('篡改测试期不影响季节指数', np.array_equal(s, season(D2))); a = sigma(cum(ses(D, f, P['alpha']), 3), D, 3); b = sigma(cum(ses(D2, f, P['alpha']), 3), D2, 3); ck('篡改测试期不影响 σ', np.array_equal(a, b))
rev = c.rev90.to_numpy(); cb = (np.cumsum(rev) - rev)/rev.sum(); ck('ABC 复算一致', (np.where(cb < .8, 'A', np.where(cb < .95, 'B', 'C')) == c.abc).all())
cv = D[:, :90].std(1, ddof=1)/D[:, :90].mean(1); ck('CV 复算一致', np.allclose(cv, c.cv))
# JS 对账
js = r"""
const fs=require('fs'),M=require('./web/model.js');const h=fs.readFileSync('dist/index.html','utf8');const a=h.indexOf('const DB=')+9,b=h.indexOf('};\n',a)+1;const DB=JSON.parse(h.slice(a,b));
const D=M.parseD(DB.d),o={};for(const k of ['ses','season','gbm'])for(const L of [1,2,3,4]){const f=D.map((_,i)=>M.fit(DB,D,i,k,L));const z=M.Z(.95);const r=M.simAll(DB,D,f,{A:z,B:z,C:z},L);o[k+L]={g:r.g.all,inv:r.per.map(x=>x.inv),sold:r.per.map(x=>x.sold)}}
o.total=DB.total.qty;
console.log(JSON.stringify(o));"""
o = json.loads(subprocess.run(['node', '-e', js], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
G = np.load(ROOT/'results/forecast.npz'); price = c.price.to_numpy(); Ls = ses(D, f, P['alpha']); Ld = ses(D, f, P['alpha_season'], s)
for k in ('ses', 'season', 'gbm'):
    for L in (1, 2, 3, 4):
        H = L+1; sc = None if k == 'ses' else np.array([s[t+1:t+1+H].mean() for t in range(T)]); F = cum(Ls, H) if k == 'ses' else cum(Ld, H, s) if k == 'season' else G[f'G{H}']
        q = simulate(D, F, sigma(F, D, H, sc), norm.ppf(.95), L, price, scale=sc); j = o[f'{k}{L}']; same = np.mean(np.abs(q['inv'] - np.array(j['inv'])) < 1e-6); near = np.mean(np.abs(q['inv'] - np.array(j['inv'])) <= 1); pk = kpi(q, price)
        ck(f'JS=Python {k} L={L}', abs(pk['fill'] - j['g']['fill']) < 5e-4 and (same > .999 if k != 'gbm' else near > .999), f"逐SKU完全一致 {same:.1%}，差≤1件 {near:.1%}，满足率 {pk['fill']:.4f} / {j['g']['fill']:.4f}")
ck('看板总销量 106 周且合计一致', len(o['total']) == T and sum(o['total']) == tot.qty.sum())
i = next(x for x in I['base'] if x['method'] == '指数平滑' and x['level'] == .95); ck('看板与报告同一数字', abs(i['fill'] - o['ses2']['g']['fill']) < 1e-6)
print('失败', bad); sys.exit(bool(bad))
