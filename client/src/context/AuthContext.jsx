import { createContext, useContext, useEffect, useState } from 'react';
import { api, setTokens, getTokens } from '../api/client.js';
import { disconnectSocket } from '../api/socket.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // On mount, if we have tokens, fetch the current user.
  useEffect(() => {
    const tokens = getTokens();
    if (!tokens?.accessToken) {
      setLoading(false);
      return;
    }
    api
      .get('/auth/me')
      .then((res) => setUser(res.data.user))
      .catch(() => setTokens(null))
      .finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const { data } = await api.post('/auth/login', { email, password });
    setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
    setUser(data.user);
  }

  async function register(email, password, name) {
    const { data } = await api.post('/auth/register', { email, password, name });
    setTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
    setUser(data.user);
  }

  // Completes a social-login handshake: store the tokens returned via the
  // OAuth callback, then load the current user.
  async function completeOAuth(tokens) {
    setTokens(tokens);
    const { data } = await api.get('/auth/me');
    setUser(data.user);
    return data.user;
  }

  async function logout() {
    const tokens = getTokens();
    try {
      if (tokens?.refreshToken) {
        await api.post('/auth/logout', { refreshToken: tokens.refreshToken });
      }
    } catch {
      // ignore
    }
    setTokens(null);
    disconnectSocket();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, completeOAuth }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
