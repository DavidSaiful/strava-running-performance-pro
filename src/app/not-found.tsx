import Link from "next/link";
export default function NotFound() {
  return <main className="grid min-h-screen place-items-center"><div className="text-center"><div className="num text-6xl font-bold italic text-brand">404</div><Link href="/" className="mt-4 inline-block text-sm text-mute">Kembali ke dashboard</Link></div></main>;
}
