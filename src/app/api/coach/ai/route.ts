import { NextResponse } from "next/server";
import { requireAthlete } from "@/lib/http";
import { loadDashboard } from "@/lib/data";
import { generateReport } from "@/lib/ai";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const id = requireAthlete(req);
  if (id instanceof NextResponse) return id;
  const [recent] = await q<{ n: string }>(
    `SELECT count(*) n FROM coach_reports WHERE athlete_id=$1 AND created_at > now() - interval '10 minutes'`, [id]);
  if (Number(recent.n) >= 3) return NextResponse.json({ error: "Batas 3 analisis AI per 10 menit." }, { status: 429 });
  const d = await loadDashboard(id);
  if (!d) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (!d.analytics.totals.runs) return NextResponse.json({ error: "Belum ada data lari. Sync dulu." }, { status: 400 });
  try {
    return NextResponse.json({ content: await generateReport(d) });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "AI error" }, { status: 502 });
  }
}
