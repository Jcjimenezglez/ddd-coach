import { NextRequest, NextResponse } from "next/server";

const BASE = "https://api.opendota.com/api";

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const matchId = url.searchParams.get("match");
  if (!matchId) return NextResponse.json({ error: "missing match" }, { status: 400 });
  try {
    const r = await fetch(`${BASE}/request/${matchId}`, { cache: "no-store" });
    if (!r.ok) return NextResponse.json({ error: "OpenDota status error" }, { status: 502 });
    const json = await r.json();
    return NextResponse.json(json);
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "failed" }, { status: 500 });
  }
}


