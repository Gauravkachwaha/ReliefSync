import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/**
 * On route change, scroll to the top and move focus to the page's h1
 * (PageHeader renders it with data-page-title) so screen reader and keyboard
 * users start at the new page instead of at the old position.
 */
export function useRouteFocus() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
    const frame = requestAnimationFrame(() => {
      document.querySelector("[data-page-title]")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname]);
}

export default useRouteFocus;
