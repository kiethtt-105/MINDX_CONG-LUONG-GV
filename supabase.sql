drop function if exists public.sync_accounts(jsonb);
drop function if exists public.sync_apply_sheet(jsonb, jsonb);
drop function if exists public.sync_reconcile(jsonb);
drop function if exists public.sync_pending(int);
drop function if exists public.sync_mark(jsonb);
drop table if exists public.sync_state cascade;
drop table if exists public.shifts cascade;
drop table if exists public.profiles cascade;
drop table if exists public.accounts cascade;
drop function if exists public.touch_updated() cascade;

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

create table public.profiles (
  user_id     text primary key references public.accounts(user_id) on delete cascade,
  config      jsonb not null default '{}'::jsonb,
  keys        jsonb not null default '{}'::jsonb,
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

create or replace function public.touch_updated() returns trigger
language plpgsql as $$
begin
  if coalesce(current_setting('app.keep_ts', true), '') = '1' then
    return new;
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger trg_touch_shifts before insert or update on public.shifts for each row execute function public.touch_updated();
create trigger trg_touch_accounts before insert or update on public.accounts for each row execute function public.touch_updated();
create trigger trg_touch_profiles before insert or update on public.profiles for each row execute function public.touch_updated();

alter table public.accounts enable row level security;
alter table public.profiles enable row level security;
alter table public.shifts enable row level security;
alter table public.sync_state enable row level security;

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

revoke all on function public.sync_accounts(jsonb) from public, anon, authenticated;
revoke all on function public.sync_apply_sheet(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.sync_reconcile(jsonb) from public, anon, authenticated;
revoke all on function public.sync_pending(int) from public, anon, authenticated;
revoke all on function public.sync_mark(jsonb) from public, anon, authenticated;
grant execute on function public.sync_accounts(jsonb) to service_role;
grant execute on function public.sync_apply_sheet(jsonb, jsonb) to service_role;
grant execute on function public.sync_reconcile(jsonb) to service_role;
grant execute on function public.sync_pending(int) to service_role;
grant execute on function public.sync_mark(jsonb) to service_role;
