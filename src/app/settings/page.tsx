import { Shell } from "@/components/Shell";
import { Section } from "@/components/ui";
import { AccountActions, SettingsForm, SyncButton } from "@/components/Actions";
import { requireDashboard } from "@/lib/page";
import { getAthlete } from "@/lib/data";
import { ZONE_NAMES, zoneBounds } from "@/lib/physio";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function Settings() {
  const d = await requireDashboard();
  const a = await getAthlete(d.athlete.id);
  const b = zoneBounds(d.physio);
  const runs = await q<any>(`SELECT trigger, started_at, status, upserted, streams, message FROM sync_runs WHERE athlete_id=$1 ORDER BY started_at DESC LIMIT 8`, [d.athlete.id]);
  return (
    <Shell athlete={d.athlete}>
      <h1 className="num mb-5 text-3xl font-extrabold uppercase italic md:text-4xl">Pengaturan</h1>
      <div className="grid gap-4">
        <Section title="Fisiologi & zona heart rate" kicker="Dipakai untuk zona HR, TRIMP, dan target coach">
          <SettingsForm initial={{ restingHr: a?.resting_hr ?? null, maxHr: a?.max_hr ?? null, method: a?.hr_zone_method ?? "hrr" }} zonesAvailable={!!a?.strava_hr_zones} />
          <div className="mt-4 grid gap-2 text-xs sm:grid-cols-5">
            {ZONE_NAMES.map((n, i) => <div key={n} className="rounded-lg bg-panel2 p-2"><div className="font-semibold">{n}</div><div className="text-mute">{i === 0 ? `< ${b[0]}` : i === 4 ? `≥ ${b[3]}` : `${b[i - 1]}–${b[i] - 1}`} bpm</div></div>)}
          </div>
          <p className="mt-2 text-[11px] text-mute">Aktif: resting {d.physio.restingHr} · max {d.physio.maxHr} bpm · metode {d.physio.method.toUpperCase()}</p>
        </Section>
        <Section title="Sinkronisasi Strava" kicker="Manual, webhook, dan cron" right={<SyncButton pending={d.pendingDetails} />}>
          <div className="divide-y divide-line text-sm">
            {runs.map((r, i) => (
              <div key={i} className="flex flex-wrap justify-between gap-2 py-2">
                <span className="text-mute">{new Date(r.started_at).toLocaleString("id-ID", { timeZone: d.tz })} · {r.trigger}</span>
                <span className={r.status === "ok" ? "text-lime" : r.status === "running" ? "text-mute" : "text-amber"}>{r.status} · {r.upserted} lari · {r.streams} HR{r.message ? ` · ${r.message}` : ""}</span>
              </div>
            ))}
          </div>
        </Section>
        <Section title="Akun" kicker="Privasi"><AccountActions /></Section>
      </div>
    </Shell>
  );
}
