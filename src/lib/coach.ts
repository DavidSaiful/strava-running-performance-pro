// Rule-based adaptive coach. Every recommendation is derived from the athlete's own analytics.
import type { Analytics, BestEffort } from "./analytics";
import { type Physio, zoneBounds, fmtPace } from "./physio";

export type SessionType = "rest" | "recovery" | "easy" | "long" | "tempo" | "intervals" | "strides";
export type PlanDay = {
  date: string; dow: string; week: number; type: SessionType; title: string;
  distanceKm: number; detail: string; paceTarget: string; hrTarget: string;
};

const DOW = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const DAY = 86_400_000;
const addDays = (k: string, n: number) => new Date(new Date(`${k}T00:00:00Z`).getTime() + n * DAY).toISOString().slice(0, 10);
const dowIdx = (k: string) => (new Date(`${k}T00:00:00Z`).getUTCDay() + 6) % 7;
const r1 = (n: number) => Math.round(n * 2) / 2; // nearest 0.5 km

/** Weekly templates by run frequency (index 0 = Monday). */
const TEMPLATES: Record<number, SessionType[]> = {
  3: ["rest", "easy", "rest", "intervals", "rest", "rest", "long"],
  4: ["rest", "easy", "rest", "intervals", "rest", "easy", "long"],
  5: ["rest", "easy", "easy", "intervals", "rest", "easy", "long"],
  6: ["recovery", "easy", "tempo", "easy", "rest", "intervals", "long"],
};

/** Reference 5K-equivalent pace (s/km) from the athlete's real data, via Riegel (t2 = t1·(d2/d1)^1.06). */
export function reference5kPace(efforts: BestEffort[], a: Analytics, todayKey: string): { paceS: number; source: string } | null {
  const since = addDays(todayKey, -120);
  const cands = efforts.filter((e) => e.date.slice(0, 10) >= since && e.distanceM >= 1600)
    .map((e) => ({ t5: e.timeS * Math.pow(5000 / e.distanceM, 1.06), e }));
  if (cands.length) {
    const b = cands.reduce((x, y) => (y.t5 < x.t5 ? y : x));
    return { paceS: b.t5 / 5, source: `best effort ${b.e.name} (${b.e.date.slice(0, 10)})` };
  }
  const pts = a.paceProgression.filter((p) => p.km >= 3);
  if (pts.length >= 3) {
    const sorted = pts.map((p) => p.paceS).sort((x, y) => x - y);
    const p10 = sorted[Math.floor(sorted.length * 0.1)];
    return { paceS: p10 * 0.97, source: "persentil-10 pace lari ≥3 km (120 hari)" };
  }
  return null;
}

export function readiness(a: Analytics) {
  const r = a.recovery;
  let score = 70;
  const notes: string[] = [];
  if (r.tsb > 15) { score += 10; notes.push("Form segar (TSB positif)."); }
  else if (r.tsb < -25) { score -= 30; notes.push("Kelelahan akumulatif tinggi (TSB < −25)."); }
  else if (r.tsb < -10) { score -= 10; notes.push("Kelelahan produktif — tubuh sedang beradaptasi."); }
  if (r.acwrZone === "high") { score -= 25; notes.push(`ACWR ${r.acwr} > 1,5: lonjakan beban, risiko cedera naik.`); }
  else if (r.acwrZone === "caution") { score -= 10; notes.push(`ACWR ${r.acwr} di zona waspada (1,3–1,5).`); }
  else if (r.acwrZone === "low" && a.totals.runs > 0) notes.push(`ACWR ${r.acwr} < 0,8: beban turun dibanding 4 minggu terakhir.`);
  if (r.daysSinceHard != null && r.daysSinceHard < 2) { score -= 15; notes.push("Sesi berat < 48 jam lalu."); }
  if (r.monotony != null && r.monotony > 2) { score -= 10; notes.push(`Monotoni ${r.monotony} > 2: variasikan beban harian.`); }
  if (r.hardLast7 >= 3) { score -= 10; notes.push("≥3 sesi berat dalam 7 hari."); }
  return { score: Math.max(0, Math.min(100, score)), notes };
}

