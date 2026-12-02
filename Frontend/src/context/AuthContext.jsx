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

  // Merge fields into the signed-in user (for example emailVerifiedAt after verifying).
  const updateUser = useCallback((patch) => {
    setUser((current) => {
      if (!current) return current;
      const next = { ...current, ...patch };
      localStorage.setItem("reliefsync_user", JSON.stringify(next));
      return next;
    });
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, logout, updateUser, isAuthenticated: !!user }}>
      {children}
    </AuthContext.Provider>
  );
}
