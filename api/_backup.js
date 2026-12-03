// Sao lưu và khôi phục. Tệp sao lưu: JSON gzip, mã hóa AES-256-GCM bằng khóa dẫn từ mật khẩu sao lưu (scrypt),
// vì trong đó có hash mật khẩu và khóa 2 lớp. Khôi phục không bao giờ xóa dòng.
const crypto = require('crypto');
const zlib = require('zlib');
const { HttpError, getAll, sb } = require('./_lib');
const { missing } = require('./_sessreg');
const q = encodeURIComponent;
const bad = m => new HttpError(400, 'BAD_REQUEST', m);

// Giới hạn thân yêu cầu / phản hồi của Vercel là 4,5 MB
const MAX_FILE = 4_200_000;
// pk: khóa chính. secure: tài khoản và 2 lớp, không bao giờ ghi đè dòng đang có.
const SPEC = [
  { t: 'accounts', pk: ['user_id'], secure: true },
  { t: 'mfa_totp', pk: ['user_id'], secure: true, own: true },
  { t: 'mfa_credentials', pk: ['credential_id'], secure: true, own: true },
  { t: 'mfa_recovery', pk: ['user_id', 'code_hash'], secure: true, own: true },
  { t: 'profiles', pk: ['user_id'] },
  { t: 'catalog_ranks', pk: ['rank', 'type'] },
  { t: 'catalog_bus', pk: ['bu'] },
  { t: 'catalog_types', pk: ['type'] },
  { t: 'catalog_shifts', pk: ['shift'] },
  { t: 'catalog_rank_versions', pk: ['effective_from'] },
  { t: 'app_settings', pk: ['key'] },
  { t: 'shifts', pk: ['id'] }
];

const phrase = v => {
  const p = String(v || '');
  if (p.length < 12 || p.length > 200) throw bad('Mật khẩu sao lưu phải từ 12 đến 200 ký tự');
  return p;
};
const derive = (p, salt) => new Promise((res, rej) =>
  crypto.scrypt(p, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? rej(e) : res(k))));

async function readTable(s) {
  try { return await getAll(s.t + '?select=*&order=' + s.pk.join(',')); }
  catch (e) { if (missing(e)) return null; throw e; }
}

