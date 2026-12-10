import "server-only";
import { q } from "./db";
import { RUN_TYPES, StravaRateLimitError, stravaGet } from "./strava";
import { histogramFromStreams } from "./physio";

type SummaryActivity = Record<string, any> & { id: number; sport_type?: string; type?: string };

const DETAIL_BUDGET_PER_RUN = 20; // detail + streams = 2 req each → stays well under 100 req / 15 min

export async function upsertAthlete(a: Record<string, any>) {
  await q(
    `INSERT INTO athletes (id, username, firstname, lastname, city, country, sex, weight_kg, profile_url, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,now())
     ON CONFLICT (id) DO UPDATE SET username=EXCLUDED.username, firstname=EXCLUDED.firstname,
       lastname=EXCLUDED.lastname, city=EXCLUDED.city, country=EXCLUDED.country, sex=EXCLUDED.sex,
       weight_kg=EXCLUDED.weight_kg, profile_url=EXCLUDED.profile_url, updated_at=now()`,
    [a.id, a.username ?? null, a.firstname ?? null, a.lastname ?? null, a.city ?? null, a.country ?? null,
     a.sex ?? null, a.weight || null, a.profile ?? null],
  );
}

async function upsertActivity(athleteId: number, a: SummaryActivity) {
  await q(
    `INSERT INTO activities (id, athlete_id, name, sport_type, workout_type, start_date, start_date_local, timezone,
       distance_m, moving_time_s, elapsed_time_s, total_elevation_gain, elev_high, elev_low, average_speed, max_speed,
       has_heartrate, average_heartrate, max_heartrate, average_cadence, calories, suffer_score, trainer, manual,
       device_name, gear_id, summary_polyline, raw, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,now())
     ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, sport_type=EXCLUDED.sport_type, workout_type=EXCLUDED.workout_type,
       distance_m=EXCLUDED.distance_m, moving_time_s=EXCLUDED.moving_time_s, elapsed_time_s=EXCLUDED.elapsed_time_s,
       total_elevation_gain=EXCLUDED.total_elevation_gain, elev_high=EXCLUDED.elev_high, elev_low=EXCLUDED.elev_low,
       average_speed=EXCLUDED.average_speed, max_speed=EXCLUDED.max_speed, has_heartrate=EXCLUDED.has_heartrate,
       average_heartrate=EXCLUDED.average_heartrate, max_heartrate=EXCLUDED.max_heartrate,
       average_cadence=EXCLUDED.average_cadence, calories=COALESCE(EXCLUDED.calories, activities.calories),
       suffer_score=EXCLUDED.suffer_score, trainer=EXCLUDED.trainer, manual=EXCLUDED.manual,
       device_name=COALESCE(EXCLUDED.device_name, activities.device_name), gear_id=EXCLUDED.gear_id,
       summary_polyline=EXCLUDED.summary_polyline, raw=activities.raw || EXCLUDED.raw, updated_at=now()`,
    [
      a.id, athleteId, a.name ?? null, a.sport_type ?? a.type, a.workout_type ?? null, a.start_date, a.start_date_local,
      a.timezone ?? null, a.distance ?? 0, a.moving_time ?? 0, a.elapsed_time ?? 0, a.total_elevation_gain ?? null,
      a.elev_high ?? null, a.elev_low ?? null, a.average_speed ?? null, a.max_speed ?? null, !!a.has_heartrate,
      a.average_heartrate ?? null, a.max_heartrate ?? null, a.average_cadence ?? null, a.calories ?? null,
      a.suffer_score ?? null, a.trainer ?? null, a.manual ?? null, a.device_name ?? null, a.gear_id ?? null,
      a.map?.summary_polyline ?? null, JSON.stringify(a),
    ],
  );
}

