import { NextRequest, NextResponse } from "next/server";
import { createSession, steam64To32 } from "@/lib/session";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const steamId64 = searchParams.get("steamId64");
  if (!steamId64) return NextResponse.redirect("/auth/error?reason=missing_id");
  const steamId32 = steam64To32(steamId64);
  await createSession({ steamId64, steamId32 });
  const origin = `${req.nextUrl.protocol}//${req.nextUrl.host}`;
  return NextResponse.redirect(`${origin}/dashboard`);
}

export const dynamic = "force-dynamic";

