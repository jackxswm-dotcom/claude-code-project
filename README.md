# 多品类需求预测与库存决策研究

## 最终版本 v4.1（2026-12-27）

| 成品 | 文件 | 怎么打开 |
|---|---|---|
| 网站“波点货架” | [波点货架.html](versions/v4.1/波点货架.html) | 点进去，按右上角的下载按钮，下载后双击 |
| 项目报告 | [PDF](versions/v4.1/项目报告.pdf) | 开发历程、功能、理论和数据，20 页，可以直接在网页里看 |
| 课程报告 | [PDF](versions/v4.1/课程报告.pdf)、[Word](versions/v4.1/课程报告.docx) | 研究方法和完整结果，PDF 可以直接在网页里看 |
| 迭代记录 | [CHANGELOG.md](CHANGELOG.md) | 每一版提了什么意见、改了什么、怎么验证的 |

登录和云端存储已经写好，还没有上线，步骤见 [cloud/README.md](cloud/README.md)。

## 仓库里有什么

| 文件 | 用途 |
|---|---|
| `versions/v4.1/` | **最终成品**：网站和报告。网页也可以放到任意静态网站 |
| `report/` | 课程报告（`src/step6_report.py` 生成）和项目报告（`src/step7_project_report.mjs` 生成） |
| `cloud/README.md` | **免费上线（带登录和云端存储）的步骤** |
| `online/`、`netlify.toml` | 上线用的网页，由 `site/build.mjs` 生成；`config.js` 里填云端地址和公开密钥 |
| `cloud/` | 云端数据库脚本、核对程序和本机测试环境 |
| `versions/v2.0/` | 第二版看板 |
| `design/` | v4.0 之前画的三个首页方向，未采用，留作记录 |
| `server/` | **自己的服务器版**：注册、登录、SQLite 数据库，只用 Node 自带模块，不依赖任何外部服务 |
| `site/` | 新版网站源码（React、GSAP、React Bits），公式沿用 `web/model.js` |
| `sql/` | 清洗、周汇总、ABC-XYZ（DuckDB） |
| `src/` | 预测、仿真、核对、生成看板与报告 |
| `web/` | 仿真公式与旧版看板源码，由 step5 拼成 `dist/index.html`（`dist/` 是构建产物，不进仓库） |
| `CHANGELOG.md`、`versions/` | 每次迭代改了什么，以及各版本的成品 |
| `results/` | 中间结果与指标 |

## 三种用法

| 用法 | 登录 | 数据在哪 | 怎么开始 |
|---|---|---|---|
| 单文件版 | 没有 | 自己的浏览器 | 双击 `波点货架.html` |
| 云端版 | 有 | Supabase（免费） | 照 [cloud/README.md](cloud/README.md) 做 |
| 自己的服务器版 | 有 | 自己电脑上的 SQLite | 见下面 |

## 启动自己的服务器版

需要 [Node.js](https://nodejs.org) 22.13 或更新版本，不用安装别的东西。

Windows 双击 `启动服务器版.bat`；其他系统运行：

```bash
node server/server.mjs          # 然后打开 http://localhost:3000
```

- 同一个局域网里的人可以用 `http://你的电脑IP:3000` 打开。
- 数据在 `server/data/retrospot.db`，备份时先停止服务器，再复制整个 `server/data` 文件夹。
- 有人忘记密码：`node server/server.mjs --reset 用户名`，会显示一个新密码。
- 目前只在自己电脑或局域网使用。`deploy/` 里有上线配置，但没有在真实服务器上试过。
- 放到公网时必须配 HTTPS，并设置环境变量 `HTTPS=1`，否则密码可能被别人截获。
- 核对：`node server/test.mjs`（33 项）、`node server/test-ui.cjs`（15 项，需要 Playwright）。

## 从头运行

从 <https://archive.ics.uci.edu/dataset/502/online+retail+ii> 下载 `online_retail_II.xlsx`，放到 `data/raw/`，然后：

```bash
pip install -r src/requirements.txt
python src/step1_sql.py data/raw/online_retail_II.xlsx
python src/step2_forecast.py
python src/step3_inventory.py
python src/step5_export.py
python src/step4b_check_backtest.py   # “先考考它”与 Python 独立实现对账
python src/step4_checks.py     # 需要 Node.js；27 项应全部 PASS
cd site && npm install && node build.mjs && cd ..   # 生成网站：dist/（单文件）和 online/（上线用）
node site/test.cjs             # 需要 Playwright；74 项应全部 PASS
python src/step6_report.py     # 需要 LibreOffice、poppler、Noto CJK 字体
node src/step7_project_report.mjs   # 项目报告；需要 Playwright、pypdf、Noto CJK 字体
```

数据：Chen, D. (2012). Online Retail II. UCI Machine Learning Repository. DOI 10.24432/C5CG6D，CC BY 4.0。
字体：Barlow，SIL Open Font License 1.1，许可证见 `site/src/fonts/LICENSE-Barlow.txt`。
