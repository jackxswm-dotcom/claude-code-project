-- 波点货架 · 云端数据库脚本（Supabase）
-- 用法：Supabase 控制台左侧 SQL Editor → 新建查询 → 粘贴全部内容 → 点 Run。
-- 可以重复运行，不会清掉已有的数据。
--
-- 设计：数据表放在不对外开放的 retro 里，外面只能调用下面 5 个函数；
--       每个函数都只处理“当前登录的人”自己的数据，所以谁也看不到别人的店。
begin;

create extension if not exists pgcrypto with schema extensions;
create schema if not exists retro;
revoke all on schema retro from public, anon, authenticated;

-- 店铺：一行一家店。stock = [[商品,现有,在途]]，orders = [{id,at,got,items:[[商品,件数]]}]
create table if not exists retro.shops (
  user_id   uuid        not null references auth.users (id) on delete cascade,
  id        text        not null check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  name      text        not null check (char_length(name) between 1 and 40),
  lead      integer     not null check (lead in (1, 2, 3, 4, 6, 8)),
  level     numeric     not null check (level in (0.8, 0.9, 0.95, 0.98, 0.99)),
  drop_last boolean     not null,
  rev       integer     not null default 1,
  created   timestamptz not null default now(),
  updated   timestamptz not null default now(),
  stock     jsonb       not null default '[]',
  orders    jsonb       not null default '[]',
  primary key (user_id, id)
);
-- 销量：一行一种商品，days 和 qty 一一对应（days 是从 1970-01-01 数起的天数）。这样存比一天一行省十倍空间
create table if not exists retro.sales (
  user_id uuid               not null,
  shop_id text               not null,
  sku     text               not null check (char_length(sku) between 1 and 200),
  days    integer[]          not null,
  qty     double precision[] not null check (cardinality(qty) = cardinality(days)),
  primary key (user_id, shop_id, sku),
  foreign key (user_id, shop_id) references retro.shops (user_id, id) on delete cascade
);
alter table retro.shops enable row level security;      -- 第二道锁：没有任何放行规则，直接访问一律拒绝
alter table retro.sales enable row level security;
revoke all on all tables in schema retro from public, anon, authenticated;

-- 我的店铺列表
create or replace function public.shop_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise sqlstate 'PT401' using message = '请先登录。'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'L', s.lead, 'p', s.level, 'drop', s.drop_last, 'rev', s.rev,
      'created', floor(extract(epoch from s.created) * 1000), 'updated', floor(extract(epoch from s.updated) * 1000)) order by s.updated desc)
    from retro.shops s where s.user_id = me), '[]'::jsonb);
end $$;

-- 打开一家店
create or replace function public.shop_get(shop_id text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); r jsonb;
begin
  if me is null then raise sqlstate 'PT401' using message = '请先登录。'; end if;
  select jsonb_build_object('id', s.id, 'name', s.name, 'L', s.lead, 'p', s.level, 'drop', s.drop_last, 'rev', s.rev,
      'created', floor(extract(epoch from s.created) * 1000), 'updated', floor(extract(epoch from s.updated) * 1000), 'stock', s.stock, 'orders', s.orders,
      'sales', coalesce((select jsonb_agg(jsonb_build_array(x.sku, to_jsonb(x.days), to_jsonb(x.qty)) order by x.sku) from retro.sales x where x.user_id = me and x.shop_id = s.id), '[]'::jsonb))
    into r from retro.shops s where s.user_id = me and s.id = shop_get.shop_id;
  if r is null then raise sqlstate 'PT404' using message = '没有找到这家店。'; end if;
  return r;
end $$;

