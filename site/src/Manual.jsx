import { DB, nf } from './lib.js';
import { WORDS } from './Help.jsx';
import { Dot } from './Read.jsx';
import { remote } from './store.js';
const contact = remote?.contact, cloud = remote?.where === 'supabase';
// 使用说明：先说能做什么，再说怎么一步步做
const DO = [['#shelf', '货架', '看一家真实网店：备多备少，会有多少商品断货'], ['#product', '单品', '查一种商品：哪几周断货，少卖了多少'], ['#mine', '我的数据', '算自己的店：每种商品这周该订多少'], ['#study', '备货研究', '看依据：这套算法准不准，是怎么检验的']];
export default function Manual({ guide }) {
  return <article><section className="in deck"><div className="panel"><h1>使用说明</h1><p className="sub">这个网站帮你决定每种商品该订多少货，让你既少断货，又少压钱。</p><p className="sub">不想看字，可以直接跟着做一遍，大约 30 秒。</p><button className="btn pri" onClick={guide}>跟我做一遍</button></div>
      <div className="plate"><div className="ph"><h2>四个页面，各管一件事</h2></div><ul className="qa">{DO.map(([h, n, t]) => <li key={h}><a href={h}><span className="q"><b>{n}</b>{t}</span><span className="v">打开</span></a></li>)}</ul></div></section>
    <section className="in spec"><h2>先看懂图上的点</h2><ul className="key big"><li><Dot r={2.8} />灰色小点：没断过货</li><li><Dot r={4} bad /><Dot r={7} bad />橙色圆点：断过货，或者该订货了</li></ul><p>橙点越大，缺得越多。整个网站都是这个意思：在“货架”里，一个点是一种商品；在“单品”和考试成绩里，一个点是一周。</p></section>
    <section className="in spec"><h2>看示例店</h2><ol className="steps"><li><b>打开“货架”，拖动推杆。</b>往左少备货，往右多备货。橙点会跟着增减，上面的大数字是能满足的顾客需求。</li><li><b>点一个橙点。</b>下方会出现商品名和少卖的件数。</li><li><b>点“查看这件商品”。</b>可以看到它每周卖多少、库存怎么变、哪几周断了货。</li></ol></section>
    <section className="tint"><div className="in spec"><h2>算自己的店</h2><ol className="steps"><li><b>准备一张销售表。</b>要有日期、商品编码、数量三列，一行一笔销售。最好有半年以上的记录。</li><li><b>打开“我的数据”，把表格粘贴进去</b>，点“计算并保存”。也可以选择 CSV 文件。</li><li><b>回答两个问题：</b>下单后几周到货，希望有多大把握不断货。拿不准就用 2 周和 95%。</li><li><b>填上现有库存和在途数量。</b>右边的“建议订货”会马上更新。</li><li><b>照着订完货，点“记下这次订货”。</b>到货后再点“到货了”，库存会自动更新。</li><li><b>以后每周回来一次，</b>只补上新的销量就行。重复的日期不会重复计算。</li></ol></div></section>
    <section className="in spec"><h2>它准不准</h2><p>“我的数据”最下面有一场考试：网站把你最近几周的销量藏起来，只用更早的记录去算，再和真实销量对答案。成绩好不好，你自己看。</p><p><b>它不知道淡旺季、促销和涨价。</b>大促或旺季之前，请在建议的基础上自己加量。新品和记录太短的商品，它会直接说算不了。</p></section>
    <section className="in spec"><h2>数据存在哪里</h2><p>{remote ? '不登录时，数据只存在你这台设备的浏览器里，清除浏览器数据会一起清掉。登录后存在你的账号里，换设备也能打开，别的用户看不到。' : '只存在你这台设备的浏览器里，不会上传，别人看不到。清除浏览器数据会一起清掉。'}不管登不登录，都请隔一段时间点一次“备份与管理”，存一份到自己电脑。{remote && <a className="link" href="#account">去登录或注册</a>}</p></section>
    <section className="in spec"><h2>常见问题</h2><div className="faq"><details><summary>选了文件，提示这是 Excel 工作簿？</summary><p>在 Excel 或 WPS 里另存为 CSV 再选，或者直接选中表格复制，粘贴到网站里。</p></details><details><summary>提示没找到需要的列？</summary><p>第一行要有表头，里面包含日期、商品编码、数量。英文 date、sku、qty 也认得。</p></details>{remote && <details><summary>忘记密码怎么办？</summary><p>没有绑定手机和邮箱，只能请网站管理员重置{contact ? `（${contact}）` : ''}。拿到新密码后，登录进去，在“账号”页改成自己的。</p></details>}{cloud && <details><summary>提示“连不上云端”？</summary><p>先看看网络。别的网站能打开的话，多半是云端太久没人用，自动暂停了，请告诉网站管理员恢复一下。已经存好的数据不会丢。</p></details>}<details><summary>换一台电脑，数据怎么带过去？</summary><p>{remote && '注册一个账号，把店存进去，到新电脑上登录就能看到。不想注册也可以：'}在旧电脑上点“备份与管理”，再点“备份全部店铺”。到新电脑上点“从备份恢复”。</p></details><details><summary>为什么有的商品显示“算不了”？</summary><p>它的销售记录太短，还看不出规律。按默认的 2 周到货来算，大约需要 4 个月以上的记录。</p></details><details><summary>商品名为什么是英文？</summary><p>示例用的是英国一家网店的公开数据，共 {nf(DB.sku.length)} 种商品，保留了原来的名字。</p></details></div></section>
    <section className="in spec"><h2>名词解释</h2><dl className="terms">{Object.entries(WORDS).map(([w, t]) => <div key={w}><dt>{w}</dt><dd>{t}</dd></div>)}</dl></section>{contact && <section className="in spec"><h2>联系</h2><p>{contact}</p></section>}</article>;
}
