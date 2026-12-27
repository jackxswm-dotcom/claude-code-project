# 免费上线：登录 + 云端存储

用两家免费服务，各管一件事：

| 服务 | 管什么 | 花钱吗 |
|---|---|---|
| [Supabase](https://supabase.com) | 存账号和大家的店铺数据 | 免费版每月 0 元，选 Free 时不会让你填银行卡 |
| [Netlify](https://www.netlify.com) | 把网页放到网上 | 免费版用完额度只会暂停，不会扣钱。注册时要不要绑卡，官方文档没写明；如果要求绑卡，先停下来，不用填 |

网页文件和数据库脚本都已经写好，下面只剩需要本人登录账号才能点的步骤。**建议用电脑做**，要粘贴一大段代码。

## 第一步：Supabase（存数据）

1. 打开 <https://supabase.com/dashboard>，点 **Continue with GitHub**，用 GitHub 账号登录。
   第一次会让你先建一个组织：名字随便填，**Plan 选 Free**，点 **Create organization**。
2. 建项目：
   - **Project name** 随便填，例如 `retrospot`。
   - **Database password** 点下面的 **Generate a password** 自动生成。平时用不到，自己存好就行，不要发给任何人。
   - **Region** 选离你近的，例如 Singapore 或 Tokyo。
   - 其他都不改，点 **Create new project**，等它建好。
3. 装数据库：
   - 打开 [setup.sql](setup.sql)，点右上角的复制按钮，复制全部内容。
   - 打开 [SQL Editor](https://supabase.com/dashboard/project/_/sql/new)，粘贴进去，点 **Run**。
   - 下面出现 **“安装成功，可以继续下一步”** 就对了。
4. 关掉邮箱验证（我们的账号只有用户名，没有邮箱，不关就注册不了）：
   打开 [Sign In / Providers](https://supabase.com/dashboard/project/_/auth/providers)，关掉 **Confirm email**，点 **Save changes**。
5. 拿两样东西，发给小克（或自己填进 `online/config.js`）：
   - 浏览器地址栏里的网址，像 `https://supabase.com/dashboard/project/一串字母`。
   - 打开 [API Keys](https://supabase.com/dashboard/project/_/settings/api-keys)，复制 **Publishable key**，以 `sb_publishable_` 开头。

> **不要发、也不要填** 以 `sb_secret_` 开头的密钥和数据库密码，它们能打开所有人的数据。
> Publishable key 本来就是给网页用的，公开没关系。

## 第二步：Netlify（放网页）

1. 打开 <https://app.netlify.com>，用 GitHub 账号登录。
2. 点 **Add new project** → **Import an existing project** → **GitHub** → 选 `claude-code-project`。
3. 其他都不改，直接点发布。设置已经写在仓库的 `netlify.toml` 里。
4. 完成后会得到一个 `https://xxxx.netlify.app` 的网址，发给别人就能用，不需要 Claude 账号。

以后仓库里的 `online/` 有变化，Netlify 会自动更新网页。

**为什么不用 GitHub Pages：** GitHub 官方规定，Pages 上的网站[不应该用来传送密码](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)。不带登录的单文件版可以放。

## 平时会遇到的事

| 情况 | 怎么办 |
|---|---|
| 有人忘记密码 | 在 SQL Editor 里运行 `select retro.reset_password('用户名', '新密码');`，把新密码告诉对方 |
| 网页提示“连不上云端” | 免费项目大约一周没人用会自动暂停。登录 Supabase，打开项目，点 **Resume project**。数据还在，暂停后 1 年内都能恢复 |
| 全班同时注册，有人被拦 | 同一个网络 5 分钟内最多约 30 人注册。等几分钟，或在 [Rate Limits](https://supabase.com/dashboard/project/_/auth/rate-limits) 里调大 |
| 有人乱注册 | 在 [Users](https://supabase.com/dashboard/project/_/auth/users) 里删掉，他存的数据会一起清掉。也可以在 Sign In / Providers 里关掉 **Allow new users to sign up**，已有的账号照常使用 |
| 公开密钥要换 | 在 API Keys 里新建一个 Publishable key，更新 `online/config.js`，再删掉旧的 |
| 脚本更新了 | 重新粘贴 `setup.sql` 运行一次，已有数据不会丢 |

## 限制，要说在前面

- 免费版一共 500 MB 空间。用到 440 MB 时网站会停止保存并提示，免得整个数据库被锁住。
- 每个账号最多 20 家店、30 万条销量。
- 免费版**没有自动备份**。网站上的“备份全部店铺”请隔一段时间点一次。
- 两家公司的服务器都不在中国大陆，国内能不能顺畅打开**没有测过，不保证**。
- Netlify 免费版每月 300 点：每次发布用 15 点，每 1 GB 流量用 20 点。第一次打开网页约 0.84 MB，1 GB 大约够 1,200 次。

## 数据是怎么保护的

- 密码由 Supabase 加密存放，网站和仓库里都没有密码。
- 数据表不对外开放。外面只能调用 5 个函数，每个函数只处理当前登录的人自己的数据。
- 网页的安全策略只允许运行自己的脚本，只允许连接 Supabase。
- 管理员在控制台里能看到所有人的数据，所以隐私说明里提醒大家不要放顾客的个人信息。

## 给开发者：怎么核对

```bash
# 真实项目（会临时注册几个账号，结束时自动删掉；两条命令隔 5 分钟跑，免得碰到注册次数限制）
URL=https://xxxx.supabase.co KEY=sb_publishable_xxx node cloud/test.mjs
URL=https://xxxx.supabase.co KEY=sb_publishable_xxx node cloud/test-ui.cjs     # 需要 Playwright

# 本机：用 Supabase 官方的登录服务和数据库脚本搭一套同样权限的环境
cloud/local/stack.sh up
URL=http://127.0.0.1:54320 KEY=sb_publishable_localtest node cloud/test.mjs
LOCAL=1 node cloud/test-ui.cjs
cloud/local/stack.sh down
```
