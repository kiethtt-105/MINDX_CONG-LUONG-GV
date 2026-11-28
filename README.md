# GV04229 – Công & Lương

## Cấu trúc
```
index.html · style.css · app.js · api-client.js · logo.svg   ← frontend (api-client.js = nơi DUY NHẤT gọi API)
api/
  _lib/   config · errors · http(route wrapper) · session · rateLimit · gas · validate
  auth/   login · logout · session
  bootstrap.js  catalog.js  shifts.js  profile.js
apps-script/    Config · Utils · Api(router) · Shifts · Profile · Catalog · Setup
```

## Endpoint
| Method | URL | Việc |
|---|---|---|
| POST | /api/auth/login `{pin}` | đăng nhập, cấp cookie 12h |
| POST | /api/auth/logout | xóa cookie |
| GET | /api/auth/session | kiểm tra + gia hạn phiên |
| GET | /api/bootstrap?year= | rows + ranks + cfg + bus + shifts (1 request) |
| GET | /api/catalog | ranks + bus + shifts |
| GET / POST / DELETE | /api/shifts | list / thêm-sửa / xóa ca |
| GET / PUT | /api/profile | hồ sơ |

Thêm 1 API mới: (1) viết hàm trong `apps-script/*.js` + khai báo ở `actions_()` (Api.js),
(2) tạo `api/xxx.js` dùng `route([...], handler)`, (3) thêm 1 dòng trong `api-client.js`.

## Phiên đăng nhập
Cookie `gv_session` (HttpOnly, SameSite=Strict, ký HMAC). **Mỗi request hợp lệ gia hạn thêm 12h kể từ lúc đó**;
mở lại tab / có mạng lại cũng tự gọi `/api/auth/session` để gia hạn. Trần tuyệt đối 30 ngày (`SESSION_MAX_DAYS`, 0 = tắt).
Đổi `APP_PIN` hoặc `SESSION_SECRET` ⇒ mọi phiên cũ hết hiệu lực.

## Triển khai
1. Apps Script: thay toàn bộ file cũ (Core.js, Sync.js) bằng 7 file trong `apps-script/` → chạy `setup()` 1 lần
   (thêm cột HỌC VIÊN, CANCEL, định dạng text) → Deploy ▸ Manage deployments ▸ Edit ▸ **New version** (URL giữ nguyên).
2. Vercel Environment Variables: `GAS_URL`, `GAS_TOKEN`, `APP_PIN` (như cũ) + **`SESSION_SECRET`** mới (`openssl rand -hex 32`).
3. Xóa `api/index.js` cũ, đẩy thư mục này lên. Node ≥ 18.
