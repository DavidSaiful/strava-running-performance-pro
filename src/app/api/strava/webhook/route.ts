import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { q } from "@/lib/db";
import { syncSingleActivity } from "@/lib/sync";

export const dynamic = "force-dynamic";

// Subscription validation (GET) — https://developers.strava.com/docs/webhooks/
export async function GET(req: Request) {
  const u = new URL(req.url);
  if (u.searchParams.get("hub.mode") === "subscribe" && u.searchParams.get("hub.verify_token") === env.webhookVerifyToken) {
    return NextResponse.json({ "hub.challenge": u.searchParams.get("hub.challenge") });
  }
  return NextResponse.json({ error: "forbidden" }, { status: 403 });
}

// Events (POST). Must answer within 2 s, so work runs after responding.
export async function POST(req: Request) {
  const ev = await req.json().catch(() => null) as null | {
    object_type: string; object_id: number; aspect_type: string; owner_id: number; subscription_id: number;
    updates?: Record<string, string>;
  };
  if (!ev) return NextResponse.json({ ok: false }, { status: 400 });
  const known = await q(`SELECT 1 FROM strava_tokens WHERE athlete_id=$1`, [ev.owner_id]);
  if (!known.length) return NextResponse.json({ ok: true });
  void (async () => {
    try {
      if (ev.object_type === "activity") {
        if (ev.aspect_type === "delete") await q(`DELETE FROM activities WHERE id=$1 AND athlete_id=$2`, [ev.object_id, ev.owner_id]);
        else await syncSingleActivity(ev.owner_id, ev.object_id);
      } else if (ev.object_type === "athlete" && ev.updates?.authorized === "false") {
        await q(`DELETE FROM athletes WHERE id=$1`, [ev.owner_id]); // cascades tokens & activities
      }
    } catch (e) { console.error("webhook", e); }
  })();
  return NextResponse.json({ ok: true });
}
