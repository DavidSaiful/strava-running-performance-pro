import { NextResponse } from "next/server";
import { destroySession } from "@/lib/session";
import { checkOrigin } from "@/lib/http";
import { env } from "@/lib/env";

export async function POST(req: Request) {
  if (!checkOrigin(req)) return NextResponse.json({ error: "bad origin" }, { status: 403 });
  destroySession();
  return NextResponse.redirect(`${env.appUrl}/login`, 303);
}
