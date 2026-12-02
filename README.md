# BCC · Bảng Công Giáo Viên

Ứng dụng web (PWA) để giáo viên ghi ca trực, tính lương dự kiến và đối soát công với TPS. Dùng được trên điện thoại và máy tính, có chế độ offline.

Design by **Tuấn Kiệt** · © 2026 Tuấn Kiệt. Bảo lưu mọi quyền.

## Tính năng

- **Ca trực:** thêm, sửa, xóa, nhân đôi, lặp theo tuần; dán mail Office Hour để tự điền form; cảnh báo trùng giờ.
- **Lương dự kiến:** tính theo rank và loại trực (TA, LEC, MAKEUP, FIXED); ca Fixed tính theo công thức cố định.
- **Tổng quan, Lịch, Sắp tới:** xem theo tháng, tìm kiếm, lọc, chọn nhiều ca để check, nhân đôi hoặc xóa.
- **Đối soát với TPS:** dán bảng công từ TPS, app tự đọc thành bảng, so từng cột với sổ, chỉ ra cột lệch và cho sửa lại đúng cột đó theo TPS; ca khớp được tự check. Xuất CSV các dòng lệch.
- **Hồ sơ & Rank:** thông tin giáo viên, lịch sử rank, bảng đơn giá.
- **Thùng rác:** ca đã xóa được giữ 30 ngày, có thể khôi phục.
- **Bảo mật:** đăng nhập bằng mã giáo viên và mật khẩu; xác thực 2 lớp bằng TOTP, passkey (FIDO2) hoặc mã dự phòng.
- **Offline:** thay đổi được xếp hàng trong máy và tự gửi lên khi có mạng.

## Kiến trúc

```
Trình duyệt (PWA)  ──►  /api (Vercel Functions)  ──►  Supabase  (ca trực, MFA: nguồn gốc dữ liệu ca)
                                   │
                                   └────────────────►  Google Apps Script + Sheet  (tài khoản, hồ sơ, danh mục lương)

Vercel Cron / nút "Đồng bộ"  ──►  /api/sync  ──►  đồng bộ 3 chiều Sheet ⇄ Supabase
```

| Thành phần | Vai trò |
|---|---|
| Frontend tĩnh | Giao diện, chạy hoàn toàn trên trình duyệt, cache bằng service worker |
| Vercel Functions | Đăng nhập, phiên (cookie), kiểm tra dữ liệu, gọi Supabase và Apps Script |
| Supabase | Lưu ca trực (nguồn gốc), thùng rác, trạng thái đồng bộ, dữ liệu MFA |
| Apps Script + Google Sheet | Tài khoản gốc, hồ sơ, phím tắt, danh mục lương (`RANK_LUONG`), sổ ca để xem trên Sheet |

## Cấu trúc thư mục

```
/                      Frontend tĩnh
├─ index.html          Ứng dụng chính
├─ login.html          Đăng nhập / đăng ký
├─ settings.html       Cài đặt, 2FA, thùng rác, đổi mật khẩu
├─ app.js              Logic ứng dụng chính (ca, lịch, đối soát, hồ sơ)
├─ core.js             Dùng chung: Api, phiên, cache, icon, toast, hàm tiện ích
├─ login.js            Logic trang đăng nhập và xác thực 2 lớp
├─ settings.js         Logic trang cài đặt
├─ ui.js               Giao diện cố định (theme, cỡ chữ, màu nhấn), nạp trong <head>
├─ app.css             Toàn bộ CSS
├─ qrcode_min.js       Tạo mã QR khi bật TOTP
├─ sw.js               Service worker
├─ manifest.json       Cấu hình PWA
└─ img/                Logo và icon

/api                   Vercel Functions
├─ auth.js             login, passkeyLogin, mfaVerify, register, password, logout, session, warm
├─ data.js             bootstrap, list, save, remove, trash, restore, getProfile, saveProfile
├─ mfa.js              Bật/tắt TOTP, thêm/xóa passkey, tạo mã dự phòng
├─ sync.js             Đồng bộ Sheet ⇄ Supabase
├─ _lib.js             Phiên, giới hạn thử sai, băm mật khẩu, gọi Apps Script, kiểm tra dữ liệu
├─ _sb.js              Lớp truy cập Supabase
└─ _mfa.js             TOTP, WebAuthn, mã dự phòng
```

## Biến môi trường (Vercel)

