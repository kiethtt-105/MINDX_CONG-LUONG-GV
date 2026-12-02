-- =====================================================================================
-- supabase_schema.sql  ·  BCC (Bảng chấm công & lương giáo viên)
-- Gộp từ các file SQL đã chạy trên Supabase project MINDX_CONG_LUONG_GV (main):
--   1) schema gốc  2) migration ràng buộc  3) 2FA (TOTP + passkey) + hàm mfa_fail_hit
--
-- !!! KHÔNG CHẠY LẠI PHẦN A TRÊN DB ĐANG CHẠY !!!
--   PHẦN A = ảnh chụp trạng thái hiện tại của DB, để tra cứu hoặc dựng DB trống mới.
--            Đã bỏ toàn bộ lệnh "drop table ... cascade" của file gốc để lỡ chạy nhầm
--            thì báo lỗi "already exists" chứ không xóa dữ liệu.
--   PHẦN B = migration MỚI, CHƯA CHẠY: thêm checkouts (link checkout / CRM / TPS cho ca FIXED).
--            Chỉ phần này cần chạy trên DB đang chạy (an toàn, chạy lại nhiều lần được).
--
-- Ghi chú: trên production, các ràng buộc của mục A.6 được thêm bằng NOT VALID (không kiểm tra
-- dữ liệu cũ). Ở file này viết dạng thường vì dùng cho DB trống.
-- =====================================================================================


-- ===================================== PHẦN A =========================================

