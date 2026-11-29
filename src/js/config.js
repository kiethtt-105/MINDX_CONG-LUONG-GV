/* ═════ CÀI ĐẶT TẬP TRUNG */
const CONFIG = {
  TYPE_HUES: { FIXED: 245, MAKEUP: 28 },
  HUE_POOL: [160, 330, 190, 48, 280, 8, 215, 100],
  MOTION: { countMs: 600, staggerMs: 30, staggerMax: 10 },
  BRAND: { name: 'BCC', full: 'Bảng Công Giáo Viên', tagline: 'Bảng chấm công & lương giáo viên', author: 'Tuấn Kiệt', year: 2026, version: '3.2' },
  PAY: {
    FIXED: { base: 80000, perStudent: 30000, cap: 300000, cancel: 50000 },
    MAKEUP: { moreThan: 3, fullPct: 100, partialPct: 75 }
  },
  MAIL: {
    labels: { bu: 'Địa điểm', time: 'Thời gian', type: 'Loại', link: 'Links?' }
  },
  RECON: {
    aliases: {
      date: ['ngày', 'date'],
      start: ['giờ bắt đầu', 'bắt đầu', 'start'],
      end: ['giờ kết thúc', 'kết thúc', 'end'],
      time: ['time', 'giờ', 'thời gian', 'ca'],
      bu: ['cơ sở', 'bu', 'địa điểm'],
      type: ['loại trực', 'loại', 'type'],
      salary: ['salary', 'lương', 'thành tiền', 'số tiền']
    },
    timeToleranceMin: 0,   
    salaryTolerance: 0     
  }
};
