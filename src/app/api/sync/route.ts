import { NextResponse } from "next/server";
import { requireAthlete } from "@/lib/http";
import { syncAthlete } from "@/lib/sync";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const id = requireAthlete(req);
  if (id instanceof NextResponse) return id;
  const [recent] = await q<{ n: string }>(
    `SELECT count(*) n FROM sync_runs WHERE athlete_id=$1 AND started_at > now() - interval '45 seconds'`, [id]);
  if (Number(recent.n) > 0) return NextResponse.json({ error: "Tunggu sebentar sebelum sync lagi." }, { status: 429 });
  const result = await syncAthlete(id, "manual");
  return NextResponse.json(result, { status: result.status === "error" ? 502 : 200 });
}
