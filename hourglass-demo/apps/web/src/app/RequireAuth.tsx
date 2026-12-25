import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "./AuthContext";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { me, isLoading } = useAuth();
  if (isLoading) return <p className="p-gutter">Loading...</p>;
  if (!me) return <Navigate to="/login" replace />;
  return <>{children}</>;
}
