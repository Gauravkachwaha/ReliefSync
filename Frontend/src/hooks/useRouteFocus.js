import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

/**
 * On route change, scroll to the top and move focus to the page's h1
 * (PageHeader renders it with data-page-title) so screen reader and keyboard
 * users start at the new page instead of at the old position.
 *
 * Not on the first load: there the browser's natural tab order should start at
 * the skip link.
 */
export function useRouteFocus() {
  const { pathname } = useLocation();
  // Compared by value, so React StrictMode's double-run of effects in development cannot count as a navigation.
  const lastPath = useRef(pathname);

  useEffect(() => {
    if (lastPath.current === pathname) return undefined;
    lastPath.current = pathname;
    window.scrollTo(0, 0);
    const frame = requestAnimationFrame(() => {
      document.querySelector("[data-page-title]")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname]);
}

export default useRouteFocus;
