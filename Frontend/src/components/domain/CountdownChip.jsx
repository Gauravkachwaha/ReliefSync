import React from "react";
import { Clock } from "lucide-react";
import { useCountdown } from "../../hooks/useCountdown";

// Neutral at 10+ minutes, "high" under 10, "critical" under 2.
const toneFor = (expired, totalSeconds) => {
  if (expired || totalSeconds < 120) return "text-critical";
  if (totalSeconds < 600) return "text-high";
  return "text-ink-secondary";
};

const pad = (n) => String(n).padStart(2, "0");

/** Time left on an offer. Announces once to screen readers when under two minutes remain. */
export function CountdownChip({ expiresAt, className = "" }) {
  const { expired, minutes, seconds, totalSeconds } = useCountdown(expiresAt);

  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-sm font-medium tabular ${toneFor(expired, totalSeconds)} ${className}`}>
      <Clock size={13} aria-hidden="true" />
      <span>{expired ? "Expired" : `${minutes}:${pad(seconds)} left`}</span>
      {!expired && totalSeconds < 120 && (
        <span role="status" className="sr-only">
          Less than 2 minutes left
        </span>
      )}
    </span>
  );
}

export default CountdownChip;
