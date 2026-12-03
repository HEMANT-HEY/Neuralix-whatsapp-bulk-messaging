export const API_BASE = import.meta.env.VITE_API_URL || '/api';

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let cachedCsrfToken = '';

function getCsrfFromCookie(): string {
  const match = document.cookie.match(/(?:^|;\s*)neuralix_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

async function ensureCsrfToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && cachedCsrfToken) return cachedCsrfToken;
  const fromCookie = !forceRefresh ? getCsrfFromCookie() : '';
  if (fromCookie) {
    cachedCsrfToken = fromCookie;
    return fromCookie;
  }
  try {
    const res = await fetch(`${API_BASE}/auth/csrf`, { credentials: 'include' });
    if (res.ok) {
      const data = await res.json();
      cachedCsrfToken = data.csrfToken || getCsrfFromCookie() || '';
      return cachedCsrfToken;
    }
  } catch {
    // ignore
  }
  return '';
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (!isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = await ensureCsrfToken();
    if (csrf) headers.set('x-csrf-token', csrf);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    method,
    headers,
    credentials: 'include',
  });

  if (res.status === 204) {
    return {} as T;
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    if (!res.ok) {
      if (
        res.status === 405 &&
        typeof window !== 'undefined' &&
        window.location.hostname.endsWith('github.io') &&
        API_BASE === '/api'
      ) {
        throw new ApiError(
          'Backend API is not connected. Deploy backend/ (e.g. via render.yaml) and set VITE_API_URL in GitHub Actions Variables.',
          405,
          'BACKEND_NOT_CONFIGURED',
        );
      }
      throw new ApiError(`Request failed (${res.status})`, res.status);
    }
    return (await res.text()) as unknown as T;
  }

  const data = await res.json();
  if (data && typeof data.csrfToken === 'string' && data.csrfToken.length >= 32) {
    cachedCsrfToken = data.csrfToken;
  }
  if (!res.ok) {
    if (res.status === 403 && data?.code === 'CSRF_INVALID') {
      const refreshed = await ensureCsrfToken(true);
      if (refreshed) {
        headers.set('x-csrf-token', refreshed);
        const retryRes = await fetch(`${API_BASE}${path}`, {
          ...options,
          method,
          headers,
          credentials: 'include',
        });
        const retryData = await retryRes.json().catch(() => ({}));
        if (retryRes.ok) return retryData as T;
        throw new ApiError(retryData?.error || 'Request failed', retryRes.status, retryData?.code);
      }
    }
    throw new ApiError(data?.error || 'Request failed', res.status, data?.code);
  }

  return data as T;
}

export async function downloadFile(path: string, filename: string): Promise<void> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
  });
  if (!res.ok) {
    throw new ApiError('Failed to download file', res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

