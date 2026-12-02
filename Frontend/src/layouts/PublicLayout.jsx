import React, { useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { AlertTriangle, Building2, LogIn, Menu, Search } from "lucide-react";
import { Brand, Sheet } from "../components/ui";
import { useAuth, ROLE_HOME } from "../context/AuthContext";
import ErrorBoundary from "../components/ErrorBoundary";
import { useRouteFocus } from "../hooks/useRouteFocus";

const desktopLink = ({ isActive }) =>
  `inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors ${
    isActive ? "bg-surface-subtle text-ink" : "text-ink-secondary hover:bg-surface-subtle hover:text-ink"
  }`;

const drawerLink = ({ isActive }) =>
  `flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium ${isActive ? "bg-accent-50 text-accent-700" : "text-ink-secondary hover:bg-surface-subtle hover:text-ink"}`;

export default function PublicLayout() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  useRouteFocus();

  // The landing hero already carries the report call to action, so the header one stays out of its way.
  const showReportCta = pathname !== "/" && pathname !== "/report";
  const accountTo = user ? ROLE_HOME[user.role] || "/" : "/login";
  const accountLabel = user ? "Dashboard" : "Log in";

  return (
    <div className="min-h-screen flex flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[300] focus:rounded-md focus:bg-ink focus:px-4 focus:py-2 focus:text-canvas">
        Skip to content
      </a>

      <header className="sticky top-0 z-40 h-14 md:h-16 flex items-center justify-between gap-3 px-4 md:px-6 border-b border-border bg-canvas">
        <Brand />

        <nav aria-label="Main" className="hidden md:flex items-center gap-1">
          <NavLink to="/report" className={desktopLink}>
            <AlertTriangle size={15} aria-hidden="true" /> Report
          </NavLink>
          <NavLink to="/track" className={desktopLink}>
            <Search size={15} aria-hidden="true" /> Track a report
          </NavLink>
          <NavLink to="/ngos" className={desktopLink}>
            <Building2 size={15} aria-hidden="true" /> NGOs
          </NavLink>
          <NavLink to={accountTo} className={desktopLink}>
            <LogIn size={15} aria-hidden="true" /> {accountLabel}
          </NavLink>
        </nav>

        <div className="flex items-center gap-1">
          {showReportCta && (
            <Link
              to="/report"
              className="inline-flex min-h-11 items-center rounded-pill bg-accent-600 px-4 text-sm font-semibold text-white hover:bg-accent-700 md:hidden"
            >
              Report an emergency
            </Link>
          )}
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            aria-expanded={menuOpen}
            className="-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-md text-ink-secondary hover:bg-surface-subtle hover:text-ink md:hidden"
          >
            <Menu size={20} aria-hidden="true" />
          </button>
        </div>
      </header>

      <Sheet isOpen={menuOpen} onClose={() => setMenuOpen(false)} title="Menu" side="left">
        <nav aria-label="Main">
          <ul className="flex flex-col gap-1">
            {[
              { to: "/report", label: "Report an emergency", icon: AlertTriangle },
              { to: "/track", label: "Track a report", icon: Search },
              { to: "/ngos", label: "Partner NGOs", icon: Building2 },
              { to: accountTo, label: accountLabel, icon: LogIn },
            ].map((item) => (
              <li key={item.to + item.label}>
                <NavLink to={item.to} className={drawerLink} onClick={() => setMenuOpen(false)}>
                  <item.icon size={18} aria-hidden="true" /> {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </Sheet>

      <main id="main" tabIndex={-1} className="flex-1 flex flex-col focus:outline-none">
        <ErrorBoundary resetKey={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>

      <footer className="border-t border-border bg-canvas">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-ink-secondary sm:flex-row sm:items-center sm:justify-between md:px-6">
          <p>ReliefSync AI. If someone's life is in danger, call your local emergency number first.</p>
          <nav aria-label="Footer" className="flex gap-4">
            <Link to="/track" className="hover:text-ink hover:underline underline-offset-2">Track a report</Link>
            <Link to="/ngos" className="hover:text-ink hover:underline underline-offset-2">NGOs</Link>
            <Link to="/register-ngo" className="hover:text-ink hover:underline underline-offset-2">Register an NGO</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
