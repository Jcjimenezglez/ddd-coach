import { NextRequest, NextResponse } from "next/server";

const BASE = "https://api.opendota.com/api";

function getClientKey(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || req.ip || "unknown";
  const day = new Date();
  const d = `${day.getUTCFullYear()}-${day.getUTCMonth() + 1}-${day.getUTCDate()}`;
  return `reparse:${ip}:${d}`;
}

type IpDayState = { count: number; matches: Set<string> };
const memory = new Map<string, IpDayState>();
const DAILY_LIMIT = 5; // server-side safety limit per IP

export async function POST(req: NextRequest) {
  const url = new URL(req.url);
  const matchId = url.searchParams.get("match");
  if (!matchId) return NextResponse.json({ error: "missing match" }, { status: 400 });

  const key = getClientKey(req);
  const state = memory.get(key) || { count: 0, matches: new Set<string>() };
  if (state.count >= DAILY_LIMIT) return NextResponse.json({ error: "Daily limit reached" }, { status: 429 });

  // If this match was already requested today by this IP, don't spend budget
  if (state.matches.has(matchId)) {
    return NextResponse.json({ requested: false, reason: "already requested today" });
  }

  // If already parsed, don't spend budget
  try {
    const statusRes = await fetch(`${BASE}/request/${matchId}`, { cache: "no-store" });
    if (statusRes.ok) {
      const s = await statusRes.json();
      const st = s?.state || s?.status;
      if (st === "complete") {
        return NextResponse.json({ requested: false, state: st });
      }
    }
  } catch {}

  try {
    const upstream = await fetch(`${BASE}/request/${matchId}`, { method: "POST", cache: "no-store" });
    if (!upstream.ok) {
      const text = await upstream.text();
      return NextResponse.json({ error: `OpenDota: ${text}` }, { status: 502 });
    }
    const json = await upstream.json().catch(() => ({}));
    // Only increment if we actually requested a parse
    state.count += 1;
    state.matches.add(matchId);
    memory.set(key, state);
    return NextResponse.json({ ...json, requested: true });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "failed" }, { status: 500 });
  }
}


