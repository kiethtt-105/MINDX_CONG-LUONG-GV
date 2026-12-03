-- SCHEMA FINAL · chạy lại nhiều lần an toàn, KHÔNG xóa và KHÔNG ghi đè dữ liệu cũ.
-- Dán toàn bộ vào Supabase > SQL Editor > Run.
-- Backend dùng service_role (bỏ qua RLS); RLS bật và không có policy nên anon/authenticated không đọc được gì.

-- ============ 1. BẢNG CHÍNH ============
create table if not exists accounts (
  user_id    text primary key,
  hash       text not null,
  role       text not null default 'user',
  status     text not null default 'ACTIVE',
  created_at timestamptz not null default now()
);

create table if not exists profiles (
  user_id text primary key references accounts(user_id) on delete cascade,
  config  jsonb not null default '{}'::jsonb,
  hotkeys jsonb not null default '{}'::jsonb
);

create table if not exists shifts (
  id         text primary key,
  user_id    text not null references accounts(user_id) on delete cascade,
  date       date not null,
  type       text not null default '',
  bu         text not null default '',
  shift      text not null default '',
  start_time text not null default '',
  end_time   text not null default '',
  salary     numeric not null default 0,
  link       text not null default '',
  pct        numeric,
  note       text not null default '',
  class_code text not null default '',
  students   int  not null default 0,
  checkouts  jsonb not null default '[]'::jsonb,
  cancel     boolean not null default false,
  checked    boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  deleted_at timestamptz
);
create index if not exists shifts_user_date on shifts (user_id, date) where deleted_at is null;
create index if not exists shifts_trash on shifts (deleted_at) where deleted_at is not null;
-- Phải khớp dupKey() trong _sb.js: user|date|TYPE|BU|SHIFT|start|end|CLASS|cancel (chỉ ca chưa xóa)
create unique index if not exists shifts_dup on shifts (
  user_id, date, upper(btrim(type)), upper(btrim(bu)), upper(btrim(shift)),
  start_time, end_time, upper(btrim(class_code)), cancel
) where deleted_at is null;

-- updated_at đổi ở mỗi UPDATE (kể cả xóa mềm/khôi phục): dùng cho kiểm tra xung đột base/updatedAt
create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
drop trigger if exists shifts_touch on shifts;
create trigger shifts_touch before update on shifts for each row execute function touch_updated_at();

-- ============ 2. DANH MỤC ============
create table if not exists catalog_ranks (
  rank text not null, type text not null,
  rate numeric not null default 0,
  use_pct boolean not null default false,
  flat boolean not null default false,
  primary key (rank, type)
);
create table if not exists catalog_bus (
  bu text primary key, name text not null default '', lane text not null default '', sort int not null default 0
);
create table if not exists catalog_shifts (
  shift text primary key, time text not null default '', hours numeric, sort int not null default 0
);
-- Quy tắc bắt buộc theo loại trực (true = bắt buộc)
create table if not exists catalog_types (
  type text primary key,
  need_link boolean not null default false,
  need_students boolean not null default false,
  need_class boolean not null default false,
  sort int not null default 0
);
insert into catalog_types (type, need_link, need_students, need_class, sort) values
  ('LEC',    false, true,  true,  1),
  ('TA',     false, true,  true,  2),
  ('FIXED',  true,  false, false, 3),
  ('ENVENT', false, false, false, 4),
  ('MAKEUP', true,  true,  true,  5),
  ('Supply', true,  true,  false, 6),
  ('Judge',  true,  true,  false, 7)
on conflict (type) do nothing;

create table if not exists app_settings (key text primary key, value text);
-- Tuỳ chọn: REGISTER_ENABLED (TRUE/FALSE), SESSION_DAYS, LOGIN_MAX_FAILS, LOGIN_WINDOW_MIN, MAX_BATCH, TRASH_DAYS

-- ============ 3. CHỐNG DÒ MẬT KHẨU / MÃ 2FA ============
create table if not exists login_fail (user_id text primary key, n int not null, first_at timestamptz not null);
create table if not exists mfa_fail   (user_id text primary key, n int not null, first_at timestamptz not null);

create or replace function login_fail_hit(p_uid text, p_win_sec int) returns void language sql as $$
  insert into login_fail(user_id, n, first_at) values (p_uid, 1, now())
  on conflict (user_id) do update set
    n        = case when now() - login_fail.first_at >= make_interval(secs => p_win_sec) then 1 else login_fail.n + 1 end,
    first_at = case when now() - login_fail.first_at >= make_interval(secs => p_win_sec) then now() else login_fail.first_at end;
