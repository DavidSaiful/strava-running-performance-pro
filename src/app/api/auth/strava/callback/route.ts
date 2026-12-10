import { NextResponse, type NextRequest } from "next/server";
import { exchangeCode, saveTokens } from "@/lib/strava";
import { refreshZones, upsertAthlete } from "@/lib/sync";
import { createSession } from "@/lib/session";
import { safeEqual } from "@/lib/crypto";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const fail = (reason: string) => NextResponse.redirect(`${env.appUrl}/login?error=${encodeURIComponent(reason)}`);
  const state = url.searchParams.get("state") ?? "";
  const expected = req.cookies.get("rp_oauth_state")?.value ?? "";
  if (!state || !expected || !safeEqual(state, expected)) return fail("state");
  if (url.searchParams.get("error")) return fail("denied");
  const scope = url.searchParams.get("scope") ?? "";
  if (!scope.includes("activity:read")) return fail("scope");
  const code = url.searchParams.get("code");
  if (!code) return fail("code");
  try {
    const t = await exchangeCode(code);
    if (!t.athlete?.id) return fail("athlete");
    await upsertAthlete(t.athlete);
    await saveTokens(t.athlete.id, t, scope);
    await refreshZones(t.athlete.id);
    createSession(t.athlete.id);
    const res = NextResponse.redirect(`${env.appUrl}/?welcome=1`);
    res.cookies.delete("rp_oauth_state");
    return res;
  } catch (e) {
    console.error("oauth callback", e);
    return fail("exchange");
  }
}
