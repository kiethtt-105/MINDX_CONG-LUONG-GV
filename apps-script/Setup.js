function setup() {
  const ss = SpreadsheetApp.getActive();

  let cf = ss.getSheetByName(S_CFG);
  if (!cf) cf = ss.insertSheet(S_CFG);
  if (cf.getLastRow() === 0) cf.getRange(1, 1, 1, 2).setValues([['KEY', 'VALUE']]).setFontWeight('bold');

  formatDataSheet_(dataSheet_());

  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('TOKEN')) p.setProperty('TOKEN', Utilities.getUuid() + Utilities.getUuid());
  Logger.log('TOKEN (dán vào biến GAS_TOKEN trên Vercel): ' + p.getProperty('TOKEN'));
}

function migrateMonthSheets() {
  return locked_(() => {
    const target = dataSheet_();
    const have = indexIds_();
    const items = [];
    let skipped = 0, bad = 0;

    ss_().getSheets().filter(s => LEGACY_MONTH_RE.test(s.getName().trim())).forEach(s => {
      const nc = Math.min(12, s.getMaxColumns());
      dataRows_(s, 1, nc).forEach(r => {

        const iso = dstr_(r[1]);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) { if (String(r[0]).trim() || r[1]) bad++; return; }
        let id = String(r[0]).trim();
        if (id && have[id]) { skipped++; return; }
        if (!id) id = newId_();
        have[id] = true;
        const range = parseRange_(r[5]);
        items.push([
          id, Utilities.parseDate(iso, tz_(), 'yyyy-MM-dd'), monthLabel_(iso),
          String(r[2] || ''), String(r[3] || ''), String(r[4] || ''),
          range ? range.start + ' - ' + range.end : tstr_(r[5]),
          Number(r[6]) || 0, String(r[7] || ''),
          (r[8] === '' || r[8] == null) ? '' : Number(r[8]),
          String(r[9] || ''), Number(r[10]) || 0,
          /cancel|confirmed/i.test(String(r[11] || '')) ? 'CONFIRMED' : '',
          false
        ]);
      });
    });

    items.sort((a, b) => a[1] - b[1]);
    if (items.length) writeRows_(target, nextRow_(target), items);
    const msg = 'Đã chuyển ' + items.length + ' ca · bỏ qua ' + skipped + ' ca đã có · ' + bad + ' dòng lỗi ngày';
    Logger.log(msg);
    return msg;
  });
}

function onEdit(e) {
  if (!e || !e.range) return;
  const s = e.range.getSheet();
  if (s.getName() !== S_DATA) return;
  const first = Math.max(2, e.range.getRow());
  const last = Math.min(e.range.getLastRow(), first + 499);
  fillBlanks_(s, first, last);
}
