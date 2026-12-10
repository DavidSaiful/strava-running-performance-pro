import { Logo } from "@/components/Shell";
import { getSessionAthleteId } from "@/lib/session";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
const ERR: Record<string, string> = {
  state: "Sesi login kedaluwarsa. Coba lagi.", denied: "Akses Strava dibatalkan.",
  scope: "Izin 'lihat semua aktivitas' wajib dicentang agar data lari bisa dibaca.", exchange: "Gagal menukar kode Strava. Coba lagi.",
};

export default function Login({ searchParams }: { searchParams: { error?: string } }) {
  if (getSessionAthleteId()) redirect("/");
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-center px-5 py-12">
      <div className="flex items-center gap-3"><Logo /><span className="num text-xl font-extrabold italic">RUNNING <span className="text-brand">PRO</span></span></div>
      <h1 className="num mt-10 text-5xl font-extrabold uppercase italic leading-[0.95] md:text-7xl">
        Strava Running<br /><span className="text-brand">Performance</span> Pro
      </h1>
      <p className="mt-5 max-w-xl text-mute">
        Dashboard performa, analitik beban latihan (TRIMP · ATL/CTL/TSB · ACWR), zona heart rate, dan AI running coach dengan program 30 hari adaptif — dihitung dari aktivitas Strava Anda sendiri.
      </p>
      {searchParams.error && <div className="mt-6 max-w-xl rounded-xl border border-rose/40 bg-rose/10 p-3 text-sm text-rose">{ERR[searchParams.error] ?? "Login gagal."}</div>}
      <div className="mt-8">
        <a href="/api/auth/strava/login" className="inline-flex items-center gap-3 rounded-lg bg-brand px-6 py-3.5 font-bold text-white shadow-[0_10px_40px_-10px_#fc4c02] transition hover:bg-[#ff5d1a]">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169" /></svg>
          Connect with Strava
        </a>
        <p className="mt-3 text-xs text-mute">Token disimpan terenkripsi di server, tidak pernah dikirim ke browser. Anda bisa memutus akses kapan saja.</p>
      </div>
      <div className="mt-14 grid gap-3 sm:grid-cols-3">
        {[["Dashboard", "Jarak, waktu, pace, HR, mileage mingguan & bulanan."], ["Analitik", "Pace progression, zona HR, load, long run, konsistensi, recovery."], ["AI Coach", "Rekomendasi harian & program 30 hari yang menyesuaikan beban."]].map(([t, d]) => (
          <div key={t} className="card"><div className="font-bold">{t}</div><div className="mt-1 text-sm text-mute">{d}</div></div>
        ))}
      </div>
      <p className="mt-10 text-xs font-semibold text-brand">Powered by Strava</p>
    </main>
  );
}
