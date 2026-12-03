// Dọn dẹp dữ liệu quá hạn. Dùng chung cho admin ("Dọn ngay") và cron hằng ngày (cron.js).
const { cfg, settingsReady, HttpError } = require('./_lib');
const sb = require('./_sb');
const M = require('./_mfa');
const q = encodeURIComponent;
const iso = days => new Date(Date.now() - days * 864e5).toISOString();
// cột/bảng chưa tồn tại (chưa chạy migrate): bỏ qua thay vì làm hỏng cả lượt dọn
const missing = e => !!e && (['42703', '42P01', 'PGRST204', 'PGRST205'].includes(e.pg) || /does not exist|Could not find/i.test(e.detail || ''));

// Xóa vĩnh viễn một tài khoản cùng toàn bộ dữ liệu liên quan.
async function hardDeleteUser(id) {
  const del = t => sb.sbq('DELETE', t + '?user_id=eq.' + q(id), { prefer: 'return=minimal' });
  await del('shifts');
  await del('profiles');
  await del('mfa_totp');
  await del('mfa_credentials');
  await del('login_fail');
  try { await del('user_sessions'); } catch (e) { if (!missing(e)) throw e; }
  await M.cleanup(id);
  await del('accounts');
}

async function sweep() {
  if (!settingsReady()) throw new HttpError(503, 'SETTINGS_UNAVAILABLE', 'Chưa đọc được cài đặt hệ thống, đã hủy dọn dẹp');
  const out = { shifts: 0, accounts: 0, logs: 0 };
  // 1) ca trong thùng rác quá TRASH_DAYS
  out.shifts = (await sb.sbq('DELETE', 'shifts?select=id&deleted_at=lt.' + q(iso(cfg.TRASH_DAYS)), { prefer: 'return=representation' })).length;
  // 2) tài khoản đã xóa quá ACCOUNT_TRASH_DAYS (chỉ lấy tài khoản vẫn đang DISABLED để chắc chắn không xóa nhầm người đang dùng)
  try {
    const old = await sb.sbq('GET', 'accounts?select=user_id&status=eq.DISABLED&deleted_at=lt.' + q(iso(cfg.ACCOUNT_TRASH_DAYS)) + '&limit=50');
    for (const a of old) { await hardDeleteUser(a.user_id); out.accounts++; }
  } catch (e) { if (!missing(e)) throw e; }
  // 3) nhật ký quá LOG_DAYS
  for (const t of ['admin_log', 'visit_log']) {
    try {
      out.logs += (await sb.sbq('DELETE', t + '?select=id&at=lt.' + q(iso(cfg.LOG_DAYS)), { prefer: 'return=representation' })).length;
    } catch (e) { if (!missing(e)) throw e; }
  }
  // 4) phiên đã hết hạn hơn 1 ngày (cookie tương ứng không còn dùng được)
  try { await sb.sbq('DELETE', 'user_sessions?expires_at=lt.' + q(iso(1)), { prefer: 'return=minimal' }); }
  catch (e) { if (!missing(e)) throw e; }
  return out;
}

module.exports = { sweep, hardDeleteUser };
