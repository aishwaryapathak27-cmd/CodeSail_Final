const BASE =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api';

export async function api<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = localStorage.getItem('codesail-token');

  const headers = new Headers(options.headers);

  headers.set('Content-Type', 'application/json');

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  const body = await res.json().catch(() => ({}));

  // Expired or invalid token: end the session.
  if (res.status === 401 && token && path !== '/auth/login') {
    localStorage.removeItem('codesail-token');
    localStorage.removeItem('codesail-user');
    window.dispatchEvent(new Event('codesail-unauthorized'));
  }

  if (!res.ok) {
    throw new Error(body.message || 'Request failed');
  }

  return body as T;
}