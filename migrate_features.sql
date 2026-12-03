-- Chạy 1 lần trong Supabase > SQL Editor. Chạy lại nhiều lần cũng không sao.

-- 1) Thu hồi phiên
alter table public.accounts add column if not exists sessions_valid_after timestamptz;
alter table public.accounts add column if not exists sessions_keep_sid text;

create table if not exists public.user_sessions (
  sid          text primary key,
  user_id      text not null,
  ua           text not null default '',
  geo          text not null default '',
  started_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at   timestamptz not null,
  revoked_at   timestamptz
);
create index if not exists user_sessions_user_idx on public.user_sessions (user_id, last_seen_at desc);
create index if not exists user_sessions_exp_idx  on public.user_sessions (expires_at);

-- 2) Đơn giá có hiệu lực theo ngày
create table if not exists public.catalog_rank_versions (
  effective_from date primary key,
  ranks          jsonb not null,
  note           text not null default '',
  created_by     text not null default '',
  created_at     timestamptz not null default now()
);

-- Chỉ máy chủ (service role) được đọc / ghi
alter table public.user_sessions         enable row level security;
alter table public.catalog_rank_versions enable row level security;
revoke all on public.user_sessions         from anon, authenticated;
revoke all on public.catalog_rank_versions from anon, authenticated;
grant all on public.user_sessions          to service_role;
grant all on public.catalog_rank_versions  to service_role;

notify pgrst, 'reload schema';
