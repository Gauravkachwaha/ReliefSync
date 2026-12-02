import React from "react";
import { NavLink } from "react-router-dom";

/** Thumb-reach navigation for phones. Hidden from tablet up. */
export function BottomTabs({ items }) {
  return (
    <nav aria-label="Quick navigation" className="md:hidden fixed inset-x-0 bottom-0 z-30 border-t border-border bg-canvas pb-[env(safe-area-inset-bottom)]">
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${isActive ? "text-accent-700" : "text-ink-secondary"}`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && <span aria-hidden="true" className="absolute top-0 h-0.5 w-10 rounded-full bg-accent-600" />}
                  <span className="relative">
                    <item.icon size={20} aria-hidden="true" />
                    {item.count > 0 && (
                      <span className="absolute -top-1.5 -right-2.5 min-w-4 rounded-full bg-ink px-1 text-center text-[10px] font-semibold text-canvas tabular">
                        {item.count > 99 ? "99+" : item.count}
                        <span className="sr-only"> waiting</span>
                      </span>
                    )}
                  </span>
                  {item.shortLabel || item.label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default BottomTabs;
