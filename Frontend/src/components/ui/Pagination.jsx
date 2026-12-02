import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Button from "./Button";

/**
 * Previous/next with a "Showing a-b of n" summary. Takes the `pagination`
 * object the API returns: { page, limit, total, totalPages, hasMore }.
 */
export function Pagination({ pagination, onPageChange, label = "results", className = "" }) {
  if (!pagination || pagination.total === 0) return null;

  const { page, limit, total, totalPages } = pagination;
  const first = (page - 1) * limit + 1;
  const last = Math.min(page * limit, total);

  return (
    <nav aria-label="Pagination" className={`flex items-center justify-between gap-3 pt-4 ${className}`}>
      <p className="text-sm text-ink-secondary tabular" aria-live="polite">
        Showing {first}–{last} of {total} {label}
      </p>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => onPageChange(page - 1)} disabled={page <= 1} aria-label="Previous page">
          <ChevronLeft size={16} aria-hidden="true" />
          <span className="hidden sm:inline">Previous</span>
        </Button>
        <span className="text-sm text-ink-secondary tabular px-1">
          {page} / {totalPages}
        </span>
        <Button variant="secondary" size="sm" onClick={() => onPageChange(page + 1)} disabled={page >= totalPages} aria-label="Next page">
          <span className="hidden sm:inline">Next</span>
          <ChevronRight size={16} aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}

export default Pagination;
