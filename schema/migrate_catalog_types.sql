-- Quy tắc theo loại trực: tick = bắt buộc nhập (khớp bảng LOẠI TRỰC / LINK LMS / HỌC VIÊN).
-- Chạy một lần trong Supabase SQL editor. Sửa sau này ở tab Cơ sở dữ liệu hoặc tab Danh mục của trang admin.
create table if not exists catalog_types (
  type text primary key,
  need_link boolean not null default false,
  need_students boolean not null default false,
  need_class boolean not null default false,
  sort int not null default 0
);

alter table catalog_types enable row level security;
revoke all on catalog_types from anon, authenticated;
grant all on catalog_types to service_role;

insert into catalog_types (type, need_link, need_students, need_class, sort) values
  ('LEC',     false, true,  true,  1),
  ('TA',      false, true,  true,  2),
  ('FIXED',   true,  false, false, 3),
  ('ENVENT',  false, false, false, 4),
  ('MAKEUP',  true,  true,  true,  5),
  ('Supply',  true,  true,  false, 6),
  ('Judge',   true,  true,  false, 7)
on conflict (type) do nothing;
