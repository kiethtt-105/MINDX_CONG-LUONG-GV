-- Dán toàn bộ vào Supabase → SQL Editor → Run. Chạy lại nhiều lần vẫn an toàn.
-- Chỉ server (khóa sb_secret_) được truy cập: bật RLS và KHÔNG tạo policy nào cho anon/authenticated.

-- ============ TÀI KHOẢN ============
create table if not exists public.accounts (
  user_id     text primary key check (user_id ~ '^[a-z0-9._-]{3,30}$'),
  hash        text not null check (hash ~ '^scrypt\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$'),
  role        text not null default 'user',
  status      text not null default 'ACTIVE',
  fail_count  int  not null default 0,
  fail_first  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ============ HỒ SƠ + PHÍM TẮT (mỗi GV một dòng) ============
create table if not exists public.profiles (
  user_id     text primary key references public.accounts(user_id) on delete cascade,
  config      jsonb not null default '{}'::jsonb,
  keys        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

-- ============ CA TRỰC ============
-- start_time / end_time PHẢI là text ('09:00'), không dùng kiểu time.
create table if not exists public.shifts (
  id          text primary key check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  user_id     text not null references public.accounts(user_id) on delete cascade,
  date        date not null,
  type        text not null default '',
  bu          text not null default '',
  shift       text not null default '',
  start_time  text not null default '',
  end_time    text not null default '',
  salary      numeric not null default 0 check (salary >= 0),
  link        text not null default '',
  pct         numeric check (pct between 0 and 100),
  note        text not null default '',
  class_code  text not null default '',
  students    int  not null default 0 check (students between 0 and 50),
  cancel      boolean not null default false,
  checked     boolean not null default false,
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

-- Chống trùng ca (khớp dupKey trong _sb.js), chỉ tính ca chưa xóa.
create unique index if not exists shifts_dup on public.shifts
  (user_id, date, upper(type), upper(bu), upper(shift), start_time, end_time, upper(class_code), cancel)
  where deleted_at is null;
create index if not exists shifts_user_date on public.shifts (user_id, date) where deleted_at is null;
create index if not exists shifts_updated   on public.shifts (updated_at);
create index if not exists shifts_trash     on public.shifts (deleted_at) where deleted_at is not null;

-- ============ TỰ CẬP NHẬT updated_at ============
-- Dùng cho phát hiện xung đột sửa cùng lúc. Khi đồng bộ ngược từ Sheet về,
-- đặt set_config('app.keep_ts','1',true) để giữ nguyên thời điểm gốc.
create or replace function public.touch_updated() returns trigger
language plpgsql as $$
begin
  if coalesce(current_setting('app.keep_ts', true), '') = '1' then
    return new;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists trg_touch_shifts   on public.shifts;
drop trigger if exists trg_touch_accounts on public.accounts;
drop trigger if exists trg_touch_profiles on public.profiles;
create trigger trg_touch_shifts   before insert or update on public.shifts   for each row execute function public.touch_updated();
create trigger trg_touch_accounts before insert or update on public.accounts for each row execute function public.touch_updated();
create trigger trg_touch_profiles before insert or update on public.profiles for each row execute function public.touch_updated();

-- ============ BẢO MẬT ============
alter table public.accounts enable row level security;
alter table public.profiles enable row level security;
alter table public.shifts   enable row level security;
-- Không tạo policy: anon/authenticated bị chặn hoàn toàn; sb_secret_ bỏ qua RLS.
