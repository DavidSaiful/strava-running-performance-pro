import { Shell } from "@/components/Shell";
import { Empty } from "@/components/ui";
import { requireDashboard } from "@/lib/page";
import { q } from "@/lib/db";
import { fmtDuration, fmtPace, paceSecPerKm } from "@/lib/physio";

export const dynamic = "force-dynamic";

export default async function Activities() {
  const d = await requireDashboard();
  const rows = await q<any>(
    `SELECT id, name, sport_type, start_date_local, distance_m, moving_time_s, total_elevation_gain, average_heartrate,
            max_heartrate, average_cadence, calories, device_name
       FROM activities WHERE athlete_id=$1 ORDER BY start_date DESC LIMIT 300`, [d.athlete.id]);
  return (
    <Shell athlete={d.athlete}>
      <h1 className="num mb-5 text-3xl font-extrabold uppercase italic md:text-4xl">Aktivitas</h1>
      {!rows.length ? <Empty>Belum ada aktivitas.</Empty> : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-[11px] uppercase tracking-wider text-mute">
              <tr className="border-b border-line">{["Tanggal", "Nama", "Jarak", "Waktu", "Pace", "Elev", "HR avg/max", "Kadens", "Kalori", ""].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-panel2/40">
                  <td className="whitespace-nowrap px-4 py-3 text-mute">{new Date(r.start_date_local).toISOString().slice(0, 10)}</td>
                  <td className="max-w-[220px] truncate px-4 py-3 font-medium">{r.name}{r.sport_type !== "Run" && <span className="ml-2 text-[10px] text-mute">{r.sport_type}</span>}</td>
                  <td className="num px-4 py-3">{(Number(r.distance_m) / 1000).toFixed(2)} km</td>
                  <td className="px-4 py-3">{fmtDuration(Number(r.moving_time_s))}</td>
                  <td className="px-4 py-3">{fmtPace(paceSecPerKm(Number(r.distance_m), Number(r.moving_time_s)))}</td>
                  <td className="px-4 py-3">{r.total_elevation_gain != null ? `${Math.round(r.total_elevation_gain)} m` : "–"}</td>
                  <td className="px-4 py-3">{r.average_heartrate ? `${Math.round(r.average_heartrate)}/${Math.round(r.max_heartrate ?? 0)}` : "–"}</td>
                  <td className="px-4 py-3">{r.average_cadence ? `${Math.round(r.average_cadence * 2)} spm` : "–"}</td>
                  <td className="px-4 py-3">{r.calories ? Math.round(r.calories) : "–"}</td>
                  <td className="px-4 py-3"><a className="text-xs font-semibold text-brand" href={`https://www.strava.com/activities/${r.id}`} target="_blank" rel="noreferrer">View on Strava</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Shell>
  );
}
