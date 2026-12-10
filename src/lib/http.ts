import "server-only";
import { NextResponse } from "next/server";
import { env } from "./env";
import { getSessionAthleteId } from "./session";

/** Same-origin check for state-changing requests (defence in depth on top of SameSite=Lax). */
export function checkOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try { return new URL(origin).host === new URL(env.appUrl).host; } catch { return false; }
}

export function requireAthlete(req: Request): number | NextResponse {
  if (!checkOrigin(req)) return NextResponse.json({ error: "bad origin" }, { status: 403 });
  const id = getSessionAthleteId();
  if (!id) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return id;
}
