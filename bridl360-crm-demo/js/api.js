/* Bridl360 CRM: API client (same-origin JWT + httpOnly refresh cookie). */
const API = (() => {
  let token = null;
  let refreshing = null;
  let onSignedOut = () => {};

  class ApiError extends Error {
    constructor(status, body) {
      super(body?.message ? (Array.isArray(body.message) ? body.message.join(' ') : body.message) : `Request failed (${status})`);
      this.status = status;
      this.body = body;
    }
  }

  function refresh() {
    refreshing ??= fetch('/v1/auth/refresh', { method: 'POST', credentials: 'same-origin' })
      .then(async (r) => {
        if (!r.ok) { token = null; return null; }
        const s = await r.json();
        token = s.accessToken;
        return s;
      })
      .catch(() => null)
      .finally(() => { refreshing = null; });
    return refreshing;
  }

  const NO_REFRESH = /^\/v1\/auth\/(login|refresh|logout)/;

  async function req(method, url, body, { retry = true, headers = {} } = {}) {
    const init = { method, credentials: 'same-origin', headers: { ...headers } };
    if (token) init.headers.authorization = `Bearer ${token}`;
    if (body !== undefined) {
      init.headers['content-type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    let r;
    try { r = await fetch(url, init); }
    catch { throw new ApiError(0, { message: 'Cannot reach the server. Check your connection.' }); }
    if (r.status === 401 && retry && !NO_REFRESH.test(url)) {
      if (await refresh()) return req(method, url, body, { retry: false, headers });
      onSignedOut();
      throw new ApiError(401, { message: 'Your session ended. Please sign in again.' });
    }
    const data = r.status === 204 ? null : await r.json().catch(() => null);
    if (!r.ok) throw new ApiError(r.status, data);
    return data;
  }

  const qs = (o) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(o)) {
      if (v !== undefined && v !== null && v !== '') p.set(k, v instanceof Date ? v.toISOString() : String(v));
    }
    const s = p.toString();
    return s ? `?${s}` : '';
  };

  return {
    ApiError,
    onSignedOut(fn) { onSignedOut = fn; },
    resume: refresh,
    async login(email, password) {
      const s = await req('POST', '/v1/auth/login', { email, password }, { retry: false });
      token = s.accessToken;
      return s;
    },
    useSession(s) { token = s.accessToken; return s; },
    async logout() {
      try { await req('POST', '/v1/auth/logout', undefined, { retry: false }); } finally { token = null; }
    },
    get: (url, q = {}) => req('GET', url + qs(q)),
    post: (url, body, opts) => req('POST', url, body, opts),
    patch: (url, body) => req('PATCH', url, body),
    del: (url) => req('DELETE', url),
  };
})();
