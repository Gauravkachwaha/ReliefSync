import React, { Suspense, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import ErrorBoundary from "../components/ErrorBoundary";
import PageFallback from "../components/PageFallback";
import { AppTopbar, Sidebar, Sheet } from "../components/ui";
import { NavList } from "../components/ui/Sidebar";
import { BottomTabs } from "../components/ui/BottomTabs";
import { useAuth } from "../context/authState";
import { useRouteFocus } from "../hooks/useRouteFocus";
import { useLiveEvents } from "../hooks/useLiveEvents";
import { VerifyEmailBanner } from "../components/domain";

/**
 * Responsive shell shared by the NGO, volunteer and admin areas.
 *   >= 1024px  248px sidebar
 *   768-1023   72px icon rail
 *   < 768      top bar menu button + left drawer (and bottom tabs when `bottomTabs` is set)
 */
export default function AppShell({ roleLabel, eyebrow, title, items, bottomTabs = false }) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  useRouteFocus();
  // Offers and queues update without a manual refresh.
  useLiveEvents();

  return (
    <div className="min-h-screen flex flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[300] focus:rounded-md focus:bg-ink focus:px-4 focus:py-2 focus:text-canvas">
        Skip to content
      </a>
      <AppTopbar user={user} onLogout={logout} roleLabel={roleLabel} onMenuClick={() => setDrawerOpen(true)} menuOpen={drawerOpen} />
      <div className="flex flex-1">
        <Sidebar eyebrow={eyebrow} title={title} items={items} />
        <main id="main" tabIndex={-1} className={`flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 lg:py-8 focus:outline-none ${bottomTabs ? "pb-24 md:pb-8" : ""}`}>
          <div className="mx-auto w-full max-w-7xl">
            <VerifyEmailBanner />
            <ErrorBoundary resetKey={pathname}>
              <Suspense fallback={<PageFallback />}>
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </div>
        </main>
      </div>

      <Sheet isOpen={drawerOpen} onClose={() => setDrawerOpen(false)} title="Navigation" side="left">
        <div className="eyebrow mb-1">{eyebrow}</div>
        <div className="font-display text-xl mb-4">{title}</div>
        <nav aria-label={eyebrow}>
          <NavList items={items} onNavigate={() => setDrawerOpen(false)} />
        </nav>
      </Sheet>

      {bottomTabs && <BottomTabs items={items} />}
    </div>
  );
}
