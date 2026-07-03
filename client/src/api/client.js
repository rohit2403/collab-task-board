import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

const TOKENS_KEY = 'ctb.tokens';

export function getTokens() {
  try {
    return JSON.parse(localStorage.getItem(TOKENS_KEY)) ?? null;
  } catch {
    return null;
  }
}

export function setTokens(tokens) {
  if (tokens) localStorage.setItem(TOKENS_KEY, JSON.stringify(tokens));
  else localStorage.removeItem(TOKENS_KEY);
}

export const api = axios.create({ baseURL: `${API_URL}/api` });

// Attach the access token to every request.
api.interceptors.request.use((config) => {
  const tokens = getTokens();
  if (tokens?.accessToken) {
    config.headers.Authorization = `Bearer ${tokens.accessToken}`;
  }
  return config;
});

// On 401, try a single refresh, then replay the original request.
let refreshing = null;

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;

    if (status === 401 && !original._retry) {
      const tokens = getTokens();
      if (!tokens?.refreshToken) {
        setTokens(null);
        return Promise.reject(error);
      }

      original._retry = true;
      try {
        refreshing =
          refreshing ||
          axios.post(`${API_URL}/api/auth/refresh`, {
            refreshToken: tokens.refreshToken,
          });
        const { data } = await refreshing;
        refreshing = null;
        setTokens(data);
        original.headers.Authorization = `Bearer ${data.accessToken}`;
        return api(original);
      } catch (e) {
        refreshing = null;
        setTokens(null);
        window.location.href = '/login';
        return Promise.reject(e);
      }
    }
    return Promise.reject(error);
  }
);

export { API_URL };
