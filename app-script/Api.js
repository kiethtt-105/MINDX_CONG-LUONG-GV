// ===== Router duy nhất. Muốn thêm action: viết hàm ở file tương ứng rồi khai báo vào actions_() =====
function actions_() {
  return {
    bootstrap: bootstrap_,
    catalog: catalog_,
    list: listShifts,
    save: saveShifts,       // { rows: [...] }  thêm/sửa 1 hoặc nhiều ca
    remove: removeShifts,   // { ids: [...] }   xóa 1 hoặc nhiều ca
    getConfig: getConfig,
    saveConfig: saveConfig
  };
}

/** 1 lần đọc cho toàn bộ màn hình (thay 5 request) */
function bootstrap_(b) {
  return {
    rows: listShifts(b),
    ranks: cached_('ranks', getRanks),
    cfg: getConfig(),
    bus: cached_('bus', getBus),
    shifts: cached_('shifts', getShifts)
  };
}

function catalog_() {
  return {   // nút "Tải lại Rank & Cơ sở" → luôn đọc mới và làm mới cache
    ranks: cached_('ranks', getRanks, true),
    bus: cached_('bus', getBus, true),
    shifts: cached_('shifts', getShifts, true)
  };
}

function doPost(e) {
  let out;
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.token !== PropertiesService.getScriptProperties().getProperty('TOKEN')) throw new Error('unauthorized');
    const fn = actions_()[b.action];
    if (!fn) throw new Error('unknown action');
    out = { ok: true, data: fn(b) };
  } catch (err) {
    out = { ok: false, error: String(err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return HtmlService.createHtmlOutput(
    '<div style="font-family:sans-serif;text-align:center;margin-top:100px">' +
    '<h2>API Công & Lương Giáo viên</h2>' +
    '<p>Endpoint này chỉ nhận request <strong>POST</strong>.</p>' +
    '<p style="color:#666">Vui lòng sử dụng qua frontend hoặc Vercel API.</p></div>'
  );
}