async function create(passphrase) {
  const p = phrase(passphrase);
  const tables = {}, counts = {};
  for (const s of SPEC) {
    const rows = await readTable(s);
    if (rows) { tables[s.t] = rows; counts[s.t] = rows.length; }
  }
  const at = new Date().toISOString();
  const plain = zlib.gzipSync(Buffer.from(JSON.stringify({ at, tables })));
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', await derive(p, salt), iv);
  c.setAAD(Buffer.from('gv-backup:1'));
  const data = Buffer.concat([c.update(plain), c.final()]);
  const file = JSON.stringify({ format: 'gv-backup', v: 1, at, salt: salt.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') });
  if (file.length > MAX_FILE) throw bad('Dữ liệu quá lớn để sao lưu qua web (trên 4 MB). Hãy dùng chức năng backup / pg_dump của Supabase.');
  return { file, name: 'gv-backup-' + at.slice(0, 16).replace(/[:T]/g, '-') + '.json', counts, at };
}

async function openFile(file, passphrase) {
  const p = phrase(passphrase);
  if (typeof file !== 'string' || !file || file.length > MAX_FILE) throw bad('Tệp sao lưu không hợp lệ hoặc quá lớn');
  let f;
  try { f = JSON.parse(file); } catch { throw bad('Tệp sao lưu không phải JSON'); }
  if (!f || f.format !== 'gv-backup' || f.v !== 1) throw bad('Không phải tệp sao lưu của ứng dụng này');
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', await derive(p, Buffer.from(f.salt, 'base64')), Buffer.from(f.iv, 'base64'), { authTagLength: 16 });
    d.setAAD(Buffer.from('gv-backup:1'));
    d.setAuthTag(Buffer.from(f.tag, 'base64'));
    const plain = Buffer.concat([d.update(Buffer.from(f.data, 'base64')), d.final()]);
    const body = JSON.parse(zlib.gunzipSync(plain, { maxOutputLength: 100 * 1024 * 1024 }).toString());
    if (!body || typeof body.tables !== 'object') throw new Error('shape');
    return body;
  } catch { throw bad('Sai mật khẩu sao lưu hoặc tệp đã hỏng'); }
}

const keyOf = (s, r) => JSON.stringify(s.pk.map(k => String(r[k])));

// So tệp với dữ liệu hiện tại: bảng nào thiếu bao nhiêu dòng.
async function plan(body) {
  const out = [];
  for (const s of SPEC) {
    const rows = body.tables[s.t];
    if (!Array.isArray(rows)) continue;
    let live;
    try { live = await getAll(s.t + '?select=' + s.pk.join(',') + '&order=' + s.pk.join(',')); }
    catch (e) { if (!missing(e)) throw e; out.push({ s, rows, fresh: [], old: [], absent: true }); continue; }
    const have = new Set(live.map(r => keyOf(s, r)));
    const fresh = [], old = [];
    rows.forEach(r => { if (r && s.pk.every(k => r[k] != null)) (have.has(keyOf(s, r)) ? old : fresh).push(r); });
    out.push({ s, rows, fresh, old });
  }
  return out;
}

async function inspect(file, passphrase) {
  const body = await openFile(file, passphrase);
  return {
    at: body.at,
    tables: (await plan(body)).map(x => ({ name: x.s.t, inFile: x.rows.length, missing: x.fresh.length, existing: x.old.length, secure: !!x.s.secure, absent: !!x.absent }))
  };
}

// Ghi theo lô; lô lỗi thì ghi từng dòng để một dòng xung đột không chặn cả bảng.
async function write(path, rows, prefer, res) {
  for (let i = 0; i < rows.length; i += 500) {
    const part = rows.slice(i, i + 500);
    try { await sb('POST', path, { body: part, prefer }); res.written += part.length; }
    catch (e) {
      if (!/^23/.test(e.pg || '')) throw e;
      for (const r of part) {
        try { await sb('POST', path, { body: [r], prefer }); res.written++; }
        catch (e2) { if (!/^23/.test(e2.pg || '')) throw e2; res.failed++; }
      }
    }
  }
}

async function restore(file, passphrase, mode) {
  const body = await openFile(file, passphrase);
  const list = await plan(body);
  const result = {};
  const newUsers = new Set();
  const now = new Date().toISOString();
  for (const x of list) {
    const { s } = x;
    if (x.absent) { result[s.t] = { written: 0, failed: 0, skipped: x.rows.length }; continue; }
    const res = result[s.t] = { written: 0, failed: 0, skipped: 0 };
    let fresh = x.fresh, old = !s.secure && mode === 'overwrite' ? x.old : [];
    if (s.t === 'accounts') {
      // cookie cũ của tài khoản được tạo lại không được sống lại
      fresh = fresh.map(r => ('sessions_valid_after' in r ? { ...r, sessions_valid_after: now, sessions_keep_sid: null } : r));
    }
    // 2 lớp chỉ trả lại cho tài khoản vừa được tạo lại: không hồi sinh passkey đã gỡ hay mã dự phòng đã dùng
    if (s.own) fresh = fresh.filter(r => newUsers.has(r.user_id));
    const base = s.t + '?on_conflict=' + s.pk.map(q).join(',');
    await write(base, fresh, 'resolution=ignore-duplicates,return=minimal', res);
    if (s.t === 'accounts') fresh.forEach(r => newUsers.add(r.user_id));
    await write(base, old, 'resolution=merge-duplicates,return=minimal', res);
    res.skipped = x.rows.length - res.written - res.failed;
  }
  return { mode, at: body.at, tables: result };
}

module.exports = { create, inspect, restore };
