import "server-only";
import { cookies } from "next/headers";
import { hmac, safeEqual } from "./crypto";

const COOKIE = "rp_session";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export function createSession(athleteId: number) {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const body = `${athleteId}.${exp}`;
  cookies().set(COOKIE, `${body}.${hmac(body)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export function destroySession() {
  cookies().delete(COOKIE);
}

/** Returns the logged-in Strava athlete id, or null. */
export function getSessionAthleteId(): number | null {
  const raw = cookies().get(COOKIE)?.value;
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 3) return null;
  const [id, exp, sig] = parts;
  if (!safeEqual(sig, hmac(`${id}.${exp}`))) return null;
  if (Number(exp) < Date.now() / 1000) return null;
  const n = Number(id);
  return Number.isFinite(n) ? n : null;
}