| Biến | Bắt buộc | Mô tả |
|---|---|---|
| `GAS_URL` | Có | URL triển khai web app của Apps Script |
| `GAS_TOKEN` | Có | Token chung giữa Vercel và Apps Script |
| `SESSION_SECRET` | Có | Khóa ký cookie phiên |
| `PASSWORD_PEPPER` | Có | Chuỗi bí mật trộn vào mật khẩu trước khi băm (scrypt) |
| `SUPABASE_URL` | Có | `https://<project>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Có | Khóa service role, chỉ dùng phía server |
| `TOTP_ENC_KEY` | Có (nếu dùng TOTP) | Khóa mã hóa bí mật TOTP |
| `CRON_SECRET` | Nên có | Dùng cho Vercel Cron và Apps Script gọi `/api/sync` (header `Authorization: Bearer ...`) |

Không đưa các giá trị này vào mã nguồn hay commit lên Git. Đổi `SESSION_SECRET` sẽ đăng xuất mọi người; đổi `PASSWORD_PEPPER` sẽ làm mọi mật khẩu hiện có không dùng được.

## Cấu hình trong mã

Những giá trị vận hành gán cứng, đổi xong phải deploy lại:

- `api/_lib.js`: `SESSION_DAYS` (30), `LOGIN_MAX_FAILS` (5), `LOGIN_WINDOW_MIN` (15), `MAX_BATCH` (200), `REGISTER_ENABLED`, `REQUIRE_BASE`.
- `ui.js`: khối `GV_FIXED` (theme, cỡ chữ, font, màu nhấn, mật độ, tự ẩn lương, khóa khi quay lại).
- `app.js`: khối `CONFIG` (công thức lương Fixed và Makeup, nhãn mail Office Hour, cách đọc cột đối soát).

Tắt đăng ký tài khoản mới: đặt `REGISTER_ENABLED = false` trong `api/_lib.js`.

## Triển khai

1. Tạo project Supabase, tạo các bảng và hàm mà mã đang dùng: bảng `accounts`, `shifts`, `sync_state`, `mfa_totp`, `mfa_credentials`, cùng các hàm RPC `sync_accounts`, `sync_apply_sheet`, `sync_reconcile`, `sync_pending`, `sync_mark`. (Lược đồ SQL không nằm trong thư mục này, hãy lưu riêng file SQL của bạn.)
2. Triển khai Apps Script thành web app, đặt `GAS_TOKEN` trùng với biến trên Vercel.
3. Tạo project Vercel từ thư mục này, khai báo đủ biến môi trường ở bảng trên.
4. Cấu hình Vercel Cron gọi `GET /api/sync` theo chu kỳ bạn muốn (kèm `CRON_SECRET`).
5. Deploy. Với passkey, tên miền production phải là HTTPS.

## Đồng bộ dữ liệu

`/api/sync` chạy theo thứ tự:

1. Tài khoản: Sheet → Supabase.
2. Ca trực: Sheet → Supabase (bản mới hơn thắng).
3. Ca bị xóa tay trên Sheet: xóa bên Supabase (bỏ qua nếu Sheet trống, để tránh xóa hàng loạt nhầm).
4. Ca trực: Supabase → Sheet.

Người dùng đã đăng nhập chỉ gọi được tối đa 1 lần mỗi phút cho cả hệ thống.

## Cập nhật bản mới (PWA)

Mỗi lần sửa file frontend, đổi số phiên bản cache ở dòng đầu `sw.js` (ví dụ `gv-shell-v46` thành `gv-shell-v47`) để máy người dùng nhận bản mới. Khi có bản mới, app tự tải lại.

## Bảo mật

- Mật khẩu băm bằng scrypt kèm pepper; cookie phiên `HttpOnly`, `SameSite=Strict`, `Secure`.
- Giới hạn số lần đăng nhập sai theo IP và theo tài khoản.
- Tài khoản bị khóa trên Sheet sẽ bị chặn dù cookie còn hạn (cache 60 giây).
- Khóa service role của Supabase chỉ dùng trong `/api`, không đưa xuống trình duyệt.
- Giới hạn theo IP lưu trong bộ nhớ của từng instance serverless nên chỉ có tác dụng hạn chế, không thay được giới hạn ở tầng hạ tầng.

## Phím tắt

Phím tắt (chuyển tab, chọn tất cả, check…) được cấu hình theo người dùng trong phần phím tắt của hồ sơ; mặc định lấy từ `DEFAULT_KEYS` trong `core.js`.

## Bản quyền

© 2026 Tuấn Kiệt. Bảo lưu mọi quyền. Chưa cấp giấy phép sử dụng lại; nếu muốn mở mã nguồn, hãy thêm file `LICENSE` và cập nhật mục này.
