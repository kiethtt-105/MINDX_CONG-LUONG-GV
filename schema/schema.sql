create table accounts (
  user_id text primary key check (user_id ~ '^[a-z0-9._-]{3,30}$'),
  hash text not null check (hash ~ '^scrypt\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$'),
  role text not null default 'user' check (role in ('user', 'admin')),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'DISABLED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table profiles (
  user_id text primary key references accounts (user_id) on delete cascade,
  config jsonb not null default '{}'::jsonb,
  hotkeys jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table catalog_ranks (
  rank text not null,
  type text not null,
  rate numeric not null check (rate >= 0),
  use_pct boolean not null default false,
  flat boolean not null default false,
  primary key (rank, type)
);

create table catalog_bus (
  bu text primary key,
  name text not null default '',
  lane text not null default '',
  sort int not null default 0
);

create table catalog_shifts (
  shift text primary key,
  time text not null default '',
  hours numeric,
  sort int not null default 0
);

create table app_settings (
  key text primary key,
  value text not null default '',
  updated_at timestamptz not null default now()
);

create table shifts (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  user_id text not null references accounts (user_id) on delete cascade,
  date date not null,
  type text not null default '',
  bu text not null default '',
  shift text not null default '',
  start_time text not null default '' check (start_time = '' or start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time text not null default '' check (end_time = '' or end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  salary numeric not null default 0 check (salary >= 0),
  link text not null default '',
  pct numeric check (pct is null or (pct >= 0 and pct <= 100)),
  note text not null default '',
  class_code text not null default '',
  students int not null default 0 check (students >= 0 and students <= 50),
  checkouts jsonb not null default '[]'::jsonb,
  cancel boolean not null default false,
  checked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index shifts_user_date_idx on shifts (user_id, date) where deleted_at is null;
create index shifts_user_trash_idx on shifts (user_id, deleted_at) where deleted_at is not null;
create index shifts_trash_purge_idx on shifts (deleted_at) where deleted_at is not null;

create unique index shifts_live_dup_idx on shifts (
  user_id, date, upper(type), upper(bu), upper(shift), start_time, end_time, upper(class_code), cancel
) where deleted_at is null;

create table mfa_totp (
  user_id text primary key references accounts (user_id) on delete cascade,
  secret_enc text not null,
  enabled boolean not null default false,
  last_step bigint not null default 0,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);

create table mfa_credentials (
  credential_id text primary key,
  user_id text not null references accounts (user_id) on delete cascade,
  public_key jsonb not null,
  alg int not null,
  counter bigint not null default 0,
  transports text[] not null default '{}',
  name text not null default 'Khóa bảo mật',
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create index mfa_credentials_user_idx on mfa_credentials (user_id, created_at);

create table mfa_recovery (
  user_id text not null references accounts (user_id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  primary key (user_id, code_hash)
);

create table mfa_fail (
  user_id text primary key references accounts (user_id) on delete cascade,
  n int not null default 0,
  first_at timestamptz not null default now()
);

create table login_fail (
  user_id text primary key,
  n int not null default 0,
  first_at timestamptz not null default now()
);

create table admin_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,
  action text not null,
  target text not null default '',
  detail jsonb not null default '{}'::jsonb
);

create index admin_log_at_idx on admin_log (at desc);

create table visit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id text not null,
  result text not null default '',
  geo text not null default '',
  ua text not null default ''
);

create index visit_log_at_idx on visit_log (at desc);

create function touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

create trigger shifts_touch before update on shifts
for each row execute function touch_updated_at();

create trigger accounts_touch before update on accounts
for each row execute function touch_updated_at();

create trigger profiles_touch before update on profiles
for each row execute function touch_updated_at();

create trigger app_settings_touch before update on app_settings
for each row execute function touch_updated_at();

create function mfa_fail_hit(p_uid text, p_win_sec int) returns void
language sql as $$
  insert into mfa_fail as f (user_id, n, first_at)
  values (p_uid, 1, now())
  on conflict (user_id) do update set
    n = case when now() - f.first_at >= make_interval(secs => p_win_sec) then 1 else f.n + 1 end,
    first_at = case when now() - f.first_at >= make_interval(secs => p_win_sec) then now() else f.first_at end;
$$;

create function login_fail_hit(p_uid text, p_win_sec int) returns void
language sql as $$
  insert into login_fail as f (user_id, n, first_at)
  values (p_uid, 1, now())
  on conflict (user_id) do update set
    n = case when now() - f.first_at >= make_interval(secs => p_win_sec) then 1 else f.n + 1 end,
    first_at = case when now() - f.first_at >= make_interval(secs => p_win_sec) then now() else f.first_at end;
$$;

insert into app_settings (key, value) values
  ('REGISTER_ENABLED', 'TRUE'),
  ('SESSION_DAYS', '30'),
  ('LOGIN_MAX_FAILS', '5'),
  ('LOGIN_WINDOW_MIN', '15'),
  ('MAX_BATCH', '200'),
  ('TRASH_DAYS', '30');

alter table accounts enable row level security;
alter table profiles enable row level security;
alter table catalog_ranks enable row level security;
alter table catalog_bus enable row level security;
alter table catalog_shifts enable row level security;
alter table app_settings enable row level security;
alter table shifts enable row level security;
alter table mfa_totp enable row level security;
alter table mfa_credentials enable row level security;
alter table mfa_recovery enable row level security;
alter table mfa_fail enable row level security;
alter table login_fail enable row level security;
alter table admin_log enable row level security;
alter table visit_log enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
