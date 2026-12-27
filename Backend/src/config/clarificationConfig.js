function getPositiveIntegerEnv(name, defaultValue, maxValue) {
  const value = Number.parseInt(process.env[name], 10);

  if (!Number.isInteger(value) || value < 1) {
    return defaultValue;
  }

  return Math.min(value, maxValue);
}

export function getClarificationConfig() {
  return {
    maxRounds: getPositiveIntegerEnv("CLARIFICATION_MAX_ROUNDS", 3, 10),
  };
}
