import "server-only";

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required environment variable: ${name}`);
  return v;
}

export const env = {
  get appUrl() { return req("APP_URL").replace(/\/$/, ""); },
  get stravaClientId() { return req("STRAVA_CLIENT_ID"); },
  get stravaClientSecret() { return req("STRAVA_CLIENT_SECRET"); },
  get webhookVerifyToken() { return req("STRAVA_WEBHOOK_VERIFY_TOKEN"); },
  get databaseUrl() { return req("DATABASE_URL"); },
  get sessionSecret() { return req("SESSION_SECRET"); },
  get tokenKey() { return req("TOKEN_ENCRYPTION_KEY"); },
  get cronSecret() { return req("CRON_SECRET"); },
  get anthropicKey() { return process.env.ANTHROPIC_API_KEY || ""; },
  get anthropicModel() { return process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5"; },
};
