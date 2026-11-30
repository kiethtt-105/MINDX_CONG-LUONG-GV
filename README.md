# BCC · Bảng chấm công & lương giáo viên

Ứng dụng web (PWA) chấm công và tính lương tạm tính cho giáo viên MindX. Dữ liệu nằm trong **Google Sheets**, giao diện chạy trên **Vercel**, hai bên nối với nhau qua **Google Apps Script**.

```
Trình duyệt (PWA)  ──►  Vercel (/api/auth, /api/data)  ──►  Apps Script (Web app)  ──►  Google Sheet
   src/                       api/                              app-script/
```

- Dùng cá nhân: đăng nhập một lần bằng mật khẩu (PIN), phiên giữ 30 ngày.
- Hoạt động offline: ca mới được lưu trên máy, tự đồng bộ khi có mạng.
- Không cần máy chủ riêng, toàn bộ chạy trên gói miễn phí.

- Repo: https://github.com/kiethtt-105/MINDX_CONG-LUONG-GV
- Google Sheet mẫu: https://docs.google.com/spreadsheets/d/1lWAKp-zHW053OMmZvGHgN7utNwWsnnALoWz9MSM13Ik/edit?usp=sharing

---

## 1. Cấu trúc thư mục

```
├── api/                  Vercel Functions (Node.js)
│   ├── _lib.js           phiên, giới hạn đăng nhập, gọi Apps Script, kiểm tra dữ liệu
│   ├── auth.js           /api/auth?action=login|logout|session|warm
│   └── data.js           /api/data  (bootstrap, save, remove, ...)
├── app-script/           Mã Google Apps Script (gắn với Google Sheet)
│   ├── Code.js           doPost, setup(), danh sách action
│   ├── Data.js           đọc/ghi các sheet
│   ├── appsscript.json
│   └── .clasp.json
├── src/                  Giao diện tĩnh (thư mục được Vercel phát hành)
│   ├── index.html, app.js, app.css
│   ├── sw.js, manifest.json
│   └── img/ ...
└── vercel.json           { "outputDirectory": "src" }
```

---

## 2. Chuẩn bị Google Sheet

1. Mở sheet mẫu, chọn **Tệp → Tạo bản sao** để có sheet của riêng bạn.
2. Kiểm tra bản sao có đủ các sheet sau (tên phải đúng):

| Sheet | Vai trò | Tạo bởi |
|---|---|---|
| `RANK_LUONG` | Bảng rank, loại trực, cơ sở, shift (bạn tự nhập) | Có sẵn trong sheet mẫu |
| `CONG_LUONG` | Dữ liệu các ca | `setup()` tự tạo |
| `CAU_HINH` | Hồ sơ giáo viên | `setup()` tự tạo |
| `PHIM_TAT` | Phím tắt | `setup()` tự tạo |

3. Sheet `RANK_LUONG` được đọc theo **tên cột ở dòng 1** (không phân biệt hoa thường):

| Cột | Ý nghĩa |
|---|---|
| `RANK` và `RATE GIẢNG VIÊN` | Tên rank và mức lương gốc |
| `LOẠI TRỰC` (cùng 3 cột liền sau) | Tên loại trực, và hệ số/mức tiền ở cột thứ 3: lớn hơn 100 là tiền cố định, từ 2 đến 100 là phần trăm, từ 1 trở xuống là hệ số nhân với rate |
| `BU` (cùng 2 cột liền sau) | Mã cơ sở, tên cơ sở, khu vực |
| `SHIFT` và `TIME` | Tên ca và giờ (dạng `18:00-19:30`) |

> Nên giữ nguyên bố cục của sheet mẫu, chỉ sửa giá trị.

---

## 3. Triển khai Apps Script

Script phải **gắn với sheet** của bạn (dùng `SpreadsheetApp.getActive()`).

### Cách A: dán tay (đơn giản nhất)

