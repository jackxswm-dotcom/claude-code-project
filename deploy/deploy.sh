#!/usr/bin/env bash
# 在一台全新的 Ubuntu/Debian 服务器上运行：sudo bash deploy/deploy.sh
set -euo pipefail
cd "$(dirname "$0")"
[ "$(id -u)" = 0 ] || { echo "请在前面加 sudo 再运行"; exit 1; }
if [ ! -f .env ]; then
  read -rp "你的域名（例如 shelf.example.com）： " D; read -rp "联系方式，会公开显示在隐私说明里（可以留空）： " C; read -rp "邀请码，留空表示谁都能注册： " I
  case "$D" in *[!a-zA-Z0-9.-]*|""|.*|*.) echo "域名格式不对，不要带 http:// 和斜杠"; exit 1;; esac
  case "$C$I" in *\'*) echo "联系方式和邀请码里不能有单引号"; exit 1;; esac
  (umask 077; printf "DOMAIN='%s'\nCONTACT='%s'\nINVITE='%s'\n" "$D" "$C" "$I" > .env)
fi
command -v docker >/dev/null || { apt-get update -qq; apt-get install -y docker.io docker-compose-v2 || apt-get install -y docker.io docker-compose-plugin; }
mkdir -p data caddy; chown 1000:1000 data; chmod 700 data
docker compose up -d --build
for i in $(seq 1 30); do docker compose exec -T app wget -qO- http://127.0.0.1:3000/api/health >/dev/null 2>&1 && { . ./.env; echo "已启动。稍等一两分钟让证书生效，然后打开 https://$DOMAIN"; exit 0; }; sleep 2; done
echo "没有启动成功，请把下面的内容发给我："; docker compose logs --tail 40; exit 1
