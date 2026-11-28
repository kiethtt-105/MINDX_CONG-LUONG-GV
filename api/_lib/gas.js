const { HttpError } = require('./errors');
const { getEnv } = require('./config');

/** Gọi 1 action bên Apps Script. Mọi lỗi được chuẩn hóa thành HttpError. */
async function gas(action, payload = {}) {
  const { GAS_URL, GAS_TOKEN } = getEnv();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  let text;
  try {
    const r = await fetch(GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...payload, action, token: GAS_TOKEN }),
      redirect: 'follow',
      signal: ctrl.signal
    });
    text = await r.text();
  } catch (e) {
    throw new HttpError(502, 'GAS_UNREACHABLE', e.name === 'AbortError' ? 'Apps Script phản hồi quá chậm' : 'Không gọi được Apps Script');
  } finally {
    clearTimeout(timer);
  }

  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new HttpError(502, 'GAS_BAD_RESPONSE', 'Apps Script trả về dữ liệu không hợp lệ (kiểm tra lại deploy / quyền truy cập)');
  }
  if (!json.ok) throw new HttpError(502, 'GAS_ERROR', json.error || 'Lỗi Apps Script');
  return json.data;
}

module.exports = { gas };
