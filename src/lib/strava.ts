import "server-only";
import { env } from "./env";
import { q } from "./db";
import { decrypt, encrypt } from "./crypto";

const API = "https://www.strava.com/api/v3";
export const RUN_TYPES = new Set(["Run", "TrailRun", "VirtualRun"]);
export const OAUTH_SCOPE = "read,activity:read_all,profile:read_all";

export class StravaRateLimitError extends Error {}
export class StravaAuthError extends Error {}

export function authorizeUrl(state: string): string {
  const p = new URLSearchParams({
    client_id: env.stravaClientId,
    redirect_uri: `${env.appUrl}/api/auth/strava/callback`,
    response_type: "code",
    approval_prompt: "auto",
    scope: OAUTH_SCOPE,
    state,
  });
  return `https://www.strava.com/oauth/authorize?${p}`;
}

type TokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  athlete?: Record<string, unknown> & { id: number };
};

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.stravaClientId,
      client_secret: env.stravaClientSecret,
      ...body,
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new StravaAuthError(`Strava token endpoint ${res.status}`);
  return res.json();
}

export const exchangeCode = (code: string) => tokenRequest({ code, grant_type: "authorization_code" });

export async function saveTokens(athleteId: number, t: TokenResponse, scope?: string) {
  await q(
    `INSERT INTO strava_tokens (athlete_id, access_token_enc, refresh_token_enc, expires_at, scope, updated_at)
     VALUES ($1,$2,$3,to_timestamp($4),$5,now())
     ON CONFLICT (athlete_id) DO UPDATE SET access_token_enc=EXCLUDED.access_token_enc,
       refresh_token_enc=EXCLUDED.refresh_token_enc, expires_at=EXCLUDED.expires_at,
       scope=COALESCE(EXCLUDED.scope, strava_tokens.scope), updated_at=now()`,
    [athleteId, encrypt(t.access_token), encrypt(t.refresh_token), t.expires_at, scope ?? null],
  );
}

/** Returns a valid access token, refreshing it server-side when < 5 min remain. */
export async function getAccessToken(athleteId: number): Promise<string> {
  const rows = await q<{ access_token_enc: string; refresh_token_enc: string; expires_at: Date }>(
    `SELECT access_token_enc, refresh_token_enc, expires_at FROM strava_tokens WHERE athlete_id=$1`,
    [athleteId],
  );
  if (!rows[0]) throw new StravaAuthError("No Strava tokens for athlete — reconnect required");
  const row = rows[0];
  if (new Date(row.expires_at).getTime() - Date.now() > 5 * 60_000) return decrypt(row.access_token_enc);
  const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: decrypt(row.refresh_token_enc) });
  await saveTokens(athleteId, t);
  return t.access_token;
}

export async function stravaGet<T>(athleteId: number, path: string, params: Record<string, string | number> = {}): Promise<T> {
  const token = await getAccessToken(athleteId);
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  const res = await fetch(`${API}${path}${qs.size ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (res.status === 429) throw new StravaRateLimitError("Strava rate limit reached");
  if (res.status === 401) throw new StravaAuthError("Strava rejected token (401)");
  if (!res.ok) throw new Error(`Strava ${path} → ${res.status}`);
  return res.json() as Promise<T>;
}

export async function revoke(athleteId: number) {
  try {
    const token = await getAccessToken(athleteId);
    await fetch("https://www.strava.com/oauth/deauthorize", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch { /* ignore */ }
}
