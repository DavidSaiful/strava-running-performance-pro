import "server-only";
import { q } from "./db";
import { computeAnalytics, type BestEffort, type Run } from "./analytics";
import { buildPlan } from "./coach";
import type { Physio } from "./physio";

export type AthleteRow = {
  id: string; firstname: string | null; lastname: string | null; city: string | null; profile_url: string | null;
  sex: string | null; resting_hr: number | null; max_hr: number | null; hr_zone_method: string;
  strava_hr_zones: { min: number; max: number }[] | null;
};

export async function getAthlete(id: number) {
  const [a] = await q<AthleteRow>(`SELECT * FROM athletes WHERE id=$1`, [id]);
  return a ?? null;
}

function todayIn(tz: string) {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date()); }
  catch { return new Date().toISOString().slice(0, 10); }
}

export async function loadDashboard(athleteId: number) {
  const athlete = await getAthlete(athleteId);
  if (!athlete) return null;
  const rows = await q<any>(
    `SELECT id, name, start_date_local, timezone, distance_m, moving_time_s, total_elevation_gain, average_heartrate,
            max_heartrate, average_cadence, workout_type, suffer_score, hr_histogram
       FROM activities WHERE athlete_id=$1 ORDER BY start_date ASC`, [athleteId]);
  const effortsRows = await q<any>(
    `SELECT name, distance_m, elapsed_time_s, start_date, activity_id FROM best_efforts WHERE athlete_id=$1`, [athleteId]);
  const [lastSync] = await q<any>(
    `SELECT trigger, started_at, finished_at, status, message, upserted, streams FROM sync_runs WHERE athlete_id=$1 ORDER BY started_at DESC LIMIT 1`, [athleteId]);
  const [pending] = await q<{ n: string }>(
    `SELECT count(*) n FROM activities WHERE athlete_id=$1 AND streams_fetched_at IS NULL AND manual IS NOT TRUE`, [athleteId]);

  const runs: Run[] = rows.map((r) => ({
    id: Number(r.id), name: r.name ?? "Run",
    dateLocal: new Date(r.start_date_local).toISOString().slice(0, 19),
    distanceM: Number(r.distance_m), movingS: Number(r.moving_time_s),
    elevM: r.total_elevation_gain != null ? Number(r.total_elevation_gain) : null,
    avgHr: r.average_heartrate != null ? Number(r.average_heartrate) : null,
    maxHr: r.max_heartrate != null ? Number(r.max_heartrate) : null,
    cadence: r.average_cadence != null ? Number(r.average_cadence) * 2 : null, // Strava run cadence = strides/min → spm
    workoutType: r.workout_type, sufferScore: r.suffer_score != null ? Number(r.suffer_score) : null,
    hist: r.hr_histogram ?? null,
  }));
  const efforts: BestEffort[] = effortsRows.map((e) => ({
    name: e.name, distanceM: Number(e.distance_m), timeS: Number(e.elapsed_time_s),
    date: new Date(e.start_date).toISOString(), activityId: Number(e.activity_id),
  }));

  // Physiology: user settings first; otherwise derived from data and flagged.
  const flags: string[] = [];
  const observedMax = runs.map((r) => r.maxHr ?? 0).filter(Boolean).sort((a, b) => b - a);
  let maxHr = athlete.max_hr ?? null;
  if (!maxHr && observedMax.length >= 2) { maxHr = Math.round(observedMax[1]); flags.push(`Max HR diambil dari data (${maxHr} bpm, nilai tertinggi ke-2). Atur di Pengaturan untuk akurasi.`); }
  if (!maxHr) { maxHr = 190; flags.push("Max HR belum diketahui — sementara 190 bpm. Isi di Pengaturan."); }
  let restingHr = athlete.resting_hr ?? null;
  if (!restingHr) { restingHr = 60; flags.push("Resting HR belum diisi — sementara 60 bpm. Isi di Pengaturan."); }
  const method = (athlete.hr_zone_method as Physio["method"]) || "hrr";
  const physio: Physio = {
    restingHr, maxHr, sex: athlete.sex === "F" ? "F" : "M", method,
    stravaZones: athlete.strava_hr_zones,
  };
  if (method === "strava" && !athlete.strava_hr_zones) flags.push("Zona HR Strava tidak tersedia — memakai metode HRR.");

  const tzRaw = rows.length ? String(rows[rows.length - 1].timezone ?? "") : "";
  const tz = tzRaw.split(" ").pop() || process.env.APP_TIMEZONE || "Asia/Jakarta";
  const today = todayIn(tz);
  const analytics = computeAnalytics(runs, efforts, physio, today);
  const coach = buildPlan(analytics, efforts, physio, today);
  const { runsEnriched, ...publicAnalytics } = analytics;
  void runsEnriched;
  return {
    athlete: { id: athleteId, name: [athlete.firstname, athlete.lastname].filter(Boolean).join(" "), city: athlete.city, avatar: athlete.profile_url },
    physio, flags, today, tz, analytics: publicAnalytics, coach, lastSync: lastSync ?? null,
    pendingDetails: Number(pending?.n ?? 0),
  };
}

export type Dashboard = NonNullable<Awaited<ReturnType<typeof loadDashboard>>>;
