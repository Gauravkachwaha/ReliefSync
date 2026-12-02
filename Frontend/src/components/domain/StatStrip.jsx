import React from "react";
import { StatCard, StatStripSkeleton } from "../ui";

/** Row of headline numbers: 2-up on phones, 4-up from lg. Shows matching skeletons while loading. */
export function StatStrip({ stats, loading = false }) {
  if (loading) return <StatStripSkeleton count={stats?.length || 4} />;

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {stats.map((stat) => (
        <StatCard key={stat.label} {...stat} />
      ))}
    </div>
  );
}

export default StatStrip;
