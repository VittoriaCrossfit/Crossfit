'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, loadSession, onSessionChange, saveSession } from './api';
import type { AuthResponse, Role, User } from './types';

interface AuthState {
  user: User | null;
  /** true cuando ya se leyó la sesión guardada (evita parpadeos en el primer render). */
  ready: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  setSession: (session: AuthResponse) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setUser(loadSession()?.user ?? null);
    setReady(true);
    return onSessionChange((s) => setUser(s?.user ?? null));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api<AuthResponse>('/api/auth/login', { method: 'POST', body: { email, password }, auth: false });
    saveSession(res);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    const current = loadSession();
    if (current) {
      try {
        await api<void>('/api/auth/logout', { method: 'POST', body: { refreshToken: current.refreshToken }, auth: false });
      } catch {
        /* la sesión local se cierra de todos modos */
      }
    }
    saveSession(null);
  }, []);

  const setSession = useCallback((s: AuthResponse) => saveSession(s), []);

  const refreshUser = useCallback(async () => {
    const me = await api<User>('/api/auth/me');
    const current = loadSession();
    if (current) saveSession({ ...current, user: me });
  }, []);

  const value = useMemo(() => ({ user, ready, login, logout, setSession, refreshUser }), [user, ready, login, logout, setSession, refreshUser]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>.');
  return ctx;
}

/** Usuario autenticado (solo dentro del área privada, donde AppShell garantiza la sesión). */
export function useUser(): User {
  const { user } = useAuth();
  if (!user) throw new Error('No hay sesión activa.');
  return user;
}

export const isStaff = (role?: Role) => role === 'Admin' || role === 'Coach' || role === 'Nutritionist';
export const isAdmin = (role?: Role) => role === 'Admin';
export const canCoach = (role?: Role) => role === 'Admin' || role === 'Coach';
export const canNutrition = (role?: Role) => role === 'Admin' || role === 'Nutritionist';
