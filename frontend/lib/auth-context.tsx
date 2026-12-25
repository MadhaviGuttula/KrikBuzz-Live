'use client';
import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { User } from './api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (token: string, user: User) => void;
  logout: () => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null, token: null,
  login: () => {}, logout: () => {}, isLoading: true,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser]   = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const t = localStorage.getItem('kb_token');
    const u = localStorage.getItem('kb_user');
    if (t && u) {
      try {
        setToken(t);
        setUser(JSON.parse(u));
      } catch { /* ignore */ }
    }
    setIsLoading(false);
  }, []);

  const login = useCallback((t: string, u: User) => {
    localStorage.setItem('kb_token', t);
    localStorage.setItem('kb_user', JSON.stringify(u));
    setToken(t);
    setUser(u);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('kb_token');
    localStorage.removeItem('kb_user');
    setToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, login, logout, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
