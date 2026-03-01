'use client';

import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { authApi, ApiError } from './api';
import { setAuth, clearAuth, getRefreshToken } from './auth-store';
import type { UserDto } from '@task-manager/shared-types';

interface AuthContextValue {
  user: UserDto | null;
  accessToken: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  register: (email: string, password: string, firstName: string, lastName: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserDto | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Attempt silent refresh on mount
  useEffect(() => {
    const rt = getRefreshToken();
    if (!rt) {
      setIsLoading(false);
      return;
    }
    authApi
      .refresh({ refreshToken: rt })
      .then(({ user: u, tokens }) => {
        setAuth(tokens.accessToken, tokens.refreshToken, u);
        setUser(u);
        setAccessToken(tokens.accessToken);
      })
      .catch(() => clearAuth())
      .finally(() => setIsLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { user: u, tokens } = await authApi.login({ email, password });
    setAuth(tokens.accessToken, tokens.refreshToken, u);
    setUser(u);
    setAccessToken(tokens.accessToken);
  }, []);

  const register = useCallback(
    async (email: string, password: string, firstName: string, lastName: string) => {
      const { user: u, tokens } = await authApi.register({ email, password, firstName, lastName });
      setAuth(tokens.accessToken, tokens.refreshToken, u);
      setUser(u);
      setAccessToken(tokens.accessToken);
    },
    [],
  );

  const logout = useCallback(async () => {
    const rt = getRefreshToken();
    const at = accessToken;
    clearAuth();
    setUser(null);
    setAccessToken(null);
    if (rt && at) {
      await authApi.logout(rt, at).catch(() => {});
    }
  }, [accessToken]);

  return (
    <AuthContext.Provider value={{ user, accessToken, isLoading, login, logout, register }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export { ApiError };
