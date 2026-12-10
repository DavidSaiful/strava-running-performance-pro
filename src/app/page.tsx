import Link from "next/link";
import { Shell } from "@/components/Shell";
import { Empty, Notice, Section, Stat } from "@/components/ui";
import { SyncButton } from "@/components/Actions";
import { FitnessChart, MonthlyMileage, WeeklyMileage } from "@/components/Charts";
import { requireDashboard } from "@/lib/page";
import { fmtDuration, fmtPace } from "@/lib/physio";

export const dynamic = "force-dynamic";

export default async function Dashboard({ searchParams }: { searchParams: { welcome?: string } }) {
  const d = await requireDashboard();
  const a = d.analytics, t = a.totals;
  const thisWeek = a.weeks[a.weeks.length - 1];
  const thisMonth = a.months[a.months.length - 1];
  const today = d.coach.today;
  return (
    <Shell athlete={d.athlete}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="kicker">Halo, {d.athlete.name.split(" ")[0] || "Runner"}</div>
          <h1 className="num text-3xl font-extrabold uppercase italic md:text-4xl">Performance Dashboard</h1>
          <div className="text-xs text-mute">
            {t.firstDate ? `Data ${t.firstDate} → ${t.lastDate}` : "Belum ada data"}
            {d.lastSync && ` · Sync terakhir ${new Date(d.lastSync.started_at).toLocaleString("id-ID", { timeZone: d.tz })} (${d.lastSync.status})`}
          </div>
        </div>
        <SyncButton auto={searchParams.welcome === "1" || t.runs === 0} pending={d.pendingDetails} />
      </div>
      {t.runs === 0 ? <Empty>Belum ada aktivitas lari tersinkron. Tekan <b>Sync Strava</b> untuk menarik riwayat lari Anda.</Empty> : (
        <div className="grid gap-4">
          <Notice items={d.flags} />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            <Stat label="Total jarak" value={t.distanceKm.toLocaleString("id-ID")} unit="km" sub={`${t.elevationM.toLocaleString("id-ID")} m elevasi`} />
            <Stat label="Total aktivitas" value={String(t.runs)} unit="lari" accent="#22d3ee" sub={`${a.consistency.runsPerWeek4}/minggu (4 mgg)`} />
            <Stat label="Total waktu" value={fmtDuration(t.timeS)} accent="#c6f432" />
            <Stat label="Avg pace" value={fmtPace(t.avgPaceS)} unit="/km" accent="#fbbf24" />
            <Stat label="Best pace" value={fmtPace(t.bestPaceS)} unit="/km" accent="#fb7185" sub={t.bestPaceRun ? `${t.bestPaceRun.km} km · ${t.bestPaceRun.date}` : "lari ≥ 3 km"} />
            <Stat label="Avg heart rate" value={t.avgHr ? String(t.avgHr) : "–"} unit="bpm" accent="#fb7185" sub={`${Math.round(t.hrCoverage * 100)}% lari ber-HR`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Section title="Rekomendasi hari ini" kicker={`AI Coach · kesiapan ${d.coach.readiness.score}/100`} className="lg:col-span-1"
              right={<Link href="/coach" className="text-xs font-semibold text-brand">Program 30 hari →</Link>}>
              {today ? (
                <div>
                  <div className="num text-3xl font-bold italic">{today.title}</div>
                  {today.distanceKm > 0 && <div className="mt-1 text-lg"><span className="num text-2xl text-brand">{today.distanceKm}</span> km</div>}
                  <p className="mt-2 text-sm text-mute">{today.detail}</p>
                  {today.type !== "rest" && <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-panel2 p-2"><div className="kicker">Pace</div>{today.paceTarget}</div>
                    <div className="rounded-lg bg-panel2 p-2"><div className="kicker">Heart rate</div>{today.hrTarget}</div>
                  </div>}
                </div>
              ) : <Empty>—</Empty>}
            </Section>
            <Section title="Fitness · Fatigue · Form" kicker="Grafik perkembangan performa" className="lg:col-span-2">
              <FitnessChart data={a.series.slice(-120)} />
            </Section>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="Weekly mileage" kicker={`Minggu ini ${thisWeek.km} km · ${thisWeek.runs} lari`}><WeeklyMileage data={a.weeks.slice(-16)} /></Section>
            <Section title="Monthly mileage" kicker={`Bulan ini ${thisMonth.km} km · ${thisMonth.runs} lari`}><MonthlyMileage data={a.months} /></Section>
          </div>

          <Section title="Lari terbaru" kicker="Dari Strava" right={<Link href="/activities" className="text-xs font-semibold text-brand">Semua →</Link>}>
            <div className="divide-y divide-line">
              {a.recentRuns.slice(0, 6).map((r) => (
                <a key={r.id} href={`https://www.strava.com/activities/${r.id}`} target="_blank" rel="noreferrer" className="flex items-center gap-3 py-3 hover:bg-panel2/40">
                  <div className={`h-9 w-1 rounded-full ${r.hard ? "bg-rose" : "bg-cyan"}`} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{r.name}</div>
                    <div className="text-xs text-mute">{new Date(r.date).toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short" })}</div>
                  </div>
                  <div className="text-right"><div className="num text-lg">{r.km} km</div><div className="text-xs text-mute">{fmtPace(r.paceS)}/km{r.avgHr ? ` · ${Math.round(r.avgHr)} bpm` : ""}</div></div>
                </a>
              ))}
            </div>
            <div className="mt-2 text-[11px] text-mute">Ketuk aktivitas untuk View on Strava.</div>
          </Section>
        </div>
      )}
    </Shell>
  );
}