$$;
create or replace function mfa_fail_hit(p_uid text, p_win_sec int) returns void language sql as $$
  insert into mfa_fail(user_id, n, first_at) values (p_uid, 1, now())
  on conflict (user_id) do update set
    n        = case when now() - mfa_fail.first_at >= make_interval(secs => p_win_sec) then 1 else mfa_fail.n + 1 end,
    first_at = case when now() - mfa_fail.first_at >= make_interval(secs => p_win_sec) then now() else mfa_fail.first_at end;
$$;

-- ============ 4. XÁC THỰC 2 LỚP ============
create table if not exists mfa_totp (
  user_id      text primary key references accounts(user_id) on delete cascade,
  secret_enc   text not null,
  enabled      boolean not null default false,
  last_step    bigint not null default 0,
  created_at   timestamptz not null default now(),
  confirmed_at timestamptz
);
create table if not exists mfa_credentials (
  credential_id text primary key,
  user_id       text not null references accounts(user_id) on delete cascade,
  public_key    jsonb not null,
  alg           int not null,
  counter       bigint not null default 0,
  transports    text[] not null default '{}',
  name          text not null default '',
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);
create index if not exists mfa_credentials_user on mfa_credentials (user_id);
create table if not exists mfa_recovery (
  user_id    text not null references accounts(user_id) on delete cascade,
  code_hash  text not null,
  used_at    timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, code_hash)
);
-- Cột lưu mã dự phòng dạng mã hóa (đã có thì bỏ qua)
alter table mfa_recovery add column if not exists code_enc text;

-- ============ 5. KHÓA TRUY CẬP CÔNG KHAI ============
do $$ declare t text; begin
  foreach t in array array['accounts','profiles','shifts','catalog_ranks','catalog_bus','catalog_shifts','catalog_types','app_settings','login_fail','mfa_fail','mfa_totp','mfa_credentials','mfa_recovery'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
revoke all on catalog_types from anon, authenticated;
grant all on catalog_types to service_role;
revoke execute on function login_fail_hit(text,int), mfa_fail_hit(text,int) from public, anon, authenticated;

-- ============ 6. RÀNG BUỘC DỮ LIỆU ============
-- Chỉ thêm ràng buộc nếu chưa có VÀ dữ liệu hiện tại không vi phạm.
-- Nếu có dòng vi phạm: bỏ qua ràng buộc đó và in NOTICE (xem tab Messages), không báo lỗi, không sửa dữ liệu.
do $$
declare c record; bad bigint;
begin
  for c in select * from (values
    ('shifts',   'shifts_students_chk',  'students between 0 and 50'),
    ('shifts',   'shifts_salary_chk',    'salary >= 0'),
    ('shifts',   'shifts_pct_chk',       'pct is null or pct between 0 and 100'),
    ('shifts',   'shifts_start_fmt_chk', 'start_time = '''' or start_time ~ ''^\d{2}:\d{2}$'''),
    ('shifts',   'shifts_end_fmt_chk',   'end_time = '''' or end_time ~ ''^\d{2}:\d{2}$'''),
    ('shifts',   'shifts_time_ord_chk',  'start_time = '''' or end_time = '''' or start_time < end_time'),
    ('shifts',   'shifts_checkouts_chk', 'jsonb_typeof(checkouts) = ''array'''),
    ('accounts', 'accounts_status_chk',  'status in (''ACTIVE'',''DISABLED'')'),
    ('accounts', 'accounts_role_chk',    'role in (''user'',''admin'')')
  ) as t(tbl, name, expr) loop
    if not exists (select 1 from pg_constraint where conname = c.name and conrelid = c.tbl::regclass) then
      execute format('select count(*) from %I where not coalesce((%s), false)', c.tbl, c.expr) into bad;
      if bad = 0 then
        execute format('alter table %I add constraint %I check (%s)', c.tbl, c.name, c.expr);
      else
        raise notice 'Bo qua % : co % dong vi pham, hay sua du lieu roi chay lai file nay', c.name, bad;
      end if;
    end if;
  end loop;
end $$;

-- ============ 7. CHO API NHẬN BẢNG / CỘT MỚI ============
notify pgrst, 'reload schema';

-- Danh mục lương: tự nhập theo bảng lương của bạn, ví dụ (sửa số cho đúng):
-- insert into catalog_ranks(rank,type,rate,use_pct,flat) values ('R1','TA',100000,false,false), ('R1','FIXED',0,false,false) on conflict do nothing;
-- insert into catalog_bus(bu,name,lane,sort) values ('HCM01','Cơ sở 1','',1) on conflict do nothing;
-- insert into catalog_shifts(shift,time,hours,sort) values ('Ca 1','18:00-19:30',1.5,1) on conflict do nothing;
