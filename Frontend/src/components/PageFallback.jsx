import React from "react";
import { Skeleton } from "./ui";

/** Shown while a lazily loaded page chunk downloads. Matches PageHeader so nothing jumps. */
export default function PageFallback() {
  return (
    <div role="status" aria-label="Loading page" aria-busy="true">
      <Skeleton className="h-3 w-24 mb-3" />
      <Skeleton className="h-8 w-64 mb-3" />
      <Skeleton className="h-4 w-96 max-w-full mb-8" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