export function buildPlan(a: Analytics, efforts: BestEffort[], p: Physio, todayKey: string) {
  const r = a.recovery;
  const ready = readiness(a);
  const bounds = zoneBounds(p); // lower bounds Z2..Z5
  const hr = {
    recovery: `< ${bounds[0]} bpm (Z1)`,
    easy: `${bounds[0]}–${bounds[1] - 1} bpm (Z2)`,
    tempo: `${bounds[1]}–${bounds[2] - 1} bpm (Z3)`,
    threshold: `${bounds[2]}–${bounds[3] - 1} bpm (Z4)`,
    vo2: `≥ ${bounds[2]} bpm (Z4–Z5)`,
  };
  const ref = reference5kPace(efforts, a, todayKey);
  const pace = (mult: number) => (ref ? `${fmtPace(ref.paceS * mult)}/km` : "berdasarkan HR");
  const paces = {
    recovery: pace(1.4), easy: ref ? `${fmtPace(ref.paceS * 1.25)}–${fmtPace(ref.paceS * 1.35)}/km` : "berdasarkan HR",
    long: ref ? `${fmtPace(ref.paceS * 1.25)}–${fmtPace(ref.paceS * 1.38)}/km` : "berdasarkan HR",
    tempo: pace(1.08), intervals: pace(0.98),
  };

  // Baseline from the last 4 complete weeks
  const last4 = a.weeks.slice(-5, -1);
  const avgKm = last4.reduce((s, w) => s + w.km, 0) / 4;
  const freq = Math.round(last4.reduce((s, w) => s + w.runs, 0) / 4);
  const recentLong = Math.max(0, ...a.weeks.slice(-5).map((w) => w.longestKm));
  const detrained = r.daysSinceRun == null || r.daysSinceRun > 14;

  let base = Math.max(avgKm, 10);
  if (detrained) base = Math.max(avgKm * 0.6, 8);
  const days = Math.min(6, Math.max(3, freq || 3));
  const weekMult = [1.0, 1.08, 1.15, 0.8, 1.1];
  if (r.acwrZone === "high" || r.form === "overreaching") weekMult[0] = 0.8;
  else if (r.acwrZone === "caution") weekMult[0] = 0.9;
  const qualityAllowed = !detrained && a.consistency.activeWeeks >= 4;

  const plan: PlanDay[] = [];
  const reasons: string[] = [];
  reasons.push(`Basis volume: ${avgKm.toFixed(1)} km/minggu (rata-rata 4 minggu lengkap terakhir), ${freq || 0} lari/minggu.`);
  if (detrained) reasons.push("Tidak ada lari >14 hari: program dimulai ulang di ~60% volume sebelumnya, tanpa sesi intensitas.");
  if (weekMult[0] < 1) reasons.push("Minggu 1 dikurangi karena indikator beban/pemulihan (ACWR/TSB).");
  reasons.push("Progresi maksimal ±10%/minggu, minggu ke-4 deload 20% untuk superkompensasi.");
  if (ref) reasons.push(`Target pace dari ${ref.source}: ekuivalen 5K ≈ ${fmtPace(ref.paceS)}/km.`);
  else reasons.push("Belum cukup data pace — gunakan target heart rate.");

  let prevWeekKm = avgKm || base;
  for (let w = 0; w < 5; w++) {
    let weekKm = base * weekMult[w];
    if (w < 3 && prevWeekKm > 0) weekKm = Math.min(weekKm, prevWeekKm * 1.1 + 1);
    prevWeekKm = weekKm;
    const tpl = [...TEMPLATES[days]];
    if (!qualityAllowed || w === 3) for (let i = 0; i < 7; i++) if (tpl[i] === "intervals" || tpl[i] === "tempo") tpl[i] = "easy";
    if (w === 1 && qualityAllowed) { const i = tpl.indexOf("intervals"); if (i >= 0) tpl[i] = "tempo"; }
    const runDays = tpl.filter((t) => t !== "rest").length;
    const longCap = Math.max(recentLong * 1.1, recentLong + 1.5, 6);
    const longKm = Math.min(Math.max(weekKm * 0.38, 4), longCap);
    const restKm = Math.max(3, (weekKm - longKm) / Math.max(1, runDays - 1));
    for (let d = 0; d < 7; d++) {
      const offset = w * 7 + d - dowIdx(todayKey);
      if (offset < 0 || offset >= 30) continue;
      const date = addDays(todayKey, offset);
      const type = tpl[d];
      const sess = describe(type, type === "long" ? longKm : restKm, paces, hr);
      plan.push({ date, dow: DOW[d], week: Math.floor(offset / 7) + 1, type, ...sess });
    }
  }

  // Today's override: already ran today, or readiness too low
  let today = plan[0];
  const ranToday = r.daysSinceRun === 0 ? a.recentRuns.find((x) => x.date.slice(0, 10) === todayKey) : undefined;
  if (today && ranToday) {
    today = { ...today, type: "rest", title: "Sudah lari hari ini", distanceKm: 0, paceTarget: "–", hrTarget: "–",
      detail: `Tercatat ${ranToday.km} km hari ini. Fokus pemulihan: hidrasi, makan protein, tidur 7–9 jam. Sesi berikutnya ikuti program di bawah.` };
    plan[0] = today;
    reasons.push(`Lari hari ini (${ranToday.km} km) sudah tercatat — tidak ada sesi tambahan hari ini.`);
  } else if (today) {
    if (ready.score < 40 && today.type !== "rest") {
      today = { ...today, ...describe("rest", 0, paces, hr), type: "rest" };
      reasons.push("Hari ini diganti istirahat: skor kesiapan < 40.");
    } else if (ready.score < 55 && ["intervals", "tempo", "long"].includes(today.type)) {
      today = { ...today, ...describe("easy", Math.min(today.distanceKm, 5), paces, hr), type: "easy" };
      reasons.push("Sesi intensitas hari ini diturunkan menjadi easy run: skor kesiapan < 55.");
    }
    plan[0] = today;
  }
  return { plan, today, readiness: ready, reasons, paces, hr, refPace: ref, weeklyTargetKm: Math.round(base * weekMult[0] * 10) / 10 };
}

