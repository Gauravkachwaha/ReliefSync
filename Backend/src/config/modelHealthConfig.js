function getPositiveIntegerEnv(name, defaultValue, maxValue) {
  const value = Number.parseInt(process.env[name], 10);

  if (!Number.isInteger(value) || value < 1) {
    return defaultValue;
  }

  return Math.min(value, maxValue);
}

// A rate threshold must be a fraction in (0, 1]. Anything else keeps the default.
function getRateEnv(name, defaultValue) {
  const value = Number.parseFloat(process.env[name]);

  if (!Number.isFinite(value) || value <= 0 || value > 1) {
    return defaultValue;
  }

  return value;
}

export function getModelHealthConfig() {
  return {
    enabled: String(process.env.MODEL_HEALTH_ENABLED ?? "true").trim().toLowerCase() === "true",

    // One check per day by default, covering the previous UTC day.
    sweepIntervalMs: getPositiveIntegerEnv(
      "MODEL_HEALTH_SWEEP_INTERVAL_MS",
      24 * 60 * 60 * 1000,
      7 * 24 * 60 * 60 * 1000,
    ),

    // Below this many samples a window is too small to judge, so it raises no alert.
    minSamples: getPositiveIntegerEnv("MODEL_HEALTH_MIN_SAMPLES", 30, 100000),

    sampleCap: getPositiveIntegerEnv("MODEL_HEALTH_SAMPLE_CAP", 5000, 50000),

    thresholds: {
      fallbackRate: getRateEnv("MODEL_HEALTH_MAX_FALLBACK_RATE", 0.3),
      disagreementRate: getRateEnv("MODEL_HEALTH_MAX_DISAGREEMENT_RATE", 0.4),
      correctionRate: getRateEnv("MODEL_HEALTH_MAX_CORRECTION_RATE", 0.3),
      // Above 0.25 is the usual "significant shift" cut-off for PSI.
      psi: getRateEnv("MODEL_HEALTH_MAX_PSI", 0.25),
    },
  };
}
