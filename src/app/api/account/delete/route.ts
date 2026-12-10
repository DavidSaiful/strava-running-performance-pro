import { NextResponse } from "next/server";
import { requireAthlete } from "@/lib/http";
import { revoke } from "@/lib/strava";
import { q } from "@/lib/db";
import { destroySession } from "@/lib/session";

export async function POST(req: Request) {
  const id = requireAthlete(req);
  if (id instanceof NextResponse) return id;
  await revoke(id);
  await q(`DELETE FROM athletes WHERE id=$1`, [id]);
  destroySession();
  return NextResponse.json({ ok: true });
}
