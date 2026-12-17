const API_BASE = '/api';
const AUTH_KEY = 'findit-auth';

function readAuth() {
  try {
    return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null');
  } catch {
    return null;
  }
}

export const state = {
  auth: readAuth(),
  items: [],
  claims: [],
  adminData: null
};

async function request(path, options = {}, { authenticated = true } = {}) {
  const headers = new Headers(options.headers || {});
  if (authenticated && state.auth?.token) headers.set('Authorization', `Bearer ${state.auth.token}`);
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    body: options.body && !(options.body instanceof FormData) ? JSON.stringify(options.body) : options.body
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && state.auth) clearAuth();
    throw new Error(data.error || `Request failed (${response.status}).`);
  }
  return data;
}

export function saveAuth(auth) {
  state.auth = auth;
  localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
}

export function clearAuth() {
  state.auth = null;
  state.claims = [];
  state.adminData = null;
  localStorage.removeItem(AUTH_KEY);
}

export async function fetchItems(filters = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== '' && value !== null && value !== undefined) params.set(key, String(value));
  }
  const data = await request(`/items?${params}`);
  state.items = data.items;
  return data;
}

export async function fetchItem(id) {
  const { item } = await request(`/items/${encodeURIComponent(id)}`);
  return item;
}

export async function fetchMyItems() {
  const { items } = await request('/items/mine');
  return items;
}

export async function register(credentials) {
  return request('/auth/register', {
    method: 'POST',
    body: {
      name: credentials.name,
      email: credentials.email,
      password: credentials.password
    }
  }, { authenticated: false });
}

export async function login(credentials) {
  const auth = await request('/auth/login', { method: 'POST', body: credentials });
  saveAuth(auth);
  return auth.user;
}

export async function fetchGoogleAuthConfig() {
  return request('/auth/google-config', {}, { authenticated: false });
}

export async function loginWithGoogle(idToken) {
  const auth = await request('/auth/google', {
    method: 'POST',
    body: { idToken }
  }, { authenticated: false });
  saveAuth(auth);
  return auth.user;
}

export async function requestPasswordReset(email) {
  return request('/auth/forgot-password', {
    method: 'POST',
    body: { email }
  }, { authenticated: false });
}

export async function resetPassword({ token, password, confirmPassword }) {
  return request('/auth/reset-password', {
    method: 'POST',
    body: { token, password, confirmPassword }
  }, { authenticated: false });
}

export async function verifyEmail(email, code) {
  return request('/auth/verify-email', {
    method: 'POST',
    body: { email, code }
  }, { authenticated: false });
}

export async function resendVerificationEmail(email) {
  return request('/auth/resend-verification', {
    method: 'POST',
    body: { email }
  }, { authenticated: false });
}

export async function fetchCurrentUser() {
  const { user } = await request('/auth/me');
  state.auth = { ...state.auth, user };
  localStorage.setItem(AUTH_KEY, JSON.stringify(state.auth));
  return user;
}

export async function fetchUserDirectory() {
  const { users } = await request('/auth/directory');
  return users;
}

export async function saveItem(item, id, imageFile) {
  let body = item;
  if (imageFile?.size) {
    body = new FormData();
    body.append('item', JSON.stringify(item));
    body.append('image', imageFile, imageFile.name || 'item-image');
  }
  const data = id
    ? await request(`/items/${encodeURIComponent(id)}`, { method: 'PUT', body })
    : await request('/items', { method: 'POST', body });
  return { ...data.item, cleanupPending: data.cleanupPending === true };
}

export async function deleteItem(id) {
  return request(`/items/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function submitClaim(claim) {
  const { claim: created } = await request('/claims', { method: 'POST', body: claim });
  return created;
}

export async function fetchMyClaims() {
  const { claims } = await request('/claims/mine');
  state.claims = claims;
  return claims;
}

export async function fetchReceivedClaims() {
  const { claims } = await request('/claims/received');
  return claims;
}

export async function fetchNotifications() {
  const { notifications } = await request('/claims/notifications');
  return notifications;
}

export async function markNotificationRead(id) {
  const { notification } = await request(`/claims/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
  return notification;
}

export async function fetchAdminOverview(filters = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== '' && value !== null && value !== undefined) params.set(key, String(value));
  }
  const data = await request(`/admin/overview${params.size ? `?${params}` : ''}`);
  state.adminData = data;
  return data;
}

export async function updateClaim(id, status) {
  return request(`/claims/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status } });
}

export async function updateUserStatus(id, active) {
  return request(`/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: { active } });
}

export async function updateItemStatus(id, status) {
  return request(`/items/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: { status } });
}

export async function updateProfile(name, image) {
  const body = new FormData();
  body.set('name', name);
  if (image instanceof File && image.size) body.set('image', image);
  const response = await request('/auth/me', { method: 'PATCH', body });
  const { user } = response;
  state.auth.user = user;
  localStorage.setItem(AUTH_KEY, JSON.stringify(state.auth));
  return response;
}
