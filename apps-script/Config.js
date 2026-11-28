const S_RANK = 'RANK_LUONG';
const S_CFG = 'CAU_HINH';
const S_DATA = 'CONG_LUONG';
const LEGACY_MONTH_RE = /^Tháng\s*(\d{1,2})$/;

const HEAD = ['CODE', 'DATE', 'THÁNG', 'LOẠI TRỰC', 'CƠ SỞ', 'SHIFT', 'TIME', 'SALARY', 'LINK LMS', '%', 'GHI CHÚ', 'HỌC VIÊN', 'CONFIRMED', 'CHECK'];
const COL = { CODE: 1, DATE: 2, MONTH: 3, TYPE: 4, BU: 5, SHIFT: 6, TIME: 7, SALARY: 8, LINK: 9, PCT: 10, NOTE: 11, STUDENTS: 12, CONFIRMED: 13, CHECK: 14 };
const NCOL = HEAD.length;

const TEXT_COLS = [COL.CODE, COL.MONTH, COL.TYPE, COL.BU, COL.SHIFT, COL.TIME, COL.LINK, COL.NOTE, COL.CONFIRMED];

const CFG_KEYS = ['maLms', 'hoTen', 'username', 'emailMindx', 'emailCaNhan', 'chiNhanh', 'khoi', 'viTri', 'ngayVao', 'maHr', 'rank', 'rankHistory'];
