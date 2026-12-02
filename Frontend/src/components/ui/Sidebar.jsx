import React from "react";
import { NavLink } from "react-router-dom";

const linkClass = (isActive, layout) =>
  [
    "relative flex items-center rounded-md text-sm font-medium transition-colors",
    layout === "rail" ? "justify-center h-11 w-11 mx-auto" : "gap-3 px-3 min-h-11",
    isActive ? "bg-accent-50 text-accent-700" : "text-ink-secondary hover:bg-surface-subtle hover:text-ink",
  ].join(" ");

function NavCount({ count, className = "" }) {
  if (!(count > 0)) return null;
  return (
    <span className={`bg-ink text-canvas text-[11px] font-semibold px-1.5 rounded-full min-w-5 text-center tabular ${className}`}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** The nav list itself, shared by the desktop sidebar, the tablet rail and the mobile drawer. */
export function NavList({ items, layout = "full", onNavigate }) {
  return (
    <ul className={`flex flex-col ${layout === "rail" ? "gap-1.5" : "gap-1"}`}>
      {items.map((item) => (
        <li key={item.to}>
          <NavLink
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            title={layout === "rail" ? item.label : undefined}
            aria-label={layout === "rail" ? `${item.label}${item.count > 0 ? `, ${item.count} waiting` : ""}` : undefined}
            className={({ isActive }) => linkClass(isActive, layout)}
          >
            {({ isActive }) => (
              <>
                {isActive && <span aria-hidden="true" className="absolute left-0 top-2 bottom-2 w-0.5 rounded-full bg-accent-600" />}
                <item.icon size={18} aria-hidden="true" className="shrink-0" />
                {layout === "rail" ? (
                  <NavCount count={item.count} className="absolute -top-1 -right-1" />
                ) : (
                  <>
                    <span className="flex-1">{item.label}</span>
                    <NavCount count={item.count} />
                  </>
                )}
              </>
            )}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

/** 248px sidebar from lg, 72px icon rail on tablets. Hidden on phones (drawer + tabs take over). */
export function Sidebar({ eyebrow, title, items }) {
  return (
    <>
      <aside aria-label="Primary" className="hidden lg:flex lg:flex-col w-62 shrink-0 border-r border-border bg-canvas px-3 py-6 sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto">
        <div className="px-3 mb-5">
          <div className="eyebrow">{eyebrow}</div>
          <div className="font-display text-xl mt-1 truncate">{title}</div>
        </div>
        <nav aria-label={eyebrow}>
          <NavList items={items} />
        </nav>
      </aside>

      <aside aria-label="Primary" className="hidden md:flex lg:hidden flex-col w-[72px] shrink-0 border-r border-border bg-canvas py-5 sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto">
        <nav aria-label={eyebrow}>
          <NavList items={items} layout="rail" />
        </nav>
      </aside>
    </>
  );
}

export default Sidebar;
