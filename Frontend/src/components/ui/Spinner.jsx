import React from "react";

const SIZES = { sm: "h-4 w-4 border-2", md: "h-8 w-8 border-[3px]", lg: "h-12 w-12 border-4" };

/** Only for inline waits (inside a button or a tiny region). Data views use the skeletons below. */
export function Spinner({ size = "md", className = "" }) {
  return (
    <div role="status" aria-label="Loading" className={`flex justify-center py-4 ${className}`}>
      <div className={`${SIZES[size]} rounded-full border-border border-t-accent-600 motion-safe:animate-spin`} />
    </div>
  );
}

export function Skeleton({ className = "" }) {
  return <div aria-hidden="true" className={`motion-safe:animate-pulse rounded-md bg-surface-subtle ${className}`} />;
}

export function CardSkeleton({ lines = 3 }) {
  return (
    <div aria-busy="true" className="bg-surface border border-border rounded-lg p-5 sm:p-6 space-y-3">
      <Skeleton className="h-5 w-1/3" />
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} className="h-3 w-full" />
      ))}
    </div>
  );
}

/** Matches StatCard so nothing shifts when numbers arrive. */
export function StatSkeleton() {
  return (
    <div className="bg-surface border border-border rounded-lg p-4 sm:p-5">
      <Skeleton className="h-3 w-24 mb-3" />
      <Skeleton className="h-9 w-16" />
    </div>
  );
}

export function StatStripSkeleton({ count = 4 }) {
  return (
    <div aria-busy="true" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <StatSkeleton key={i} />
      ))}
    </div>
  );
}

/** Hairline-divided list of two-line rows. */
export function ListSkeleton({ rows = 4 }) {
  return (
    <ul aria-busy="true" className="bg-surface border border-border rounded-lg divide-y divide-border">
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="p-4 space-y-2">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-3 w-1/2" />
        </li>
      ))}
    </ul>
  );
}

/** A key/value detail block. */
export function DetailSkeleton({ rows = 5 }) {
  return (
    <div aria-busy="true" className="space-y-4">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i}>
          <Skeleton className="h-3 w-20 mb-2" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      ))}
    </div>
  );
}

export default Spinner;
