// Vercel Cron gọi mỗi ngày (xem vercel.json). Cần biến môi trường CRON_SECRET: Vercel tự gửi "Authorization: Bearer <CRON_SECRET>".
const crypto = require('crypto');
const { loadSettings } = require('./_lib');
const sb = require('./_sb');
const { sweep } = require('./_sweep');

// Ghi dấu lần chạy gần nhất để trang "Sức khỏe hệ thống" theo dõi cron.
const beat = status => sb.sbq('POST', 'app_settings?on_conflict=key', {
  body: [{ key: 'LAST_CRON_AT', value: new Date().toISOString() }, { key: 'LAST_CRON_STATUS', value: status }],
  prefer: 'resolution=merge-duplicates,return=minimal'
}).catch(e => console.error('[cron beat]', e.detail || e.message));

const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const secret = process.env.CRON_SECRET;
  if (!secret || !same(req.headers.authorization || '', 'Bearer ' + secret)) {
    return res.status(401).json({ ok: false, code: 'UNAUTHORIZED', error: 'Không có quyền' });
  }
  try {
    await loadSettings(true);
    const r = await sweep();
    if (r.shifts || r.accounts || r.logs) {
      await sb.sbq('POST', 'admin_log', { body: { actor: 'system', action: 'sweep', target: '', detail: r }, prefer: 'return=minimal' }).catch(() => {});
    }
    await beat('OK');
    return res.status(200).json({ ok: true, data: r });
  } catch (e) {
    console.error('[cron]', e.detail || e.message || e);
    await beat('ERROR');
    return res.status(500).json({ ok: false, code: 'INTERNAL', error: 'Lỗi máy chủ' });
  }
};
