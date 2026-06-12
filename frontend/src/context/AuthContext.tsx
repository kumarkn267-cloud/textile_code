import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";

import { api, tokenStore, TokenResponse, User } from "@/src/api/client";

interface AuthContextValue {
  user: User | null;
  initializing: boolean;
  login: (mobile: string, pin: string) => Promise<void>;
  register: (name: string, mobile: string, pin: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const token = await tokenStore.get();
        if (token) {
          const me = await api.get<User>("/auth/me");
          setUser(me);
        }
      } catch {
        await tokenStore.clear();
        setUser(null);
      } finally {
        setInitializing(false);
      }
    })();
  }, []);

  const login = useCallback(async (mobile: string, pin: string) => {
    const res = await api.post<TokenResponse>(
      "/auth/login",
      { mobile_number: mobile, pin },
      false,
    );
    await tokenStore.set(res.access_token);
    setUser(res.user);
  }, []);

  const register = useCallback(
    async (name: string, mobile: string, pin: string) => {
      const res = await api.post<TokenResponse>(
        "/auth/register",
        { name, mobile_number: mobile, pin },
        false,
      );
      await tokenStore.set(res.access_token);
      setUser(res.user);
    },
    [],
  );

  const logout = useCallback(async () => {
    await tokenStore.clear();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, initializing, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
};
