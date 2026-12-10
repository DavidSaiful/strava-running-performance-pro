// Unit tests for the analytics & coach engines using a SYNTHETIC test fixture (never shown in the app).
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeAnalytics, type Run } from "../src/lib/analytics";
import { buildPlan } from "../src/lib/coach";
import { histogramFromStreams, zoneBounds, zoneSeconds, trimpFromAverage, type Physio } from "../src/lib/physio";

const p: Physio = { restingHr: 60, maxHr: 190, sex: "M", method: "hrr" };

function fixture(days: number, today: string): Run[] {
  const out: Run[] = [];
  const t0 = new Date(`${today}T00:00:00Z`).getTime();
  for (let i = days; i >= 1; i--) {
    const d = new Date(t0 - i * 86400000);
    if (![1, 2, 3, 5, 6].includes((d.getUTCDay() + 6) % 7)) continue;
    const long = (d.getUTCDay() + 6) % 7 === 6;
    const km = long ? 10 : 5;
    out.push({
      id: i, name: "fx", dateLocal: d.toISOString().slice(0, 10) + "T06:00:00", distanceM: km * 1000, movingS: km * 390,
      elevM: 20, avgHr: long ? 145 : 140, maxHr: 170, cadence: 170, workoutType: null, sufferScore: null, hist: null,
    });
  }
  return out;
}

test("zones HRR bounds", () => {
  assert.deepEqual(zoneBounds(p), [138, 151, 164, 177]);
});

test("histogram + zone seconds", () => {
  const h = histogramFromStreams([0, 10, 20, 100], [130, 140, 160, 180]);
  assert.equal(h["140"], 10); assert.equal(h["160"], 10); assert.equal(h["180"], 30); // pause capped at 30 s
  assert.deepEqual(zoneSeconds(h, p), [0, 10, 10, 0, 30]);
});

test("trimp sane", () => {
  const t = trimpFromAverage(150, 3600, p);
  assert.ok(t > 60 && t < 120, String(t));
});

test("analytics + plan on steady training", () => {
  const today = "2026-12-10";
  const a = computeAnalytics(fixture(120, today), [], p, today);
  assert.ok(a.totals.runs > 60);
  assert.equal(a.totals.avgPaceS, 390);
  assert.ok(a.recovery.acwr! > 0.8 && a.recovery.acwr! < 1.3, `acwr ${a.recovery.acwr}`);
  assert.ok(a.consistency.score >= 80, `consistency ${a.consistency.score}`);
  const plan = buildPlan(a, [], p, today);
  assert.equal(plan.plan.length, 30);
  assert.equal(plan.plan[0].date, today);
  const wk1 = plan.plan.filter((x) => x.week === 1).reduce((s, x) => s + x.distanceKm, 0);
  assert.ok(wk1 > 0);
  assert.ok(plan.plan.some((x) => x.type === "long"));
});

test("detrained athlete gets no intensity", () => {
  const today = "2026-12-10";
  const runs = fixture(120, "2026-11-01");
  const a = computeAnalytics(runs, [], p, today);
  const plan = buildPlan(a, [], p, today);
  assert.ok(!plan.plan.some((x) => x.type === "intervals" || x.type === "tempo"));
});

test("empty data does not crash", () => {
  const a = computeAnalytics([], [], p, "2026-12-10");
  assert.equal(a.totals.runs, 0);
  buildPlan(a, [], p, "2026-12-10");
});
