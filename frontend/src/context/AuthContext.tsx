import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { disconnectSocketClient } from '../lib/socket';

export interface ClientSummaryOption {
  id: string;
  name: string;
  currency: string;
  walletBalance: number;
  whatsappStatus: string;
  displayPhoneNumber: string | null;
}

export interface AdminUser {
  id: string;
  username: string;
  mobile: string;
  email: string | null;
  fullName: string;
  role: string;
  mustChangePassword: boolean;
  businessId: string;
  businessName: string;
  walletBalance?: number;
  currency?: string;
  lastLoginAt?: string;
}

interface AuthContextValue {
  admin: AdminUser | null;
  clients: ClientSummaryOption[];
  loading: boolean;
  login: (username: string, password: string) => Promise<AdminUser>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  switchClient: (businessId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [clients, setClients] = useState<ClientSummaryOption[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshMe = useCallback(async () => {
    try {
      const data = await apiFetch<{ admin: AdminUser; clients?: ClientSummaryOption[] }>('/auth/me');
      setAdmin(data.admin);
      setClients(data.clients || []);
    } catch {
      setAdmin(null);
      setClients([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async (username: string, password: string): Promise<AdminUser> => {
    const data = await apiFetch<{ admin: AdminUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    setAdmin(data.admin);
    await refreshMe();
    return data.admin;
  };

  const logout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } finally {
      disconnectSocketClient();
      setAdmin(null);
      setClients([]);
    }
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    await apiFetch('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    await refreshMe();
  };

  const switchClient = async (businessId: string) => {
    await apiFetch(`/clients/${businessId}/switch`, { method: 'POST' });
    disconnectSocketClient();
    await refreshMe();
  };

  return (
    <AuthContext.Provider
      value={{ admin, clients, loading, login, logout, refreshMe, changePassword, switchClient }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

