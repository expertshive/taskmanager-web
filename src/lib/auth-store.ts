'use client';

/**
 * Minimal in-memory auth store.
 * Access token lives in memory (XSS-safe).
 * Refresh token is persisted to localStorage for MVP convenience.
 *
 * SECURITY NOTE: For production, store the refresh token in an httpOnly
 * cookie set by the server and expose a /auth/refresh cookie-based flow.
 */

import type { UserDto } from '@task-manager/shared-types';

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: UserDto | null;
}

let state: AuthState = {
  accessToken: null,
  refreshToken:
    typeof window !== 'undefined' ? localStorage.getItem('_rt') : null,
  user: null,
};

export function setAuth(accessToken: string, refreshToken: string, user: UserDto) {
  state = { accessToken, refreshToken, user };
  if (typeof window !== 'undefined') {
    localStorage.setItem('_rt', refreshToken);
  }
}

export function clearAuth() {
  state = { accessToken: null, refreshToken: null, user: null };
  if (typeof window !== 'undefined') {
    localStorage.removeItem('_rt');
  }
}

export function getAccessToken() {
  return state.accessToken;
}

export function getRefreshToken() {
  return state.refreshToken;
}

export function getUser() {
  return state.user;
}

export function isAuthenticated() {
  return !!state.accessToken;
}