1. Trong sheet: **Tiện ích mở rộng → Apps Script**.
2. Tạo 2 file `Code.gs` và `Data.gs`, dán nội dung từ `app-script/Code.js` và `app-script/Data.js`. Mở **Cài đặt dự án** và bật hiển thị `appsscript.json` nếu cần.
3. Chọn hàm **`setup`** rồi bấm **Chạy**. Cấp quyền khi Google hỏi.
   - `setup()` tạo các sheet còn thiếu, định dạng sheet dữ liệu và sinh **TOKEN** bí mật.
4. Mở **Nhật ký thực thi** và **sao chép dòng `TOKEN (dán vào biến GAS_TOKEN trên Vercel): ...`**. Đây sẽ là `GAS_TOKEN`.
5. **Triển khai → Triển khai mới → Loại: Ứng dụng web**
   - *Thực thi dưới tên*: **Tôi**
   - *Ai có quyền truy cập*: **Bất kỳ ai**
6. Sao chép **URL ứng dụng web** (kết thúc bằng `/exec`). Đây sẽ là `GAS_URL`.

### Cách B: dùng clasp

```bash
npm i -g @google/clasp
clasp login
cd app-script
# sửa scriptId trong .clasp.json cho đúng dự án của bạn, hoặc: clasp clone <scriptId>
clasp push
```

Sau đó làm tiếp bước 3 đến 6 ở cách A (chạy `setup`, lấy TOKEN, deploy Web app).

### Khi sửa code Apps Script về sau

Mỗi lần sửa phải tạo **phiên bản mới**: **Triển khai → Quản lý bản triển khai → Chỉnh sửa (biểu tượng bút) → Phiên bản: Phiên bản mới → Triển khai**. Nếu không, URL `/exec` vẫn chạy code cũ.

---

## 4. Triển khai lên Vercel

### 4.1 Đưa code lên GitHub

```bash
git init
git remote add origin https://github.com/kiethtt-105/MINDX_CONG-LUONG-GV.git
git add .
git commit -m "init"
git branch -M main
git push -u origin main
```

> Không commit token, PIN hay URL Apps Script vào repo. Các giá trị này chỉ nằm trong biến môi trường của Vercel.

### 4.2 Tạo dự án trên Vercel

1. Vào https://vercel.com/new và đăng nhập bằng GitHub.
2. Chọn **Import** repo `MINDX_CONG-LUONG-GV`.
3. Cấu hình:
   - **Framework Preset**: `Other`
   - **Root Directory**: để mặc định (gốc repo)
   - **Build Command**: để trống
   - **Output Directory**: `src` (đã khai báo sẵn trong `vercel.json`)
4. Mở mục **Environment Variables** và thêm:

| Biến | Bắt buộc | Giá trị |
|---|---|---|
| `GAS_URL` | Có | URL `/exec` của Apps Script (bước 3.6) |
| `GAS_TOKEN` | Có | TOKEN lấy từ `setup()` (bước 3.4) |
| `APP_PIN` | Có | Mật khẩu bạn dùng để đăng nhập app |
| `SESSION_SECRET` | Nên có | Một chuỗi ngẫu nhiên dài, dùng để ký cookie đăng nhập |

   Tạo `SESSION_SECRET` nhanh: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

5. Bấm **Deploy**. Xong sẽ có địa chỉ dạng `https://ten-du-an.vercel.app`.

> Thêm hoặc đổi biến môi trường xong phải **Redeploy** (Deployments → ... → Redeploy) thì mới có hiệu lực.

### 4.3 (Khuyến nghị) Tăng thời gian chạy của API

Apps Script đôi khi khởi động chậm vài giây, trong khi hàm Vercel gói Hobby mặc định chỉ chạy tối đa 10 giây. Sửa `vercel.json`:

```json
{
  "outputDirectory": "src",
  "functions": { "api/*.js": { "maxDuration": 30 } }
}
```

### 4.4 Cập nhật sau này

