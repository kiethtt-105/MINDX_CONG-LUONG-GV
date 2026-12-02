-- Chạy SAU supabase_schema.sql (Supabase -> SQL Editor -> Run). Chạy lại nhiều lần vẫn an toàn.
-- Bổ sung hạ tầng đồng bộ Sheet <-> Supabase. Mọi hàm chỉ dành cho khóa sb_secret_ (service role).

alter table public.shifts add column if not exists sheet_synced_at timestamptz;
-- = thời điểm (theo updated_at) mà bản trên Sheet đã khớp. NULL hoặc < updated_at nghĩa là còn phải đẩy sang Sheet.
create index if not exists shifts_pending on public.shifts (updated_at)
  where sheet_synced_at is null or updated_at > sheet_synced_at;

create table if not exists public.sync_state (
  key        text primary key,
  value      text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.sync_state enable row level security;

-- ============ Sheet -> Supabase: mới hơn thắng ============
create or replace function public.sync_apply_sheet(p_rows jsonb, p_deleted jsonb default '[]'::jsonb)
returns jsonb language plpgsql as $$
declare
  r jsonb; sid text; uid text; ts timestamptz; n int;
  applied text[] := '{}'; kept text[] := '{}'; rejected jsonb := '[]'::jsonb;
begin
  -- giữ nguyên updated_at do ta truyền vào (xem trigger touch_updated); chỉ có hiệu lực trong transaction này
  perform set_config('app.keep_ts', '1', true);

  for r in select value from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) loop
    sid := btrim(coalesce(r->>'id', ''));
    uid := lower(btrim(coalesce(r->>'user', '')));
    begin
      if sid = '' then raise exception 'Thiếu CODE'; end if;
      if uid = '' then raise exception 'Thiếu USER'; end if;
      ts := coalesce(nullif(r->>'updatedAt', '')::timestamptz, now());

      insert into public.shifts as s
        (id, user_id, date, type, bu, shift, start_time, end_time, salary, link, pct, note,
         class_code, students, cancel, checked, updated_at, deleted_at, sheet_synced_at)
      values
        (sid, uid, (r->>'date')::date,
         btrim(coalesce(r->>'type', '')), btrim(coalesce(r->>'bu', '')), btrim(coalesce(r->>'shift', '')),
         coalesce(r->>'start', ''), coalesce(r->>'end', ''),
         greatest(0, coalesce(nullif(r->>'salary', '')::numeric, 0)),
         coalesce(r->>'link', ''), nullif(r->>'pct', '')::numeric, coalesce(r->>'note', ''),
         btrim(coalesce(r->>'classCode', '')),
         floor(coalesce(nullif(r->>'students', '')::numeric, 0))::int,
         coalesce((r->>'cancel')::boolean, false), coalesce((r->>'check')::boolean, false),
         ts, null, ts)
      on conflict (id) do update set
        date = excluded.date, type = excluded.type, bu = excluded.bu, shift = excluded.shift,
        start_time = excluded.start_time, end_time = excluded.end_time, salary = excluded.salary,
        link = excluded.link, pct = excluded.pct, note = excluded.note, class_code = excluded.class_code,
        students = excluded.students, cancel = excluded.cancel, checked = excluded.checked,
        updated_at = excluded.updated_at, deleted_at = null, sheet_synced_at = excluded.sheet_synced_at
      where s.user_id = excluded.user_id and s.updated_at < excluded.updated_at;
      get diagnostics n = row_count;

      if n > 0 then
        applied := applied || sid;
      else
        perform 1 from public.shifts where id = sid and user_id <> uid;
        if found then raise exception 'CODE thuộc người dùng khác'; end if;
        kept := kept || sid;   -- Supabase mới hơn hoặc bằng: giữ, sẽ được đẩy sang Sheet
      end if;
    exception
      when unique_violation then
        rejected := rejected || jsonb_build_object('id', sid, 'reason', 'Trùng ca với ca khác');
      when others then
        rejected := rejected || jsonb_build_object('id', sid, 'reason', sqlerrm);
    end;
  end loop;

  -- Ca trong THUNG_RAC của Sheet: xóa mềm bên Supabase nếu chưa có thay đổi nào mới hơn
  for r in select value from jsonb_array_elements(coalesce(p_deleted, '[]'::jsonb)) loop
    sid := btrim(coalesce(r->>'id', ''));
    begin
      ts := coalesce(nullif(r->>'deletedAt', '')::timestamptz, now());
      update public.shifts
         set deleted_at = ts, updated_at = ts, sheet_synced_at = ts
       where id = sid and user_id = lower(btrim(coalesce(r->>'user', '')))
         and deleted_at is null and updated_at <= ts;
      if found then applied := applied || sid; end if;
    exception when others then
      rejected := rejected || jsonb_build_object('id', sid, 'reason', sqlerrm);
    end;
  end loop;

  return jsonb_build_object('applied', to_jsonb(applied), 'kept', to_jsonb(kept), 'rejected', rejected);
