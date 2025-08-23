import { NextRequest, NextResponse } from "next/server";
import { RECOMMENDER_SYSTEM, REPAIR_SYSTEM } from "@/lib/agent/prompts";
import { callLLM } from "@/lib/agent/llm";
import { kv } from "@/lib/store";

// In-memory per-runtime store of accepted tips per hero (max 100)
const TIP_MEM: Map<string, Array<{ title: string; description: string; ts: number }>> = (globalThis as any).__TIP_STORE__ || new Map();
// @ts-ignore
(globalThis as any).__TIP_STORE__ = TIP_MEM;
const TIP_KEY = (hero: string) => `tips:${hero.toLowerCase()}`;

// Feedback store (shared with feedback route if same runtime)
const FEEDBACK_MEM: Map<string, Array<{ verdict: "like"|"dislike"; original: { title: string; description: string } }>> = (globalThis as any).__FEEDBACK_STORE__ || new Map();

export async function POST(req: NextRequest) {
  const { analysis, novelty } = await req.json().catch(() => ({}));
  if (!analysis) return NextResponse.json({ error: "missing analysis" }, { status: 400 });

  const content = await callLLM({
    model: process.env.LLM_MODEL || "gemini-2.0-flash-lite-preview-02-05",
    system: RECOMMENDER_SYSTEM,
    user: JSON.stringify(analysis),
    expectJson: true,
  });
  try {
    const parsed = JSON.parse(content);
    // Hard filter: if any tip mentions a different hero than player's hero, rewrite using a small repair pass
    const hero = analysis?.player?.hero;
    const opponents = analysis?.opponents || [];
    const allies = analysis?.allies || [];
    const allowedItems: string[] = (analysis?.player?.purchases || []).map((p: any) => p.key);
    if (hero && parsed?.tips?.some((t: any) => {
      const txt = `${t?.title || ""} ${t?.description || ""}`;
      const badHero = /\b(anti-mage|am|lina|puck|invoker|spectre|riki|medusa|phantom\s+lancer|pl\b|zeus|viper|shadow\s+fiend|sf\b|drow|pudge|juggernaut|pa\b|phantom\s+assassin|earthshaker|qop|queen\s+of\s+pain|bloodseeker|bs\b|ns\b|night\s+stalker|hoodwink|dazzle|lion)\b/i.test(txt) && !new RegExp(`\\b${hero}\\b`, "i").test(txt);
      const badBF = /\bbattle\s*fury\b/i.test(txt) && !allowedItems.includes("battle_fury");
      const badManta = /\bmanta\b/i.test(txt) && !allowedItems.includes("manta");
      return badHero || badBF || badManta;
    })) {
      const repaired = await callLLM({
        model: process.env.LLM_MODEL || "gemini-2.0-flash-lite-preview-02-05",
        system: REPAIR_SYSTEM,
        user: JSON.stringify({ hero, opponents, allies, allowedItems, tips: parsed.tips }),
        expectJson: true,
      });
      try { const fixed = JSON.parse(repaired); return NextResponse.json(fixed); } catch {}
    }
    // Sanitize foreign hero mentions just in case the model slipped
    if (parsed?.tips && (opponents.length || allies.length) && hero) {
      const others: string[] = [...opponents, ...allies]
        .filter(Boolean)
        .map((s: string) => String(s));
      const hy = "[-‑–—\\s]?"; // hyphen variations or space
      // Lightweight evaluation + reordering by impact
      const scored = parsed.tips.map((t: any) => {
        let title = String(t?.title || "");
        let description = String(t?.description || "");
        for (const name of others) {
          const pattern = name.replace(/[\-\s]+/g, hy).replace(/([.*+?^${}()|\[\]\\])/g, "\\$1");
          const re = new RegExp(`\\b${pattern}\\b`, "gi");
          title = title.replace(re, hero);
          description = description.replace(re, hero);
        }
        // score: prioritize timings keywords and larger deltas
        let score = 0;
        const txt = `${title} ${description}`.toLowerCase();
        if (/\b(boots|bkb|midas|shard|aghanim|blink|radiance|bfury|desolator|manta|travel)\b/.test(txt)) score += 3;
        if (/\b(cs@?10|cs @10|cs at 10|gpm|xpm)\b/.test(txt)) score += 2;
        const m = /\(([+\-])\s*(\d{1,2}):(\d{2})\)/.exec(`${title} ${description}`);
        if (m) {
          const sign = m[1] === '-' ? -1 : 1;
          const minutes = parseInt(m[2] || '0', 10);
          const secs = parseInt(m[3] || '0', 10);
          const total = sign * (minutes * 60 + secs);
          score += Math.min(5, Math.floor(Math.abs(total) / 60));
        }
        // incorporate feedback
        const heroKey = String(hero).toLowerCase();
        const fb = FEEDBACK_MEM.get(heroKey) || [];
        const key = `${title}::${description}`.toLowerCase();
        let likeCount = 0;
        let dislikeCount = 0;
        for (const f of fb) {
          const k2 = `${String(f.original.title).toLowerCase()}::${String(f.original.description).toLowerCase()}`;
          if (k2 === key) {
            if (f.verdict === "like") likeCount += 1; else dislikeCount += 1;
          }
        }
        score += likeCount * 1.5 - dislikeCount * 2;
        return { title, description, score };
      });
      scored.sort((a: any, b: any) => b.score - a.score);
      let tips = scored.map(({ title, description }: any) => ({ title, description })).slice(0, 6);
      // Evaluate against per-hero store for novelty if requested
      if (hero && novelty === true) {
        const key = String(hero).toLowerCase();
        const seen = (await kv.get<{ title: string; description: string; ts: number }[]>(TIP_KEY(key))) || TIP_MEM.get(key) || [];
        const exists = new Set(seen.map((t) => `${t.title}::${t.description}`.toLowerCase()));
        const novel: Array<{ title: string; description: string }> = [];
        const rest: Array<{ title: string; description: string }> = [];
        for (const t of tips) {
          const k = `${t.title}::${t.description}`.toLowerCase();
          if (!exists.has(k)) novel.push(t); else rest.push(t);
        }
        tips = [...novel, ...rest].slice(0, 6);
        // Append new ones to store (cap 100)
        const updated = [...seen];
        for (const t of novel) {
          updated.unshift({ ...t, ts: Date.now() });
        }
        const slice = updated.slice(0, 100);
        TIP_MEM.set(key, slice);
        await kv.set(TIP_KEY(key), slice);
      } else if (hero) {
        // On non-novelty runs, also record first-time tips up to cap
        const key = String(hero).toLowerCase();
        const seen = (await kv.get<{ title: string; description: string; ts: number }[]>(TIP_KEY(key))) || TIP_MEM.get(key) || [];
        const exists = new Set(seen.map((t) => `${t.title}::${t.description}`.toLowerCase()));
        const updated = [...seen];
        for (const t of tips) {
          const k = `${t.title}::${t.description}`.toLowerCase();
          if (!exists.has(k)) updated.unshift({ ...t, ts: Date.now() });
        }
        const slice = updated.slice(0, 100);
        TIP_MEM.set(key, slice);
        await kv.set(TIP_KEY(key), slice);
      }
      return NextResponse.json({ tips });
    }
    // Always perform lightweight evaluation + reordering even if no opponents/allies were provided
    if (parsed?.tips?.length) {
      // Preload feedback once (avoid await inside map)
      const hero2 = analysis?.player?.hero;
      const fbList: Array<{ verdict: 'like'|'dislike'; original: { title: string; description: string } }>
        = hero2 ? ((await kv.get<{ verdict: 'like'|'dislike'; original: { title: string; description: string } }[]>(`fb:${String(hero2).toLowerCase()}`)) || FEEDBACK_MEM.get(String(hero2).toLowerCase()) || []) : [];

      const scored = parsed.tips.map((t: any) => {
        const title = String(t?.title || "");
        const description = String(t?.description || "");
        let score = 0;
        const txt = `${title} ${description}`.toLowerCase();
        if (/\b(boots|bkb|midas|shard|aghanim|blink|radiance|bfury|desolator|manta|travel)\b/.test(txt)) score += 3;
        if (/\b(cs@?10|cs @10|cs at 10|gpm|xpm)\b/.test(txt)) score += 2;
        const m = /\(([+\-])\s*(\d{1,2}):(\d{2})\)/.exec(`${title} ${description}`);
        if (m) {
          const sign = m[1] === '-' ? -1 : 1;
          const minutes = parseInt(m[2] || '0', 10);
          const secs = parseInt(m[3] || '0', 10);
          const total = sign * (minutes * 60 + secs);
          score += Math.min(5, Math.floor(Math.abs(total) / 60));
        }
        // include feedback
        if (hero2 && fbList.length) {
          const key = `${title}::${description}`.toLowerCase();
          let likeCount = 0;
          let dislikeCount = 0;
          for (const f of fbList) {
            const k2 = `${String(f.original.title).toLowerCase()}::${String(f.original.description).toLowerCase()}`;
            if (k2 === key) {
              if (f.verdict === 'like') likeCount += 1; else dislikeCount += 1;
            }
          }
          score += likeCount * 1.5 - dislikeCount * 2;
        }
        return { title, description, score };
      });
      scored.sort((a: any, b: any) => b.score - a.score);
      let tips = scored.map(({ title, description }: any) => ({ title, description })).slice(0, 6);
      // Apply novelty/store logic if hero known
      const hero = analysis?.player?.hero;
      if (hero && novelty === true) {
        const key = String(hero).toLowerCase();
        const seen = (await kv.get<{ title: string; description: string; ts: number }[]>(TIP_KEY(key))) || TIP_MEM.get(key) || [];
        const exists = new Set(seen.map((t) => `${t.title}::${t.description}`.toLowerCase()));
        const novel: Array<{ title: string; description: string }> = [];
        const rest: Array<{ title: string; description: string }> = [];
        for (const t of tips) {
          const k = `${t.title}::${t.description}`.toLowerCase();
          if (!exists.has(k)) novel.push(t); else rest.push(t);
        }
        tips = [...novel, ...rest].slice(0, 6);
        const updated = [...seen];
        for (const t of novel) updated.unshift({ ...t, ts: Date.now() });
        const slice = updated.slice(0, 100);
        TIP_MEM.set(key, slice);
        await kv.set(TIP_KEY(key), slice);
      } else if (hero) {
        const key = String(hero).toLowerCase();
        const seen = (await kv.get<{ title: string; description: string; ts: number }[]>(TIP_KEY(key))) || TIP_MEM.get(key) || [];
        const exists = new Set(seen.map((t) => `${t.title}::${t.description}`.toLowerCase()));
        const updated = [...seen];
        for (const t of tips) {
          const k = `${t.title}::${t.description}`.toLowerCase();
          if (!exists.has(k)) updated.unshift({ ...t, ts: Date.now() });
        }
        const slice = updated.slice(0, 100);
        TIP_MEM.set(key, slice);
        await kv.set(TIP_KEY(key), slice);
      }
      return NextResponse.json({ tips });
    }
    return NextResponse.json(parsed);
  } catch {
    return NextResponse.json({ raw: content }, { status: 200 });
  }
}


