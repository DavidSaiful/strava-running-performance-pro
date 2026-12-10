import { Shell } from "@/components/Shell";
import { Empty, Gauge, Notice, Section } from "@/components/ui";
import { AiCoachPanel } from "@/components/Actions";
import { requireDashboard } from "@/lib/page";
import { getLatestReport } from "@/lib/ai";

export const dynamic = "force-dynamic";
const TYPE_STYLE: Record<string, string> = {
  rest: "bg-panel2 text-mute", recovery: "bg-slate-500/15 text-slate-300", easy: "bg-cyan/10 text-cyan",
  long: "bg-lime/10 text-lime", tempo: "bg-amber/10 text-amber", intervals: "bg-rose/10 text-rose", strides: "bg-cyan/10 text-cyan",
};

export default async function Coach() {
  const d = await requireDashboard();
  const c = d.coach;
  const report = await getLatestReport(d.athlete.id);
  if (!d.analytics.totals.runs) return <Shell athlete={d.athlete}><Empty>Sync data Strava dulu agar coach bisa menganalisis.</Empty></Shell>;
  const weeks = [1, 2, 3, 4, 5].map((w) => c.plan.filter((p) => p.week === w)).filter((x) => x.length);
  const score = c.readiness.score;
  return (
    <Shell athlete={d.athlete}>
      <h1 className="num mb-5 text-3xl font-extrabold uppercase italic md:text-4xl">AI Running Coach</h1>
      <div className="grid gap-4">
        <Notice items={d.flags} />
        <div className="grid gap-4 lg:grid-cols-3">
          <Section title="Kesiapan hari ini" kicker={d.today}>
            <Gauge value={score} label="Readiness" color={score >= 70 ? "#c6f432" : score >= 50 ? "#fbbf24" : "#fb7185"} />
            <ul className="mt-3 space-y-1 text-xs text-mute">{c.readiness.notes.length ? c.readiness.notes.map((n) => <li key={n}>• {n}</li>) : <li>• Indikator beban & pemulihan dalam batas normal.</li>}</ul>
          </Section>
          <Section title={c.today?.title ?? "–"} kicker="Sesi hari ini" className="lg:col-span-2">
            {c.today && <>
              {c.today.distanceKm > 0 && <div className="num text-5xl font-bold italic text-brand">{c.today.distanceKm}<span className="ml-1 text-xl text-mute">km</span></div>}
              <p className="mt-2 text-sm">{c.today.detail}</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 text-sm">
                <div className="rounded-xl bg-panel2 p-3"><div className="kicker">Target pace</div>{c.today.paceTarget}</div>
                <div className="rounded-xl bg-panel2 p-3"><div className="kicker">Target heart rate</div>{c.today.hrTarget}</div>
              </div>
            </>}
            <div className="mt-4 kicker">Dasar keputusan</div>
            <ul className="mt-1 space-y-1 text-xs text-mute">{c.reasons.map((r) => <li key={r}>• {r}</li>)}</ul>
          </Section>
        </div>

        <Section title="Zona latihan Anda" kicker="Pace dari performa terbaru · HR dari setelan">
          <div className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-5">
            {[["Recovery", c.paces.recovery, c.hr.recovery], ["Easy / Z2", c.paces.easy, c.hr.easy], ["Long run", c.paces.long, c.hr.easy], ["Tempo", c.paces.tempo, c.hr.threshold], ["Interval", c.paces.intervals, c.hr.vo2]].map(([n, p, h]) => (
              <div key={n} className="rounded-xl bg-panel2 p-3"><div className="kicker">{n}</div><div className="font-semibold">{p}</div><div className="text-xs text-mute">{h}</div></div>
            ))}
          </div>
        </Section>

        <Section title="Program 30 hari adaptif" kicker={`Target minggu 1 ≈ ${c.weeklyTargetKm} km · dihitung ulang setiap sync`}>
          <div className="grid gap-5">
            {weeks.map((days, i) => (
              <div key={i}>
                <div className="mb-2 flex items-baseline justify-between">
                  <div className="font-bold">Minggu {i + 1}{i === 3 ? " · deload" : ""}</div>
                  <div className="text-xs text-mute">{days.reduce((s, x) => s + x.distanceKm, 0).toFixed(1)} km</div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                  {days.map((p) => (
                    <div key={p.date} className={`rounded-xl border border-line p-3 ${p.date === d.today ? "ring-1 ring-brand" : ""}`}>
                      <div className="flex items-center justify-between text-[11px] text-mute"><span>{p.dow} {p.date.slice(8)}/{p.date.slice(5, 7)}</span>{p.distanceKm > 0 && <span className="num text-sm text-ink">{p.distanceKm} km</span>}</div>
                      <div className={`mt-2 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${TYPE_STYLE[p.type]}`}>{p.title}</div>
                      {p.type !== "rest" && <div className="mt-1 text-[11px] text-mute">{p.paceTarget}</div>}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[11px] text-mute">Program ini bukan nasihat medis. Hentikan latihan dan konsultasi tenaga kesehatan bila nyeri tajam, pusing, atau nyeri dada.</p>
        </Section>

        <Section title="Evaluasi naratif AI" kicker="Claude · hanya memakai metrik yang dihitung dari data Anda">
          <AiCoachPanel initial={report ? { content: report.content, created_at: String(report.created_at) } : null} enabled={!!process.env.ANTHROPIC_API_KEY} />
        </Section>
      </div>
    </Shell>
  );
}
