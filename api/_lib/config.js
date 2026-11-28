const { HttpError } = require('./errors');

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const maxDays = process.env.SESSION_MAX_DAYS === undefined ? 30 : Number(process.env.SESSION_MAX_DAYS);
const SESSION_MAX_MS = maxDays > 0 ? maxDays * 24 * 60 * 60 * 1000 : Infinity;

const COOKIE_NAME = 'gv_session';

const CFG_KEYS = ['maLms', 'hoTen', 'username', 'emailMindx', 'emailCaNhan', 'chiNhanh', 'khoi', 'viTri', 'ngayVao', 'maHr', 'rank', 'rankHistory'];

function getEnv() {
  const { GAS_URL, GAS_TOKEN, APP_PIN } = process.env;
  if (!GAS_URL || !GAS_TOKEN || !APP_PIN) {
    throw new HttpError(500, 'MISSING_ENV', 'Thiếu biến môi trường (GAS_URL, GAS_TOKEN, APP_PIN)');
  }
  return { GAS_URL, GAS_TOKEN, APP_PIN };
}

function getSecret() {
  const { GAS_TOKEN, APP_PIN } = getEnv();
  return (process.env.SESSION_SECRET || GAS_TOKEN) + '|' + APP_PIN;
}

module.exports = { SESSION_TTL_MS, SESSION_MAX_MS, COOKIE_NAME, CFG_KEYS, getEnv, getSecret };
