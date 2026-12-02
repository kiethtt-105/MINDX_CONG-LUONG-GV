-- Xác thực 2 lớp (TOTP + passkey). Chạy trong Supabase SQL Editor. An toàn khi chạy lại nhiều lần.
-- Lưu ý: accounts.user_id phải là kiểu text (nếu không, đổi kiểu cột user_id bên dưới cho khớp).

create table if not exists mfa_totp (
  user_id text primary key references accounts(user_id) on delete cascade,
  secret_enc text not null,
  enabled boolean not null default false,
  last_step bigint not null default 0,
  created_at timestamptz default now(),
  confirmed_at timestamptz
);

create table if not exists mfa_credentials (
  credential_id text primary key,
  user_id text not null references accounts(user_id) on delete cascade,
  public_key jsonb not null,
  alg int not null,
  counter bigint not null default 0,
  transports text[] default '{}',
  name text,
  created_at timestamptz default now(),
  last_used_at timestamptz
);

create table if not exists mfa_recovery (
  user_id text not null references accounts(user_id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  primary key (user_id, code_hash)
);

create table if not exists mfa_fail (
  user_id text primary key,
  n int not null default 0,
  first_at timestamptz not null default now()
);

alter table mfa_totp enable row level security;
alter table mfa_credentials enable row level security;
alter table mfa_recovery enable row level security;
alter table mfa_fail enable row level security;

-- Cộng số lần nhập sai nguyên tử (chống gửi song song làm hụt bộ đếm)
create or replace function mfa_fail_hit(p_uid text, p_win_sec int) returns int
language sql security definer set search_path = public as $$
  insert into mfa_fail(user_id, n, first_at) values (p_uid, 1, now())
  on conflict (user_id) do update set
    n = case when mfa_fail.first_at < now() - make_interval(secs => p_win_sec) then 1 else mfa_fail.n + 1 end,
    first_at = case when mfa_fail.first_at < now() - make_interval(secs => p_win_sec) then now() else mfa_fail.first_at end
  returning n;
$$;
revoke all on function mfa_fail_hit(text, int) from public, anon, authenticated;
grant execute on function mfa_fail_hit(text, int) to service_role;
