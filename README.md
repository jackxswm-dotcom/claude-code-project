# 多品类需求预测与库存决策研究

| 文件 | 用途 |
|---|---|
| `report/课程报告.docx` / `.pdf` | 课程报告 |
| `dist/波点货架.html` | **新版网站**，双击即可打开，也可放到任意静态网站 |
| `dist/index.html` | 旧版看板，保留备用 |
| `site/` | 新版网站源码（React、GSAP、React Bits），公式沿用 `web/model.js` |
| `sql/` | 清洗、周汇总、ABC-XYZ（DuckDB） |
| `src/` | 预测、仿真、核对、生成看板与报告 |
| `web/` | 仿真公式与旧版看板源码，由 step5 拼成 `dist/index.html` |
| `CHANGELOG.md`、`versions/` | 每次迭代改了什么，以及各版本的成品 |
| `results/` | 中间结果与指标 |

## 从头运行

从 <https://archive.ics.uci.edu/dataset/502/online+retail+ii> 下载 `online_retail_II.xlsx`，放到 `data/raw/`，然后：

```bash
pip install -r requirements.txt
python src/step1_sql.py data/raw/online_retail_II.xlsx
python src/step2_forecast.py
python src/step3_inventory.py
python src/step5_export.py
python src/step4b_check_backtest.py   # “先考考它”与 Python 独立实现对账
python src/step4_checks.py     # 需要 Node.js；27 项应全部 PASS
cd site && npm install && node build.mjs && cd ..   # 生成新版网站
node site/test.cjs             # 需要 Playwright；47 项应全部 PASS
python src/step6_report.py     # 需要 LibreOffice、poppler、Noto CJK 字体
```

数据：Chen, D. (2012). Online Retail II. UCI Machine Learning Repository. DOI 10.24432/C5CG6D，CC BY 4.0。
