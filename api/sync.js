// Đồng bộ 3 chiều: Sheet <-> Supabase (nguồn gốc) <-> thiết bị (thiết bị chỉ nói chuyện với Supabase qua api/data.js).
// Gọi bởi Vercel Cron (GET, header Authorization: Bearer $CRON_SECRET) hoặc tay bằng curl.
// Thứ tự: 1) tài khoản Sheet->SB  2) ca Sheet->SB (mới hơn thắng)  3) dòng bị xóa tay ở Sheet  4) ca SB->Sheet.
const crypto = require('crypto');
const { gas, route, HttpError } = require('./_lib');
const sb = require('./_sb');

const CHUNK = 200;
const CURSOR = 'sheet_cursor';
const OVERLAP_MS = 5 * 60000;
const BUDGET_MS = 30000; // mỗi lệnh gas() có thể tới 25s, nên 30 + 25 < maxDuration 60

const sha = s => crypto.createHash('sha256').update(String(s)).digest();
function authorize(req) {
  const want = process.env.CRON_SECRET;
  const got = String(req.headers.authorization || '');
  if (!want || !crypto.timingSafeEqual(sha(got), sha('Bearer ' + want))) throw new HttpError(401, 'UNAUTHORIZED', 'Không có quyền');
}

const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, (i + 1) * n));
const isoMs = v => { const d = new Date(v); return isNaN(d) ? '' : d.toISOString(); };

module.exports = route(['GET', 'POST'], async req => {
  authorize(req);
  const t0 = Date.now();
  const out = { accounts: 0, pulled: 0, applied: 0, kept: 0, rejected: [], reconcile: { deleted: 0 }, pushed: 0 };

  // 1) Tài khoản (Sheet là gốc)
  for (const part of chunks(await gas('accExport'), 500)) {
    out.accounts += Number(await sb.rpc('sync_accounts', { p_rows: part })) || 0;
  }

  // 2) Sheet -> Supabase
  const cursor = await sb.getState(CURSOR);
  const since = cursor && !isNaN(Date.parse(cursor)) ? new Date(Date.parse(cursor) - OVERLAP_MS).toISOString() : '';
  const exp = await gas('export', { since });
  const rows = exp.rows || [], dels = exp.deleted || [];
  out.pulled = rows.length + dels.length;
  for (let i = 0; i < Math.max(rows.length, dels.length); i += CHUNK) {
    const r = await sb.rpc('sync_apply_sheet', { p_rows: rows.slice(i, i + CHUNK), p_deleted: dels.slice(i, i + CHUNK) });
    out.applied += r.applied.length;
    out.kept += r.kept.length;
    out.rejected.push(...r.rejected);
  }
  if (exp.now) await sb.setState(CURSOR, exp.now);

  // 3) Dòng bị xóa tay trên Sheet (phải chạy TRƯỚC bước đẩy, vì ids chụp ở bước 2)
  if (Array.isArray(exp.ids)) out.reconcile = await sb.rpc('sync_reconcile', { p_ids: exp.ids });

  // 4) Supabase -> Sheet
  for (let n = 0; n < 10 && Date.now() - t0 < BUDGET_MS; n++) {
    const pend = await sb.rpc('sync_pending', { p_limit: CHUNK });
    if (!pend.length) break;
    const live = pend.filter(x => !x.deletedAt).map(x => ({ ...x, updatedAt: isoMs(x.updatedAt) }));
    const dead = pend.filter(x => x.deletedAt).map(x => ({ id: x.id, user: x.user, deletedAt: isoMs(x.deletedAt) }));
    const res = await gas('import', { rows: live, deleted: dead });
    // Không đánh dấu ca "invalid" (Sheet từ chối vì id/user/ngày sai, nên không có trên Sheet): nếu đánh dấu thì bước 3 sẽ xóa nhầm ca đó bên Supabase.
    // Ca "skipped" (Sheet mới hơn) vẫn đánh dấu: bước 2 lần sau sẽ kéo bản Sheet về; không đánh dấu thì kẹt đầu hàng đợi.
    const bad = new Set(res.invalid || []);
    if (bad.size) console.warn('SYNC_INVALID', [...bad].join(','));
    const ok = pend.filter(x => !bad.has(x.id));
    if (!ok.length) break;
    await sb.rpc('sync_mark', { p_marks: ok.map(x => ({ id: x.id, ts: x.updatedAt })) });
    out.pushed += ok.length;
    if (pend.length < CHUNK) break;
  }

  out.rejected = out.rejected.slice(0, 50);
  if (out.rejected.length) console.warn('SYNC_REJECTED', JSON.stringify(out.rejected));
  out.ms = Date.now() - t0;
  return out;
}, { auth: false });