async function enrichActivity(athleteId: number, id: number) {
  // Detailed activity: calories, device, best efforts
  const d = await stravaGet<SummaryActivity>(athleteId, `/activities/${id}`, { include_all_efforts: "false" });
  await upsertActivity(athleteId, d);
  for (const e of d.best_efforts ?? []) {
    await q(
      `INSERT INTO best_efforts (id, activity_id, athlete_id, name, distance_m, elapsed_time_s, start_date, pr_rank)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (id) DO UPDATE SET elapsed_time_s=EXCLUDED.elapsed_time_s, pr_rank=EXCLUDED.pr_rank`,
      [e.id, id, athleteId, e.name, e.distance, e.elapsed_time, e.start_date, e.pr_rank ?? null],
    );
  }
  let hist: Record<string, number> | null = null;
  if (d.has_heartrate) {
    const s = await stravaGet<Record<string, { data: number[] }>>(athleteId, `/activities/${id}/streams`, {
      keys: "time,heartrate", key_by_type: "true",
    });
    if (s.time?.data && s.heartrate?.data) hist = histogramFromStreams(s.time.data, s.heartrate.data);
  }
  await q(`UPDATE activities SET hr_histogram=$2, streams_fetched_at=now() WHERE id=$1`, [id, hist ? JSON.stringify(hist) : null]);
}

export async function refreshZones(athleteId: number) {
  try {
    const z = await stravaGet<{ heart_rate?: { custom_zones: boolean; zones: { min: number; max: number }[] } }>(athleteId, "/athlete/zones");
    if (z.heart_rate?.zones?.length) {
      await q(`UPDATE athletes SET strava_hr_zones=$2 WHERE id=$1`, [athleteId, JSON.stringify(z.heart_rate.zones)]);
    }
  } catch { /* needs profile:read_all — optional */ }
}

export type SyncResult = { fetched: number; upserted: number; streams: number; status: string; message?: string };

export async function syncAthlete(athleteId: number, trigger: string): Promise<SyncResult> {
  const [run] = await q<{ id: number }>(`INSERT INTO sync_runs (athlete_id, trigger) VALUES ($1,$2) RETURNING id`, [athleteId, trigger]);
  const r: SyncResult = { fetched: 0, upserted: 0, streams: 0, status: "ok" };
  try {
    const [last] = await q<{ ts: string | null }>(
      `SELECT extract(epoch FROM max(start_date))::bigint AS ts FROM activities WHERE athlete_id=$1`, [athleteId]);
    // Overlap 3 days so edits to recent activities are picked up
    const after = last?.ts ? Number(last.ts) - 3 * 86400 : 0;
    for (let page = 1; page <= 50; page++) {
      const batch = await stravaGet<SummaryActivity[]>(athleteId, "/athlete/activities", { per_page: 200, page, after });
      r.fetched += batch.length;
      for (const a of batch) {
        if (!RUN_TYPES.has(a.sport_type ?? a.type ?? "")) continue;
        await upsertActivity(athleteId, a);
        r.upserted++;
      }
      if (batch.length < 200) break;
    }
    const pending = await q<{ id: string }>(
      `SELECT id FROM activities WHERE athlete_id=$1 AND streams_fetched_at IS NULL AND manual IS NOT TRUE
       ORDER BY start_date DESC LIMIT $2`, [athleteId, DETAIL_BUDGET_PER_RUN]);
    for (const p of pending) {
      await enrichActivity(athleteId, Number(p.id));
      r.streams++;
    }
  } catch (e) {
    r.status = e instanceof StravaRateLimitError ? "rate_limited" : "error";
    r.message = e instanceof Error ? e.message : String(e);
  }
  await q(`UPDATE sync_runs SET finished_at=now(), fetched=$2, upserted=$3, streams=$4, status=$5, message=$6 WHERE id=$1`,
    [run.id, r.fetched, r.upserted, r.streams, r.status, r.message ?? null]);
  return r;
}

export async function syncSingleActivity(athleteId: number, activityId: number) {
  const a = await stravaGet<SummaryActivity>(athleteId, `/activities/${activityId}`);
  if (!RUN_TYPES.has(a.sport_type ?? a.type ?? "")) return;
  await upsertActivity(athleteId, a);
  await enrichActivity(athleteId, activityId);
}
