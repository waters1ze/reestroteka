(function () {
  const API_BASE = window.REESTROTEKA_API_BASE || '';
  let mode = 'demo'; // 'demo' | 'api'
  let readyPromise = null;

  function isLocalStaticHost() {
    if (location.protocol === 'file:') return true;
    // GitHub Pages never hosts /api
    if (/\.github\.io$/i.test(location.hostname)) return true;
    return false;
  }

  async function request(path, options) {
    const opts = Object.assign({ credentials: 'same-origin' }, options || {});
    const headers = Object.assign({ 'X-Requested-With': 'reestroteka' }, opts.headers || {});
    if (opts.body && typeof opts.body === 'object' && !(opts.body instanceof FormData) && !(opts.body instanceof Blob)) {
      headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(opts.body);
    }
    opts.headers = headers;
    const resp = await fetch(API_BASE + path, opts);
    const contentType = resp.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await resp.json() : await resp.text();
    if (!resp.ok) {
      const err = new Error((data && data.error) || ('HTTP ' + resp.status));
      err.status = resp.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  async function detect() {
    if (readyPromise) return readyPromise;
    readyPromise = (async function () {
      if (isLocalStaticHost() && !API_BASE) {
        mode = 'demo';
        return mode;
      }
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 1000) : null;
      try {
        const resp = await fetch(API_BASE + '/api/health', {
          method: 'GET',
          credentials: 'same-origin',
          signal: ctrl ? ctrl.signal : undefined
        });
        if (resp.ok) {
          const json = await resp.json();
          if (json && json.ok) {
            mode = 'api';
            return mode;
          }
        }
      } catch (e) {
        // Static preview fallback: zero console noise on offline/demo hosting
      } finally {
        if (timer) clearTimeout(timer);
      }
      mode = 'demo';
      return mode;
    })();
    return readyPromise;
  }

  async function uploadFileDirect(file, purpose, itemId) {
    const presign = await request('/api/uploads/presign', {
      method: 'POST',
      body: {
        itemId: itemId || undefined,
        purpose: purpose || 'attachment',
        fileName: file.name,
        mimeType: file.type || '',
        sizeBytes: file.size
      }
    });
    const putResp = await fetch(presign.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': presign.mimeType },
      body: file
    });
    if (!putResp.ok) throw new Error('Ошибка загрузки в S3 хранилище');
    await request('/api/uploads/' + encodeURIComponent(presign.fileId) + '/confirm', { method: 'POST' });
    return presign;
  }

  window.ArchiveApi = {
    detect: detect,
    getMode: function () { return mode; },
    isApi: function () { return mode === 'api'; },
    request: request,
    uploadFileDirect: uploadFileDirect,
    bootstrap: function () { return request('/api/public/bootstrap'); },
    me: function () { return request('/api/auth/me'); },
    login: function (login, password) {
      return request('/api/auth/login', { method: 'POST', body: { login: login, password: password } });
    },
    register: function (payload) {
      return request('/api/auth/register', { method: 'POST', body: payload });
    },
    logout: function () {
      return request('/api/auth/logout', { method: 'POST' });
    },
    myItems: function () { return request('/api/items/mine'); },
    getItem: function (id) { return request('/api/items/' + encodeURIComponent(id)); },
    createItem: function (payload) { return request('/api/items', { method: 'POST', body: payload }); },
    updateItem: function (id, payload) { return request('/api/items/' + encodeURIComponent(id), { method: 'PATCH', body: payload }); },
    deleteItem: function (id) { return request('/api/items/' + encodeURIComponent(id), { method: 'DELETE' }); },
    deleteFile: function (fileId) { return request('/api/files/' + encodeURIComponent(fileId), { method: 'DELETE' }); },
    getFileUrl: function (fileId, download) {
      return request('/api/files/' + encodeURIComponent(fileId) + '/url' + (download ? '?download=1' : ''));
    },
    moderatorOverview: function () { return request('/api/moderator/overview'); },
    readAllNotifs: function () { return request('/api/moderator/notifications/read-all', { method: 'POST' }); },
    moderateItem: function (id, payload) {
      return request('/api/moderator/items/' + encodeURIComponent(id), { method: 'PATCH', body: payload });
    },
    saveResults: function (payload) {
      return request('/api/moderator/results', { method: 'PUT', body: payload });
    },
    adminOverview: function () { return request('/api/admin/overview'); },
    saveSettings: function (payload) { return request('/api/admin/settings', { method: 'PUT', body: payload }); },
    addGroup: function (name, short) { return request('/api/admin/groups', { method: 'POST', body: { name: name, short: short } }); },
    renameGroup: function (id, name, short) {
      return request('/api/admin/groups/' + encodeURIComponent(id), { method: 'PATCH', body: { name: name, short: short } });
    },
    reorderGroups: function (ids) { return request('/api/admin/groups/reorder', { method: 'PUT', body: { ids: ids } }); },
    deleteGroup: function (id) { return request('/api/admin/groups/' + encodeURIComponent(id), { method: 'DELETE' }); },
    addSubgroup: function (groupId, name) {
      return request('/api/admin/groups/' + encodeURIComponent(groupId) + '/subgroups', { method: 'POST', body: { name: name } });
    },
    deleteSubgroup: function (subId) {
      return request('/api/admin/subgroups/' + encodeURIComponent(subId), { method: 'DELETE' });
    },
    createUser: function (payload) { return request('/api/admin/users', { method: 'POST', body: payload }); },
    updateUser: function (id, payload) {
      return request('/api/admin/users/' + encodeURIComponent(id), { method: 'PATCH', body: payload });
    },
    deleteUser: function (id) { return request('/api/admin/users/' + encodeURIComponent(id), { method: 'DELETE' }); }
  };
})();
