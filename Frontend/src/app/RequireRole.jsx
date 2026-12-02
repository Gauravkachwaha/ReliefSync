import React from "react";
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/authState";
import { ROLE_HOME } from "../context/roles";

export function RequireRole({ role, roles }) {
  const { user } = useAuth();
  const allowedRoles = roles || (role ? [role] : []);

  if (!user) return <Navigate to="/login" replace />;
  if (!allowedRoles.includes(user.role)) return <Navigate to={ROLE_HOME[user.role] || "/"} replace />;

  return <Outlet />;
}

export default RequireRole;
