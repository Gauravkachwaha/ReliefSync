import React, { useCallback, useEffect, useState } from "react";
import { api } from "../services/api";

import { AuthContext } from "./authState";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => api.auth.getCurrentUser());

  useEffect(() => {
    const handleSessionExpiry = () => setUser(null);
    window.addEventListener("reliefsync:logout", handleSessionExpiry);
    return () => window.removeEventListener("reliefsync:logout", handleSessionExpiry);
  }, []);

  const login = useCallback(async (email, password) => {
    const res = await api.auth.login(email, password);
    if (res.success) {
      const nextUser = api.auth.getCurrentUser();
      setUser(nextUser);
      return nextUser;
    }
    throw new Error(res.message || "Login failed");
  }, []);

  const logout = useCallback(() => {
    api.auth.logout();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, logout, isAuthenticated: !!user }}>
      {children}
    </AuthContext.Provider>
  );
}
