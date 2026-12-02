// Resolves JWT secrets from env. In production a missing or shared secret is a
// startup error: a refresh token signed with the access secret could be
// accepted wherever an access token is, so the two must differ.
export function getJwtSecrets(env = process.env) {
  const accessSecret = env.JWT_SECRET;
  const isProduction = env.NODE_ENV === "production";

  if (isProduction) {
    if (!accessSecret) {
      throw new Error("JWT_SECRET must be set in production");
    }

    if (!env.JWT_REFRESH_SECRET) {
      throw new Error("JWT_REFRESH_SECRET must be set in production");
    }

    if (env.JWT_REFRESH_SECRET === accessSecret) {
      throw new Error("JWT_REFRESH_SECRET must differ from JWT_SECRET in production");
    }
  }

  return {
    accessSecret,
    // Outside production the old fallback is kept so local setups keep working.
    refreshSecret: env.JWT_REFRESH_SECRET || accessSecret,
  };
}
