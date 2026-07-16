const API_URL = '/api';

export async function api(endpoint, options = {}) {
  const token = localStorage.getItem('token');
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${endpoint}`, { ...options, headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Terjadi kesalahan');
  return data;
}

export function register(username, email, password) {
  return api('/register', { method: 'POST', body: JSON.stringify({ username, email, password }) });
}

export function login(username, password) {
  return api('/login', { method: 'POST', body: JSON.stringify({ username, password }) });
}

export function guestLogin() {
  return api('/guest-login', { method: 'POST' });
}

export function getProfile() {
  return api('/profile');
}

export function getHistory() {
  return api('/history');
}

export function getRooms() {
  return api('/rooms');
}
