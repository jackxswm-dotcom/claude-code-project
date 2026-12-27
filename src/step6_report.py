"""生成课程报告（Word + PDF）。所有数字从 results/ 读取，不手填。"""
import json, subprocess, shutil, numpy as np, pandas as pd, matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH as AL, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from core import *
c, D = load(); m, I, P = (json.loads((ROOT/f'results/{f}.json').read_text()) for f in ('meta', 'inventory', 'params')); F = pd.read_csv(ROOT/'results/forecast_metrics.csv').set_index('method')
R = ROOT/'report'; FG = R/'figures'; FG.mkdir(parents=True, exist_ok=True); pc = lambda v, n=1: f'{v*100:.{n}f}%'; wan = lambda v: f'{v/1e4:.1f}'
base = lambda k, l: next(x for x in I['base'] if x['method'] == k and x['level'] == l); b95, b0, b99 = (base('指数平滑', x) for x in (.95, .5, .99)); sf = {x['target']: x for x in I['same_fill']}; save = lambda t: 1 - sf[t]['梯度提升']/sf[t]['指数平滑']
eq = {x['method']: x for x in I['equal_inv']}; g = I['grade']; gc, gr = g['test_common'], g['test_reverse']; so = I['stockout']; bt = json.loads((ROOT/'results/backtest.json').read_text()); rc = {x['reason'][0]: x['n'] for x in m['recon']}; pp = lambda v, n=2: f'{v*100:.{n}f}'
# —— 图 ——
plt.rcParams.update({'font.family': ['Noto Sans CJK SC', 'WenQuanYi Zen Hei'], 'axes.unicode_minus': False, 'font.size': 10, 'axes.spines.top': False, 'axes.spines.right': False, 'savefig.dpi': 200, 'savefig.bbox': 'tight'})
H, B, K = '#e8400f', '#2a78d6', '#4a4644'
t = pd.read_csv(ROOT/'results/weekly_total.csv').set_index('wk').qty.reindex(range(T), fill_value=0)/1e4
fig, a = plt.subplots(figsize=(6.6, 2.7)); x = pd.date_range('2009-11-30', periods=T, freq='7D'); a.fill_between(x[:91], t[:91], color=H, lw=0); a.fill_between(x[90:], t[90:], color='#222', lw=0); a.set_ylabel('周销量（万件）'); a.set_ylim(0); a.text(x[8], 1.0, '前 90 周：定参数', color='w', weight='bold'); a.text(x[98], 1.0, '测试', color='w', weight='bold', ha='center'); fig.savefig(FG/'1.png'); plt.close()
fig, a = plt.subplots(figsize=(6.6, 3.1)); q = F.sort_values('wape3'); y = np.arange(len(q)); w = .38
a.barh(y - w/2, q.wape3*100, w, color=K, label='WAPE'); a.barh(y + w/2, q.bias3*100, w, color=H, label='偏差'); a.set_yticks(y, q.index); a.invert_yaxis(); a.axvline(0, color='k', lw=.8); a.set_xlabel('占实际需求的百分比（%）'); a.legend(frameon=False)
for i, (u, v) in enumerate(zip(q.wape3, q.bias3)): a.text(u*100+1, i-w/2, f'{u*100:.1f}', va='center', fontsize=8); a.text(max(v*100, 0)+1, i+w/2, f'{v*100:+.1f}', va='center', fontsize=8)
fig.savefig(FG/'2.png'); plt.close()
cu = pd.DataFrame(I['curve']); fig, a = plt.subplots(figsize=(6.6, 3.3))
for k, col, ls in (('指数平滑', K, '--'), ('季节指数平滑', B, '-'), ('梯度提升', H, '-')): r = cu[cu.method == k]; a.plot(r.inv/1e4, r.fill*100 if False else r['fill']*100, color=col, ls=ls, lw=2, label=k)
a.plot(b95['inv']/1e4, b95['fill']*100, 'o', color=K, ms=8, mec='w'); a.annotate(f"95% 服务水平 → 满足 {pc(b95['fill'])}", (b95['inv']/1e4, b95['fill']*100), (75, 84), arrowprops=dict(arrowstyle='-', color=K)); a.set_xlabel('平均库存（万英镑，按售价折算）'); a.set_ylabel('需求满足率（%）'); a.set_xlim(0, 160); a.grid(axis='y', color='#ddd', lw=.6); a.legend(frameon=False, loc='lower right'); fig.savefig(FG/'3.png'); plt.close()
fig, ax = plt.subplots(1, 3, figsize=(6.6, 2.3), sharey=True)
for a, v in zip(ax, 'ABC'):
    u, h = gc['by'][v]['uniform'], gc['by'][v]['graded']; a.bar([0, 1], [u['fill_val']*100, h['fill_val']*100], .6, color=[K, H]); a.set_xticks([0, 1], ['统一', '分级']); a.set_title(f'{v} 类', fontsize=10); a.set_ylim(0, 108)
    for i, z in enumerate((u, h)): a.text(i, z['fill_val']*100+1.5, f"{z['fill_val']*100:.1f}", ha='center', fontsize=9)
