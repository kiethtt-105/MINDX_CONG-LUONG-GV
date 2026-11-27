function setup() {
  const ss = SpreadsheetApp.getActive();

  let cf = ss.getSheetByName(S_CFG);
  if (!cf) {
    cf = ss.insertSheet(S_CFG);
  }
  if (cf.getLastRow() === 0) {
    cf.getRange(1, 1, 1, 2).setValues([['KEY', 'VALUE']]).setFontWeight('bold');
  }

  const rk = ss.getSheetByName(S_RANK);
  const dv = rk ? SpreadsheetApp.newDataValidation().requireValueInRange(rk.getRange('G2:G'), true).setAllowInvalid(true).build() : null;
  const bc = buCol_(rk);
  const dvBu = bc ? SpreadsheetApp.newDataValidation()
    .requireValueInRange(rk.getRange(2, bc, rk.getMaxRows() - 1, 1), true)
    .setAllowInvalid(true).build() : null;

  ss.getSheets().filter(s => MONTH_RE.test(s.getName().trim())).forEach(s => {
    if (!s.getRange(1, 9).getValue()) s.getRange(1, 9).setValue('%').setFontWeight('bold');
    if (!s.getRange(1, 10).getValue()) s.getRange(1, 10).setValue('GHI CHÚ').setFontWeight('bold');
    s.getRange('B2:B').setNumberFormat('dd/MM/yyyy');
    s.getRange('G2:G').setNumberFormat('#,##0');
    if (dv) s.getRange('C2:C').setDataValidation(dv);
    if (dvBu) s.getRange('D2:D').setDataValidation(dvBu);
  });

  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('TOKEN')) {
    p.setProperty('TOKEN', Utilities.getUuid() + Utilities.getUuid());
  }
  Logger.log('TOKEN (dán vào biến GAS_TOKEN trên Vercel): ' + p.getProperty('TOKEN'));
}

function onEdit(e) {
  const s = e.range.getSheet();
  const r = e.range.getRow();
  if (!MONTH_RE.test(s.getName().trim()) || r < 2) return;
  if (!s.getRange(r, 2).getValue()) return;
  if (!s.getRange(r, 1).getValue()) {
    s.getRange(r, 1).setValue(Utilities.getUuid().slice(0, 8));
  }
}