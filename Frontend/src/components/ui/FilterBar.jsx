import React from "react";
import { Search, X } from "lucide-react";
import Button from "./Button";

/**
 * A row of filters directly above a table. `children` are the filter
 * controls (Select, SegmentedControl, ...). `onClear` shows "Clear filters"
 * only while `active` is true.
 */
export function FilterBar({ search, children, active = false, onClear, className = "" }) {
  return (
    <div role="search" className={`flex flex-col gap-3 sm:flex-row sm:items-center mb-4 ${className}`}>
      {search && (
        <div className="relative flex-1 sm:max-w-xs">
          <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            value={search.value}
            onChange={(event) => search.onChange(event.target.value)}
            placeholder={search.placeholder || "Search"}
            aria-label={search.label || search.placeholder || "Search"}
            className="w-full min-h-11 rounded-md border border-border-strong bg-surface pl-10 pr-3 text-[0.9375rem] text-ink placeholder:text-ink-muted hover:border-ink-secondary focus:outline-none focus-visible:border-accent-600 focus-visible:ring-2 focus-visible:ring-accent-600/30"
          />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      {active && onClear && (
        <Button variant="ghost" size="sm" onClick={onClear} className="sm:ml-auto">
          <X size={14} aria-hidden="true" /> Clear filters
        </Button>
      )}
    </div>
  );
}

export default FilterBar;
