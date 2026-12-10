"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/", label: "Dashboard", icon: "M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z" },
  { href: "/analytics", label: "Analitik", icon: "M4 20V10m6 10V4m6 16v-7m4 7H2" },
  { href: "/coach", label: "Coach", icon: "M12 2a5 5 0 015 5v1a5 5 0 01-10 0V7a5 5 0 015-5zm-8 20a8 8 0 0116 0" },
  { href: "/activities", label: "Aktivitas", icon: "M4 6h16M4 12h16M4 18h10" },
  { href: "/settings", label: "Setelan", icon: "M12 15a3 3 0 100-6 3 3 0 000 6zm7.4-3a7.4 7.4 0 00-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 00-2-1.2L14.5 3h-5l-.4 2.6a7 7 0 00-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 000 2.4l-2 1.6 2 3.4 2.4-1a7 7 0 002 1.2l.4 2.6h5l.4-2.6a7 7 0 002-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z" },
];

export function NavLinks({ variant }: { variant: "top" | "bottom" }) {
  const path = usePathname();
  if (variant === "top")
    return (
      <ul className="flex gap-1">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className={`rounded-lg px-3 py-2 text-sm font-medium transition ${path === i.href ? "bg-panel2 text-ink" : "text-mute hover:text-ink"}`}>{i.label}</Link>
          </li>
        ))}
      </ul>
    );
  return (
    <ul className="grid grid-cols-5">
      {items.map((i) => {
        const active = path === i.href;
        return (
          <li key={i.href}>
            <Link href={i.href} className={`flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold ${active ? "text-brand" : "text-mute"}`}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={i.icon} /></svg>
              {i.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
