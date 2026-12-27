#!/usr/bin/env bash
# 在本机搭一套和 Supabase 线上权限一致的环境，用来核对 cloud/ 里的脚本和网站的登录流程。只用于测试，不要拿来放真实数据。
# 组成：Supabase 官方的数据库初始化脚本、官方登录服务 supabase/auth、数据接口 PostgREST，加一个模拟网关 gateway.mjs
# 需要：Linux、root、PostgreSQL 16、git、curl、Node.js 22。第一次会从 GitHub 下载约 35 MB
#   cloud/local/stack.sh up      启动，然后 URL=http://127.0.0.1:54320 KEY=sb_publishable_localtest node cloud/test.mjs
#   cloud/local/stack.sh auth    只重启登录服务。前面加 AUTOCONFIRM=false 或 NOSIGNUP=true，可以模拟控制台没设置好的情况
#   cloud/local/stack.sh down    停止，并删掉测试数据库
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd); W=${WORK:-/tmp/retro-supabase}; B=/usr/lib/postgresql/16/bin; D=$W/db; export PGPORT=54329 PGHOST=127.0.0.1
JWT=super-secret-jwt-token-with-at-least-32-characters-long; AUTH=v2.200.0; REST=v18.0; mkdir -p "$W"
stop() { for n in "$@"; do [ -f "$W/$n.pid" ] && kill "$(cat "$W/$n.pid")" 2>/dev/null; rm -f "$W/$n.pid"; done; }
bg() { local n=$1; shift; setsid "$@" >"$W/$n.log" 2>&1 </dev/null & echo $! >"$W/$n.pid"; }
wait_for() { for _ in $(seq 60); do curl -s -m 2 "$1" -H 'apikey: sb_publishable_localtest' 2>/dev/null | grep -q "$2" && return 0; sleep .25; done; echo "没有启动成功：$1"; return 1; }
run_auth() {
  stop auth; sleep .3; export GOTRUE_DB_MIGRATIONS_PATH=$W/auth/migrations GOTRUE_API_HOST=127.0.0.1 PORT=9998 GOTRUE_API_PORT=9998 API_EXTERNAL_URL=http://127.0.0.1:54320/auth/v1 GOTRUE_DB_DRIVER=postgres DATABASE_URL="postgres://supabase_auth_admin:x@127.0.0.1:$PGPORT/postgres" GOTRUE_SITE_URL=http://localhost:3000 GOTRUE_JWT_SECRET=$JWT GOTRUE_JWT_EXP=3600 GOTRUE_JWT_AUD=authenticated GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_JWT_ADMIN_ROLES=service_role GOTRUE_EXTERNAL_EMAIL_ENABLED=true GOTRUE_MAILER_AUTOCONFIRM=${AUTOCONFIRM:-true} GOTRUE_DISABLE_SIGNUP=${NOSIGNUP:-false} GOTRUE_PASSWORD_MIN_LENGTH=6 GOTRUE_LOG_LEVEL=error GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED=true GOTRUE_SECURITY_REFRESH_TOKEN_REUSE_INTERVAL=10
  cd "$W/auth" && ./auth migrate >"$W/migrate.log" 2>&1 || tail -2 "$W/migrate.log"; bg auth ./auth serve; wait_for http://127.0.0.1:9998/health GoTrue
}
case "${1:-up}" in
down) stop auth rest gateway; [ -d "$D" ] && runuser -u postgres -- $B/pg_ctl -D "$D" -m immediate stop >/dev/null 2>&1; rm -rf "$D"; echo 已停止; exit 0;;
auth) run_auth && echo "登录服务已重启"; exit;;
esac
"$0" down >/dev/null
[ -x "$W/auth/auth" ] || { mkdir -p "$W/auth"; curl -sSfL "https://github.com/supabase/auth/releases/download/$AUTH/auth-$AUTH-x86.tar.gz" | tar xz -C "$W/auth" || exit 1; }
[ -x "$W/postgrest" ] || curl -sSfL "https://github.com/PostgREST/postgrest/releases/download/$REST/postgrest-$REST-linux-static-x86-64.tar.xz" | tar xJ -C "$W" || exit 1
[ -d "$W/pg" ] || git clone -q --depth 1 --filter=blob:none --sparse https://github.com/supabase/postgres "$W/pg" && git -C "$W/pg" sparse-checkout set migrations/db >/dev/null || exit 1
mkdir "$D"; chown postgres "$D"; runuser -u postgres -- $B/initdb -D "$D" -U supabase_admin -E UTF8 --locale=C.UTF-8 -A trust >/dev/null || exit 1
runuser -u postgres -- $B/pg_ctl -D "$D" -o "-p $PGPORT -k $D" -l "$D/server.log" -w start >/dev/null 2>&1 || exit 1
P="psql -v ON_ERROR_STOP=1 -q -d postgres"; $P -U supabase_admin -c "create role postgres superuser login; alter database postgres owner to postgres;"
for f in "$W"/pg/migrations/db/init-scripts/*.sql; do $P -U postgres -f "$f" >"$W/init.log" 2>&1 || echo "初始化脚本没有完全通过：$(basename "$f") $(grep -m1 ERROR "$W/init.log")"; done
for f in "$W"/pg/migrations/db/migrations/*.sql; do $P -U supabase_admin -f "$f" >"$W/init.log" 2>&1 || echo "  跳过 $(basename "$f")（本机没有对应的插件）"; done      # 连接池之类的线上插件，和这里要测的无关
$P -U supabase_admin -c "alter role supabase_auth_admin login password 'x'; alter role authenticator login password 'x'; alter role authenticator reset session_preload_libraries; alter database postgres reset session_preload_libraries;"
run_auth || exit 1
printf '%s\n' "db-uri = \"postgres://authenticator:x@127.0.0.1:$PGPORT/postgres\"" 'db-schemas = "public"' 'db-anon-role = "anon"' 'db-extra-search-path = "public, extensions"' "jwt-secret = \"$JWT\"" 'server-host = "127.0.0.1"' 'server-port = 9997' >"$W/rest.conf"
bg rest "$W/postgrest" "$W/rest.conf"; JWT=$JWT bg gateway node "$HERE/gateway.mjs"; wait_for http://127.0.0.1:54320/auth/v1/health GoTrue || exit 1
echo "postgres 是超级用户吗（线上不是）：$(psql -U supabase_admin -d postgres -Atc "select rolsuper from pg_roles where rolname='postgres'")"
[ "${SETUP:-1}" = 1 ] && $P -U postgres -f "$HERE/../setup.sql" 2>/dev/null; echo "已启动：http://127.0.0.1:54320"
