import { NextResponse } from "next/server";
import { requireAthlete } from "@/lib/http";
import { q } from "@/lib/db";

export async function POST(req: Request) {
  const id = requireAthlete(req);
  if (id instanceof NextResponse) return id;
  const b = await req.json().catch(() => ({}));
  const rest = b.restingHr === "" || b.restingHr == null ? null : Number(b.restingHr);
  const max = b.maxHr === "" || b.maxHr == null ? null : Number(b.maxHr);
  const method = ["hrr", "max", "strava"].includes(b.method) ? b.method : "hrr";
  if (rest != null && (!Number.isInteger(rest) || rest < 30 || rest > 110)) return NextResponse.json({ error: "Resting HR 30–110" }, { status: 400 });
  if (max != null && (!Number.isInteger(max) || max < 120 || max > 230)) return NextResponse.json({ error: "Max HR 120–230" }, { status: 400 });
  if (rest != null && max != null && max - rest < 40) return NextResponse.json({ error: "Max HR harus jauh di atas resting HR" }, { status: 400 });
  await q(`UPDATE athletes SET resting_hr=$2, max_hr=$3, hr_zone_method=$4, updated_at=now() WHERE id=$1`, [id, rest, max, method]);
  return NextResponse.json({ ok: true });
}
