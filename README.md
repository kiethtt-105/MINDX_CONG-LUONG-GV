# BCC · Bảng chấm công & lương giáo viên

Web app (PWA, tiếng Việt) để giáo viên ghi ca trực, check công, đối soát và xem lương dự kiến.
Tên khi cài đặt: **BCC**. Tên hiển thị trong web: **Bảng Công Giáo Viên**. Design by Tuấn Kiệt.

## Kiến trúc

```
Trình duyệt (PWA)  →  Vercel API (/api/*)  →  Supabase (ca trực)
                                           →  Google Apps Script  →  Google Sheet (tài khoản, hồ sơ, danh mục lương)
```

- **Frontend**: HTML/CSS/JS thuần, không build. Có service worker để chạy offline và hiển thị dữ liệu lưu trong trình duyệt trước, làm mới dưới nền.
- **Vercel API** (`api/`): đăng nhập, phiên, 2FA, đồng bộ. Gọi Apps Script bằng `GAS_URL` + `GAS_TOKEN`.
- **Apps Script** (`Code.js`, `Data.js`): đọc ghi Google Sheet, chỉ nhận request `POST` có token.
- **Supabase**: lưu ca trực, đồng bộ ba chiều với Sheet và thiết bị.

## Cấu trúc thư mục

| File | Vai trò |
|---|---|
| `index.html` | Trang chính: Tổng quan, Lịch, Sắp tới, Hồ sơ, Đối soát; form Thêm/Sửa ca |
| `login.html`, `login.js` | Đăng nhập, đăng ký, 2FA (passkey, ứng dụng TOTP, mã dự phòng) |
| `settings.html`, `settings.js` | Trang Cài đặt |
| `app.js` | Logic trang chính: danh sách ca, lọc, chọn nhiều ca, form ca, hàng đợi đồng bộ |
| `core.js` | Dùng chung: gọi API (`Api`), đăng nhập (`Auth`), FIDO2, toast, âm thanh |
| `ui.js` | Giao diện gán cứng cho mọi người dùng (khối `GV_FIXED`) |
| `app.css` | Toàn bộ giao diện |
| `sw.js` | Service worker. **Đổi số phiên bản `gv-shell-vNN` mỗi lần phát hành** để máy cập nhật |
| `manifest.json` | Cấu hình cài đặt PWA |
| `qrcode_min.js` | Tạo mã QR cho thiết lập TOTP |
| `Code.js` | Apps Script: hằng số, cột Sheet, `doPost`, `setup`, `onEdit` |
| `Data.js` | Apps Script: đọc/ghi ca, thùng rác, danh mục, kiểm tra ràng buộc, xuất/nhập |

## Tính năng chính

- Thêm, sửa, xóa, nhân đôi ca; lặp ca theo tuần; sao chép ca từ tháng trước; dán mail Office Hour để tự điền form.
- Loại trực: TA, LEC, MAKEUP cần **Mã lớp** và **Số học viên**. FIXED tính lương cố định, có thể Cancel.
- Lương tự tính theo rank và đơn giá; cảnh báo khi lương đã lưu lệch đơn giá.
- **Ô tích chọn ở đầu mỗi dòng** để chọn nhiều ca, rồi Check, Nhân đôi hoặc Xóa hàng loạt.
- **Ghi chú** của ca hiện thành khung riêng trong danh sách.
- **Mở LMS ngay trong form sửa ca** (nút "Mở LMS ↗") kèm công tắc "Đã check". Ở danh sách, dòng vừa mở LMS được đánh dấu "Vừa mở LMS" cho đến khi check.
- **Checkout, CRM, TPS cho loại FIXED**: số hàng bằng số học viên. Mỗi học viên có link checkout, và mục mở rộng chứa Link CRM và Link TPS. Tất cả không bắt buộc; nếu điền phải bắt đầu bằng `https://`.
- Lọc nâng cao, đối soát, xuất CSV, thùng rác giữ 30 ngày, hoàn tác check.
- Thông báo (toast) dùng popover nên luôn nằm trên các hộp thoại đang mở.

## Dữ liệu trong Google Sheet

Sheet ca trực **CONG_LUONG** (18 cột):

`CODE · DATE · THÁNG · LOẠI TRỰC · CƠ SỞ · SHIFT · TIME · SALARY · LINK LMS · % · GHI CHÚ · HỌC VIÊN · CANCEL · CHECK · MÃ LỚP · CẬP NHẬT · USER · CHECKOUT`

- Cột **CHECKOUT** lưu JSON: `[{"link":"https://…","crm":"https://…","tps":"https://…"}, …]`, mỗi phần tử ứng với một học viên theo thứ tự.
- Sheet khác: `RANK_LUONG` (rank, đơn giá, cơ sở, ca), `THUNG_RAC`, `MOI_TRUONG` (biến môi trường), `TAI_KHOAN`, `HO_SO`.

Chạy menu **MindX → Khởi tạo / cập nhật cấu trúc** (hàm `setup`) sau mỗi lần thay đổi cột. Hàm này cũng tạo `TOKEN` trong Script Properties.

## Triển khai

1. **Apps Script**: dán `Code.js` và `Data.js` vào dự án gắn với Google Sheet, chạy `setup`, xem log để lấy `TOKEN`, rồi deploy dạng Web app.
2. **Vercel**: đặt các biến môi trường bắt buộc:
   `GAS_URL`, `GAS_TOKEN` (lấy từ bước 1), `SESSION_SECRET`, `PASSWORD_PEPPER`, `SUPABASE_SERVICE_ROLE_KEY`, `TOTP_ENC_KEY`; tùy chọn `REGISTER_INVITE` (mã mời đăng ký).
3. **Supabase**: tạo schema (`supabase_schema.sql`). Bảng ca cần có cột `checkouts` kiểu `jsonb` mặc định `'[]'`, và API phải cho trường `checkouts` đi qua cùng với các trường ca khác.
4. **Cấu hình trong Sheet `MOI_TRUONG`** (không nhạy cảm): số ngày giữ phiên, số lần đăng nhập sai tối đa, bật/tắt đăng ký, bắt buộc 2FA, phương thức 2FA (`totp,webauthn,email`), cấu hình OTP email, bật đồng bộ Supabase.
5. Mỗi lần phát hành frontend: tăng `gv-shell-vNN` trong `sw.js`.

## Tùy chỉnh giao diện

Sửa khối `GV_FIXED` trong `ui.js` rồi deploy lại: `theme` (auto/light/dark), `fontSize`, `font`, `accent` (red/blue/teal/violet), `density`, `hideSalary`, `lockMin`.

## Ghi chú phát triển

- Không có bước build; sửa file rồi deploy.
- Số học viên tối đa mỗi ca: 50. Số ca tối đa mỗi lần lưu: biến `MAX_BATCH` (mặc định 200).
- Mã giáo viên: 3 đến 30 ký tự gồm chữ thường, số, `.`, `_`, `-`.
