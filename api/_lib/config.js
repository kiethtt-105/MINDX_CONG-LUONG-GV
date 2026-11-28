const { HttpError } = require('./errors');

// Phiên trượt: mỗi request hợp lệ gia hạn thêm SESSION_TTL_MS tính từ lúc đó
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
// Trần tuyệt đối để cookie bị lộ không sống mãi (0 = không giới hạn)
const maxDays = process.env.SESSION_MAX_DAYS === undefined ? 30 : Number(process.env.SESSION_MAX_DAYS);
const SESSION_MAX_MS = maxDays > 0 ? maxDays * 24 * 60 * 60 * 1000 : Infinity;

const COOKIE_NAME = 'gv_session';

// Phải khớp CFG_KEYS bên Apps Script (apps-script/Config.js)
const CFG_KEYS = ['maLms', 'hoTen', 'username', 'emailMindx', 'emailCaNhan', 'chiNhanh', 'khoi', 'viTri', 'ngayVao', 'maHr', 'rank', 'rankHistory'];

function getEnv() {
  const { GAS_URL, GAS_TOKEN, APP_PIN } = process.env;
  if (!GAS_URL || !GAS_TOKEN || !APP_PIN) {
    throw new HttpError(500, 'MISSING_ENV', 'Thiếu biến môi trường (GAS_URL, GAS_TOKEN, APP_PIN)');
  }
  return { GAS_URL, GAS_TOKEN, APP_PIN };
}

// Khóa ký cookie = SESSION_SECRET (hoặc GAS_TOKEN) + PIN → đổi PIN là mọi phiên cũ hết hiệu lực
function getSecret() {
  const { GAS_TOKEN, APP_PIN } = getEnv();
  return (process.env.SESSION_SECRET || GAS_TOKEN) + '|' + APP_PIN;
}

module.exports = { SESSION_TTL_MS, SESSION_MAX_MS, COOKIE_NAME, CFG_KEYS, getEnv, getSecret };
