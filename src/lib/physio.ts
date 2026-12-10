// Pure physiology helpers — no server deps, unit-tested.

export type Physio = {
  restingHr: number;
  maxHr: number;
  sex: "M" | "F";
  method: "hrr" | "max" | "strava";
  stravaZones?: { min: number; max: number }[] | null;
};

export const ZONE_NAMES = ["Z1 Recovery", "Z2 Endurance", "Z3 Tempo", "Z4 Threshold", "Z5 VO2max"];

/** Returns lower bpm bound of zones 2..5 (zone 1 = everything below Z2). */
export function zoneBounds(p: Physio): number[] {
  if (p.method === "strava" && p.stravaZones && p.stravaZones.length === 5) {
    return p.stravaZones.slice(1).map((z) => z.min);
  }
  const pct = [0.6, 0.7, 0.8, 0.9];
  if (p.method === "max") return pct.map((x) => Math.round(p.maxHr * x));
  const hrr = p.maxHr - p.restingHr;
  return pct.map((x) => Math.round(p.restingHr + hrr * x));
}

export function zoneOf(bpm: number, bounds: number[]): number {
  let z = 0;
  for (let i = 0; i < bounds.length; i++) if (bpm >= bounds[i]) z = i + 1;
  return z; // 0..4
}

/** Build {bpm: seconds} from Strava time & heartrate streams. Gaps > 30 s (pauses) are capped. */
export function histogramFromStreams(time: number[], hr: number[]): Record<string, number> {
  const h: Record<string, number> = {};
  for (let i = 1; i < Math.min(time.length, hr.length); i++) {
    const dt = Math.min(Math.max(time[i] - time[i - 1], 0), 30);
    const b = Math.round(hr[i]);
    if (!b || dt === 0) continue;
    h[b] = (h[b] || 0) + dt;
  }
  return h;
}

export function zoneSeconds(hist: Record<string, number>, p: Physio): number[] {
  const bounds = zoneBounds(p);
  const out = [0, 0, 0, 0, 0];
  for (const [bpm, s] of Object.entries(hist)) out[zoneOf(Number(bpm), bounds)] += s;
  return out;
}

/** Banister TRIMP. */
function trimpFactor(hrr: number, sex: "M" | "F") {
  const r = Math.min(Math.max(hrr, 0), 1);
  return sex === "F" ? r * 0.86 * Math.exp(1.67 * r) : r * 0.64 * Math.exp(1.92 * r);
}

export function trimpFromHistogram(hist: Record<string, number>, p: Physio): number {
  let t = 0;
  for (const [bpm, s] of Object.entries(hist)) {
    const r = (Number(bpm) - p.restingHr) / (p.maxHr - p.restingHr);
    t += (s / 60) * trimpFactor(r, p.sex);
  }
  return t;
}

export function trimpFromAverage(avgHr: number, movingSec: number, p: Physio): number {
  const r = (avgHr - p.restingHr) / (p.maxHr - p.restingHr);
  return (movingSec / 60) * trimpFactor(r, p.sex);
}

/** Load estimate for runs without HR: assumes easy (≈65% HRR) effort. Flagged as estimated in UI. */
export function trimpNoHr(movingSec: number, p: Physio): number {
  return (movingSec / 60) * trimpFactor(0.65, p.sex);
}

export function paceSecPerKm(distanceM: number, movingSec: number): number | null {
  if (distanceM < 100 || movingSec <= 0) return null;
  return movingSec / (distanceM / 1000);
}

export function fmtPace(sec: number | null | undefined): string {
  if (!sec || !Number.isFinite(sec)) return "–";
  const m = Math.floor(sec / 60), s = Math.round(sec % 60);
  return s === 60 ? `${m + 1}:00` : `${m}:${String(s).padStart(2, "0")}`;
}

export function fmtDuration(sec: number): string {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return h ? `${h}j ${m}m` : `${m}m ${Math.round(sec % 60)}d`;
}
export const ZONE_COLORS = ["#64748b", "#22d3ee", "#c6f432", "#fbbf24", "#fb7185"];
