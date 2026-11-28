/**
 * Lớp gọi API duy nhất của frontend. Muốn đổi endpoint / thêm API: sửa file này, app.js không phải đụng tới.
 * Phiên đăng nhập nằm trong cookie HttpOnly do server cấp & tự gia hạn 12h mỗi request → JS không đọc/lưu PIN.
 */
const Api = (() => {
  class ApiError extends Error {
    constructor(message, code, status) {
      super(message);
      this.code = code;
      this.status = status;
    }
  }

  let expiredHandler = () => {};

  async function request(method, url, body, { silent = false } = {}) {
    let res;
    try {
      res = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    } catch {
      throw new ApiError('Không kết nối được máy chủ', 'NETWORK', 0);
    }

    let json = null;
    try {
      json = await res.json();
    } catch { /* body không phải JSON */ }

    if (!json) throw new ApiError('Phản hồi không hợp lệ từ máy chủ', 'BAD_RESPONSE', res.status);

    if (!json.ok) {
      const err = new ApiError(json.error || 'Lỗi không xác định', json.code || 'ERROR', res.status);
      if (err.code === 'SESSION_EXPIRED' && !silent) expiredHandler(err.message);
      throw err;
    }
    return json.data;
  }

  // Mọi dữ liệu đi qua 1 endpoint: POST /api/data { action, ... }
  const call = (action, body = {}) => request('POST', '/api/data', { action, ...body });

  return {
    ApiError,
    onExpired: fn => { expiredHandler = fn; },

    // --- auth ---
    login: pin => request('POST', '/api/auth/login', { pin }),
    logout: () => request('POST', '/api/auth/logout', {}, { silent: true }),
    /** Gọi = gia hạn phiên thêm 12h. silent: không kích hoạt màn đăng nhập khi hết hạn */
    session: (silent = false) => request('GET', '/api/auth/session', undefined, { silent }),

    // --- dữ liệu ---
    bootstrap: year => call('bootstrap', { year }),
    catalog: () => call('catalog'),
    listShifts: year => call('list', { year }),
    saveShifts: rows => call('save', { rows }),        // 1 hoặc nhiều ca
    deleteShifts: ids => call('remove', { ids }),      // 1 hoặc nhiều ca
    getProfile: () => call('getProfile'),
    saveProfile: config => call('saveProfile', { config })
  };
})();