-- 保存一家店。doc 里没带 sales 就只存库存和设置，销量不动。返回新的版本号
create or replace function public.shop_put(doc jsonb) returns integer
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid(); sid text := doc ->> 'id'; want integer; have integer; n bigint;
begin
  if me is null then raise sqlstate 'PT401' using message = '请先登录。'; end if;
  if jsonb_typeof(doc) is distinct from 'object' or jsonb_typeof(doc -> 'rev') is distinct from 'number' or jsonb_typeof(doc -> 'stock') is distinct from 'array'
     or jsonb_typeof(doc -> 'orders') is distinct from 'array' or (doc ? 'sales' and jsonb_typeof(doc -> 'sales') is distinct from 'array')
     or pg_column_size(doc -> 'stock') + pg_column_size(doc -> 'orders') > 4000000 then
    raise sqlstate 'PT400' using message = '内容不完整，没有保存。';
  end if;
  if pg_database_size(current_database()) > 440 * 1024 * 1024 then     -- 免费版一共 500 MB，留出余量，免得整个数据库被锁成只读
    raise sqlstate 'PT507' using message = '云端的空间快满了，暂时不能保存。请先点“备份与管理”存一份到自己电脑。';
  end if;
  want := (doc ->> 'rev')::integer;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(me::text, 7));   -- 同一个人的保存排队执行
  select s.rev into have from retro.shops s where s.user_id = me and s.id = sid;
  if found then
    if have <> want then raise sqlstate 'PT409' using message = '另一台设备刚改过这家店。'; end if;
    update retro.shops s set name = doc ->> 'name', lead = (doc ->> 'L')::integer, level = (doc ->> 'p')::numeric, drop_last = (doc ->> 'drop')::boolean,
      stock = doc -> 'stock', orders = doc -> 'orders', rev = have + 1, updated = now() where s.user_id = me and s.id = sid;
  else
    if want <> 0 then raise sqlstate 'PT409' using message = '这家店已经在另一台设备上删掉了。'; end if;
    have := 0;
    select count(*) into n from retro.shops s where s.user_id = me;
    if n >= 20 then raise sqlstate 'PT400' using message = '一个账号最多 20 家店。'; end if;
    insert into retro.shops (user_id, id, name, lead, level, drop_last, rev, stock, orders)
      values (me, sid, doc ->> 'name', (doc ->> 'L')::integer, (doc ->> 'p')::numeric, (doc ->> 'drop')::boolean, 1, doc -> 'stock', doc -> 'orders');
  end if;
  if doc ? 'sales' then
    delete from retro.sales x where x.user_id = me and x.shop_id = sid;
    insert into retro.sales (user_id, shop_id, sku, days, qty)
      select me, sid, e.v ->> 0,
        array(select d.v::integer from jsonb_array_elements_text(e.v -> 1) with ordinality d (v, i) order by d.i),
        array(select q.v::double precision from jsonb_array_elements_text(e.v -> 2) with ordinality q (v, i) order by q.i)
      from jsonb_array_elements(doc -> 'sales') e (v);
    select coalesce(sum(cardinality(x.days)), 0) into n from retro.sales x where x.user_id = me;
    if n > 300000 then raise sqlstate 'PT400' using message = '一个账号最多保存 30 万条销量。'; end if;
  end if;
  select (select coalesce(sum(pg_column_size(s.stock) + pg_column_size(s.orders)), 0) from retro.shops s where s.user_id = me)
       + (select coalesce(sum(2 * octet_length(x.sku) + pg_column_size(x.days) + pg_column_size(x.qty) + 100), 0) from retro.sales x where x.user_id = me) into n;
  if n > 16000000 then raise sqlstate 'PT400' using message = '这个账号存的内容太多了。请备份后删掉一些旧的店或订货记录。'; end if;
  return have + 1;
exception
  when foreign_key_violation then raise sqlstate 'PT401' using message = '这个账号已经不存在了，请重新登录。';
  when check_violation or not_null_violation or unique_violation or invalid_text_representation or numeric_value_out_of_range or null_value_not_allowed or invalid_parameter_value or datatype_mismatch then
    raise sqlstate 'PT400' using message = '内容不完整，没有保存。';
end $$;

-- 删除一家店
create or replace function public.shop_del(shop_id text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise sqlstate 'PT401' using message = '请先登录。';
  else delete from retro.shops s where s.user_id = auth.uid() and s.id = shop_del.shop_id; end if;
end $$;

-- 删除账号：要再输一次密码；店铺、销量和登录信息一起清掉
create or replace function public.account_delete(password text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); hash text;
begin
  if me is null then raise sqlstate 'PT401' using message = '请先登录。'; end if;
  perform pg_catalog.pg_sleep(0.5);                                     -- 放慢一点，防止拿来试密码
  select u.encrypted_password into hash from auth.users u where u.id = me;
  if hash is null or extensions.crypt(account_delete.password, hash) <> hash then
    raise sqlstate 'PT403' using message = '密码不对，账号没有删除。';
  else delete from auth.users u where u.id = me; end if;                -- 店铺、销量、登录记录会跟着一起删掉
  begin
    delete from auth.audit_log_entries a where a.payload ->> 'actor_id' = me::text;
  exception when others then null;                                      -- 这张表归 Supabase 管，清不了也不影响删号
  end;
end $$;

-- 只有登录后的人才能调用
revoke all on function public.shop_list(), public.shop_get(text), public.shop_put(jsonb), public.shop_del(text), public.account_delete(text) from public, anon;
grant execute on function public.shop_list(), public.shop_get(text), public.shop_put(jsonb), public.shop_del(text), public.account_delete(text) to authenticated;

-- 管理员专用：有人忘记密码时，在 SQL Editor 里运行   select retro.reset_password('用户名', '新密码');
create or replace function retro.reset_password(username text, new_password text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  who uuid; mail text := 'u' || substr(encode(extensions.digest(convert_to(lower(btrim(normalize(username, nfkc))), 'UTF8'), 'sha256'), 'hex'), 1, 40) || '@users.retrospot.invalid';
begin
  if char_length(new_password) < 8 then return '新密码至少要 8 位，没有修改。'; end if;
  update auth.users u set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf', 10)), updated_at = now() where u.email = mail returning u.id into who;
  if who is null then return '没有这个用户名。';
  else delete from auth.sessions s where s.user_id = who; end if;       -- 让旧的登录全部失效
  return '已重置。请把新密码告诉对方，并提醒对方登录后马上改掉。';
end $$;
revoke all on function retro.reset_password(text, text) from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;

select '安装成功，可以继续下一步' as "结果", (select count(*) from retro.shops) as "已有店铺数";
