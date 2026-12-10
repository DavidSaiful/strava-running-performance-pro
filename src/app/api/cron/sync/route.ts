import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/crypto";
import { q } from "@/lib/db";
import { syncAthlete } from "@/lib/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function handle(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!safeEqual(auth, `Bearer ${env.cronSecret}`)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const athletes = await q<{ athlete_id: string }>(`SELECT athlete_id FROM strava_tokens`);
  const results = [];
  for (const a of athletes) results.push({ athlete: a.athlete_id, ...(await syncAthlete(Number(a.athlete_id), "cron")) });
  return NextResponse.json({ results });
}
export const GET = handle;
export const POST = handle;
