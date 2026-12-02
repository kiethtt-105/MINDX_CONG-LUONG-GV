# BCC · Bảng Công Giáo Viên

Ứng dụng web (PWA) giúp giáo viên ghi ca trực, tính lương dự kiến, đối soát với bảng công từ TPS và đồng bộ với Google Sheet. Dùng được trên điện thoại và máy tính, hoạt động offline.

Thiết kế bởi **Tuấn Kiệt** · © 2026 Tuấn Kiệt. Bảo lưu mọi quyền.

## Tính năng

- **Tổng quan**: thống kê ca đã check / chưa check, giờ công, lương dự tính theo tháng, ca tiếp theo, lọc và tìm kiếm.
- **Lịch & Sắp tới**: xem ca theo tháng, theo ngày, các ca trong tương lai.
- **Thêm ca nhanh**: dán mail Office Hour để tự điền, dùng lại cấu hình gần nhất, lặp theo tuần, nhân đôi ca, sao chép từ tháng trước.
- **Tính lương tự động**: theo loại trực (FIXED, TA, LEC, MAKEUP...) và rank có hiệu lực theo ngày. Cảnh báo ca có lương lệch đơn giá và sửa hàng loạt.
- **Đối soát TPS**: dán bảng công từ TPS, so sánh từng cột (vai trò, cơ sở, mã lớp, học viên, công, lương), sửa theo TPS, check các ca khớp, xuất CSV dòng lệch.
- **Hồ sơ & Rank**: thông tin cá nhân, lịch sử rank, bảng đơn giá.
- **Offline-first**: lưu cache và hàng đợi cục bộ, tự gửi lại khi có mạng, xử lý xung đột khi một ca bị sửa ở nơi khác.
- **Bảo mật**: mật khẩu băm scrypt + pepper, phiên bằng cookie HttpOnly, giới hạn đăng nhập sai, 2FA (TOTP, passkey/FIDO2, mã dự phòng), tự ẩn lương khi rời app.
- **Thùng rác**: ca xóa được giữ 30 ngày và có thể khôi phục.
- **Phím tắt** trên máy tính (1-6 chuyển tab, N thêm ca, S ẩn/hiện lương, F tìm kiếm...).

## Kiến trúc

```
Trình duyệt (PWA, HTML/CSS/JS thuần)
        │
        ▼
Vercel serverless (api/)
   ├─ auth.js   đăng nhập, đăng ký, phiên, 2FA
   ├─ data.js   ca trực, hồ sơ, danh mục
   ├─ mfa.js    quản lý TOTP / passkey / mã dự phòng
   └─ sync.js   đồng bộ 3 chiều (cron hoặc nút "Đồng bộ Sheet")
        │
        ├─► Supabase (Postgres): nguồn gốc dữ liệu ca trực, bảng MFA
        └─► Google Apps Script + Sheet: tài khoản, hồ sơ, RANK_LUONG (đơn giá)
```

Thiết bị chỉ nói chuyện với Supabase thông qua `api/data.js`. Việc đồng bộ Sheet ↔ Supabase do `api/sync.js` đảm nhiệm.

## Cấu trúc thư mục

| Tệp | Vai trò |
| --- | --- |
| `index.html`, `app.js` | Màn hình chính (tổng quan, lịch, sắp tới, hồ sơ, đối soát) |
| `login.html`, `login.js` | Đăng nhập, đăng ký, 2FA, passkey |
| `settings.html`, `settings.js` | Cài đặt, bảo mật 2 lớp, thùng rác, đổi mật khẩu |
| `core.js` | Tiện ích dùng chung: API client, toast, date/time picker, âm thanh |
| `ui.js` | Giao diện gán cứng (theme, cỡ chữ, màu nhấn...) |
| `app.css` | Toàn bộ style, hỗ trợ sáng/tối |
| `sw.js`, `manifest.json` | Service worker và cấu hình PWA |
| `qrcode.min.js` | Sinh mã QR cho TOTP |
| `api/_lib.js`, `_sb.js`, `_mfa.js` | Thư viện phía máy chủ |
| `api/auth.js`, `data.js`, `mfa.js`, `sync.js` | Các endpoint |

## Cài đặt và triển khai

1. Tạo project **Supabase**, chạy các script SQL tạo bảng (`shifts`, `accounts`, `sync_state`, `mfa_*`) và các hàm RPC (`sync_accounts`, `sync_apply_sheet`, `sync_reconcile`, `sync_pending`, `sync_mark`, `mfa_fail_hit`).
2. Triển khai **Google Apps Script** làm web app, kèm Sheet chứa tài khoản, hồ sơ và `RANK_LUONG`.
3. Deploy repo lên **Vercel** và khai báo biến môi trường bên dưới.
4. Cấu hình **Vercel Cron** gọi `GET /api/sync` kèm header `Authorization: Bearer $CRON_SECRET`.

### Biến môi trường

| Biến | Mô tả |
| --- | --- |
| `GAS_URL`, `GAS_TOKEN` | Địa chỉ và token của Apps Script |
| `SESSION_SECRET` | Khóa ký cookie phiên và token MFA |
| `PASSWORD_PEPPER` | Pepper cho băm mật khẩu và mã dự phòng |
| `SUPABASE_URL` | Dạng `https://<project>.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Khóa service role (chỉ dùng phía máy chủ) |
| `TOTP_ENC_KEY` | 32 byte mã hóa base64, dùng mã hóa secret TOTP |
| `CRON_SECRET` | Bí mật cho cron / Apps Script gọi `/api/sync` |

Các thông số vận hành (số ngày phiên, số lần đăng nhập sai tối đa, bật/tắt đăng ký...) nằm cứng trong `api/_lib.js`. Quy tắc tính lương và cấu hình đối soát nằm trong `CONFIG` ở đầu `app.js`.

## Phát triển

Không cần bước build: frontend là HTML/CSS/JS thuần. Khi sửa tệp tĩnh, tăng hằng `C` trong `sw.js` (ví dụ `gv-shell-v47`) để người dùng nhận bản mới.

## Bản quyền và nhãn hiệu

Mã nguồn thuộc về tác giả. Tên và logo của bên thứ ba (ví dụ MindX) là tài sản của chủ sở hữu tương ứng; dự án này không do họ tạo ra hay bảo trợ. Không đưa logo hoặc tài sản thương hiệu của bên khác vào repo khi chưa được cho phép.
