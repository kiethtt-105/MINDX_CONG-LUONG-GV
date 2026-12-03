# Cài 7 tính năng mới

## Thứ tự làm
1. Supabase > SQL Editor: chạy `migrate_features.sql`.
2. Chép các tệp trong gói này đè vào repo (giữ nguyên thư mục `api/`). `admin-insights.js` đặt cạnh `core.js`.
3. Deploy lại. Không cần biến môi trường mới. Cron cần `CRON_SECRET` như trước.
4. Vào Quản trị > Tổng quan > Sức khỏe để kiểm tra.

## Nằm ở đâu
| Tính năng | Vị trí |
|---|---|
| Thu hồi phiên | Cài đặt > Thiết bị đăng nhập; Quản trị > Người dùng (từng người hoặc hàng loạt) |
| Báo cáo tổng hợp | Quản trị > Tổng quan > Báo cáo (xuất CSV) |
| Bảng theo thời gian | Quản trị > Tổng quan > Theo thời gian |
| Phát hiện bất thường | Quản trị > Tổng quan > Bất thường |
| Sức khỏe hệ thống | Quản trị > Tổng quan > Sức khỏe |
| Sao lưu, khôi phục | Quản trị > Tổng quan > Sao lưu |
| Đơn giá theo ngày | Quản trị > Danh mục (cuối trang) |

## Giới hạn cần biết
- Thu hồi phiên có hiệu lực sau tối đa 30 giây. Mỗi yêu cầu có thể thêm 2 truy vấn kiểm tra phiên (cache 30 giây).
- Thiết bị đăng nhập từ trước khi cập nhật chỉ hiện trong danh sách sau lần mở app tiếp theo.
- Đổi mật khẩu, đặt lại mật khẩu, khóa và xóa tài khoản đều đăng xuất thiết bị.
- Chỉ đơn giá theo bậc có ngày hiệu lực. Cơ sở, ca, quy tắc loại trực và mức FIXED cố định trong code thì không.
- Sao lưu qua web tối đa khoảng 4 MB sau nén và mã hóa. Lớn hơn thì dùng backup của Supabase.
- Khôi phục không xóa dòng, không ghi đè tài khoản đang có. Giữ nguyên PASSWORD_PEPPER và TOTP_ENC_KEY.
- Khôi phục không phải một giao dịch: nếu lỗi giữa chừng, chạy lại tệp đó.
- Quy tắc bất thường: trùng giờ, lương lệch đơn giá, lương 0, ca trên 8 giờ, trên 12 giờ/ngày, check ca chưa diễn ra,
  giờ sai, từ 5 lần sai trong 24 giờ, đăng nhập đúng sau từ 3 lần sai, đăng nhập từ nơi lạ.
