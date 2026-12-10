import { NextResponse } from "next/server";
import { authorizeUrl } from "@/lib/strava";
import { randomToken } from "@/lib/crypto";

export const dynamic = "force-dynamic";

export async function GET() {
  const state = randomToken();
  const res = NextResponse.redirect(authorizeUrl(state));
  res.cookies.set("rp_oauth_state", state, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 600,
  });
  return res;
}
