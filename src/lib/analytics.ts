// Pure analytics engine — derives every metric from real synced activities only.
import {
  type Physio, paceSecPerKm, trimpFromAverage, trimpFromHistogram, trimpNoHr, zoneSeconds,
} from "./physio";

export type Run = {
  id: number;
  name: string;
  dateLocal: string;           // ISO "YYYY-MM-DDTHH:mm:ss" local time
  distanceM: number;
  movingS: number;
  elevM: number | null;
  avgHr: number | null;
  maxHr: number | null;
  cadence: number | null;
  workoutType: number | null;  // 1 race, 2 long run, 3 workout
  sufferScore: number | null;
  hist: Record<string, number> | null;
};

export type BestEffort = { name: string; distanceM: number; timeS: number; date: string; activityId: number };

const DAY = 86_400_000;
const dayKey = (iso: string) => iso.slice(0, 10);
const toDate = (key: string) => new Date(`${key}T00:00:00Z`);
const addDays = (key: string, n: number) => new Date(toDate(key).getTime() + n * DAY).toISOString().slice(0, 10);
export function weekStart(key: string) {
  const d = toDate(key); const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(d.getTime() - dow * DAY).toISOString().slice(0, 10);
}
const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

export type RunLoad = Run & { load: number; loadSource: "hr-stream" | "relative-effort" | "hr-avg" | "estimated"; paceS: number | null; zones: number[] | null; hard: boolean };

export function enrich(runs: Run[], p: Physio): RunLoad[] {
  return runs.map((r) => {
    let load: number, loadSource: RunLoad["loadSource"];
    // Strava Relative Effort (HR-based, available for most runs) keeps load on one consistent scale.
    if (r.sufferScore != null && r.sufferScore > 0) { load = r.sufferScore; loadSource = "relative-effort"; }
    else if (r.hist && Object.keys(r.hist).length) { load = trimpFromHistogram(r.hist, p); loadSource = "hr-stream"; }
    else if (r.avgHr) { load = trimpFromAverage(r.avgHr, r.movingS, p); loadSource = "hr-avg"; }
    else { load = trimpNoHr(r.movingS, p); loadSource = "estimated"; }
    const zones = r.hist ? zoneSeconds(r.hist, p) : null;
    const tot = zones ? zones.reduce((a, b) => a + b, 0) : 0;
    const hiShare = zones && tot ? (zones[3] + zones[4]) / tot : 0;
    const rePerMin = r.sufferScore && r.movingS ? r.sufferScore / (r.movingS / 60) : 0;
    const hard = r.workoutType === 1 || r.workoutType === 3 || hiShare >= 0.15 || rePerMin >= 2.5 ||
      (!zones && !!r.avgHr && (r.avgHr - p.restingHr) / (p.maxHr - p.restingHr) >= 0.8);
    return { ...r, load, loadSource, paceS: paceSecPerKm(r.distanceM, r.movingS), zones, hard };
  });
}

