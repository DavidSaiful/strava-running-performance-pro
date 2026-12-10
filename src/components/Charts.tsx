"use client";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, LineChart, ReferenceArea, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const C = { brand: "#fc4c02", lime: "#c6f432", cyan: "#22d3ee", rose: "#fb7185", amber: "#fbbf24", mute: "#8b96a8" };
import { ZONE_COLORS } from "@/lib/physio";
const tip = { contentStyle: { background: "#151b24", border: "1px solid #222a36", borderRadius: 10, fontSize: 12 }, labelStyle: { color: "#e8edf4" } };
const fmtPace = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const shortDate = (d: string) => { const [, m, day] = d.split("-"); return `${Number(day)}/${Number(m)}`; };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function Box({ h = 240, children }: { h?: number; children: React.ReactElement }) {
  return <div style={{ height: h }} className="w-full"><ResponsiveContainer>{children}</ResponsiveContainer></div>;
}

export function WeeklyMileage({ data }: { data: { week: string; km: number; runs: number }[] }) {
  return (
    <Box>
      <BarChart data={data} margin={{ left: -18, right: 4, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="week" tickFormatter={shortDate} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={18} />
        <YAxis tickLine={false} axisLine={false} />
        <Tooltip {...tip} cursor={{ fill: "#ffffff08" }} labelFormatter={(l) => `Minggu ${l}`} formatter={(v: number, n) => [n === "km" ? `${v} km` : v, n === "km" ? "Jarak" : "Lari"]} />
        <Bar dataKey="km" radius={[6, 6, 0, 0]}>
          {data.map((d, i) => <Cell key={d.week} fill={i === data.length - 1 ? C.brand : "#fc4c0277"} />)}
        </Bar>
      </BarChart>
    </Box>
  );
}

export function MonthlyMileage({ data }: { data: { month: string; km: number }[] }) {
  return (
    <Box>
      <AreaChart data={data} margin={{ left: -18, right: 4, top: 8 }}>
        <defs><linearGradient id="gm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={C.lime} stopOpacity={0.45} /><stop offset="1" stopColor={C.lime} stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickFormatter={(m: string) => MONTHS[Number(m.slice(5)) - 1]} tickLine={false} axisLine={false} />
        <YAxis tickLine={false} axisLine={false} />
        <Tooltip {...tip} formatter={(v: number) => [`${v} km`, "Jarak"]} />
        <Area dataKey="km" stroke={C.lime} strokeWidth={2.5} fill="url(#gm)" />
      </AreaChart>
    </Box>
  );
}

export function FitnessChart({ data }: { data: { date: string; atl: number; ctl: number; tsb: number; load: number }[] }) {
  return (
    <Box h={280}>
      <ComposedChart data={data} margin={{ left: -18, right: 4, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDate} tickLine={false} axisLine={false} minTickGap={28} />
        <YAxis tickLine={false} axisLine={false} />
        <Tooltip {...tip} />
        <ReferenceLine y={0} stroke="#334155" />
        <Bar dataKey="load" name="Load harian" fill="#ffffff22" barSize={3} />
        <Area dataKey="tsb" name="Form (TSB)" stroke={C.lime} fill="#c6f43218" strokeWidth={1.5} />
        <Line dataKey="ctl" name="Fitness (CTL)" stroke={C.cyan} strokeWidth={2.5} dot={false} />
        <Line dataKey="atl" name="Fatigue (ATL)" stroke={C.rose} strokeWidth={1.5} dot={false} />
      </ComposedChart>
    </Box>
  );
}

export function PaceProgression({ data }: { data: { date: string; paceS: number; rollingPaceS: number; km: number; name: string }[] }) {
  return (
    <Box h={280}>
      <ComposedChart data={data} margin={{ left: -6, right: 4, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDate} tickLine={false} axisLine={false} minTickGap={28} />
        <YAxis reversed domain={["dataMin - 15", "dataMax + 15"]} tickFormatter={fmtPace} tickLine={false} axisLine={false} />
        <Tooltip {...tip} formatter={(v: number, n) => [`${fmtPace(v)}/km`, n]} />
        <Line dataKey="paceS" name="Pace" stroke="none" dot={{ r: 3, fill: "#fc4c0299" }} isAnimationActive={false} />
        <Line dataKey="rollingPaceS" name="Rata-rata 5 lari" stroke={C.brand} strokeWidth={2.5} dot={false} />
      </ComposedChart>
    </Box>
  );
}

export function Efficiency({ data }: { data: { date: string; efficiency: number | null }[] }) {
  const d = data.filter((x) => x.efficiency != null);
  return (
    <Box h={200}>
      <LineChart data={d} margin={{ left: -10, right: 4, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDate} tickLine={false} axisLine={false} minTickGap={28} />
        <YAxis domain={["auto", "auto"]} tickLine={false} axisLine={false} />
        <Tooltip {...tip} formatter={(v: number) => [`${v} m/menit per detak`, "Efisiensi aerobik"]} />
        <Line dataKey="efficiency" stroke={C.cyan} strokeWidth={2} dot={{ r: 2 }} />
      </LineChart>
    </Box>
  );
}

export function ZoneBars({ seconds, names }: { seconds: number[]; names: string[] }) {
  const total = seconds.reduce((a, b) => a + b, 0) || 1;
  const data = seconds.map((s, i) => ({ name: names[i], pct: Math.round((s / total) * 1000) / 10, min: Math.round(s / 60) }));
  return (
    <Box h={220}>
      <BarChart data={data} layout="vertical" margin={{ left: 10, right: 30 }}>
        <XAxis type="number" hide domain={[0, 100]} />
        <YAxis type="category" dataKey="name" width={100} tickLine={false} axisLine={false} />
        <Tooltip {...tip} cursor={{ fill: "#ffffff08" }} formatter={(v: number, _n, p: any) => [`${v}% · ${p.payload.min} menit`, "Waktu"]} />
        <Bar dataKey="pct" radius={[0, 6, 6, 0]} label={{ position: "right", fill: "#e8edf4", fontSize: 11, formatter: (v: number) => `${v}%` }}>
          {data.map((_, i) => <Cell key={i} fill={ZONE_COLORS[i]} />)}
        </Bar>
      </BarChart>
    </Box>
  );
}

export function WeeklyLoad({ data }: { data: { week: string; load: number; hard: number }[] }) {
  return (
    <Box>
      <BarChart data={data} margin={{ left: -14, right: 4, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="week" tickFormatter={shortDate} tickLine={false} axisLine={false} minTickGap={18} />
        <YAxis tickLine={false} axisLine={false} />
        <Tooltip {...tip} cursor={{ fill: "#ffffff08" }} labelFormatter={(l) => `Minggu ${l}`} formatter={(v: number, n) => [v, n === "load" ? "Training load (TRIMP)" : "Sesi berat"]} />
        <Bar dataKey="load" radius={[6, 6, 0, 0]}>
          {data.map((d, i) => {
            const prev = data.slice(Math.max(0, i - 4), i).map((x) => x.load);
            const avg = prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : d.load;
            const ratio = avg ? d.load / avg : 1;
            return <Cell key={d.week} fill={ratio > 1.5 ? C.rose : ratio > 1.3 ? C.amber : C.cyan} />;
          })}
        </Bar>
      </BarChart>
    </Box>
  );
}

export function LongRuns({ data }: { data: { week: string; longestKm: number }[] }) {
  return (
    <Box h={220}>
      <LineChart data={data} margin={{ left: -18, right: 4, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="week" tickFormatter={shortDate} tickLine={false} axisLine={false} minTickGap={18} />
        <YAxis tickLine={false} axisLine={false} />
        <Tooltip {...tip} formatter={(v: number) => [`${v} km`, "Lari terjauh"]} labelFormatter={(l) => `Minggu ${l}`} />
        <Line dataKey="longestKm" stroke={C.lime} strokeWidth={2.5} dot={{ r: 3, fill: C.lime }} />
      </LineChart>
    </Box>
  );
}

export function TsbBand({ data }: { data: { date: string; tsb: number }[] }) {
  return (
    <Box h={200}>
      <AreaChart data={data} margin={{ left: -18, right: 4, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDate} tickLine={false} axisLine={false} minTickGap={28} />
        <YAxis tickLine={false} axisLine={false} />
        <ReferenceArea y1={-30} y2={-60} fill="#fb718514" />
        <ReferenceArea y1={-10} y2={-30} fill="#fbbf2410" />
        <ReferenceArea y1={-10} y2={15} fill="#c6f4320d" />
        <Tooltip {...tip} formatter={(v: number) => [v, "Form (TSB)"]} />
        <Area dataKey="tsb" stroke={C.lime} fill="#c6f43222" strokeWidth={2} />
      </AreaChart>
    </Box>
  );
}
