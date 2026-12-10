import Link from "next/link";
import { NavLinks } from "./NavLinks";

export function Shell({ children, athlete }: { children: React.ReactNode; athlete: { name: string; avatar: string | null } }) {
  return (
    <div className="min-h-screen pb-24 md:pb-10">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-bg/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
          <Link href="/" className="flex items-center gap-2">
            <Logo />
            <div className="leading-none">
              <div className="num text-lg font-extrabold italic tracking-tight">RUNNING <span className="text-brand">PRO</span></div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-mute">Performance Lab</div>
            </div>
          </Link>
          <nav className="ml-6 hidden md:block"><NavLinks variant="top" /></nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-sm text-mute sm:block">{athlete.name}</span>
            {athlete.avatar?.startsWith("http") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={athlete.avatar} alt="" className="h-8 w-8 rounded-full border border-line object-cover" />
            ) : <div className="h-8 w-8 rounded-full bg-panel2" />}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-5 md:py-8">{children}</main>
      <footer className="mx-auto max-w-7xl px-4 pb-6 text-xs text-mute">
        Data aktivitas dari Strava · <span className="font-semibold text-brand">Powered by Strava</span>
      </footer>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur-xl md:hidden"><NavLinks variant="bottom" /></nav>
    </div>
  );
}

export function Logo() {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="9" fill="#fc4c02" />
      <path d="M8 22 L14 10 L18 18 L21 13 L25 22" fill="none" stroke="#07090d" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