export function computeAnalytics(rawRuns: Run[], efforts: BestEffort[], p: Physio, todayKey: string) {
  const runs = enrich(rawRuns, p).sort((a, b) => a.dateLocal.localeCompare(b.dateLocal));
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

  // ---------- Totals ----------
  const totalDist = sum(runs.map((r) => r.distanceM));
  const totalTime = sum(runs.map((r) => r.movingS));
  const hrRuns = runs.filter((r) => r.avgHr);
  const avgHr = hrRuns.length ? sum(hrRuns.map((r) => r.avgHr! * r.movingS)) / sum(hrRuns.map((r) => r.movingS)) : null;
  const paceEligible = runs.filter((r) => r.distanceM >= 3000 && r.paceS);
  const best = paceEligible.reduce<RunLoad | null>((b, r) => (!b || r.paceS! < b.paceS! ? r : b), null);
  const totals = {
    distanceKm: round(totalDist / 1000, 1),
    runs: runs.length,
    timeS: totalTime,
    elevationM: Math.round(sum(runs.map((r) => r.elevM ?? 0))),
    avgPaceS: totalDist ? totalTime / (totalDist / 1000) : null,
    bestPaceS: best?.paceS ?? null,
    bestPaceRun: best ? { id: best.id, name: best.name, date: dayKey(best.dateLocal), km: round(best.distanceM / 1000, 2) } : null,
    avgHr: avgHr ? Math.round(avgHr) : null,
    hrCoverage: runs.length ? hrRuns.length / runs.length : 0,
    firstDate: runs[0] ? dayKey(runs[0].dateLocal) : null,
    lastDate: runs.length ? dayKey(runs[runs.length - 1].dateLocal) : null,
  };

  // ---------- Daily load series → ATL / CTL / TSB ----------
  const dailyLoad = new Map<string, number>();
  for (const r of runs) dailyLoad.set(dayKey(r.dateLocal), (dailyLoad.get(dayKey(r.dateLocal)) ?? 0) + r.load);
  const series: { date: string; load: number; atl: number; ctl: number; tsb: number }[] = [];
  if (runs.length) {
    let atl = 0, ctl = 0;
    const ka = 1 - Math.exp(-1 / 7), kc = 1 - Math.exp(-1 / 42);
    for (let d = dayKey(runs[0].dateLocal); d <= todayKey; d = addDays(d, 1)) {
      const l = dailyLoad.get(d) ?? 0;
      const tsb = ctl - atl; // form = yesterday's fitness − fatigue
      atl += (l - atl) * ka; ctl += (l - ctl) * kc;
      series.push({ date: d, load: round(l), atl: round(atl), ctl: round(ctl), tsb: round(tsb) });
    }
  }
  const lastN = (n: number) => series.slice(-n);
  const acute = sum(lastN(7).map((s) => s.load));
  const chronicWeekly = sum(lastN(28).map((s) => s.load)) / 4;
  const acwr = chronicWeekly > 0 ? acute / chronicWeekly : null;
  const last7 = lastN(7).map((s) => s.load);
  const mean7 = sum(last7) / 7;
  const sd7 = Math.sqrt(sum(last7.map((x) => (x - mean7) ** 2)) / 7);
  const monotony = sd7 > 0 ? mean7 / sd7 : null;
  const cur = series[series.length - 1];

  // ---------- Weekly & monthly ----------
  const weeks: { week: string; km: number; runs: number; timeS: number; load: number; longestKm: number; avgPaceS: number | null; hard: number }[] = [];
  const thisWeek = weekStart(todayKey);
  for (let i = 25; i >= 0; i--) {
    const ws = addDays(thisWeek, -7 * i), we = addDays(ws, 7);
    const wr = runs.filter((r) => dayKey(r.dateLocal) >= ws && dayKey(r.dateLocal) < we);
    const d = sum(wr.map((r) => r.distanceM)), t = sum(wr.map((r) => r.movingS));
    weeks.push({
      week: ws, km: round(d / 1000), runs: wr.length, timeS: t, load: Math.round(sum(wr.map((r) => r.load))),
      longestKm: round(Math.max(0, ...wr.map((r) => r.distanceM)) / 1000), avgPaceS: d ? t / (d / 1000) : null,
      hard: wr.filter((r) => r.hard).length,
    });
  }
  const months: { month: string; km: number; runs: number }[] = [];
  const [ty, tm] = todayKey.split("-").map(Number);
  for (let i = 11; i >= 0; i--) {
    const dt = new Date(Date.UTC(ty, tm - 1 - i, 1));
    const key = dt.toISOString().slice(0, 7);
    const mr = runs.filter((r) => r.dateLocal.startsWith(key));
    months.push({ month: key, km: round(sum(mr.map((r) => r.distanceM)) / 1000), runs: mr.length });
  }

  // ---------- Pace progression & aerobic efficiency ----------
  const since180 = addDays(todayKey, -180);
  const recent = runs.filter((r) => dayKey(r.dateLocal) >= since180 && r.paceS && r.distanceM >= 1000);
  const paceProgression = recent.map((r, i) => {
    const win = recent.slice(Math.max(0, i - 4), i + 1);
    const avg = sum(win.map((w) => w.paceS!)) / win.length;
    const speedMpm = r.distanceM / (r.movingS / 60);
    return {
      date: dayKey(r.dateLocal), id: r.id, name: r.name, km: round(r.distanceM / 1000, 2),
      paceS: Math.round(r.paceS!), rollingPaceS: Math.round(avg), avgHr: r.avgHr,
      efficiency: r.avgHr ? round(speedMpm / r.avgHr, 3) : null, // metres per minute per heartbeat
    };
  });

  // ---------- HR zones ----------
  const zoneTotals = (since: string) => {
    const z = [0, 0, 0, 0, 0];
    for (const r of runs) if (r.zones && dayKey(r.dateLocal) >= since) r.zones.forEach((s, i) => (z[i] += s));
    return z;
  };
  const hrZones = {
    last28: zoneTotals(addDays(todayKey, -27)),
    last90: zoneTotals(addDays(todayKey, -89)),
    all: zoneTotals("0000-00-00"),
    runsWithStream: runs.filter((r) => r.zones).length,
  };

  // ---------- Consistency (0–100) over last 12 weeks ----------
  const w12 = weeks.slice(-13, -1).length === 12 ? weeks.slice(-13, -1) : weeks.slice(-12);
  const activeWeeks = w12.filter((w) => w.runs >= 2).length;
  const kms = w12.map((w) => w.km);
  const meanKm = sum(kms) / 12;
  const cv = meanKm > 0 ? Math.sqrt(sum(kms.map((k) => (k - meanKm) ** 2)) / 12) / meanKm : 1;
  const freq4 = sum(weeks.slice(-5, -1).map((w) => w.runs)) / 4;
  const consistency = {
    score: Math.round((activeWeeks / 12) * 50 + Math.max(0, 1 - cv) * 30 + Math.min(freq4 / 3, 1) * 20),
    activeWeeks, cv: round(cv, 2), runsPerWeek4: round(freq4, 1),
  };

  // ---------- Recovery ----------
  const lastHard = [...runs].reverse().find((r) => r.hard);
  const daysSinceHard = lastHard ? Math.round((toDate(todayKey).getTime() - toDate(dayKey(lastHard.dateLocal)).getTime()) / DAY) : null;
  const lastRun = runs[runs.length - 1];
  const daysSinceRun = lastRun ? Math.round((toDate(todayKey).getTime() - toDate(dayKey(lastRun.dateLocal)).getTime()) / DAY) : null;
  const acwrZone = acwr == null ? "unknown" : acwr < 0.8 ? "low" : acwr <= 1.3 ? "optimal" : acwr <= 1.5 ? "caution" : "high";
  const tsb = cur?.tsb ?? 0;
  const recovery = {
    atl: cur?.atl ?? 0, ctl: cur?.ctl ?? 0, tsb,
    form: tsb > 15 ? "fresh" : tsb >= -10 ? "neutral" : tsb >= -25 ? "productive-fatigue" : "overreaching",
    acwr: acwr != null ? round(acwr, 2) : null, acwrZone,
    monotony: monotony != null ? round(monotony, 2) : null,
    strain: monotony != null ? Math.round(acute * monotony) : null,
    daysSinceHard, daysSinceRun,
    hardLast7: runs.filter((r) => r.hard && dayKey(r.dateLocal) > addDays(todayKey, -7)).length,
    loadSources: {
      relativeEffort: runs.filter((r) => r.loadSource === "relative-effort").length,
      stream: runs.filter((r) => r.loadSource === "hr-stream").length,
      avg: runs.filter((r) => r.loadSource === "hr-avg").length,
      estimated: runs.filter((r) => r.loadSource === "estimated").length,
    },
  };

  // ---------- Best efforts (Strava) ----------
  const bestEfforts: Record<string, BestEffort> = {};
  for (const e of efforts) if (!bestEfforts[e.name] || e.timeS < bestEfforts[e.name].timeS) bestEfforts[e.name] = e;

  return {
    totals, weeks, months, series: series.slice(-180), paceProgression, hrZones, consistency, recovery,
    bestEfforts: Object.values(bestEfforts).sort((a, b) => a.distanceM - b.distanceM),
    longRuns: weeks.slice(-16).map((w) => ({ week: w.week, longestKm: w.longestKm })),
    recentRuns: runs.slice(-15).reverse().map((r) => ({
      id: r.id, name: r.name, date: r.dateLocal, km: round(r.distanceM / 1000, 2), movingS: r.movingS,
      paceS: r.paceS, avgHr: r.avgHr, elevM: r.elevM, load: Math.round(r.load), loadSource: r.loadSource, hard: r.hard,
    })),
    runsEnriched: runs,
  };
}

export type Analytics = ReturnType<typeof computeAnalytics>;
