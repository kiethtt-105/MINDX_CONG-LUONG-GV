// ===== Hằng số dùng chung (chỉ dùng khi hàm chạy, không dùng ở top-level của file khác) =====
const S_RANK = 'RANK_LUONG';
const S_CFG = 'CAU_HINH';
const MONTH_RE = /^Tháng\s*(\d{1,2})$/;

// Cột sheet "Tháng N". Thêm cột mới: thêm vào HEAD + COL (K, L là cột mới: số học viên, cancel)
const HEAD = ['CODE', 'DATE', 'LOẠI TRỰC', 'CƠ SỞ', 'SHIFT', 'TIME', 'SALARY', 'LINK LMS', '%', 'GHI CHÚ', 'HỌC VIÊN', 'CANCEL'];
const COL = { CODE: 1, DATE: 2, TYPE: 3, BU: 4, SHIFT: 5, TIME: 6, SALARY: 7, LINK: 8, PCT: 9, NOTE: 10, STUDENTS: 11, CANCEL: 12 };
const NCOL = HEAD.length;
// Cột lưu dạng TEXT (chống Sheets tự ép số/ngày/công thức, vd id "12345678" hoặc note "=IMPORTXML(...)")
const TEXT_COLS = [COL.CODE, COL.TYPE, COL.BU, COL.SHIFT, COL.TIME, COL.LINK, COL.NOTE, COL.CANCEL];

const CFG_KEYS = ['maLms', 'hoTen', 'username', 'emailMindx', 'emailCaNhan', 'chiNhanh', 'khoi', 'viTri', 'ngayVao', 'maHr', 'rank', 'rankHistory', 'checkDone'];  // rankHistory: JSON [{from:'yyyy-MM-dd', rank:'B1'}, ...] — rank có hiệu lực từ ngày