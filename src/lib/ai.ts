import "server-only";
import { createHash } from "node:crypto";
import { env } from "./env";
import { q } from "./db";
import type { Dashboard } from "./data";
import { fmtPace } from "./physio";

/** Compact, factual digest of computed metrics — the only thing sent to the LLM. No GPS, no tokens. */
function digest(d: Dashboard) {
  const a = d.analytics;
  return {
    today: d.today,
    totals: { ...a.totals, avgPace: fmtPace(a.totals.avgPaceS), bestPace: fmtPace(a.totals.bestPaceS) },
    last8Weeks: a.weeks.slice(-8).map((w) => ({ week: w.week, km: w.km, runs: w.runs, load: w.load, longestKm: w.longestKm, hard: w.hard })),
    recovery: a.recovery, consistency: a.consistency,
    hrZonesLast28Sec: a.hrZones.last28,
    bestEfforts: a.bestEfforts.map((e) => ({ name: e.name, time: e.timeS, date: e.date.slice(0, 10) })),
    recentRuns: a.recentRuns.slice(0, 8).map((r) => ({ date: r.date.slice(0, 10), km: r.km, pace: fmtPace(r.paceS), avgHr: r.avgHr, load: r.load, hard: r.hard })),
    physio: { restingHr: d.physio.restingHr, maxHr: d.physio.maxHr, method: d.physio.method },
    dataFlags: d.flags,
    rulePlanNext7: d.coach.plan.slice(0, 7).map((p) => ({ date: p.date, type: p.type, km: p.distanceKm })),
    readiness: d.coach.readiness,
  };
}

export async function getLatestReport(athleteId: number) {
  const [r] = await q<{ content: string; created_at: string; model: string }>(
    `SELECT content, created_at, model FROM coach_reports WHERE athlete_id=$1 ORDER BY created_at DESC LIMIT 1`, [athleteId]);
  return r ?? null;
}

export async function generateReport(d: Dashboard): Promise<string> {
  if (!env.anthropicKey) throw new Error("ANTHROPIC_API_KEY belum diset di server");
  const data = digest(d);
  const json = JSON.stringify(data);
  const hash = createHash("sha256").update(json).digest("hex").slice(0, 16);
  const system = `Anda adalah pelatih lari dan sports scientist. Tulis evaluasi dalam Bahasa Indonesia, ringkas dan praktis.
Aturan: gunakan HANYA angka dari data JSON. Jangan mengarang metrik yang tidak ada. Jika data kurang (lihat dataFlags), katakan.
Hormati rencana berbasis aturan (rulePlanNext7) dan skor readiness; jelaskan alasannya, beri penyesuaian bila perlu, tekankan pencegahan cedera.
Format markdown: ## Ringkasan, ## Beban & Pemulihan, ## Kekuatan, ## Area Perbaikan, ## Fokus 7 Hari. Maksimal 350 kata.`;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": env.anthropicKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: env.anthropicModel, max_tokens: 1200, system, messages: [{ role: "user", content: `Data atlet:\n${json}` }] }),
  });
  if (!res.ok) throw new Error(`Anthropic API ${res.status}`);
  const body = await res.json();
  const text = (body.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n").trim();
  await q(`INSERT INTO coach_reports (athlete_id, model, input_digest, content) VALUES ($1,$2,$3,$4)`, [d.athlete.id, env.anthropicModel, hash, text]);
  return text;
}
