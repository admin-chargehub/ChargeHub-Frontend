import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import {
  api,
  getToken,
  setToken,
  tokenIsRemembered,
  type TokenResponse,
  type UserOut,
} from "@/api/client";

export interface SecondFactor {
  otp?: string;
  /** Skip the code on this browser for 30 days. */
  trustDevice?: boolean;
}

/** Trusted-browser tokens by email. Useless without the password. */
const DEVICE_KEY = "chargehub.device.";

function deviceToken(email: string): string | null {
  try {
    return localStorage.getItem(DEVICE_KEY + email.toLowerCase());
  } catch {
    return null;
  }
}

function saveDeviceToken(email: string, token: string): void {
  try {
    localStorage.setItem(DEVICE_KEY + email.toLowerCase(), token);
  } catch {
    /* blocked storage: they will be asked for a code next time */
  }
}

interface AuthState {
  user: UserOut | null;
  loading: boolean;
  login: (
    email: string,
    password: string,
    remember?: boolean,
    second?: SecondFactor,
  ) => Promise<UserOut>;
  register: (email: string, fullName: string, password: string) => Promise<void>;
  /** Adopt a token issued by another flow — password change or reset. */
  applySession: (res: TokenResponse) => void;
  /** Replace the cached profile after an edit. */
  setUser: (user: UserOut) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserOut | null>(null);
  const [loading, setLoading] = useState(true);
  // Cached server data belongs to whoever was signed in. Dropping it on every
  // change of user stops the next person seeing the last one's permissions,
  // dashboard or customers while their own requests are in flight.
  const queryClient = useQueryClient();

  // Revalidate a stored token on boot — it may have expired since last visit.
  useEffect(() => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    api
      .me()
      .then(setUser)
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (
    email: string,
    password: string,
    remember = true,
    second: SecondFactor = {},
  ) => {
    const res = await api.login({
      email,
      password,
      remember_me: remember,
      otp: second.otp?.trim() || null,
      trust_device: second.trustDevice ?? false,
      device_token: deviceToken(email),
    });
    if (res.device_token) saveDeviceToken(email, res.device_token);
    queryClient.clear();
    setToken(res.access_token, remember);
    setUser(res.user);
    return res.user;
  }, [queryClient]);

  const register = useCallback(async (email: string, full_name: string, password: string) => {
    const res = await api.register({ email, full_name, password });
    queryClient.clear();
    setToken(res.access_token);
    setUser(res.user);
  }, [queryClient]);

  const applySession = useCallback((res: TokenResponse) => {
    // Keep whichever storage the user chose at sign-in.
    setToken(res.access_token, tokenIsRemembered());
    setUser(res.user);
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  const value = useMemo(
    () => ({ user, loading, login, register, applySession, setUser, logout }),
    [user, loading, login, register, applySession, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
