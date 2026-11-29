function actions_() {
  return {
    bootstrap: bootstrap_,
    catalog: catalog_,
    list: listShifts,
    save: saveShifts,
    remove: removeShifts,
    check: checkShifts,
    getConfig: getConfig,
    saveConfig: saveConfig,
    getProfile: getConfig,     // alias cho client cũ
    saveProfile: saveConfig    // alias cho client cũ
  };
}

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
  return {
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
