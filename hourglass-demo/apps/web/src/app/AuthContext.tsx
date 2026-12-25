import { createContext, useContext, useState, useCallback, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { RoleCode } from "@hourglass/contracts";
import { apiFetch, ApiError } from "../lib/api";

export interface Me {
  staffId: string;
  displayName: string;
  roleCode: RoleCode;
  teamId: string | null;
}

interface AuthContextValue {
  me: Me | null | undefined;
  isLoading: boolean;
  loginWithPassword: (email: string, password: string) => Promise<void>;
  loginAsPersona: (personaEmail: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [bootstrapped, setBootstrapped] = useState(false);

  const meQuery = useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return await apiFetch<Me>("/auth/me");
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        throw err;
      }
    },
  });

  const afterSignIn = useCallback(
    async (me: Me) => {
      queryClient.setQueryData(["me"], me);
      await queryClient.invalidateQueries();
      setBootstrapped(true);
    },
    [queryClient]
  );

  const loginWithPassword = useCallback(
    async (email: string, password: string) => {
      const me = await apiFetch<Me & { email: string }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      await afterSignIn(me);
    },
    [afterSignIn]
  );

  const loginAsPersona = useCallback(
    async (personaEmail: string) => {
      const me = await apiFetch<Me & { email: string }>("/auth/demo-session", { method: "POST", body: JSON.stringify({ personaEmail }) });
      await afterSignIn(me);
    },
    [afterSignIn]
  );

  const logout = useCallback(async () => {
    await apiFetch("/auth/logout", { method: "POST" });
    queryClient.clear();
    queryClient.setQueryData(["me"], null);
  }, [queryClient]);

  void bootstrapped;

  return (
    <AuthContext.Provider value={{ me: meQuery.data, isLoading: meQuery.isLoading, loginWithPassword, loginAsPersona, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