end $$;

-- ============ Supabase -> Sheet ============
create or replace function public.sync_pending(p_limit int default 200)
returns jsonb language sql stable as $$
  select coalesce(jsonb_agg(to_jsonb(t) order by t."updatedAt", t.id), '[]'::jsonb)
  from (
    select id, user_id as "user", date, type, bu, shift,
           start_time as "start", end_time as "end", salary, link, pct, note,
           class_code as "classCode", students, cancel, checked as "check",
           updated_at as "updatedAt", deleted_at as "deletedAt"
    from public.shifts
    where sheet_synced_at is null or updated_at > sheet_synced_at
    order by updated_at, id
    limit greatest(1, least(coalesce(p_limit, 200), 500))
  ) t
$$;

create or replace function public.sync_mark(p_marks jsonb)
returns int language plpgsql as $$
declare n int;
begin
  perform set_config('app.keep_ts', '1', true);
  update public.shifts s
     set sheet_synced_at = (m.v->>'ts')::timestamptz
    from jsonb_array_elements(coalesce(p_marks, '[]'::jsonb)) as m(v)
   where s.id = m.v->>'id'
     and (s.sheet_synced_at is null or s.sheet_synced_at < (m.v->>'ts')::timestamptz);
  get diagnostics n = row_count;
  return n;
end $$;

-- ============ Dòng bị xóa tay trên Sheet ============
-- Chỉ xóa ca ĐÃ từng khớp với Sheet, chưa sửa lại sau đó, mà nay không còn id trên Sheet.
-- Chặn nếu danh sách rỗng hoặc sắp xóa quá nhiều (Sheet bị lỗi / bị xóa sạch).
create or replace function public.sync_reconcile(p_ids text[])
returns jsonb language plpgsql as $$
declare total int; gone int;
begin
  select count(*) into total from public.shifts where deleted_at is null and sheet_synced_at is not null;
  select count(*) into gone from public.shifts
   where deleted_at is null and sheet_synced_at is not null and updated_at <= sheet_synced_at
     and not (id = any(coalesce(p_ids, '{}'::text[])));
  if gone = 0 then return jsonb_build_object('deleted', 0); end if;
  if coalesce(array_length(p_ids, 1), 0) = 0 or gone > greatest(20, (total * 0.3)::int) then
    return jsonb_build_object('deleted', 0, 'blocked', gone);
  end if;
  -- không bật keep_ts: updated_at tăng => ca sẽ được đẩy sang Sheet như một tombstone
  update public.shifts set deleted_at = now()
   where deleted_at is null and sheet_synced_at is not null and updated_at <= sheet_synced_at
     and not (id = any(coalesce(p_ids, '{}'::text[])));
  return jsonb_build_object('deleted', gone);
end $$;

-- ============ Tài khoản: Sheet -> Supabase ============
create or replace function public.sync_accounts(p_rows jsonb)
returns int language plpgsql as $$
declare n int;
begin
  insert into public.accounts as a (user_id, hash, role, status)
  select lower(v->>'user'), v->>'hash', coalesce(nullif(v->>'role', ''), 'user'), coalesce(nullif(v->>'status', ''), 'ACTIVE')
    from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) as t(v)
  on conflict (user_id) do update set hash = excluded.hash, role = excluded.role, status = excluded.status
   where (a.hash, a.role, a.status) is distinct from (excluded.hash, excluded.role, excluded.status);
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.sync_apply_sheet(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.sync_pending(int)              from public, anon, authenticated;
revoke all on function public.sync_mark(jsonb)               from public, anon, authenticated;
revoke all on function public.sync_reconcile(text[])         from public, anon, authenticated;
revoke all on function public.sync_accounts(jsonb)           from public, anon, authenticated;
