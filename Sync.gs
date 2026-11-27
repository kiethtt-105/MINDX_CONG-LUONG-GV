/** Sync.gs - chạy setup() 1 lần; onEdit giữ dữ liệu sửa tay trong Sheet luôn hợp lệ. */

function setup() {
  const ss = SpreadsheetApp.getActive();
  const make = (name, head) => {
    const s = ss.getSheetByName(name) || ss.insertSheet(name);
    if (s.getLastRow() === 0) s.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#cfeccc');
    s.setFrozenRows(1);
    return s;
  };
  const ca = make(S_CA, ['ID', 'DATE', 'PHÂN LOẠI', 'BU', 'TIME', 'ST', 'Salary', '%', 'Ghi chú', 'Updated']);
  const rk = make(S_RANK, ['RANK', 'PHÂN LOẠI', 'ĐƠN GIÁ/GIỜ', 'DÙNG % (Y/N)']);
  const cf = make(S_CFG, ['KEY', 'VALUE']);
  cf.getRange('B:B').setNumberFormat('@');

  ca.getRange('B2:B').setNumberFormat('dd/MM/yyyy');
  ca.getRange('C2:C').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['ENVENT', 'TA', 'FIXED', 'MAKEUP'], true).build());
  ca.getRange('D2:D').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['TT', 'TK', 'PVT'], true).build());
  ca.getRange('G2:G').setNumberFormat('#,##0 "đ"');

  // Dòng mẫu: THAY bằng bảng rank lương thật của bạn
  if (rk.getLastRow() < 2) rk.getRange(2, 1, 4, 4).setValues([
    ['R1', 'ENVENT', 70000, 'Y'], ['R1', 'TA', 70000, 'Y'], ['R1', 'FIXED', 70000, 'N'], ['R1', 'MAKEUP', 70000, 'Y']]);

  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('TOKEN')) p.setProperty('TOKEN', Utilities.getUuid() + Utilities.getUuid());
  Logger.log('TOKEN (dán vào biến GAS_TOKEN trên Vercel): ' + p.getProperty('TOKEN'));
}

/** Sửa tay trong tab CA: tự gán ID, tính lại ST, ghi Updated. */
function onEdit(e) {
  const s = e.range.getSheet();
  const r = e.range.getRow();
  if (s.getName() !== S_CA || r < 2 || !s.getRange(r, 2).getValue()) return;
  if (!s.getRange(r, 1).getValue()) s.getRange(r, 1).setValue(Utilities.getUuid().slice(0, 8));
  s.getRange(r, 6).setValue(hours_(s.getRange(r, 5).getValue()));
  s.getRange(r, 10).setValue(new Date());
}
