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
    } catch {}

    if (!json) throw new ApiError('Phản hồi không hợp lệ từ máy chủ', 'BAD_RESPONSE', res.status);

    if (!json.ok) {
      const err = new ApiError(json.error || 'Lỗi không xác định', json.code || 'ERROR', res.status);
      if (err.code === 'SESSION_EXPIRED' && !silent) expiredHandler(err.message);
      throw err;
    }
    return json.data;
  }

  const call = (action, body = {}) => request('POST', '/api/data', { action, ...body });

  return {
    ApiError,
    onExpired: fn => { expiredHandler = fn; },
    login: (pin, code) => request('POST', '/api/auth?action=login', { pin, code }),
    logout: () => request('POST', '/api/auth?action=logout', {}, { silent: true }),
    session: (silent = false) => request('GET', '/api/auth?action=session', undefined, { silent }),
    bootstrap: year => call('bootstrap', { year }),
    catalog: () => call('catalog'),
    listShifts: year => call('list', { year }),
    saveShifts: rows => call('save', { rows }),
    deleteShifts: ids => call('remove', { ids }),
    getProfile: () => call('getProfile'),
    saveProfile: config => call('saveProfile', { config })
  };
})();
