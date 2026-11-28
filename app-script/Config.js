// ===== Hằng số dùng chung (chỉ dùng khi hàm chạy, không dùng ở top-level của file khác) =====
const S_RANK = 'RANK_LUONG';
const S_CFG = 'CAU_HINH';
const S_DATA = 'CONG_LUONG';                 // 1 sheet duy nhất chứa MỌI ca của mọi tháng/năm — đổi tên tab ở đây
const LEGACY_MONTH_RE = /^Tháng\s*(\d{1,2})$/;   // chỉ dùng khi chuyển dữ liệu từ các tab "Tháng N" cũ

// Cột sheet CONG_LUONG. THÁNG (vd "Tháng 11/2026") tự điền từ DATE để lọc nhanh bằng bộ lọc của Google Sheet.
const HEAD = ['CODE', 'DATE', 'THÁNG', 'LOẠI TRỰC', 'CƠ SỞ', 'SHIFT', 'TIME', 'SALARY', 'LINK LMS', '%', 'GHI CHÚ', 'HỌC VIÊN', 'CANCEL'];
const COL = { CODE: 1, DATE: 2, MONTH: 3, TYPE: 4, BU: 5, SHIFT: 6, TIME: 7, SALARY: 8, LINK: 9, PCT: 10, NOTE: 11, STUDENTS: 12, CANCEL: 13 };
const NCOL = HEAD.length;
// Cột lưu dạng TEXT (chống Sheets tự ép số/ngày/công thức, vd id "12345678" hoặc note "=IMPORTXML(...)")
const TEXT_COLS = [COL.CODE, COL.MONTH, COL.TYPE, COL.BU, COL.SHIFT, COL.TIME, COL.LINK, COL.NOTE, COL.CANCEL];

// rankHistory: JSON [{from:'yyyy-MM-dd', rank:'B1'}, ...] — rank có hiệu lực từ ngày; checkDone: JSON {'yyyy-MM':true} = tháng đã recheck xong
const CFG_KEYS = ['maLms', 'hoTen', 'username', 'emailMindx', 'emailCaNhan', 'chiNhanh', 'khoi', 'viTri', 'ngayVao', 'maHr', 'rank', 'rankHistory', 'checkDone'];
