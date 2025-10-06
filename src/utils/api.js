// Minimal API helper using fetch and JWT stored in localStorage
// Derive API base dynamically from current app path (works under subfolders and root)
(() => {
  const path = (window.location.pathname || '/').replace(/\/index\.html?$/, '');
  const appBase = path.endsWith('/') ? path.slice(0, -1) : path;
  window.API_BASE = `${appBase}/backend/public`;
})();

window.api = {
  token: () => localStorage.getItem('token'),
  setToken: (t) => localStorage.setItem('token', t),
  clearToken: () => localStorage.removeItem('token'),
  // Cart persistence (single-order cart)
  setCartOrderId: (id) => localStorage.setItem('cartOrderId', String(id)),
  getCartOrderId: () => {
    const v = localStorage.getItem('cartOrderId');
    return v ? parseInt(v, 10) : null;
  },
  clearCart: () => localStorage.removeItem('cartOrderId'),

  async request(path, { method = 'GET', body, headers = {} } = {}) {
  const opts = { method, headers: { 'Content-Type': 'application/json', ...headers } };
    if (body instanceof FormData) {
      delete opts.headers['Content-Type'];
      opts.body = body;
    } else if (body) {
      opts.body = JSON.stringify(body);
    }
    const token = api.token();
    if (token) opts.headers['Authorization'] = `Bearer ${token}`;

  const sep = path.includes('?') ? '&' : '?';
  const url = `${window.API_BASE}${path}` + (token ? `${sep}access_token=${encodeURIComponent(token)}` : '');
  const res = await fetch(url, opts);
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(errText || res.statusText);
    }
    const ct = res.headers.get('content-type') || '';
    return ct.includes('application/json') ? res.json() : res.text();
  },

  // Auth
  register(data) { return this.request('/api/auth/register', { method: 'POST', body: data }); },
  login(data) { return this.request('/api/auth/login', { method: 'POST', body: data }); },

  // Services
  getServices() { return this.request('/api/services'); },
  getService(id) { return this.request(`/api/services/${id}`); },
  upsertService(data) { return this.request('/api/admin/services', { method: 'POST', body: data }); },
  deleteService(id) { return this.request(`/api/admin/services/${id}`, { method: 'DELETE' }); },

  // Orders
  listOrders() { return this.request('/api/orders'); },
  createOrder(data, files) {
    const fd = new FormData();
    fd.append('payload', JSON.stringify(data));
    (files || []).forEach((f) => fd.append('attachments[]', f));
    return this.request('/api/orders', { method: 'POST', body: fd });
  },
  getOrder(id) { return this.request(`/api/orders/${id}`); },
  acceptOrder(id) { return this.request(`/api/orders/${id}/accept`, { method: 'POST' }); },
  rejectOrder(id, reason) { return this.request(`/api/orders/${id}/reject`, { method: 'POST', body: { reason } }); },

  // Payments
  createPaymentSession(orderId, provider) {
    return this.request('/api/payments/create-session', { method: 'POST', body: { orderId, provider } });
  },
  createStripeIntent(orderId) {
    return this.request('/api/payments/create-intent', { method: 'POST', body: { orderId } });
  },
  stripeConfirm(orderId, paymentIntentId) {
    return this.request('/api/payments/stripe/confirm', { method: 'POST', body: { orderId, paymentIntentId } });
  },
  demoCapture(orderId, provider, details) {
    return this.request('/api/payments/demo-capture', { method: 'POST', body: { orderId, provider, details } });
  },
  paypalCreate(orderId) {
    return this.request('/api/payments/paypal/create', { method: 'POST', body: { orderId } });
  },
  paypalCapture(orderId, paypalOrderId) {
    return this.request('/api/payments/paypal/capture', { method: 'POST', body: { orderId, paypalOrderId } });
  },

  // Notifications
  getNotifications() { return this.request('/api/notifications'); },
  readNotification(id) { return this.request(`/api/notifications/${id}/read`, { method: 'POST' }); },
  readAllNotifications() { return this.request('/api/notifications/read-all', { method: 'POST' }); },
  deleteAllNotifications() { return this.request('/api/notifications/delete-all', { method: 'POST' }); },

  // Finance (admin)
  financeSummary() { return this.request('/api/admin/finance/summary'); },
  financeWithdraw(amount, note) { return this.request('/api/admin/finance/withdraw', { method: 'POST', body: { amount, note } }); },
  financeUpdateWithdrawalStatus(id, status) { return this.request(`/api/admin/finance/withdrawals/${id}/status`, { method: 'POST', body: { status } }); },

  // Admin users
  listUsers() { return this.request('/api/admin/users'); },
  promoteUser(id) { return this.request(`/api/admin/users/${id}/promote`, { method: 'POST' }); },

  // Examples
  getExamples() { return this.request('/api/examples'); },
  saveExamples(items) { return this.request('/api/admin/examples', { method: 'POST', body: { items } }); },
  uploadExampleImage(file) {
    const fd = new FormData();
    fd.append('image', file);
    return this.request('/api/admin/examples/upload', { method: 'POST', body: fd });
  },

  // Currency
  getCurrencySettings() { return this.request('/api/admin/currency/settings'); },
  saveCurrencySettings(payload) { return this.request('/api/admin/currency/settings', { method: 'POST', body: payload }); },
  getRates(base) { return this.request(`/api/currency/rates?base=${encodeURIComponent(base)}`); },
  getCurrencyOverrides() { return this.request('/api/admin/currency/overrides'); },
  saveCurrencyOverrides(payload) { return this.request('/api/admin/currency/overrides', { method: 'POST', body: payload }); },
  // Carousel
  getCarousel() { return this.request('/api/carousel'); },
  saveCarousel(items) { return this.request('/api/admin/carousel', { method: 'POST', body: { items } }); },
  uploadCarouselImage(file) {
    const fd = new FormData(); fd.append('image', file);
    return this.request('/api/admin/carousel/upload', { method: 'POST', body: fd });
  },
  trackCarouselClick(id) { return this.request(`/api/carousel/track-click`, { method: 'POST', body: { id } }); },
  getCarouselClickStats() { return this.request('/api/admin/carousel/click-stats'); },
};
