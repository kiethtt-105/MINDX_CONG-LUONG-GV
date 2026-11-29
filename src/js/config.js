/* ═════ CÀI ĐẶT TẬP TRUNG — sửa ở đây, không cần đụng app.js ═════ */
const CONFIG = {
  /* Màu loại ca: gán cứng theo tên loại (độ 0-360), loại mới tự lấy màu trong HUE_POOL */
  TYPE_HUES: { FIXED: 245, MAKEUP: 28 },
  HUE_POOL: [160, 330, 190, 48, 280, 8, 215, 100],
  MOTION: { countMs: 600, staggerMs: 30, staggerMax: 10 },
  /* name = tên ngắn khi cài lên màn hình (khớp manifest.json); full = tên hiển thị trong web */
  BRAND: { name: 'BCC', full: 'Bảng Công Giáo Viên', tagline: 'Bảng chấm công & lương giáo viên', author: 'Tuấn Kiệt', year: 2026, version: '2.0' },
  PAY: {
    FIXED: { base: 80000, perStudent: 30000, cap: 300000, cancel: 50000 },
    MAKEUP: { moreThan: 3, fullPct: 100, partialPct: 75 }
  },
  /* Tin nhắn / mail ca trực: tên nhãn đứng trước dấu ":" */
  MAIL: {
    labels: { bu: 'Địa điểm', time: 'Thời gian', type: 'Loại', link: 'Links?' }
  },
  /* Đối soát bảng công HR: tên cột (không phân biệt hoa thường, chứa là khớp) */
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
    timeToleranceMin: 0,   // lệch giờ bắt đầu tối đa (phút) vẫn coi là cùng ca
    salaryTolerance: 0     // lệch lương tối đa (đ) vẫn coi là khớp
  }
};
