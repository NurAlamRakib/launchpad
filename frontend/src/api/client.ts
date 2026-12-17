import axios, { AxiosError, type AxiosRequestConfig } from 'axios';

/**
 * Shared Axios instance for the LaunchPad REST API.
 * - Request interceptor: attaches `Authorization: Bearer <JWT>` when signed in.
 * - Response interceptor: on 401 clears the session and notifies AuthContext.
 */
export const TOKEN_KEY = 'launchpad.token';

export const tokenStore = {
  get: (): string | null => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (token: string): void => {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* storage can be unavailable in private mode - the in-memory session still works */
    }
  },
  clear: (): void => {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  },
};

export interface ApiEnvelope<T> {
  code: number;
  message: string;
  data: T;
  meta?: import('../types').PaginationMeta;
}

export interface ApiResult<T> {
  data: T;
  meta?: import('../types').PaginationMeta;
  message: string;
}

export const http = axios.create({
  baseURL: '/api',
  timeout: 25000,
  headers: { Accept: 'application/json' },
});

http.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

http.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const status = error.response?.status;
    const url = error.config?.url ?? '';
    const isAuthAttempt = url.includes('/auth/login') || url.includes('/auth/register');
    if (status === 401 && !isAuthAttempt) {
      tokenStore.clear();
      window.dispatchEvent(new CustomEvent('launchpad:unauthorized'));
    }
    return Promise.reject(error);
  },
);

/** Perform a request and unwrap the unified `{ code, message, data, meta }` envelope. */
export async function request<T>(config: AxiosRequestConfig): Promise<ApiResult<T>> {
  const response = await http.request<ApiEnvelope<T>>(config);
  return { data: response.data.data, meta: response.data.meta, message: response.data.message };
}

interface ApiErrorBody {
  code?: number;
  message?: string;
  data?: null;
}

/** Convert any thrown error into a friendly, user-facing message. */
export function getErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as ApiErrorBody | undefined;
    if (body && typeof body.message === 'string' && body.message.trim().length > 0) return body.message;
    if (error.code === 'ECONNABORTED') return 'The request timed out. Please check your connection and try again.';
    if (!error.response) return 'Cannot reach the server. Please check your connection and try again.';
    if (error.response.status >= 500) return 'The server ran into a problem. Please try again in a moment.';
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
