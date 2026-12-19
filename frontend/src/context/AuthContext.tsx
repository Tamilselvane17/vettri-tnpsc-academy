import React, { createContext, useContext, useEffect, useState } from "react";
import { apiRequest, clearStoredTokens, getStoredToken, setStoredTokens } from "../api/client";
import type { PreferredLanguage, TokenResponse, User } from "../types";

interface RegisterInput {
  full_name: string;
  email: string;
  password: string;
  target_exam: string;
  daily_study_goal_minutes: number;
  daily_question_goal: number;
  preparation_start_date: string;
  preferred_language: PreferredLanguage;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string, otpCode?: string) => Promise<User>;
  register: (payload: RegisterInput) => Promise<User>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiRequest<User>("/auth/me");
      setUser(me);
    } catch {
      clearStoredTokens();
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshProfile();
  }, []);

  const login = async (email: string, password: string, otpCode?: string): Promise<User> => {
    const res = await apiRequest<TokenResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email,
        password,
        ...(otpCode ? { otp_code: otpCode } : {}),
      }),
    });
    setStoredTokens(res.access_token, res.refresh_token);
    setUser(res.user);
    return res.user;
  };

  const register = async (payload: RegisterInput): Promise<User> => {
    const res = await apiRequest<TokenResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setStoredTokens(res.access_token, res.refresh_token);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } catch {
      // Clear local session regardless of network response
    } finally {
      clearStoredTokens();
      setUser(null);
    }
  };

  const logoutAll = async () => {
    try {
      await apiRequest("/auth/logout-all", { method: "POST" });
    } finally {
      clearStoredTokens();
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, logoutAll, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
