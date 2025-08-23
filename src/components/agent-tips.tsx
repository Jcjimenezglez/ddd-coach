"use client";

import * as React from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";

type Tip = { title: string; description: string };

export function AgentTips({ matchId, playerAccountId, heroName }: { matchId: number; playerAccountId: number; heroName?: string }) {
  const [tips, setTips] = React.useState<Tip[] | null>(null);
  const [loading, setLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string>("");
  const [copied, setCopied] = React.useState<boolean>(false);
  const [regenTick, setRegenTick] = React.useState<number>(0);
  const [noveltyRun, setNoveltyRun] = React.useState<boolean>(false);
  const [editing, setEditing] = React.useState<{ idx: number; title: string; description: string } | null>(null);
  const [submittingIdx, setSubmittingIdx] = React.useState<number | null>(null);

  // Lightweight in-memory cache with TTL to avoid repeated fetch + LLM calls on quick refreshes
  // Keyed by matchId:playerAccountId:heroName
  const CACHE_TTL_MS = 60_000;
  const cacheRef = React.useRef<Map<string, { expires: number; tips: Tip[] }>>();
  if (!cacheRef.current) cacheRef.current = new Map();

  function cacheKey() {
    return `${matchId}:${playerAccountId}:${heroName || ""}`;
  }

  function escapeRegExp(s: string) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function stripHeroPrefix(title: string, hero: string) {
    if (!title || !hero) return title || "";
    const re = new RegExp(`^\\s*${escapeRegExp(hero)}\\s*:\\s*`, "i");
    return title.replace(re, "").trim();
  }

  function extractDelta(text: string): { raw: string; seconds: number; early: boolean } | null {
    // Look for (+mm:ss) or (-mm:ss)
    const m = /\(([+\-])\s*(\d{1,2}):(\d{2})\)/.exec(text);
    if (m) {
      const sign = m[1] === "-" ? -1 : 1;
      const min = parseInt(m[2] || "0", 10);
      const sec = parseInt(m[3] || "0", 10);
      const total = sign * (min * 60 + sec);
      return { raw: `${sign > 0 ? "+" : "-"}${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`, seconds: Math.abs(total), early: total < 0 };
    }
    return null;
  }

  async function copyAll() {
    if (!tips?.length) return;
    const hero = heroName || "Hero";
    const payload = tips
      .map((t) => {
        const cleanTitle = stripHeroPrefix(t.title || "", hero);
        return `- ${cleanTitle} — ${t.description}`;
      })
      .join("\n");
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  }

  React.useEffect(() => {
    let cancel = false;
    async function run() {
      try {
        setLoading(true);
        setError("");
        setTips(null);

        // serve from cache if fresh
        const key = cacheKey();
        const cached = cacheRef.current!.get(key);
        const now = Date.now();
        if (!noveltyRun && cached && cached.expires > now) {
          if (!cancel) {
            setTips(cached.tips);
            setLoading(false);
          }
          return;
        }

        // 1) Fetch raw match JSON from OpenDota via our server (to avoid CORS rate-limit surprises)
        const raw = await fetch(`https://api.opendota.com/api/matches/${matchId}`, { cache: "no-store" });
        if (!raw.ok) throw new Error("OpenDota match fetch failed");
        const matchJson = await raw.json();

        // 2) Build minimal analysis on the client using OpenDota JSON
        const player = (Array.isArray(matchJson.players) ? matchJson.players : []).find((p: any) => p?.account_id === playerAccountId);
        if (!player) throw new Error("Player not found in match");
        const purchases = (player.purchase_log || [])
          .filter((p: any) => p?.key && !String(p.key).startsWith("recipe"))
          .map((p: any) => ({ key: String(p.key), time: Number(p.time) }));
        const csArr: number[] = Array.isArray(player.lh_t) ? player.lh_t : [];
        const cs10 = typeof csArr[10] === "number" ? csArr[10] : (csArr.length ? csArr[Math.min(10, csArr.length - 1)] : undefined);
        const analysis = {
          matchId,
          player: {
            hero: heroName || String(player.hero_id || ""),
            role: undefined,
            lane: undefined,
            cs10,
            gpm: player.gold_per_min,
            xpm: player.xp_per_min,
            purchases,
            abilities: [],
          },
          opponents: [],
          allies: [],
          kills: player.kills,
          deaths: player.deaths,
          assists: player.assists,
          lastHits: player.last_hits,
          denies: player.denies,
          duration: matchJson.duration,
          // Extra context to improve diversity/quality of tips
          heroDamage: player.hero_damage,
          towerDamage: player.tower_damage,
          teamfightParticipation: player.teamfight_participation,
          stuns: player.stuns,
          laneRole: player.lane_role,
          isRadiant: player.isRadiant,
          teamScore: player.isRadiant ? matchJson.radiant_score : matchJson.dire_score,
        } as any;

        // 3) Recommend (ensure up to 6 tips)
        const recRes = await fetch("/api/agent/recommend", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ analysis, novelty: noveltyRun === true }),
        });
        let rec: any = null;
        try { rec = await recRes.json(); } catch { throw new Error("Recommender returned no JSON"); }
        if (!recRes.ok) throw new Error(rec?.error || "Recommender failed");
        const out: Tip[] = rec?.tips || rec?.raw?.tips || [];
        if (!Array.isArray(out) || out.length === 0) throw new Error("No tips produced");
        const six = out.slice(0, 6);
        if (!cancel) {
          setTips(six);
          // only cache non-novelty runs
          if (!noveltyRun) {
            cacheRef.current!.set(key, { tips: six, expires: Date.now() + CACHE_TTL_MS });
          }
          setNoveltyRun(false);
        }
      } catch (e: any) {
        if (!cancel) setError(e?.message || "Agent error");
      } finally {
        if (!cancel) setLoading(false);
      }
    }
    run();
    return () => {
      cancel = true;
    };
  }, [matchId, playerAccountId, regenTick]);

  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="rounded-[12px] border border-border bg-card p-4">
            <div className="mb-4 flex items-center gap-3">
              <Skeleton className="h-4 w-4 rounded-full" />
              <Skeleton className="h-4 w-40" />
            </div>
            <Skeleton className="h-16 w-full" />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return <div className="text-sm text-red-500">{error}</div>;
  }

  if (!tips) return null;

  const hero = heroName || "Hero";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="text-xs text-muted-foreground">Tips generadas para <span className="font-medium text-foreground">{hero}</span></div>
        <div className="flex items-center gap-2">
          <button onClick={copyAll} className="px-2 py-1 text-xs rounded border border-border bg-muted hover:bg-muted/80">
            {copied ? "Copiado" : "Copiar 6 tips"}
          </button>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {tips.map((t) => {
          const title = stripHeroPrefix(t.title || "", hero);
          const delta = extractDelta(t.title || "") || extractDelta(t.description || "");
          return (
            <div key={t.title} className="rounded-[12px] border border-border bg-card p-4">
              <div className="mb-4 flex items-center gap-2">
                <div className="h-1.5 w-1.5 rounded-full bg-green-500" />
                <div className="flex items-center gap-2 text-base font-semibold tracking-tight">
                  <span className="bg-gradient-to-r from-white to-white/60 bg-clip-text text-transparent">{title}</span>
                  {delta && (
                    <Badge className={`${delta.early ? "bg-green-500/15 text-green-600 border-green-600/20" : "bg-red-500/15 text-red-600 border-red-600/20"}`}>{delta.early ? "-" : "+"}{Math.round(delta.seconds / 60)}m</Badge>
                  )}
                </div>
              </div>
              {editing && editing.idx === tips.indexOf(t) ? (
                <div className="flex flex-col gap-2 p-3">
                  <input value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} className="w-full rounded border border-border bg-background px-2 py-1 text-sm" />
                  <textarea value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="w-full rounded border border-border bg-background px-2 py-1 text-sm min-h-[72px]" />
                  <div className="flex items-center gap-2">
                    <button onClick={() => setEditing(null)} className="px-2 py-1 text-xs rounded border border-border">Cancelar</button>
                    <button onClick={async () => {
                      const idx = tips.indexOf(t);
                      setSubmittingIdx(idx);
                      try {
                        await fetch("/api/agent/feedback", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            hero,
                            matchId,
                            verdict: "like",
                            original: { title: t.title, description: t.description },
                            edited: { title: editing.title, description: editing.description },
                            comment: "edited",
                          }),
                        });
                        setEditing(null);
                      } catch {} finally {
                        setSubmittingIdx(null);
                      }
                    }} className="px-2 py-1 text-xs rounded border border-border bg-muted hover:bg-muted/80 disabled:opacity-60" disabled={submittingIdx === tips.indexOf(t)}>
                      {submittingIdx === tips.indexOf(t) ? "Guardando..." : "Guardar"}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">{t.description}</p>
              )}
              <div className="flex items-center gap-2 p-3 pt-0">
                <button onClick={async () => {
                  const idx = tips.indexOf(t);
                  setSubmittingIdx(idx);
                  try {
                    await fetch("/api/agent/feedback", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ hero, matchId, verdict: "like", original: { title: t.title, description: t.description } }),
                    });
                  } catch {} finally {
                    setSubmittingIdx(null);
                  }
                }} className="px-2 py-1 text-xs rounded border border-border hover:bg-muted/60 disabled:opacity-60" disabled={submittingIdx === tips.indexOf(t)}>
                  {submittingIdx === tips.indexOf(t) ? "..." : "👍 Like"}
                </button>
                <button onClick={async () => {
                  const idx = tips.indexOf(t);
                  setSubmittingIdx(idx);
                  try {
                    await fetch("/api/agent/feedback", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ hero, matchId, verdict: "dislike", original: { title: t.title, description: t.description } }),
                    });
                  } catch {} finally {
                    setSubmittingIdx(null);
                  }
                }} className="px-2 py-1 text-xs rounded border border-border hover:bg-muted/60 disabled:opacity-60" disabled={submittingIdx === tips.indexOf(t)}>
                  {submittingIdx === tips.indexOf(t) ? "..." : "👎 Dislike"}
                </button>
                <button onClick={() => setEditing({ idx: tips.indexOf(t), title: stripHeroPrefix(t.title || "", hero), description: t.description })} className="ml-auto px-2 py-1 text-xs rounded border border-border">
                  Editar
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}


