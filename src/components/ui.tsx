export function Stat({ label, value, unit, sub, accent }: { label: string; value: string; unit?: string; sub?: string; accent?: string }) {
  return (
    <div className="card relative overflow-hidden">
      <div className="absolute inset-x-0 top-0 h-[2px]" style={{ background: accent ?? "#fc4c02" }} />
      <div className="kicker">{label}</div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className="num text-3xl font-bold md:text-4xl">{value}</span>
        {unit && <span className="text-sm text-mute">{unit}</span>}
      </div>
      {sub && <div className="mt-1 truncate text-xs text-mute">{sub}</div>}
    </div>
  );
}

export function Section({ title, kicker, children, right, className = "" }: { title: string; kicker?: string; children: React.ReactNode; right?: React.ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          {kicker && <div className="kicker">{kicker}</div>}
          <h2 className="text-base font-bold md:text-lg">{title}</h2>
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-mute">{children}</div>;
}

export function Notice({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="rounded-xl border border-amber/30 bg-amber/5 p-3 text-xs text-amber/90">
      {items.map((t) => <div key={t}>• {t}</div>)}
    </div>
  );
}

export function Gauge({ value, label, color }: { value: number; label: string; color: string }) {
  const r = 52, c = Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 130 75" className="w-40">
        <path d="M13 66 A52 52 0 0 1 117 66" fill="none" stroke="#1b2230" strokeWidth="11" strokeLinecap="round" />
        <path d="M13 66 A52 52 0 0 1 117 66" fill="none" stroke={color} strokeWidth="11" strokeLinecap="round"
          strokeDasharray={`${(v / 100) * c} ${c}`} />
        <text x="65" y="60" textAnchor="middle" className="num" fontSize="30" fontWeight="700" fill="#e8edf4">{Math.round(v)}</text>
      </svg>
      <div className="-mt-1 text-xs font-semibold uppercase tracking-wider text-mute">{label}</div>
    </div>
  );
}