- Sửa giao diện hoặc API: `git push`, Vercel tự deploy.
- Sửa Apps Script: tạo phiên bản mới như mục 3 (không cần deploy lại Vercel).
- Service worker luôn ưu tiên bản mới nhất từ mạng, nên deploy xong chỉ cần tải lại trang một lần. App sẽ hiện thanh "Có bản mới" để bạn bấm cập nhật.

---

## 5. Sử dụng

1. Mở địa chỉ Vercel, nhập **mã giáo viên** và **mật khẩu** (`APP_PIN`).
   - Hiện tại server chỉ kiểm tra mật khẩu; mã giáo viên chỉ để ghi nhớ trên máy.
2. Vào **Hồ sơ** để điền thông tin cá nhân và chọn rank.
3. Thêm ca bằng nút **+ Thêm ca** hoặc bấm vào ngày trên lịch.
4. **Cài như ứng dụng**: trên điện thoại chọn *Thêm vào màn hình chính*, trên máy tính bấm biểu tượng cài đặt trên thanh địa chỉ.

Đổi `APP_PIN` hoặc `SESSION_SECRET` sẽ làm mọi thiết bị bị đăng xuất.

---

## 6. Chạy thử trên máy

```bash
npm i -g vercel
vercel link
vercel env pull .env.local     # tải biến môi trường về
vercel dev                     # chạy tại http://localhost:3000
```

---

## 7. Xử lý lỗi thường gặp

| Triệu chứng | Nguyên nhân và cách xử lý |
|---|---|
| `MISSING_ENV` (lỗi 500) | Thiếu `GAS_URL`, `GAS_TOKEN` hoặc `APP_PIN` trên Vercel. Thêm rồi **Redeploy**. |
| `GAS_BAD_RESPONSE` | Apps Script trả về trang đăng nhập hoặc HTML. Kiểm tra bản triển khai đặt **Ai có quyền truy cập = Bất kỳ ai** và URL kết thúc bằng `/exec`. |
| `Lỗi Apps Script: unauthorized` | `GAS_TOKEN` không khớp với thuộc tính `TOKEN` của script. Chạy lại `setup()` rồi dán đúng token (xem **Cài đặt dự án → Thuộc tính tập lệnh**). |
| `unknown action` | Apps Script đang chạy bản cũ. Tạo **phiên bản mới** cho bản triển khai. |
| `GAS_UNREACHABLE` hoặc "phản hồi quá chậm" | Apps Script khởi động nguội. Thử lại sau vài giây; cân nhắc mục 4.3. |
| `TOO_MANY_ATTEMPTS` (429) | Nhập sai mật khẩu quá 5 lần, chờ tối đa 15 phút. |
| `SESSION_EXPIRED` (401) | Phiên hết hạn hoặc đã đổi `APP_PIN`/`SESSION_SECRET`, đăng nhập lại. |
| Một ca bị báo "Máy chủ từ chối" | Ca thiếu thông tin bắt buộc (cơ sở, shift, và với TA/LEC/MAKEUP là mã lớp và số học viên). Sửa lại ca đó. |
| Giao diện không đổi sau khi deploy | Tải lại trang một lần, hoặc bấm "Cập nhật" ở thanh thông báo. |

---

## 8. Bảo mật

- `GAS_TOKEN` và `APP_PIN` chỉ lưu trong biến môi trường Vercel và Script Properties, không đưa vào mã nguồn.
- Cookie đăng nhập ký bằng HMAC, có `HttpOnly`, `SameSite=Strict` và `Secure` trên HTTPS.
- Giới hạn đăng nhập sai chỉ lưu trong bộ nhớ của từng instance, nên chỉ là lớp bảo vệ phụ. Hãy dùng mật khẩu đủ dài.
- Địa chỉ Apps Script là công khai nhưng mọi yêu cầu đều cần `GAS_TOKEN`.

---

© 2026 BCC · Design by Tuấn Kiệt
