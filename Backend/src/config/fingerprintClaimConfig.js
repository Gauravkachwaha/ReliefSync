function getPositiveIntegerEnv(name, defaultValue, maxValue) {
  const value = Number.parseInt(process.env[name], 10);

  if (!Number.isInteger(value) || value < 1) {
    return defaultValue;
  }

  return Math.min(value, maxValue);
}

export function getFingerprintClaimConfig() {
  return {
    // How long a request that lost the duplicate claim waits for the winning
    // request to finish writing its complaint before treating the claim as
    // abandoned. Screening calls the AI service, so the winner needs time.
    ownerWaitMs: getPositiveIntegerEnv("FINGERPRINT_CLAIM_WAIT_MS", 5000, 30000),

    ownerPollIntervalMs: getPositiveIntegerEnv(
      "FINGERPRINT_CLAIM_POLL_INTERVAL_MS",
      100,
      2000,
    ),
  };
}