ax[0].set_ylabel('金额满足率（%）'); fig.savefig(FG/'4.png'); plt.close()

def build(serif, sans, out, toc=None):
    d = Document(); s = d.sections[0]; s.page_width, s.page_height = Cm(21), Cm(29.7); s.left_margin = s.right_margin = Cm(2.8); s.top_margin = s.bottom_margin = Cm(2.5)
    def font(st, cn, en, sz, b=False):
        f = d.styles[st].font; f.name = en; f.size = Pt(sz); f.bold = b; f.italic = False; f.color.rgb = RGBColor(0, 0, 0); rf = d.styles[st].element.get_or_add_rPr().get_or_add_rFonts(); [rf.attrib.pop(qn('w:'+x), None) for x in ('asciiTheme', 'hAnsiTheme', 'eastAsiaTheme', 'cstheme')]; rf.set(qn('w:eastAsia'), cn)
    font('Normal', serif, 'Times New Roman', 12); font('Title', sans, 'Arial', 24, True); font('Heading 1', sans, 'Arial', 16, True); font('Heading 2', sans, 'Arial', 13, True); font('Caption', sans, 'Arial', 9.5)
    n = d.styles['Normal'].paragraph_format; n.line_spacing = 1.5; n.space_after = Pt(4)
    for h, u, v in (('Heading 1', 20, 8), ('Heading 2', 12, 4)): f = d.styles[h].paragraph_format; f.space_before = Pt(u); f.space_after = Pt(v); f.keep_with_next = True
    def field(p, code, ph=''):
        for kind, tx in (('begin', None), (None, code), ('separate', None), ('t', ph), ('end', None)):
            r = p.add_run()
            if kind == 't': r.text = tx; r.font.size = Pt(11.5); continue
            e = OxmlElement('w:instrText' if kind is None else 'w:fldChar')
            if kind is None: e.text = tx; e.set(qn('xml:space'), 'preserve')
            else: e.set(qn('w:fldCharType'), kind)
            r._r.append(e)
    fp = s.footer.paragraphs[0]; fp.alignment = AL.CENTER; field(fp, 'PAGE', '1')
    def p(x): q = d.add_paragraph(); q.paragraph_format.first_line_indent = Pt(24); q.alignment = AL.JUSTIFY; [setattr(q.add_run(y), 'bold', bool(i % 2)) for i, y in enumerate(x.split('**'))]; return q
    h1 = lambda x: d.add_heading(x, 1); h2 = lambda x: d.add_heading(x, 2)
    cnt = dict(t=0, f=0)
    def cap(x, k): cnt[k] += 1; q = d.add_paragraph(f"{'表' if k == 't' else '图'} {cnt[k]}  {x}", style='Caption'); q.alignment = AL.CENTER; q.paragraph_format.keep_with_next = k == 't'; q.paragraph_format.space_before = Pt(6)
    def tab(title, head, rows, wd=None):
        cap(title, 't'); tb = d.add_table(1, len(head)); tb.alignment = WD_TABLE_ALIGNMENT.CENTER; tb.autofit = False; allr = [head] + rows
        for _ in rows: tb.add_row()
        for j, z in enumerate(wd or []): tb.columns[j].width = Cm(z)
        for i, r in enumerate(allr):
            pr = tb.rows[i]._tr.get_or_add_trPr(); e = OxmlElement('w:cantSplit'); pr.append(e)
            if i == 0: pr.append(OxmlElement('w:tblHeader'))
            for j, v in enumerate(r):
                q = tb.cell(i, j); a = q.paragraphs[0]; ru = a.add_run(str(v)); ru.font.size = Pt(10); ru.bold = i == 0; a.paragraph_format.line_spacing = 1.15; a.paragraph_format.space_after = Pt(2); a.paragraph_format.space_before = Pt(2); a.alignment = AL.LEFT if j == 0 or head[j] in ('说明', '内容') else AL.CENTER; a.paragraph_format.keep_with_next = i < len(allr) - 1
                if wd: q.width = Cm(wd[j])
                bd = OxmlElement('w:tcBorders')
                for side, on in (('top', i == 0), ('bottom', i in (0, len(allr)-1))):
                    if on: e = OxmlElement('w:'+side); e.set(qn('w:val'), 'single'); e.set(qn('w:sz'), '12' if (side == 'top' or i) else '6'); bd.append(e)
                q._tc.get_or_add_tcPr().append(bd)
        d.add_paragraph().paragraph_format.space_after = Pt(2)
    def pic(i, title): q = d.add_paragraph(); q.alignment = AL.CENTER; q.paragraph_format.keep_with_next = True; q.add_run().add_picture(str(FG/f'{i}.png'), width=Cm(15)); cap(title, 'f')
    def li(xs):
        for x in xs: q = d.add_paragraph(style='List Bullet'); [setattr(q.add_run(y), 'bold', bool(i % 2)) for i, y in enumerate(x.split('**'))]
    # 封面
    for _ in range(5): d.add_paragraph()
    q = d.add_paragraph('多品类需求预测与库存决策研究', style='Title'); q.alignment = AL.CENTER; [e.getparent().remove(e) for e in q.style.element.iter(qn('w:pBdr'))]
    q = d.add_paragraph('课程报告'); q.alignment = AL.CENTER; q.runs[0].font.size = Pt(16)
    for _ in range(7): d.add_paragraph()
    for x in ('课程名称', '小组成员', '学　　号', '指导教师', '提交日期'): q = d.add_paragraph(f'{x}：____________________'); q.alignment = AL.CENTER
    d.add_page_break()
    h1('摘要')
    p(f"电商要为上千种商品分别决定订多少货，预测误差和库存成本因此直接相连。本文使用 UCI Online Retail II 公开数据，对 {m['clean']:,} 行真实交易做清洗，选出 {m['pool']:,} 个长期在售商品，用前 90 周确定全部参数，在最后 16 周里逐周模拟预测、盘点、下单和到货，比较不同预测方法和安全库存策略的实际效果。")
    p(f"主要结论有四条。第一，**服务水平不等于需求满足率**：按 95% 服务水平设安全库存，{pc(b95['nostock'])} 的商品周没有缺货，但按件数只满足了 {pc(b95['fill'])} 的需求。第二，安全库存作用明显，不设时满足率只有 {pc(b0['fill'])}。第三，满足 90% 需求时，梯度提升比指数平滑少用 {pc(save(.9), 0)} 的库存，目标越高优势越小。第四，常见的“A 类 98%、B 类 95%、C 类 90%”分级方案，在库存金额相同时没有胜过统一服务水平。")
    p("研究同时交付可复现的代码和一个交互网站。网站可以调整参数实时重算，也可以放入使用者自己的销售数据，得到补货建议。")
    q = d.add_paragraph(); q.add_run('关键词：').bold = True; q.add_run('需求预测；安全库存；服务水平；需求满足率；ABC-XYZ 分类；滚动仿真')
    d.add_page_break(); q = d.add_paragraph(); r = q.add_run('目录'); r.bold = True; r.font.size = Pt(16); q = d.add_paragraph(); q.paragraph_format.line_spacing = 1.15; q.paragraph_format.tab_stops.add_tab_stop(Cm(15.4), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS); field(q, 'TOC \\o "1-2" \\h \\z \\u', '\n'.join(toc or ['x']*40)); d.add_page_break()
    h1('1  引言'); h2('1.1  研究问题')
    p("库存决策的难处在于，订货时需求还没有发生。订多了占用资金，订少了失去销售。教科书的做法是先预测未来需求，再按服务水平加一层安全库存。但真实零售数据里，多数商品的需求既稀疏又不稳定，教科书假设未必成立。本文围绕三个问题展开：")
    li(['名义上的服务水平，与实际满足的需求差多少，差在哪里？', '预测方法的改进，能不能真正转化为更少的库存或更少的缺货？', '按 ABC 分类设置不同服务水平，是否比所有商品用同一水平更划算？'])
    h2('1.2  与常见做法的区别')
    p("许多课程项目止步于比较预测误差。本文把预测放进逐周滚动的库存仿真里，用满足率和平均库存评价，因为误差最小的方法不一定带来最好的库存结果。此外，选品、分类、调参和安全库存全部只用前 90 周数据，最后 16 周只用来检验，避免用未来信息美化结果。")
    h1('2  数据与清洗'); h2('2.1  数据来源')
    p(f"数据来自 UCI 机器学习库的 Online Retail II[1]，是一家英国线上礼品零售商 2009 年 12 月 1 日至 2011 年 12 月 9 日的全部交易。原始文件有两张年度表，共 {m['raw']:,} 行，字段包括发票号、商品编码、描述、数量、时间、单价、客户和国家。许可协议为 CC BY 4.0。")
    h2('2.2  清洗规则与逐项对账')
    p(f"两张年度表在 2010 年 12 月 1 日至 9 日重叠。直接拼接会让这几天的销量翻倍，因此首先剔除跨表重复行 {rc['1']:,} 行。其余规则依次执行，每行只计入第一个命中的原因，见表 1。各项相加恰好等于原始行数。")
    why = {'0': '进入分析', '1': '同一笔交易在两张表各出现一次', '2': '发票号以 C 开头，不是需求', '3': '盘亏、报损等库存调整', '4': '赠品或录入错误', '5': '邮费、手续费、礼品卡、测试商品'}
    tab('数据清洗对账', ['处理', '行数', '占比', '说明'], [[x['reason'][2:], f"{x['n']:,}", pc(x['n']/m['raw'], 2), why[x['reason'][0]]] for x in m['recon'][1:] + m['recon'][:1]] + [['原始合计', f"{m['raw']:,}", '100%', '']], [5, 2.6, 2.2, 5.6])
    p(f"有两点处理需要说明。其一，同一张表内还有 {m['within_dups']:,} 行内容完全相同，可能是重复录入，也可能是同一商品分两次扫码，数据无法区分，因此保留。其二，取消单整单剔除，但没有回头冲减原订单，涉及约 {abs(m['cancelled_units'])/1e4:.0f} 万件，相当于保留销量的 {pc(abs(m['cancelled_units'])/m['clean_units'])}，会使部分商品的需求偏高。")
    h2('2.3  研究对象与数据划分')
    p(f"交易按周汇总，周一为起点，共 106 周，其中两个圣诞周停业、销量为零。入选条件是前 90 周里至少 51 周有销量，得到 {m['pool']:,} 个商品。第 1 至 90 周用于确定参数，第 91 至 106 周（2011 年 8 月 22 日起）用于测试。图 1 显示测试期正好落在圣诞备货旺季：入选商品的周均销量比之前 40 周高 {pc(P['lift'], 0)}。")
    pic(1, '全部商品的周销量与数据划分')
    p(f"入选商品只占测试期全部销售额的 {pc(m['test_rev_share'], 0)}。另有 {pc(m['test_rev_new'], 0)} 来自 2010 年 12 月及以后才首次出现的商品，历史太短，不适合本文的方法。这是结论适用范围的重要边界。")
    h1('3  商品分类'); h2('3.1  ABC-XYZ 矩阵')
    p("ABC 分类按前 90 周销售额排序，累计占比到 80% 的为 A 类，到 95% 的为 B 类，其余为 C 类。XYZ 分类按周需求的变异系数（标准差除以均值，含零销量周），不超过 0.5 为 X 类，不超过 1.0 为 Y 类，其余为 Z 类。")
    ct = pd.crosstab(c.abc, c.xyz); rv = c.groupby(['abc', 'xyz']).rev90.sum()/c.rev90.sum()
    tab('ABC-XYZ 分类结果（商品数，括号内为销售额占比）', ['', 'X 平稳', 'Y 波动', 'Z 剧烈', '合计'], [[f'{a} 类'] + [f"{ct.loc[a, x]}（{pc(rv.get((a, x), 0), 0)}）" for x in 'XYZ'] + [int(ct.loc[a].sum())] for a in 'ABC'] + [['合计'] + [int(ct[x].sum()) for x in 'XYZ'] + [m['pool']]], [2.4, 3.2, 3.2, 3.2, 2.4])
    h2('3.2  通用阈值在这里几乎失效')
    p(f"{pc((c.xyz == 'Z').mean(), 0)} 的商品落入 Z 类，只有 {int((c.xyz == 'X').sum())} 个属于 X 类。0.5 和 1.0 这组阈值常用于销量较大、需求连续的场景。面对大量小额、批发与零售混合的订单，它基本失去区分能力。因此本文只把 XYZ 用作描述，不据此为每一类指定预测方法。")
    h1('4  需求预测'); h2('4.1  参评方法')
    li(['**基线**：上周值、去年同期、4 周移动平均。', f"**指数平滑**：全部商品共用一个平滑系数，验证得到 {P['alpha']}。", f"**季节指数平滑**：先用前 52 周的总销量求季节指数，去除季节影响后再平滑，系数为 {P['alpha_season']}。", '**Croston 与 SBA**[2][3]：把需求拆成“多久来一次”和“一次来多少”，专为间断需求设计。', '**梯度提升**：全部商品共用一个模型，输入近期销量、滚动均值、去年同期、季节指数、价格等。分别用泊松损失（目标为均值）和绝对误差损失（目标接近中位数）训练。'])
    h2('4.2  评价方法')
    p("预测采用滚动起点：站在每个周末，只用当时已知的数据预测未来。评价跨度除未来 1 周外，还看未来 3 周的累计需求，因为提前期 2 周、每周盘点时，一次订货要覆盖的正是 3 周。指标有两个：WAPE 是绝对误差之和除以实际需求之和；偏差是预测总量与实际总量之差的占比，负数代表低估。平滑系数在第 51 至 90 周内选择。")
    h2('4.3  结果')
    tab('测试期预测表现', ['方法', '1 周 WAPE', '1 周偏差', '3 周 WAPE', '3 周偏差', '验证期 3 周 WAPE'], [[k, pc(r.wape1), f'{r.bias1*100:+.1f}%', pc(r.wape3), f'{r.bias3*100:+.1f}%', pc(r.val3)] for k, r in F.iterrows()], [4.2, 2.1, 2.1, 2.1, 2.1, 2.8])
    ab, go, es, ss, sb = F.loc['梯度提升(绝对误差)'], F.loc['梯度提升'], F.loc['指数平滑'], F.loc['季节指数平滑'], F.loc['SBA']
    pic(2, '未来 3 周累计需求的误差与偏差（测试期）')
    p(f"**误差普遍偏大。**最常用的指数平滑，单周 WAPE 为 {pc(es.wape1)}，合并为 3 周后降到 {pc(es.wape3)}。单品层面的周需求本身就难以精确预测，累计后部分波动相互抵消。")
    p(f"**误差最小的方法明显低估。**按绝对误差训练的梯度提升，单周 WAPE 最低，为 {pc(ab.wape1)}，但总量少报 {pc(-ab.bias1, 0)}。原因是需求分布右偏，中位数低于均值，最小化绝对误差会把预测推向中位数[4]。只看 WAPE 选模型，会选到一个系统性低估的模型。它对库存的影响在 5.5 节检验。")
    p(f"**间断需求方法没有显示优势。**SBA 的 3 周 WAPE 为 {pc(sb.wape3)}，高于指数平滑，且低估 {pc(-sb.bias3, 0)}。入选商品至少有一半以上的周有销量，间断程度不高，而旺季需求上升，SBA 的向下修正反而加重了低估。")
    p(f"**方法排名不稳定。**验证期里季节指数平滑（{pc(ss.val3)}）好于指数平滑（{pc(es.val3)}）和梯度提升（{pc(go.val3)}），测试期则反过来。数据只覆盖两个圣诞季，季节规律只能学到一次。对测试期的名次不应过度解读。")
    h1('5  库存决策仿真'); h2('5.1  补货规则')
    p("采用每周盘点、补到目标水平的策略[5]。每周末计算目标水平 S，订货量等于 S 减去现有库存和在途数量，提前期为 L 周：")
    q = d.add_paragraph('S = 未来 (L+1) 周累计需求预测 + z × σ'); q.alignment = AL.CENTER
    p("其中 z 由服务水平决定（95% 对应 1.645），σ 是同一跨度累计预测误差的均方根，用第 51 至 90 周的滚动误差估计。之所以是 L+1 周，是因为本周末下的订单要支撑到下一张订单到货为止。基准提前期取 2 周。数据没有供货信息，这是假设值，5.4 节给出 1 至 4 周的结果。缺货按销售流失处理。正式计分前先运行 12 周预热，消除初始库存的影响。")
    h2('5.2  评价指标')
    li(['**未缺货比例**：没有发生流失的商品周占比，对应教科书中的周期服务水平。', '**需求满足率**：卖出件数除以需求件数，更接近顾客感受。', '**平均库存**：周末库存乘以售价中位数。没有成本数据，因此金额只适合比较，不代表实际占用资金。'])
    h2('5.3  安全库存与服务水平')
    tab('不同服务水平下的结果（提前期 2 周）', ['方法', '服务水平', '需求满足率', '未缺货比例', '平均库存（万英镑）'], [[k, '不设安全库存' if l == .5 else pc(l, 0), pc(r['fill']), pc(r['nostock']), wan(r['inv'])] for k in ('指数平滑', '季节指数平滑', '梯度提升') for l in (.5, .9, .95, .99) for r in [base(k, l)]], [3.4, 3, 2.8, 2.8, 3.8])
    p(f"以指数平滑为例，不设安全库存时只满足 {pc(b0['fill'])} 的需求；按 95% 设置后升到 {pc(b95['fill'])}，平均库存从 {wan(b0['inv'])} 万英镑增至 {wan(b95['inv'])} 万英镑。继续提高到 99%，库存再多 {pc(b99['inv']/b95['inv']-1, 0)}，满足率只多 {pp(b99['fill']-b95['fill'], 1)} 个百分点，边际收益迅速下降。")
    p(f"**为什么 95% 的服务水平只满足了 {pc(b95['fill'])} 的需求？**未缺货比例是 {pc(b95['nostock'])}，与名义值吻合，安全库存公式本身没有失灵。差别在于缺货发生在什么时候。测试期共有 {so['n']:,} 个缺货的商品周，当周需求的中位数是该商品平时周均销量的 {so['median_ratio']:.1f} 倍；缺得最多的 10% 商品周，贡献了 {pc(so['lost_top10'], 0)} 的流失件数。少数需求暴增的商品周决定了损失的规模，而“是否缺货”这个指标看不出缺了多少。在这些缺得最多的商品周里，最大一张订单占当周销量的中位数为 {pc(so['top_big'], 0)}；但即使去掉这张订单，仍有 {pc(so['top_still'], 0)} 会缺货。可见大单是重要原因，却不是唯一原因。")
    h2('5.4  提前期与 σ 的算法')
    ld = {(x['L'], x['method']): x for x in I['lead']}
    tab('提前期敏感性（95% 服务水平）', ['提前期', '指数平滑满足率', '库存（万英镑）', '梯度提升满足率', '库存（万英镑）'], [[f'{L} 周', pc(ld[L, '指数平滑']['fill']), wan(ld[L, '指数平滑']['inv']), pc(ld[L, '梯度提升']['fill']), wan(ld[L, '梯度提升']['inv'])] for L in (1, 2, 3, 4)], [2.4, 3.6, 3.2, 3.6, 3.2])
    p(f"满足率对提前期不敏感，库存却随提前期快速上升。指数平滑下，提前期从 1 周延长到 4 周，平均库存增加 {pc(ld[4, '指数平滑']['inv']/ld[1, '指数平滑']['inv']-1, 0)}。缩短供货时间与改进预测同样值得投入。")
    p(f"σ 的算法也会改变结果。许多教材用“单周误差乘以周数的平方根”近似多周误差，前提是各周误差互不相关。换成这种算法后，同样标称 95%，满足率从 {pc(b95['fill'])} 降到 {pc(I['sqrt']['fill'])}。需求水平一旦上移，各周误差会朝同一方向累积，平方根近似因此低估风险。本文直接用累计误差估计 σ。")
    h2('5.5  预测方法能省多少库存')
    pic(3, '库存与需求满足率的关系（提前期 2 周）')
    tab('达到同一满足率所需的平均库存（万英镑）', ['目标满足率', '指数平滑', '季节指数平滑', '梯度提升', '梯度提升相对指数平滑'], [[pc(k, 0), wan(v['指数平滑']), wan(v['季节指数平滑']), wan(v['梯度提升']), f'-{pc(save(k), 0)}'] for k, v in sf.items()], [2.8, 2.8, 3.2, 2.8, 4.2])
    e1, e2, e3 = eq['梯度提升'], eq['季节指数平滑'], eq['梯度提升(绝对误差)']
    p(f"只比较同一服务水平下的满足率并不公平，因为各方法的库存不同。图 3 把库存和满足率放在一起看，曲线越靠左上越好。在 80% 至 95% 的满足率区间，梯度提升始终占优，但目标从 80% 提高到 95%，节省幅度从 {pc(save(.8), 0)} 缩小到 {pc(save(.95), 0)}。目标越高，库存越由突发需求决定，预测能帮上的忙越少。")
    p(f"对商品做 1,000 次自助抽样检验：库存金额与指数平滑 95% 方案相同时，梯度提升的满足率高 {pp(e1['diff'])} 个百分点，95% 区间为 {pp(e1['ci'][0])} 至 {pp(e1['ci'][1])}，差别可信但不大。季节指数平滑的差别为 {pp(e2['diff'])} 个百分点，区间包含零。")
    p(f"4.3 节中低估明显的绝对误差版本，在这里给出了一个有意义的反例。不设安全库存时，它只满足 {pc(I['abs'][0]['fill'])}，低于均值版本的 {pc(base('梯度提升', .5)['fill'])}。但按它自身误差的均方根设置安全库存后，偏差已被计入 σ，同等库存下满足 {pc(e3['got']['fill'])}，与均值版本的 {pc(e1['got']['fill'])} 接近。可见**预测偏差只有在安全库存没有相应校准时才会造成缺货**，评价预测方法要看完整的决策流程。")
    h1('6  分级服务水平是否更划算'); h2('6.1  检验方法')
    p("实务中常给 A 类更高的服务水平、给 C 类更低的水平。提高 A 类水平会增加库存，直接比较满足率没有意义。本文为每个分级方案找到一个库存金额完全相同的统一水平，再比较按金额计算的满足率。预测方法统一用验证期表现较好的季节指数平滑。")
    h2('6.2  结果')
    tab('同等库存下分级与统一方案的比较（测试期）', ['分级方案（A / B / C）', '对应统一水平', '分级满足率', '统一满足率', '差（百分点）', '95% 区间'], [[n, pc(x['uniform_level']), pc(x['graded']['fill_val'], 2), pc(x['uniform']['fill_val'], 2), f"{x['diff']*100:+.2f}", f"{pp(x['ci'][0])} ～ {pp(x['ci'][1])}"] for n, x in (('98% / 95% / 90%', gc), ('90% / 95% / 98%', gr))], [3.7, 2.3, 2.2, 2.2, 2.2, 2.8])
    pic(4, '98/95/90 分级方案与同等库存统一方案的分类满足率')
    p(f"“98/95/90”方案的 A 类满足率略有提高，但 B、C 两类损失更多，合计反而低 {pp(-gc['diff'])} 个百分点。反向方案同样没有优势。本文还在第 75 至 90 周的验证期里搜索了 216 种组合，在库存不超过统一 95% 的前提下，选出的最优组合正是 A、B、C 都取 95%。")
    p("原因在于边际收益递减。A 类已处在高水平，再提高需要的库存多、换来的满足率少；同样的钱放在 C 类收益更大，但 C 类销售额又小，两种效应大体抵消。Teunter 等人[6]也指出，按销售额做 ABC 分级来定服务水平缺乏成本依据。需要强调，这里没有计入缺货的商誉损失、毛利差异和管理成本。如果 A 类缺货的代价远高于其售价，分级仍可能合理。")
    p("因此建议把 ABC 用于分配管理精力，例如 A 类每周人工复核，C 类交给系统自动补货，而不是期待它节省库存。")
    h1('7  交互网站')
    p("研究成果做成了一个名为“波点货架”的网站。它是一个网页文件，用浏览器打开即可，不用安装软件，断网也能运行，适配电脑和手机。首页像一块冲孔钢板，1,362 个孔对应 1,362 个商品：没断过货的是灰色小孔，断过货的亮起橙色，越大表示缺得越多。拖动推杆改变服务水平，孔会立刻变化。每一页都用同一种读法：左边一个大读数，右边一块图。")
    tab('网站页面', ['页面', '内容'], [['货架', '调整服务水平、提前期和预测方法，即时重算全部商品，并列出损失最大的商品'], ['单品', '搜索任一商品，查看需求、预测、库存和逐周明细'], ['我的数据', '粘贴或选择自己的销售表，得到预测、安全库存和建议订货量，并用自己最近几周的销量检验准不准；数据自动保存，每周只需补上新的销量'], ['备货研究', '本文研究的三个问题、答案和依据，以及数据、方法与局限'], ['使用说明', '看图方法、操作步骤、常见问题和名词解释']], [3.6, 11.4])
    p(f"“我的数据”只迁移方法，不迁移本研究的参数：平滑系数和误差都用使用者自己的数据重新估计。为回答“换一家店还准不准”，网站会留出使用者最近几周的销量，只用更早的记录定参数，再逐周模拟订货并公布成绩。以本数据为例，如果只给它最近 52 周记录，对 {bt['items']:,} 个商品做 {bt['K']} 周检验，设定 95% 时实际只有 {pc(bt['nostock'])} 的商品周未缺货，满足 {pc(bt['fill'])} 的需求，低于主实验。历史较短、又遇到旺季时，简单方法会偏乐观，因此这项检验会如实提示使用者。")
    p("为了让第一次使用的人不看说明也能上手，网站提供四步操作引导，使用者每完成一个真实操作才进入下一步；专业术语旁设有通俗解释；常用方案可一键选择，进阶设置默认收起。自动测试在电脑和两种手机尺寸上按引导完整走了一遍，但尚未请真人试用。")
    p("网站有三种使用方式，界面和算法相同。单文件版不需要登录，销售、库存和订货记录存在使用者浏览器自带的数据库（IndexedDB）里，不会上传，并可导出备份。云端版把网页放到静态托管上，登录和数据交给 Supabase 的 PostgreSQL 数据库：数据表不对外开放，网页只能调用五个数据库函数，每个函数只处理当前登录者自己的数据。自建服务器版用 Node.js 和 SQLite 实现同样的功能，不依赖外部服务。两种带登录的版本都只保存加盐哈希后的密码；两台设备同时修改时会提示冲突，断网时保留修改，联网后自动补存。云端版目前只在本机用 Supabase 的官方组件测试过，还没有在正式环境长期运行。三种方式的预测和补货计算都在浏览器里完成。网站中的仿真与 Python 程序各自独立实现，并在 3 种方法、4 种提前期的 12 种组合下对账：两种平滑方法逐商品完全一致；梯度提升因嵌入数据保留两位小数，单个商品平均库存相差不超过 1 件，总体满足率一致到小数点后四位。")
    h1('8  局限')
    li(['**只在一家店上检验过。**方法可以搬到别的店，本文的成绩不能。', '**测试期短且处于旺季。**16 周的结果不能直接推广到淡季，也不足以判断方法的长期排名。', '**只观察到销量，看不到缺货。**当时如果无货可卖，真实需求会高于记录。', f"**商品范围有限。**新品和低频商品没有纳入，入选商品占测试期销售额的 {pc(m['test_rev_share'], 0)}。", '**缺少成本和供货数据。**提前期、缺货流失规则是假设，库存金额按售价折算，因此没有给出“最优”服务水平。', '**取消单未冲减原订单。**个别大单可能被高估。', '**抽样区间只反映商品间差异。**换一个年份的不确定性没有包含在内。'])
    h1('9  结论与建议')
    p("回到开头的三个问题。第一，名义服务水平与实际满足率之间的差距来自少数需求暴增的商品周，而不是公式失灵。第二，预测改进可以转化为库存节省，但幅度有限，并随目标提高而缩小。第三，按销售额分级设定服务水平，在本数据上没有带来好处。对类似零售商的建议是：")
    li(['考核和承诺时同时报告未缺货比例与需求满足率，避免把两者混为一谈。', '先用简单的指数平滑加安全库存建立基线，再评估是否引入机器学习。', '安全库存用累计预测误差直接估计，不用平方根近似。', f"大批量订单单独管理，例如提前与批发客户确认数量。在缺得最多的商品周里，约 {pc(1-so['top_still'], 0)} 在没有最大订单时不会缺货。", '优先争取缩短供货提前期。'])
    h1('参考文献')
    for i, x in enumerate(['Chen D. Online Retail II [DB/OL]. UCI Machine Learning Repository, 2012. DOI: 10.24432/C5CG6D.', 'Croston J D. Forecasting and stock control for intermittent demands[J]. Operational Research Quarterly, 1972, 23(3): 289-303.', 'Syntetos A A, Boylan J E. The accuracy of intermittent demand estimates[J]. International Journal of Forecasting, 2005, 21(2): 303-314.', 'Kolassa S. Why the “best” point forecast depends on the error or accuracy measure[J]. International Journal of Forecasting, 2020, 36(1): 208-211.', 'Silver E A, Pyke D F, Thomas D J. Inventory and Production Management in Supply Chains[M]. 4th ed. Boca Raton: CRC Press, 2017.', 'Teunter R H, Babai M Z, Syntetos A A. ABC classification: service levels and inventory costs[J]. Production and Operations Management, 2010, 19(3): 343-352.'], 1): q = d.add_paragraph(f'[{i}] {x}'); q.paragraph_format.left_indent = Pt(24); q.paragraph_format.first_line_indent = Pt(-24)
    h1('附录  复现方法')
    p("代码按步骤编号，README.md 给出了运行命令。step1 执行 SQL 清洗与分类，step2 预测，step3 库存仿真，step5 导出网站数据，step4 自动核对，step6 生成本报告。报告中的结果数字均由程序写入，不经手工抄录。自动核对共 27 项，包括行数对账、篡改测试期数据后训练期结果不变，以及网页与 Python 结果一致。")
    d.core_properties.title = '多品类需求预测与库存决策研究'; d.core_properties.author = ''; d.save(out)
