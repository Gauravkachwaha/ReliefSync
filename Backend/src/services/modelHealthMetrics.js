// Pure drift metrics. No database access, so each one is unit tested on its own.

// Stops an empty bucket from making the log term infinite.
const EPSILON = 1e-4;

const round = (value, digits = 4) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

// Population stability index between an expected (earlier) and an actual (current)
// label distribution. Rule of thumb: below 0.1 stable, 0.1 to 0.25 drifting, above 0.25 shifted.
// Returns null when either side has no samples, because there is nothing to compare.
export function populationStabilityIndex(expectedCounts = {}, actualCounts = {}) {
  const labels = new Set([...Object.keys(expectedCounts), ...Object.keys(actualCounts)]);
  const expectedTotal = Object.values(expectedCounts).reduce((sum, n) => sum + n, 0);
  const actualTotal = Object.values(actualCounts).reduce((sum, n) => sum + n, 0);

  if (expectedTotal === 0 || actualTotal === 0) {
    return null;
  }

  let psi = 0;
  for (const label of labels) {
    const expected = Math.max((expectedCounts[label] || 0) / expectedTotal, EPSILON);
    const actual = Math.max((actualCounts[label] || 0) / actualTotal, EPSILON);
    psi += (actual - expected) * Math.log(actual / expected);
  }

  return round(psi);
}

export function rate(numerator, denominator) {
  return denominator > 0 ? round(numerator / denominator) : null;
}

export function mean(values) {
  const usable = values.filter((value) => Number.isFinite(value));

  if (usable.length === 0) {
    return null;
  }

  return round(usable.reduce((sum, value) => sum + value, 0) / usable.length);
}

// Share of complaints where the rule-based label and the shadow model's label differ.
// Pairs with a missing side are skipped, so they count toward neither the numerator nor the denominator.
export function disagreementRate(pairs) {
  const usable = pairs.filter((pair) => pair.ruleLabel && pair.mlLabel);
  const disagreements = usable.filter((pair) => pair.ruleLabel !== pair.mlLabel).length;

  return rate(disagreements, usable.length);
}

// Which thresholds a snapshot crosses. Too few samples means no alert at all, so a
// quiet day cannot page anyone. A metric that is null (nothing to measure) never trips.
export function findBreaches(snapshot, thresholds, minSamples) {
  const breaches = [];
  const judgeable = snapshot.sampleCount >= minSamples;
  const judgeableCalls = snapshot.aiCalls >= minSamples;

  const check = (metric, value, limit) => {
    if (value !== null && value !== undefined && value > limit) {
      breaches.push({ metric, value, threshold: limit });
    }
  };

  if (judgeableCalls) check("fallbackRate", snapshot.fallbackRate, thresholds.fallbackRate);
  if (judgeable) {
    check("ruleMlCategoryDisagreementRate", snapshot.ruleMlCategoryDisagreementRate, thresholds.disagreementRate);
    check("correctionRate", snapshot.correctionRate, thresholds.correctionRate);
    check("psiCategory", snapshot.psiCategory, thresholds.psi);
    check("psiSeverity", snapshot.psiSeverity, thresholds.psi);
  }

  return breaches;
}

export function countBy(items, pick) {
  const counts = {};

  for (const item of items) {
    const label = pick(item);
    if (label) {
      counts[label] = (counts[label] || 0) + 1;
    }
  }

  return counts;
}
