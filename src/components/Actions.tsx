"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export function SyncButton({ auto = false, pending = 0 }: { auto?: boolean; pending?: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const did = useRef(false);
  async function run() {
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const j = await res.json();
      if (!res.ok) setMsg(j.error || j.message || "Sync gagal");
      else setMsg(j.status === "rate_limited" ? "Batas API Strava tercapai — lanjut otomatis nanti." : `${j.upserted} lari disinkronkan, ${j.streams} detail HR.`);
      router.refresh();
    } catch { setMsg("Sync gagal"); } finally { setBusy(false); }
  }
  useEffect(() => { if (auto && !did.current) { did.current = true; run(); } }); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex flex-col items-end gap-1">
      <button onClick={run} disabled={busy} className="btn-brand">
        <svg className={busy ? "animate-spin" : ""} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M21 12a9 9 0 11-3-6.7L21 8M21 3v5h-5" /></svg>
        {busy ? "Sinkronisasi…" : "Sync Strava"}
      </button>
      {msg && <span className="text-xs text-mute">{msg}</span>}
      {!msg && pending > 0 && <span className="text-xs text-mute">{pending} aktivitas menunggu detail HR</span>}
    </div>
  );
}

export function SettingsForm({ initial, zonesAvailable }: { initial: { restingHr: number | null; maxHr: number | null; method: string }; zonesAvailable: boolean }) {
  const router = useRouter();
  const [f, setF] = useState({ restingHr: initial.restingHr?.toString() ?? "", maxHr: initial.maxHr?.toString() ?? "", method: initial.method });
  const [msg, setMsg] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    const res = await fetch("/api/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f) });
    const j = await res.json();
    setMsg(res.ok ? "Tersimpan ✓" : j.error); if (res.ok) router.refresh();
  }
  return (
    <form onSubmit={save} className="grid gap-4 sm:grid-cols-3">
      <label className="grid gap-1 text-sm"><span className="kicker">Resting HR (bpm)</span>
        <input className="input" inputMode="numeric" value={f.restingHr} onChange={(e) => setF({ ...f, restingHr: e.target.value })} placeholder="mis. 55" /></label>
      <label className="grid gap-1 text-sm"><span className="kicker">Max HR (bpm)</span>
        <input className="input" inputMode="numeric" value={f.maxHr} onChange={(e) => setF({ ...f, maxHr: e.target.value })} placeholder="kosong = dari data" /></label>
      <label className="grid gap-1 text-sm"><span className="kicker">Metode zona</span>
        <select className="input" value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>
          <option value="hrr">HRR / Karvonen</option>
          <option value="max">% Max HR</option>
          <option value="strava" disabled={!zonesAvailable}>Zona Strava{zonesAvailable ? "" : " (tidak tersedia)"}</option>
        </select></label>
      <div className="flex items-center gap-3 sm:col-span-3">
        <button className="btn-brand">Simpan</button>{msg && <span className="text-sm text-mute">{msg}</span>}
      </div>
    </form>
  );
}

export function AiCoachPanel({ initial, enabled }: { initial: { content: string; created_at: string } | null; enabled: boolean }) {
  const [content, setContent] = useState(initial?.content ?? "");
  const [at, setAt] = useState(initial?.created_at ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function gen() {
    setBusy(true); setErr(null);
    const res = await fetch("/api/coach/ai", { method: "POST" });
    const j = await res.json();
    if (res.ok) { setContent(j.content); setAt(new Date().toISOString()); } else setErr(j.error);
    setBusy(false);
  }
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <button onClick={gen} disabled={busy || !enabled} className="btn-brand">{busy ? "Menganalisis…" : "Analisis AI terbaru"}</button>
        {!enabled && <span className="text-xs text-mute">Set ANTHROPIC_API_KEY di server untuk mengaktifkan narasi AI.</span>}
        {at && <span className="text-xs text-mute">Dibuat {new Date(at).toLocaleString("id-ID")}</span>}
      </div>
      {err && <div className="mb-2 text-sm text-rose">{err}</div>}
      {content ? <Markdown text={content} /> : <p className="text-sm text-mute">Belum ada analisis AI. Rekomendasi berbasis aturan di atas sudah dihitung dari data Anda.</p>}
    </div>
  );
}

/** Minimal safe markdown (headings, bullets, bold) — rendered as React nodes, no HTML injection. */
function Markdown({ text }: { text: string }) {
  const lines = text.split("\n");
  const out: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) { out.push(<ul key={out.length}>{list.map((l, i) => <li key={i}>{bold(l)}</li>)}</ul>); list = []; } };
  for (const l of lines) {
    if (/^\s*[-*] /.test(l)) { list.push(l.replace(/^\s*[-*] /, "")); continue; }
    flush();
    if (/^#{1,3} /.test(l)) out.push(<h2 key={out.length}>{l.replace(/^#+ /, "")}</h2>);
    else if (l.trim()) out.push(<p key={out.length}>{bold(l)}</p>);
  }
  flush();
  return <div className="prose-coach">{out}</div>;
}
function bold(s: string) {
  return s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong> : p));
}

export function AccountActions() {
  const [confirm, setConfirm] = useState(false);
  async function del() {
    await fetch("/api/account/delete", { method: "POST" });
    window.location.href = "/login";
  }
  return (
    <div className="flex flex-wrap gap-3">
      <form action="/api/auth/logout" method="post"><button className="btn-ghost">Keluar</button></form>
      {!confirm ? <button onClick={() => setConfirm(true)} className="btn-ghost text-rose">Putuskan Strava & hapus data</button>
        : <button onClick={del} className="btn bg-rose text-bg">Yakin? Hapus semua data saya</button>}
    </div>
  );
}
