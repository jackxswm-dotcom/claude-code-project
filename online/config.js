// 云端设置：填好下面两项，网站就会出现“登录”。空着就是不带登录的版本。
// 两项都在 Supabase 控制台里复制，步骤见 cloud/README.md。
//   url  项目地址，像 https://abcdefghijklmnopqrst.supabase.co
//   key  公开密钥，以 sb_publishable_ 开头。它本来就是给网页用的，放在公开仓库里没关系
// 千万不要填 sb_secret_ 开头的私密密钥，也不要填数据库密码。
window.RETRO_CLOUD = {
  url: '',
  key: '',
  contact: ''   // 可以不填：写在隐私说明里的联系方式，会公开显示
};
