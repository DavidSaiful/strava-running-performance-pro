import { Shell } from "@/components/Shell";
import { Empty, Gauge, Notice, Section } from "@/components/ui";
import { Efficiency, LongRuns, PaceProgression, TsbBand, WeeklyLoad, ZoneBars } from "@/components/Charts";
import { requireDashboard } from "@/lib/page";
import { ZONE_COLORS, ZONE_NAMES, zoneBounds, fmtPace } from "@/lib/physio";

export const dynamic = "force-dynamic";

const FORM_LABEL: Record<string, [string, string]> = {
  fresh: ["Segar", "#c6f432"], neutral: ["Netral", "#22d3ee"], "productive-fatigue": ["Kelelahan produktif", "#fbbf24"], overreaching: ["Overreaching", "#fb7185"],
};
const ACWR_LABEL: Record<string, [string, string]> = {
  low: ["Di bawah 0,8 — beban turun", "#22d3ee"], optimal: ["0,8–1,3 — sweet spot", "#c6f432"],
  caution: ["1,3–1,5 — waspada", "#fbbf24"], high: ["> 1,5 — risiko cedera tinggi", "#fb7185"], unknown: ["Belum cukup data", "#8b96a8"],
};

export default async function Analytics() {
  const d = await requireDashboard();
  const a = d.analytics, r = a.recovery;
  if (!a.totals.runs) return <Shell athlete={d.athlete}><Empty>Belum ada data. Sync Strava dulu dari Dashboard.</Empty></Shell>;
  const bounds = zoneBounds(d.physio);
  const zoneRanges = ZONE_NAMES.map((n, i) => `${n}: ${i === 0 ? `< ${bounds[0]}` : i === 4 ? `≥ ${bounds[3]}` : `${bounds[i - 1]}–${bounds[i] - 1}`} bpm`);
  const z28 = a.hrZones.last28.some((x) => x > 0) ? a.hrZones.last28 : a.hrZones.last90;
  const easyShare = (z28[0] + z28[1]) / (z28.reduce((x, y) => x + y, 0) || 1);
  const [formTxt, formColor] = FORM_LABEL[r.form];
  const [acwrTxt, acwrColor] = ACWR_LABEL[r.acwrZone];
  return (
    <Shell athlete={d.athlete}>
      <h1 className="num mb-5 text-3xl font-extrabold uppercase italic md:text-4xl">Training Analytics</h1>
      <div className="grid gap-4">
        <Notice items={d.flags} />
        <div className="grid gap-4 lg:grid-cols-3">
          <Section title="Pace progression" kicker="180 hari · sumbu dibalik (atas = lebih cepat)" className="lg:col-span-2">
            <PaceProgression data={a.paceProgression} />
          </Section>
          <Section title="Best efforts" kicker="Dari Strava">
            {a.bestEfforts.length ? (
              <div className="grid grid-cols-2 gap-2">
                {a.bestEfforts.map((e) => (
                  <div key={e.name} className="rounded-xl bg-panel2 p-3">
                    <div className="kicker">{e.name}</div>
                    <div className="num text-2xl">{fmtTime(e.timeS)}</div>
                    <div className="text-[11px] text-mute">{fmtPace(e.timeS / (e.distanceM / 1000))}/km · {e.date.slice(0, 10)}</div>
                  </div>
                ))}
              </div>
            ) : <Empty>Best efforts muncul setelah detail aktivitas tersinkron.</Empty>}
          </Section>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Section title="Heart rate zone" kicker={`${a.hrZones.last28.some((x) => x > 0) ? "28" : "90"} hari · metode ${d.physio.method.toUpperCase()} · ${a.hrZones.runsWithStream} lari dengan stream HR`}>
            {z28.some((x) => x > 0) ? <>
              <ZoneBars seconds={z28} names={ZONE_NAMES} />
              <div className="mt-2 grid gap-1 text-[11px] text-mute sm:grid-cols-2">
                {zoneRanges.map((z, i) => <div key={z} className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: ZONE_COLORS[i] }} />{z}</div>)}
              </div>
              <p className="mt-3 text-xs text-mute">Z1–Z2: <b className="text-ink">{Math.round(easyShare * 100)}%</b> dari waktu. Model polarisasi menyarankan ±75–80% di intensitas rendah.</p>
            </> : <Empty>Belum ada stream heart rate. Detail HR ditarik bertahap tiap sync (batas API Strava).</Empty>}
          </Section>
          <Section title="Weekly training load" kicker="Relative Effort / TRIMP · warna = lonjakan vs rata-rata 4 minggu">
            <WeeklyLoad data={a.weeks.slice(-16)} />
            <p className="mt-2 text-[11px] text-mute">Sumber load: {r.loadSources.relativeEffort} Relative Effort Strava · {r.loadSources.stream} stream HR · {r.loadSources.avg} rata-rata HR · {r.loadSources.estimated} estimasi (tanpa HR).</p>
          </Section>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Section title="Long run progress" kicker="Lari terjauh per minggu · 16 minggu" className="lg:col-span-2"><LongRuns data={a.longRuns} /></Section>
          <Section title="Consistency score" kicker="12 minggu terakhir">
            <Gauge value={a.consistency.score} label="Konsistensi" color={a.consistency.score >= 70 ? "#c6f432" : a.consistency.score >= 45 ? "#fbbf24" : "#fb7185"} />
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg bg-panel2 p-2"><dt className="text-mute">Minggu aktif</dt><dd className="num text-lg">{a.consistency.activeWeeks}/12</dd></div>
              <div className="rounded-lg bg-panel2 p-2"><dt className="text-mute">Variasi km</dt><dd className="num text-lg">{a.consistency.cv}</dd></div>
              <div className="rounded-lg bg-panel2 p-2"><dt className="text-mute">Lari/mgg</dt><dd className="num text-lg">{a.consistency.runsPerWeek4}</dd></div>
            </dl>
          </Section>
        </div>

        <Section title="Recovery monitoring" kicker="Form (TSB) · ACWR · monotoni">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="grid grid-cols-2 gap-2 text-sm lg:col-span-1">
              <Metric label="Fitness (CTL)" value={r.ctl.toFixed(1)} />
              <Metric label="Fatigue (ATL)" value={r.atl.toFixed(1)} />
              <Metric label="Form (TSB)" value={r.tsb.toFixed(1)} sub={formTxt} color={formColor} />
              <Metric label="ACWR" value={r.acwr?.toFixed(2) ?? "–"} sub={acwrTxt} color={acwrColor} />
              <Metric label="Monotoni 7h" value={r.monotony?.toFixed(2) ?? "–"} sub={r.monotony && r.monotony > 2 ? "Tinggi" : "OK"} />
              <Metric label="Sejak sesi berat" value={r.daysSinceHard != null ? `${r.daysSinceHard} hr` : "–"} sub={`${r.hardLast7} sesi berat / 7 hari`} />
            </div>
            <div className="lg:col-span-2"><TsbBand data={a.series.slice(-90)} />
              <p className="text-[11px] text-mute">Pita: hijau = netral/segar, kuning = kelelahan produktif, merah = overreaching.</p></div>
          </div>
        </Section>

        <Section title="Efisiensi aerobik" kicker="Kecepatan per detak jantung (naik = makin efisien)"><Efficiency data={a.paceProgression} /></Section>
      </div>
    </Shell>
  );
}

function Metric({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return <div className="rounded-xl bg-panel2 p-3"><div className="kicker">{label}</div><div className="num text-2xl" style={{ color }}>{value}</div>{sub && <div className="text-[11px] text-mute">{sub}</div>}</div>;
}
function fmtTime(s: number) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`;
}