tmp = R/'_pdf'; tmp.mkdir(exist_ok=True); SERIF, SANS = 'Noto Serif CJK SC', 'Noto Sans CJK SC'      # PDF 用可嵌入的开源字体
def pdf(toc):
    build(SERIF, SANS, tmp/'课程报告.docx', toc); subprocess.run(['soffice', '--headless', '--convert-to', 'pdf', '--outdir', str(tmp), str(tmp/'课程报告.docx')], check=True, capture_output=True)
    return subprocess.run(['pdftotext', '-layout', str(tmp/'课程报告.pdf'), '-'], capture_output=True, text=True).stdout.split('\f')
heads = [(int(q.style.name[-1]), q.text) for q in (build(SERIF, SANS, tmp/'课程报告.docx') or Document(tmp/'课程报告.docx')).paragraphs if q.style.name.startswith('Heading')]
def index(pages):                     # 按正文页查标题所在页，跳过封面和目录页
    norm = lambda x: ''.join(x.split()); out = []
    for lv, h in heads: k = next(i for i, g in enumerate(pages) if i != 2 and any(norm(l) == norm(h) for l in g.split('\n'))); out.append(('    ' if lv == 2 else '') + f'{h}\t{k+1}')
    return out
toc = index(pdf(['x']*len(heads))); assert index(pdf(toc)) == toc
shutil.copy(tmp/'课程报告.pdf', R/'课程报告.pdf'); build('宋体', '黑体', R/'课程报告.docx', toc); shutil.rmtree(tmp); print('\n'.join(toc))