function describe(type: SessionType, km: number, paces: Record<string, string>, hr: Record<string, string>) {
  const d = r1(Math.max(km, type === "rest" ? 0 : 3));
  switch (type) {
    case "rest": return { title: "Istirahat", distanceKm: 0, detail: "Istirahat total atau mobilitas/stretching 15–20 menit. Tidur 7–9 jam.", paceTarget: "–", hrTarget: "–" };
    case "recovery": return { title: "Recovery Run", distanceKm: r1(Math.min(d, 5)), detail: "Sangat ringan, bisa bercakap penuh.", paceTarget: paces.recovery, hrTarget: hr.recovery };
    case "easy": return { title: "Easy Run Zone 2", distanceKm: d, detail: "Aerobik dasar. Opsional 4×20 dtk strides di akhir.", paceTarget: paces.easy, hrTarget: hr.easy };
    case "long": return { title: "Long Run", distanceKm: d, detail: "Konstan Zone 2. Bawa hidrasi bila >75 menit.", paceTarget: paces.long, hrTarget: hr.easy };
    case "tempo": return { title: "Tempo Run", distanceKm: d, detail: `Pemanasan 2 km, ${Math.max(2, r1(d - 3))} km tempo, pendinginan 1 km.`, paceTarget: paces.tempo, hrTarget: hr.threshold };
    case "intervals": return { title: "Interval", distanceKm: d, detail: "Pemanasan 2 km · 5×3 menit cepat / 2 menit jalan-jog · pendinginan 1–2 km.", paceTarget: paces.intervals, hrTarget: hr.vo2 };
    case "strides": return { title: "Easy + Strides", distanceKm: d, detail: "Easy run + 6×20 dtk akselerasi.", paceTarget: paces.easy, hrTarget: hr.easy };
  }
}
