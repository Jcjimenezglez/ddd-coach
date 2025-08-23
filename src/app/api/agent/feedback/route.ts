import { NextRequest, NextResponse } from "next/server";
import { kv } from "@/lib/store";

type Verdict = "like" | "dislike";

type FeedbackItem = {
  hero: string;
  matchId?: number;
  original: { title: string; description: string };
  edited?: { title?: string; description?: string } | null;
  comment?: string;
  verdict: Verdict;
  ts: number;
};

// In-memory feedback store keyed by hero (lowercased)
const FEEDBACK_MEM: Map<string, FeedbackItem[]> = (globalThis as any).__FEEDBACK_STORE__ || new Map();
(globalThis as any).__FEEDBACK_STORE__ = FEEDBACK_MEM;
const FB_KEY = (hero: string) => `fb:${hero.toLowerCase()}`;

export async function POST(req: NextRequest) {
  const { hero, matchId, original, edited, comment, verdict } = await req.json().catch(() => ({}));
  if (!hero || !original || !original.title) {
    return NextResponse.json({ error: "missing hero/original" }, { status: 400 });
  }
  if (verdict !== "like" && verdict !== "dislike") {
    return NextResponse.json({ error: "invalid verdict" }, { status: 400 });
  }
  const key = String(hero).toLowerCase();
  const list = (await kv.get<FeedbackItem[]>(FB_KEY(key))) || FEEDBACK_MEM.get(key) || [];
  const item: FeedbackItem = {
    hero: key,
    matchId: typeof matchId === "number" ? matchId : undefined,
    original: { title: String(original.title || ""), description: String(original.description || "") },
    edited: edited ? { title: edited.title ? String(edited.title) : undefined, description: edited.description ? String(edited.description) : undefined } : null,
    comment: comment ? String(comment) : undefined,
    verdict,
    ts: Date.now(),
  };
  list.unshift(item);
  const slice = list.slice(0, 500);
  FEEDBACK_MEM.set(key, slice);
  await kv.set(FB_KEY(key), slice);
  return NextResponse.json({ ok: true });
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const hero = searchParams.get("hero");
  if (!hero) return NextResponse.json({ error: "missing hero" }, { status: 400 });
  const key = hero.toLowerCase();
  const list = (await kv.get<FeedbackItem[]>(FB_KEY(key))) || FEEDBACK_MEM.get(key) || [];
  return NextResponse.json({ feedback: list });
}