-- ---------- A.1 Bảng ----------
create table public.accounts (
  user_id     text primary key check (user_id ~ '^[a-z0-9._-]{3,30}$'),
  hash        text not null check (hash ~ '^scrypt\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$'),
  role        text not null default 'user',
  status      text not null default 'ACTIVE',
  fail_count  int not null default 0,
  fail_first  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Cột keys đã bỏ (phím tắt gán cứng trong code). Bảng này hiện không được code nào đọc/ghi:
-- hồ sơ vẫn nằm ở Apps Script (getConfig/saveConfig).
create table public.profiles (
  user_id     text primary key references public.accounts(user_id) on delete cascade,
  config      jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

create table public.shifts (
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
  students    int not null default 0 check (students between 0 and 50),
  cancel      boolean not null default false,
  checked     boolean not null default false,
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  synced_at   timestamptz
);

create unique index shifts_dup on public.shifts
  (user_id, date, upper(type), upper(bu), upper(shift), start_time, end_time, upper(class_code), cancel)
  where deleted_at is null;
create index shifts_user_date on public.shifts (user_id, date) where deleted_at is null;
create index shifts_updated on public.shifts (updated_at);
create index shifts_trash on public.shifts (deleted_at) where deleted_at is not null;
create index shifts_pending on public.shifts (updated_at) where synced_at is null or synced_at < updated_at;

create table public.sync_state (
  key         text primary key,
  value       text not null default '',
  updated_at  timestamptz not null default now()
);

-- ---------- A.2 Trigger cập nhật updated_at ----------
create or replace function public.touch_updated() returns trigger
language plpgsql as $$
begin
  if coalesce(current_setting('app.keep_ts', true), '') = '1' then
    return new;
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger trg_touch_shifts   before insert or update on public.shifts   for each row execute function public.touch_updated();
create trigger trg_touch_accounts before insert or update on public.accounts for each row execute function public.touch_updated();
create trigger trg_touch_profiles before insert or update on public.profiles for each row execute function public.touch_updated();

-- ---------- A.3 Phân quyền: chỉ service_role (server) được chạm vào bảng ----------
alter table public.accounts   enable row level security;
alter table public.profiles   enable row level security;
alter table public.shifts     enable row level security;
alter table public.sync_state enable row level security;
revoke all on public.accounts, public.profiles, public.shifts, public.sync_state from anon, authenticated;

-- ---------- A.4 Hàm đồng bộ Sheet <-> Supabase ----------
create or replace function public.sync_accounts(p_rows jsonb) returns int
language plpgsql as $$
declare
  r jsonb;
  v_user text;
  v_hash text;
  v_n int := 0;
begin
  for r in select value from jsonb_array_elements(case when jsonb_typeof(p_rows) = 'array' then p_rows else '[]'::jsonb end) loop
    v_user := lower(btrim(coalesce(r->>'user', r->>'user_id', r->>'code', '')));
    v_hash := btrim(coalesce(r->>'hash', ''));
    if v_user !~ '^[a-z0-9._-]{3,30}$' or v_hash !~ '^scrypt\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$' then
      continue;
    end if;
    insert into public.accounts (user_id, hash, role, status)
    values (
      v_user,
      v_hash,
      coalesce(nullif(btrim(r->>'role'), ''), 'user'),
      upper(coalesce(nullif(btrim(r->>'status'), ''), 'ACTIVE'))
    )
    on conflict (user_id) do update
      set hash = excluded.hash, role = excluded.role, status = excluded.status
      where (public.accounts.hash, public.accounts.role, public.accounts.status)
        is distinct from (excluded.hash, excluded.role, excluded.status);
    if found then
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $$;

create or replace function public.sync_apply_sheet(p_rows jsonb, p_deleted jsonb) returns jsonb
language plpgsql as $$
declare
  r jsonb;
  v_id text;
  v_user text;
  v_raw text;
  v_date date;
  v_ts timestamptz;
  v_pct numeric;
  v_students int;
  v_cur record;
  v_applied jsonb := '[]'::jsonb;
  v_kept jsonb := '[]'::jsonb;
  v_rejected jsonb := '[]'::jsonb;
begin
  perform set_config('app.keep_ts', '1', true);

  for r in select value from jsonb_array_elements(case when jsonb_typeof(p_rows) = 'array' then p_rows else '[]'::jsonb end) loop
    v_id := btrim(coalesce(r->>'id', ''));
    begin
      v_user := lower(btrim(coalesce(r->>'user', '')));
      if v_id !~ '^[A-Za-z0-9_-]{1,40}$' then
        v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'id không hợp lệ');
        continue;
      end if;
      if v_user !~ '^[a-z0-9._-]{3,30}$' then
        v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'mã giáo viên không hợp lệ');
        continue;
      end if;
      v_raw := left(btrim(coalesce(r->>'date', '')), 10);
      if v_raw !~ '^\d{4}-\d{2}-\d{2}$' then
        v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'ngày không hợp lệ');
        continue;
      end if;
      v_date := v_raw::date;

      begin
        v_ts := nullif(btrim(coalesce(r->>'updatedAt', '')), '')::timestamptz;
      exception when others then
        v_ts := null;
      end;
      v_ts := coalesce(v_ts, now());

      select id, user_id, updated_at, deleted_at into v_cur from public.shifts where id = v_id;
      if found then
        if v_cur.user_id <> v_user then
          v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'ca thuộc tài khoản khác');
          continue;
        end if;
        if v_ts <= date_trunc('milliseconds', v_cur.updated_at) then
          if v_ts < date_trunc('milliseconds', v_cur.updated_at) then
            v_kept := v_kept || to_jsonb(v_id);
          end if;
          continue;
        end if;
      end if;

      v_pct := case when nullif(btrim(coalesce(r->>'pct', '')), '') is null then null else (r->>'pct')::numeric end;
      v_students := least(50, greatest(0, floor(coalesce(nullif(btrim(r->>'students'), ''), '0')::numeric)::int));

      insert into public.shifts (
        id, user_id, date, type, bu, shift, start_time, end_time, salary, link, pct, note,
        class_code, students, cancel, checked, updated_at, deleted_at, synced_at
      ) values (
        v_id,
        v_user,
        v_date,
        btrim(coalesce(r->>'type', '')),
        btrim(coalesce(r->>'bu', '')),
        btrim(coalesce(r->>'shift', '')),
        btrim(coalesce(r->>'start', '')),
        btrim(coalesce(r->>'end', '')),
        greatest(0, coalesce(nullif(btrim(r->>'salary'), ''), '0')::numeric),
        coalesce(r->>'link', ''),
        v_pct,
        coalesce(r->>'note', ''),
        btrim(coalesce(r->>'classCode', '')),
        v_students,
        lower(coalesce(r->>'cancel', '')) in ('true', '1', 'yes'),
        lower(coalesce(r->>'check', '')) in ('true', '1', 'yes'),
        v_ts,
        null,
        v_ts
      )
      on conflict (id) do update set
        date = excluded.date,
        type = excluded.type,
        bu = excluded.bu,
        shift = excluded.shift,
        start_time = excluded.start_time,
        end_time = excluded.end_time,
        salary = excluded.salary,
        link = excluded.link,
        pct = excluded.pct,
        note = excluded.note,
        class_code = excluded.class_code,
        students = excluded.students,
        cancel = excluded.cancel,
        checked = excluded.checked,
        updated_at = excluded.updated_at,
        deleted_at = null,
        synced_at = excluded.updated_at;

      v_applied := v_applied || to_jsonb(v_id);
    exception
      when unique_violation then
        v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'trùng ca');
      when foreign_key_violation then
        v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'tài khoản không tồn tại');
      when others then
        v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', sqlerrm);
    end;
  end loop;

  for r in select value from jsonb_array_elements(case when jsonb_typeof(p_deleted) = 'array' then p_deleted else '[]'::jsonb end) loop
    v_id := '';
    begin
      v_id := btrim(case when jsonb_typeof(r) = 'string' then r #>> '{}' else coalesce(r->>'id', '') end);
      if v_id !~ '^[A-Za-z0-9_-]{1,40}$' then
        continue;
      end if;
      v_ts := null;
      if jsonb_typeof(r) = 'object' then
        begin
          v_ts := nullif(btrim(coalesce(r->>'deletedAt', '')), '')::timestamptz;
        exception when others then
          v_ts := null;
        end;
      end if;
      v_ts := coalesce(v_ts, now());

      select id, user_id, updated_at, deleted_at into v_cur from public.shifts where id = v_id;
      if not found or v_cur.deleted_at is not null then
        continue;
      end if;
      if v_ts < date_trunc('milliseconds', v_cur.updated_at) then
        v_kept := v_kept || to_jsonb(v_id);
        continue;
      end if;

      update public.shifts set deleted_at = v_ts, updated_at = v_ts, synced_at = v_ts where id = v_id;
      v_applied := v_applied || to_jsonb(v_id);
    exception when others then
      v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', sqlerrm);
    end;
  end loop;

  return jsonb_build_object('applied', v_applied, 'kept', v_kept, 'rejected', v_rejected);
end $$;

create or replace function public.sync_reconcile(p_ids jsonb) returns jsonb
language plpgsql as $$
declare
  v_n int := 0;
  v_now timestamptz := now();
begin
  perform set_config('app.keep_ts', '1', true);
  if coalesce(jsonb_typeof(p_ids), '') <> 'array' or jsonb_array_length(p_ids) = 0 then
    return jsonb_build_object('deleted', 0);
  end if;
  update public.shifts s
     set deleted_at = v_now, updated_at = v_now, synced_at = v_now
   where s.deleted_at is null
     and s.synced_at is not null
     and s.synced_at >= s.updated_at
     and s.id not in (select e from jsonb_array_elements_text(p_ids) e where e is not null);
  get diagnostics v_n = row_count;
  return jsonb_build_object('deleted', v_n);
end $$;

create or replace function public.sync_pending(p_limit int default 200) returns jsonb
language sql stable as $$
  select coalesce(jsonb_agg(t.j order by t.updated_at, t.id), '[]'::jsonb)
  from (
    select
      s.id,
      s.updated_at,
      jsonb_build_object(
        'id', s.id,
        'user', s.user_id,
        'date', to_char(s.date, 'YYYY-MM-DD'),
        'type', s.type,
        'bu', s.bu,
        'shift', s.shift,
        'start', s.start_time,
        'end', s.end_time,
        'salary', s.salary,
        'link', s.link,
        'pct', s.pct,
        'note', s.note,
        'classCode', s.class_code,
        'students', s.students,
        'cancel', s.cancel,
        'check', s.checked,
        'updatedAt', s.updated_at,
        'deletedAt', s.deleted_at
      ) as j
    from public.shifts s
    where s.synced_at is null or s.synced_at < s.updated_at
    order by s.updated_at, s.id
    limit greatest(1, least(coalesce(p_limit, 200), 1000))
  ) t
$$;

create or replace function public.sync_mark(p_marks jsonb) returns int
language plpgsql as $$
declare
  v_n int := 0;
begin
  perform set_config('app.keep_ts', '1', true);
  if coalesce(jsonb_typeof(p_marks), '') <> 'array' then
    return 0;
  end if;
  update public.shifts s
     set synced_at = s.updated_at
    from jsonb_to_recordset(p_marks) as m(id text, ts timestamptz)
   where s.id = m.id
     and date_trunc('milliseconds', s.updated_at) = date_trunc('milliseconds', m.ts);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

revoke all on function public.sync_accounts(jsonb)          from public, anon, authenticated;
revoke all on function public.sync_apply_sheet(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.sync_reconcile(jsonb)         from public, anon, authenticated;
revoke all on function public.sync_pending(int)             from public, anon, authenticated;
revoke all on function public.sync_mark(jsonb)              from public, anon, authenticated;
grant execute on function public.sync_accounts(jsonb)          to service_role;
grant execute on function public.sync_apply_sheet(jsonb, jsonb) to service_role;
grant execute on function public.sync_reconcile(jsonb)         to service_role;
grant execute on function public.sync_pending(int)             to service_role;
grant execute on function public.sync_mark(jsonb)              to service_role;

-- ---------- A.5 Xác thực 2 lớp (TOTP + passkey/FIDO2) ----------
-- TOTP: bí mật được mã hóa AES-256-GCM ở server (khóa TOTP_ENC_KEY), DB chỉ giữ bản mã hóa.
create table public.mfa_totp (
  user_id      text primary key references public.accounts(user_id) on delete cascade,
  secret_enc   text not null,
  enabled      boolean not null default false,
  last_step    bigint not null default 0 check (last_step >= 0),  -- chống dùng lại cùng một mã
  created_at   timestamptz not null default now(),
  confirmed_at timestamptz
);

-- FIDO2: mỗi người tối đa 10 khóa (server giới hạn). public_key là JWK.
create table public.mfa_credentials (
  credential_id text primary key check (credential_id ~ '^[A-Za-z0-9_-]{1,1024}$'),
  user_id       text not null references public.accounts(user_id) on delete cascade,
  public_key    jsonb not null,
  alg           int not null check (alg in (-7, -257)),
  counter       bigint not null default 0 check (counter >= 0),
  transports    text[] not null default '{}',
  name          text not null default '' check (char_length(name) <= 60),
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);
create index mfa_credentials_user on public.mfa_credentials (user_id);

-- Mã dự phòng: chỉ lưu băm, dùng một lần.
create table public.mfa_recovery (
  user_id    text not null references public.accounts(user_id) on delete cascade,
  code_hash  text not null,
  used_at    timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, code_hash)
);

-- Đếm lần nhập sai bước 2 theo tài khoản (bền qua mọi instance của Vercel).
create table public.mfa_fail (
  user_id  text primary key,
  n        int not null default 0,
  first_at timestamptz not null default now()
);

alter table public.mfa_totp        enable row level security;
alter table public.mfa_credentials enable row level security;
alter table public.mfa_recovery    enable row level security;
alter table public.mfa_fail        enable row level security;
revoke all on public.mfa_totp, public.mfa_credentials, public.mfa_recovery, public.mfa_fail from anon, authenticated;

-- Cộng số lần nhập sai nguyên tử (chống gửi song song làm hụt bộ đếm)
create or replace function public.mfa_fail_hit(p_uid text, p_win_sec int) returns int
language sql security definer set search_path = public as $$
  insert into mfa_fail(user_id, n, first_at) values (p_uid, 1, now())
  on conflict (user_id) do update set
    n = case when mfa_fail.first_at < now() - make_interval(secs => p_win_sec) then 1 else mfa_fail.n + 1 end,
    first_at = case when mfa_fail.first_at < now() - make_interval(secs => p_win_sec) then now() else mfa_fail.first_at end
  returning n;
$$;
revoke all on function public.mfa_fail_hit(text, int) from public, anon, authenticated;
grant execute on function public.mfa_fail_hit(text, int) to service_role;

-- ---------- A.6 Ràng buộc bổ sung (khớp api/_lib.js, api/_sb.js) ----------
-- Giới hạn độ dài, khớp cleanRow() trong _lib.js
alter table public.shifts add constraint shifts_len_chk check (
  char_length(type) <= 40 and char_length(bu) <= 40 and char_length(shift) <= 60
  and char_length(class_code) <= 40 and char_length(link) <= 500 and char_length(note) <= 1000
);
-- Giờ: rỗng hoặc đúng HH:MM; nếu có cả hai thì bắt đầu phải trước kết thúc (khớp problems() trong _sb.js)
alter table public.shifts add constraint shifts_time_chk  check (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or start_time = '');
alter table public.shifts add constraint shifts_time_chk2 check (end_time   ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or end_time = '');
alter table public.shifts add constraint shifts_time_order_chk check (start_time = '' or end_time = '' or start_time < end_time);
-- Giá trị đã chuẩn hóa (code luôn trim)
alter table public.shifts add constraint shifts_trim_chk check (
  type = btrim(type) and bu = btrim(bu) and shift = btrim(shift) and class_code = btrim(class_code)
);
-- Ca cancel luôn có 0 học viên
alter table public.shifts add constraint shifts_cancel_chk check (not cancel or students = 0);
-- Tài khoản: trạng thái luôn viết hoa (assertActive so sánh đúng 'ACTIVE'), role không rỗng
alter table public.accounts add constraint accounts_status_chk check (status = upper(btrim(status)) and status <> '');
alter table public.accounts add constraint accounts_role_chk   check (btrim(role) <> '');


-- ============================== PHẦN B · CHƯA CHẠY ====================================
-- Migration cho tính năng Checkout / CRM / TPS của ca FIXED.
-- An toàn cho DB đang chạy: không drop, không mất dữ liệu, chạy lại nhiều lần được.
-- Dữ liệu mỗi ca: [{"link":"https://…","crm":"https://…","tps":"https://…"}, …], một phần tử cho mỗi học viên.
-- Sau khi chạy: api/_lib.js và api/_sb.js phải cho trường `checkouts` đi qua (giống classCode).

begin;

alter table public.shifts add column if not exists checkouts jsonb not null default '[]'::jsonb;
alter table public.shifts drop constraint if exists shifts_checkouts_chk;
alter table public.shifts add constraint shifts_checkouts_chk
  check (jsonb_typeof(checkouts) = 'array' and jsonb_array_length(checkouts) <= 50) not valid;

-- sync_apply_sheet: nhận thêm checkouts từ Sheet (cột CHECKOUT)
create or replace function public.sync_apply_sheet(p_rows jsonb, p_deleted jsonb) returns jsonb
language plpgsql as $$
declare
  r jsonb;
  v_id text;
  v_user text;
  v_raw text;
  v_date date;
  v_ts timestamptz;
  v_pct numeric;
  v_students int;
  v_co jsonb;
  v_cur record;
  v_applied jsonb := '[]'::jsonb;
  v_kept jsonb := '[]'::jsonb;
  v_rejected jsonb := '[]'::jsonb;
begin
  perform set_config('app.keep_ts', '1', true);

  for r in select value from jsonb_array_elements(case when jsonb_typeof(p_rows) = 'array' then p_rows else '[]'::jsonb end) loop
    v_id := btrim(coalesce(r->>'id', ''));
    begin
      v_user := lower(btrim(coalesce(r->>'user', '')));
      if v_id !~ '^[A-Za-z0-9_-]{1,40}$' then
        v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'id không hợp lệ');
        continue;
      end if;
      if v_user !~ '^[a-z0-9._-]{3,30}$' then
        v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'mã giáo viên không hợp lệ');
        continue;
      end if;
      v_raw := left(btrim(coalesce(r->>'date', '')), 10);
      if v_raw !~ '^\d{4}-\d{2}-\d{2}$' then
        v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'ngày không hợp lệ');
        continue;
      end if;
      v_date := v_raw::date;

      begin
        v_ts := nullif(btrim(coalesce(r->>'updatedAt', '')), '')::timestamptz;
      exception when others then
        v_ts := null;
      end;
      v_ts := coalesce(v_ts, now());

      select id, user_id, updated_at, deleted_at into v_cur from public.shifts where id = v_id;
      if found then
        if v_cur.user_id <> v_user then
          v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'ca thuộc tài khoản khác');
          continue;
        end if;
        if v_ts <= date_trunc('milliseconds', v_cur.updated_at) then
          if v_ts < date_trunc('milliseconds', v_cur.updated_at) then
            v_kept := v_kept || to_jsonb(v_id);
          end if;
          continue;
        end if;
      end if;

      v_pct := case when nullif(btrim(coalesce(r->>'pct', '')), '') is null then null else (r->>'pct')::numeric end;
      v_students := least(50, greatest(0, floor(coalesce(nullif(btrim(r->>'students'), ''), '0')::numeric)::int));
      v_co := case
        when jsonb_typeof(r->'checkouts') = 'array' and jsonb_array_length(r->'checkouts') <= 50 then r->'checkouts'
        else '[]'::jsonb
      end;

      insert into public.shifts (
        id, user_id, date, type, bu, shift, start_time, end_time, salary, link, pct, note,
        class_code, students, checkouts, cancel, checked, updated_at, deleted_at, synced_at
      ) values (
        v_id,
        v_user,
        v_date,
        btrim(coalesce(r->>'type', '')),
        btrim(coalesce(r->>'bu', '')),
        btrim(coalesce(r->>'shift', '')),
        btrim(coalesce(r->>'start', '')),
        btrim(coalesce(r->>'end', '')),
        greatest(0, coalesce(nullif(btrim(r->>'salary'), ''), '0')::numeric),
        coalesce(r->>'link', ''),
        v_pct,
        coalesce(r->>'note', ''),
        btrim(coalesce(r->>'classCode', '')),
        v_students,
        v_co,
        lower(coalesce(r->>'cancel', '')) in ('true', '1', 'yes'),
        lower(coalesce(r->>'check', '')) in ('true', '1', 'yes'),
        v_ts,
        null,
        v_ts
      )
      on conflict (id) do update set
        date = excluded.date,
        type = excluded.type,
        bu = excluded.bu,
        shift = excluded.shift,
        start_time = excluded.start_time,
        end_time = excluded.end_time,
        salary = excluded.salary,
        link = excluded.link,
        pct = excluded.pct,
        note = excluded.note,
        class_code = excluded.class_code,
        students = excluded.students,
        checkouts = excluded.checkouts,
        cancel = excluded.cancel,
        checked = excluded.checked,
        updated_at = excluded.updated_at,
        deleted_at = null,
        synced_at = excluded.updated_at;

      v_applied := v_applied || to_jsonb(v_id);
    exception
      when unique_violation then
        v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'trùng ca');
      when foreign_key_violation then
        v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', 'tài khoản không tồn tại');
      when others then
        v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', sqlerrm);
    end;
  end loop;

  for r in select value from jsonb_array_elements(case when jsonb_typeof(p_deleted) = 'array' then p_deleted else '[]'::jsonb end) loop
    v_id := '';
    begin
      v_id := btrim(case when jsonb_typeof(r) = 'string' then r #>> '{}' else coalesce(r->>'id', '') end);
      if v_id !~ '^[A-Za-z0-9_-]{1,40}$' then
        continue;
      end if;
      v_ts := null;
      if jsonb_typeof(r) = 'object' then
        begin
          v_ts := nullif(btrim(coalesce(r->>'deletedAt', '')), '')::timestamptz;
        exception when others then
          v_ts := null;
        end;
      end if;
      v_ts := coalesce(v_ts, now());

      select id, user_id, updated_at, deleted_at into v_cur from public.shifts where id = v_id;
      if not found or v_cur.deleted_at is not null then
        continue;
      end if;
      if v_ts < date_trunc('milliseconds', v_cur.updated_at) then
        v_kept := v_kept || to_jsonb(v_id);
        continue;
      end if;

      update public.shifts set deleted_at = v_ts, updated_at = v_ts, synced_at = v_ts where id = v_id;
      v_applied := v_applied || to_jsonb(v_id);
    exception when others then
      v_rejected := v_rejected || jsonb_build_object('id', v_id, 'reason', sqlerrm);
    end;
  end loop;

  return jsonb_build_object('applied', v_applied, 'kept', v_kept, 'rejected', v_rejected);
end $$;

-- sync_pending: xuất thêm checkouts sang Sheet
create or replace function public.sync_pending(p_limit int default 200) returns jsonb
language sql stable as $$
  select coalesce(jsonb_agg(t.j order by t.updated_at, t.id), '[]'::jsonb)
  from (
    select
      s.id,
      s.updated_at,
      jsonb_build_object(
        'id', s.id,
        'user', s.user_id,
        'date', to_char(s.date, 'YYYY-MM-DD'),
        'type', s.type,
        'bu', s.bu,
        'shift', s.shift,
        'start', s.start_time,
        'end', s.end_time,
        'salary', s.salary,
        'link', s.link,
        'pct', s.pct,
        'note', s.note,
        'classCode', s.class_code,
        'students', s.students,
        'checkouts', s.checkouts,
        'cancel', s.cancel,
        'check', s.checked,
        'updatedAt', s.updated_at,
        'deletedAt', s.deleted_at
      ) as j
    from public.shifts s
    where s.synced_at is null or s.synced_at < s.updated_at
    order by s.updated_at, s.id
    limit greatest(1, least(coalesce(p_limit, 200), 1000))
  ) t
$$;

commit;

-- Sau khi chạy, kiểm tra rồi validate ràng buộc mới (phải trả 0 dòng):
-- select id from public.shifts where not (jsonb_typeof(checkouts) = 'array' and jsonb_array_length(checkouts) <= 50);
-- alter table public.shifts validate constraint shifts_checkouts_chk;