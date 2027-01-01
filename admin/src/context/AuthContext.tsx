import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { ApiError, api, getToken, setToken, setUnauthorizedHandler } from '../lib/api';
import type { AdminUser } from '../lib/types';

type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

interface AuthContextValue {
  user: AdminUser | null;
  status: AuthStatus;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<AdminUser>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEV_TOKEN = 'nearo.dev.local.session';

function getDevFallbackAccount(): { email: string; password: string } | null {
  if (!import.meta.env.DEV) return null;
  const email = (import.meta.env.VITE_DEV_ADMIN_EMAIL as string | undefined)?.trim().toLowerCase();
  const password = import.meta.env.VITE_DEV_ADMIN_PASSWORD as string | undefined;
  if (!email || !password) return null;
  return { email, password };
}

function makeDevAdminUser(email: string): AdminUser {
  return {
    _id: 'dev-admin',
    id: 'dev-admin',
    name: 'Nearo Admin (Local Dev)',
    email,
    phone: '',
    role: 'admin',
    isActive: true,
    createdAt: new Date().toISOString(),
  } as AdminUser;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>(() => (getToken() ? 'loading' : 'anonymous'));

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setStatus('anonymous');
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setToken(null);
      setUser(null);
      setStatus('anonymous');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // Restore the session from the saved token on first load.
  useEffect(() => {
    const token = getToken();
    if (!token) return;
    if (token === DEV_TOKEN) {
      const dev = getDevFallbackAccount();
      if (dev) {
        setUser(makeDevAdminUser(dev.email));
        setStatus('authenticated');
        return;
      }
      setToken(null);
      setStatus('anonymous');
      return;
    }
    let cancelled = false;
    api
      .me()
      .then((account) => {
        if (cancelled) return;
        if (account.role !== 'admin') {
          setToken(null);
          setUser(null);
          setStatus('anonymous');
          return;
        }
        setUser(account);
        setStatus('authenticated');
      })
      .catch(() => {
        if (cancelled) return;
        setToken(null);
        setUser(null);
        setStatus('anonymous');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    try {
      const result = await api.login(email, password);
      if (result.user.role !== 'admin') {
        throw new ApiError('This account is not an administrator. Use the customer or rider app instead.', 403, 'FORBIDDEN');
      }
      setToken(result.token);
      setUser(result.user);
      setStatus('authenticated');
      return;
    } catch (err) {
      // Dev-only fallback when no Nearo backend API is running on :5000.
      // Handles network errors (0), Vite proxy errors (500/502/503/504), and macOS
      // AirPlay Receiver which listens on :5000 and returns a bare 403 with no errorCode.
      const dev = getDevFallbackAccount();
      const apiUnavailable =
        err instanceof ApiError &&
        !err.errorCode &&
        (err.status === 0 ||
          err.status === 403 ||
          err.status === 404 ||
          err.status === 500 ||
          err.status === 502 ||
          err.status === 503 ||
          err.status === 504);
      if (dev && apiUnavailable) {
        if (email.trim().toLowerCase() === dev.email && password === dev.password) {
          setToken(DEV_TOKEN);
          setUser(makeDevAdminUser(dev.email));
          setStatus('authenticated');
          return;
        }
        throw new ApiError('Invalid admin email or password.', 401, 'INVALID_CREDENTIALS');
      }
      throw err;
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const account = await api.me();
    setUser(account);
    return account;
  }, []);

  const value = useMemo(
    () => ({ user, status, login, logout, refreshUser }),
    [user, status, login, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
