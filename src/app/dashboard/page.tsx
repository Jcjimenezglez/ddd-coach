import { getSession } from "@/lib/session";
import { AgentTips } from "@/components/agent-tips";
import { getRecentMatch, getMatchItems, getMatchAssets, didPlayerWin } from "@/lib/opendota";
import { Card, CardTitle, CardHeader, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ShieldAlert, Swords, Gauge, Timer, Eye, CircleDollarSign, Flame, Shield, HeartPulse, Dot } from "lucide-react";
import { Button } from "@/components/ui/button";

export default async function Dashboard() {
  const session = await getSession();
  if (!session) {
    return (
      <main className="min-h-dvh grid place-items-center text-foreground">
        <a href="/api/auth/steam" className="px-4 py-2 rounded border border-border">Sign in with Steam</a>
      </main>
    );
  }

  const recent = await getRecentMatch(session.steamId32);
  const matchId = recent?.match_id as number;
  const items = matchId ? await getMatchItems(matchId, session.steamId32) : null;
  const assets = recent && items ? await getMatchAssets(recent, session.steamId32) : null;

  function computeNet(m: { gold_per_min?: number; duration?: number }) {
    if (!m?.gold_per_min || !m?.duration) return "-";
    const net = Math.round((m.gold_per_min * m.duration) / 60);
    return `${(net / 1000).toFixed(1)}k`;
  }

  function RowPills({ count }: { count: number }) {
    return (
      <div className="flex items-center gap-2">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="h-8 w-8 rounded-md bg-muted" />
        ))}
      </div>
    );
  }

  function renderItemsTimeline(itemsArr: Array<{ name: string; time?: string; img: string }>, duration?: number) {
    const parts: React.ReactNode[] = [];
    const toSeconds = (t?: string) => {
      if (!t) return 0;
      const [m, s] = t.split(":").map((x) => parseInt(x, 10));
      return (m || 0) * 60 + (s || 0);
    };
    let currentBucket = 0;
    for (let i = 0; i < itemsArr.length; i++) {
      const it = itemsArr[i];
      const sec = toSeconds(it.time);
      const min = Math.floor(sec / 60);
      while (min >= currentBucket + 5) {
        currentBucket += 5;
        parts.push(
          <div key={`sep-${currentBucket}-${i}`} className="mx-2 inline-flex h-10 items-end">
            <div className="h-10 w-px bg-border" />
            <div className="ml-1 text-[10px] text-muted-foreground">{currentBucket}'</div>
          </div>
        );
      }
      parts.push(
        <div key={`it-${i}`} className="group relative inline-flex flex-col items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={it.img} alt={it.name} className="h-8 w-8 rounded-md shadow-sm ring-1 ring-border" />
          {it.time && <div className="mt-1 text-[10px] text-muted-foreground">{it.time}</div>}
          <div className="pointer-events-none absolute left-1/2 top-full z-10 hidden -translate-x-1/2 rounded-md border border-border bg-card px-2 py-1 text-[10px] text-muted-foreground group-hover:block">
            {it.name}{it.time ? ` • ${it.time}` : ""}
          </div>
        </div>
      );
    }
    if (typeof duration === "number") {
      const totalMin = Math.ceil(duration / 60);
      while (totalMin >= currentBucket + 5) {
        currentBucket += 5;
        parts.push(
          <div key={`sep-end-${currentBucket}`} className="mx-2 inline-flex h-10 items-end">
            <div className="h-10 w-px bg-border" />
            <div className="ml-1 text-[10px] text-muted-foreground">{currentBucket}'</div>
          </div>
        );
      }
    }
    return parts;
  }

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto max-w-screen-2xl px-4 md:px-6 py-10 grid gap-6">
        <header className="flex items-center justify-between">
          <div className="text-lg font-semibold">Your Last Match</div>
          <Button asChild variant="outline" size="sm"><a href="/api/auth/steam?mode=start">Switch account</a></Button>
        </header>
        {recent && (
          <div className="rounded-[12px] border border-white/10 bg-card/60 backdrop-blur shadow-card">
            <CardHeader className="flex flex-row items-start justify-between gap-6">
              <div className="flex items-start gap-4">
                {assets?.heroImg ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={assets.heroImg} alt="hero" className="h-12 w-12 rounded-[12px] object-cover ring-1 ring-border" />
                ) : (
                  <div className="h-12 w-12 rounded-[12px] bg-muted" />
                )}
                <div>
                  <div className="card-title">Your last match</div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span>Match #{recent.match_id} • {didPlayerWin(recent) ? "Win" : "Loss"}</span>
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
              {[
                { label: "NET", value: computeNet(recent) },
                { label: "LVL", value: String(items?.playerLevel ?? recent.level ?? "-") },
                { label: "K/D/A", value: `${recent.kills}/${recent.deaths}/${recent.assists}` },
                { label: "LH/DN", value: `${recent.last_hits ?? 0}/${recent.denies ?? 0}` },
                { label: "GPM/XPM", value: `${recent.gold_per_min ?? 0}/${recent.xp_per_min ?? 0}` },
                { label: "HD", value: String(recent.hero_damage ?? 0) },
                { label: "TD", value: String(recent.tower_damage ?? 0) },
                { label: "HH", value: String(recent.hero_healing ?? 0) },
              ].map((s) => (
                <div key={s.label} className="rounded-[12px] border border-border bg-card p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                    {s.label === "NET" ? (
                      <CircleDollarSign className="h-4 w-4" />
                    ) : s.label === "LVL" ? (
                      <Gauge className="h-4 w-4" />
                    ) : s.label === "K/D/A" ? (
                      <Swords className="h-4 w-4" />
                    ) : s.label === "LH/DN" ? (
                      <Eye className="h-4 w-4" />
                    ) : s.label === "GPM/XPM" ? (
                      <Timer className="h-4 w-4" />
                    ) : s.label === "HD" ? (
                      <Flame className="h-4 w-4" />
                    ) : s.label === "TD" ? (
                      <Shield className="h-4 w-4" />
                    ) : s.label === "HH" ? (
                      <HeartPulse className="h-4 w-4" />
                    ) : (
                      <ShieldAlert className="h-4 w-4" />
                    )}
                    <span>{s.label}</span>
                  </div>
                  <div className="text-2xl font-semibold tracking-tight">{s.value}</div>
                </div>
              ))}
            </div>

            <Separator className="mt-6" />

            <Tabs defaultValue="items" className="mt-8">
              <TabsList>
                <TabsTrigger value="items">Items</TabsTrigger>
                <TabsTrigger value="levels">Levels</TabsTrigger>
              </TabsList>
              <TabsContent value="items" className="mt-4">
                <Card className="p-4">
                  <CardTitle className="mb-3 text-xs text-muted-foreground">Items timeline</CardTitle>
                  {assets?.itemInfos && assets.itemInfos.length > 0 ? (
                    <div className="w-full overflow-x-auto whitespace-nowrap">
                      <div className="scroll-thin pr-2">{renderItemsTimeline(assets.itemInfos, recent.duration)}</div>
                    </div>
                  ) : (
                    <RowPills count={6} />)
                  }
                </Card>
              </TabsContent>
              <TabsContent value="levels" className="mt-4">
                <Card className="p-4">
                  <CardTitle className="mb-3 text-xs text-muted-foreground">Levels</CardTitle>
                  {assets?.abilityInfos?.length ? (
                    <div className="flex items-center gap-2">
                      {assets.abilityInfos.map((ab, i) => (
                        <TooltipProvider key={i}>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={ab.img} alt={ab.name} className="h-8 w-8 rounded-[12px] ring-1 ring-border" />
                            </TooltipTrigger>
                            <TooltipContent>
                              {ab.name}{ab.time ? ` • ${ab.time}` : ""}
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      ))}
                    </div>
                  ) : (
                    <RowPills count={8} />
                  )}
                </Card>
              </TabsContent>
            </Tabs>
            </CardContent>
          </div>
        )}

        {matchId && (
          <div>
            <div className="text-sm mb-3 text-muted-foreground">Recommendations</div>
            <AgentTips matchId={matchId} playerAccountId={session.steamId32} heroName={assets?.heroName} />
          </div>
        )}
      </div>
    </main>
  );
}


