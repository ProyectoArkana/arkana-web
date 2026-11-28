// Cliente del API Gateway de Arkana. Toda la lógica de negocio vive en el servidor:
// este módulo solo envía peticiones HTTP y guarda el token de sesión.
import { API_URL } from './config.js';

const TOKEN_KEY = 'arkana.token';

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export const session = {
  get token() {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  set token(value) {
    try {
      if (value) localStorage.setItem(TOKEN_KEY, value);
      else localStorage.removeItem(TOKEN_KEY);
    } catch { /* almacenamiento no disponible: la sesión dura lo que la pestaña */ }
  },
};

async function request(path, { method = 'GET', body, auth = true, timeout = 15000 } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && session.token) headers.Authorization = `Bearer ${session.token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  let res;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw new ApiError('No se pudo conectar con el servidor de Arkana', 0);
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && auth) session.token = null;
    throw new ApiError(data.error || `Error ${res.status}`, res.status);
  }
  return data;
}

export const api = {
  // Estado y datos públicos (sitio de presencia)
  health: () => request('/health', { auth: false, timeout: 8000 }),
  publicStats: () => request('/api/public/stats', { auth: false }),
  publicCatalog: () => request('/api/public/catalog', { auth: false }),
  publicEffectiveness: () => request('/api/public/effectiveness', { auth: false }),

  // Cuenta
  login: (email, password) => request('/api/auth/login', { method: 'POST', body: { email, password }, auth: false }),
  register: (username, email, password) =>
    request('/api/auth/register', { method: 'POST', body: { username, email, password }, auth: false }),

  // Jugador
  me: () => request('/api/users/me'),
  history: (limit = 20) => request(`/api/users/me/history?limit=${limit}`),
  leaderboard: (limit = 10) => request(`/api/users/leaderboard?limit=${limit}`),
  gallery: () => request('/api/cards/gallery'),
  scan: (nfcId) => request('/api/cards/scan', { method: 'POST', body: { nfc_id: nfcId } }),

  // Administrador
  adminOverview: () => request('/api/admin/overview'),
  adminUsers: (q = '') => request(`/api/admin/users?q=${encodeURIComponent(q)}`),
  adminSetRole: (id, role) => request(`/api/admin/users/${encodeURIComponent(id)}/role`, { method: 'PATCH', body: { role } }),
  adminMatches: () => request('/api/admin/matches'),
  adminCards: () => request('/api/admin/cards'),
  adminTags: () => request('/api/admin/tags'),
  adminSaveTag: (nfcId, cardId) => request('/api/admin/tags', { method: 'POST', body: { nfc_id: nfcId, card_id: cardId } }),
  adminDeleteTag: (nfcId) => request(`/api/admin/tags/${encodeURIComponent(nfcId)}`, { method: 'DELETE' }),
};
