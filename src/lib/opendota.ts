export type RecentMatch = {
  match_id: number;
  kills: number;
  deaths: number;
  assists: number;
  hero_id?: number;
  hero_damage?: number;
  tower_damage?: number;
  hero_healing?: number;
  gold_per_min?: number;
  xp_per_min?: number;
  last_hits?: number;
  denies?: number;
  level?: number;
  radiant_win?: boolean;
  player_slot?: number;
  duration?: number;
};

export type MatchPlayerItems = {
  items: string[]; // ordered purchase keys (first 6)
  neutralTime?: string;
  artifactTime?: string;
  levelBreakpoints?: string[];
  purchases: Array<{ key: string; time: number }>;
  playerLevel?: number;
  laneRole?: number;
  cs10?: number;
  heroId?: number;
  enemyHeroIds?: number[];
  enemyHeroNames?: string[];
};

const BASE = "https://api.opendota.com/api";
const CDN = "https://cdn.cloudflare.steamstatic.com";

export async function getRecentMatch(accountId: number): Promise<RecentMatch | null> {
  const res = await fetch(`${BASE}/players/${accountId}/recentMatches?limit=1`, {
    cache: "no-store",
    next: { revalidate: 0 },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as RecentMatch[];
  return data[0] ?? null;
}

export async function getMatchSummaryById(matchId: number, accountId: number): Promise<RecentMatch | null> {
  const res = await fetch(`${BASE}/matches/${matchId}`, { cache: "no-store", next: { revalidate: 0 } });
  if (!res.ok) return null;
  const data = await res.json();
  const player = (data.players as any[]).find((p) => p.account_id === accountId);
  if (!player) return null;
  return {
    match_id: data.match_id,
    kills: player.kills,
    deaths: player.deaths,
    assists: player.assists,
    hero_id: player.hero_id,
    hero_damage: player.hero_damage,
    tower_damage: player.tower_damage,
    hero_healing: player.hero_healing,
    gold_per_min: player.gold_per_min,
    xp_per_min: player.xp_per_min,
    last_hits: player.last_hits,
    denies: player.denies,
    level: player.level,
    radiant_win: data.radiant_win,
    player_slot: player.player_slot,
    duration: data.duration,
  };
}

export async function getMatchItems(matchId: number, accountId: number): Promise<MatchPlayerItems | null> {
  const res = await fetch(`${BASE}/matches/${matchId}`, { cache: "no-store", next: { revalidate: 0 } });
  if (!res.ok) return null;
  const data = await res.json();
  const player = (data.players as any[]).find((p) => p.account_id === accountId);
  if (!player) return null;

  // We only need counts/timestamps to render placeholders.
  // include every purchase (including consumables and TP); only drop recipes
  let purchases: Array<{ key: string; time: number }> = (player.purchase_log || [])
    .filter((p: any) => p.key && !String(p.key).startsWith("recipe"))
    .sort((a, b) => a.time - b.time);
  if (!purchases.length) {
    // Trigger parse so next refresh has data
    try { await fetch(`${BASE}/request/${matchId}`, { method: "POST", cache: "no-store" }); } catch {}
  }
  const items = purchases.map((p) => p.key);
  // If still empty, at least include current inventory without times
  if (!items.length) {
    const inv: string[] = [];
    const keys = ["item_0","item_1","item_2","item_3","item_4","item_5","backpack_0","backpack_1","backpack_2","item_neutral"];
    for (const k of keys) {
      const id = (player as any)[k];
      if (typeof id === "number" && id > 0) inv.push(String(id));
    }
    // map item ids to names using constants endpoint
    try {
      const itemsRes = await fetch(`${BASE}/constants/items`, { cache: "force-cache" });
      if (itemsRes.ok) {
        const itemConsts = (await itemsRes.json()) as Record<string, { id: number; img: string; dname?: string }>;
        const byId = new Map<number, string>();
        Object.entries(itemConsts).forEach(([key, val]) => byId.set(val.id, key));
        const names = inv.map((id) => byId.get(Number(id))).filter(Boolean) as string[];
        if (names.length) {
          return { items: names, neutralTime: undefined, artifactTime: undefined, levelBreakpoints: Array.from({ length: 4 }).map((_, i) => `${i}:00`), purchases: [], playerLevel: player.level, laneRole: player.lane_role };
        }
      }
    } catch {}
  }

  // Neutral item time (first neutral purchase)
  const neutralPurchase = purchases.find((p) => p.key && p.key.includes("neutral"));
  const neutralTime = neutralPurchase ? secondsToClock(Math.max(0, neutralPurchase.time)) : undefined;

  // Artifact example: BKB or similar core item
  const core = purchases.find((p) => ["black_king_bar", "blink", "radiance", "sange_and_yasha"].includes(p.key));
  const artifactTime = core ? secondsToClock(Math.max(0, core.time)) : undefined;

  // Fake level breakpoints using ability_upgrades if present; otherwise placeholders
  const levelBreakpoints = Array.from({ length: 4 }).map((_, i) => `${i}:00`);

  // CS timeline (@10 if available)
  const lhT: number[] | undefined = player.lh_t;
  const cs10: number | undefined = Array.isArray(lhT)
    ? (lhT[10] ?? lhT[Math.min(10, lhT.length - 1)])
    : undefined;

  // Enemy heroes
  const enemyHeroIds: number[] = (data.players as any[])
    .filter((p) => p.isRadiant !== player.isRadiant)
    .map((p) => p.hero_id)
    .filter((x) => typeof x === "number");

  // Map to names (localized) for smarter recommendations
  let enemyHeroNames: string[] | undefined;
  try {
    const constantsRes = await fetch(`${BASE}/constants/heroes`, { cache: "force-cache" });
    if (constantsRes.ok) {
      const heroes = (await constantsRes.json()) as Record<string, { id: number; localized_name: string; name: string }>;
      const byId = new Map<number, string>();
      Object.values(heroes).forEach((h) => byId.set(h.id, h.localized_name || h.name));
      enemyHeroNames = enemyHeroIds.map((id) => byId.get(id) || String(id));
    }
  } catch {}

  return {
    items,
    neutralTime,
    artifactTime,
    levelBreakpoints,
    purchases,
    playerLevel: player.level,
    laneRole: player.lane_role,
    cs10,
    heroId: player.hero_id,
    enemyHeroIds,
    enemyHeroNames,
  };
}

function secondsToClock(s: number): string {
  const mm = Math.floor(s / 60).toString();
  const ss = Math.floor(s % 60)
    .toString()
    .padStart(2, "0");
  return `${mm}:${ss}`;
}

// --- Constants & asset helpers ---
type HeroConst = { id: number; name: string; localized_name: string; img: string };
type ItemConst = { id: number; img: string; dname?: string; neutral_tier?: number };
type HeroAbilitiesConst = { abilities: string[] };

export type MatchAssets = {
  heroImg?: string;
  heroName?: string;
  itemImgs: string[];
  neutralImg?: string;
  artifactImg?: string;
  abilityImgs: string[];
  itemInfos: Array<{ name: string; time?: string; img: string }>;
  neutralInfo?: { name: string; time?: string; img: string };
  artifactInfo?: { name: string; time?: string; img: string };
  abilityInfos: Array<{ name: string; time?: string; img: string }>;
};

async function getConstants() {
  const [heroesRes, itemsRes, heroAbilitiesRes] = await Promise.all([
    fetch(`${BASE}/constants/heroes`, { cache: "force-cache" }),
    fetch(`${BASE}/constants/items`, { cache: "force-cache" }),
    fetch(`${BASE}/constants/hero_abilities`, { cache: "force-cache" }),
  ]);
  const [heroes, items, heroAbilities] = await Promise.all([
    heroesRes.json() as Promise<Record<string, HeroConst>>,
    itemsRes.json() as Promise<Record<string, ItemConst>>,
    heroAbilitiesRes.json() as Promise<Record<string, HeroAbilitiesConst>>,
  ]);
  return { heroes, items, heroAbilities };
}

export async function getMatchAssets(match: RecentMatch, accountId: number): Promise<MatchAssets> {
  let constants: Awaited<ReturnType<typeof getConstants>> | undefined;
  try {
    constants = await getConstants();
  } catch {
    // continue with fallback image building
  }

  // Hero image
  const hero = constants ? Object.values(constants.heroes).find((h) => h.id === match.hero_id) : undefined;
  const heroImg = hero ? `${CDN}${hero.img}` : undefined;
  const heroName = hero?.localized_name || hero?.name;

  // Items & times from per-match detail
  const detail = await getMatchItems(match.match_id, accountId);

  const itemImgs: string[] = [];
  const itemInfos: Array<{ name: string; time?: string; img: string }> = [];
  if (detail?.purchases?.length) {
    for (const p of detail.purchases) {
      let img: string | undefined;
      let name: string = p.key;
      if (constants) {
        const item = constants.items[p.key as keyof typeof constants.items];
        if (item?.img) {
          img = `${CDN}${item.img}`;
          name = item.dname || p.key;
        }
      }
      if (!img) {
        // Fallback to deterministic path even without constants
        img = `${CDN}/apps/dota2/images/dota_react/items/${p.key}.png`;
        name = p.key.replace(/_/g, " ");
      }
      itemImgs.push(img);
      itemInfos.push({ name, time: secondsToClock(Math.max(0, p.time)), img });
    }
  }

  // Neutral and artifact images based on heuristic from purchase keys
  let neutralImg: string | undefined;
  let artifactImg: string | undefined;
  let neutralInfo: { name: string; time?: string; img: string } | undefined;
  let artifactInfo: { name: string; time?: string; img: string } | undefined;
  if (detail?.items) {
    if (constants) {
      for (const n in constants.items) {
        const item = constants.items[n];
        if (!item) continue;
        if (!neutralImg && item.neutral_tier && item.neutral_tier > 0 && detail.items.includes(n)) {
          const img = `${CDN}${item.img}`;
          neutralImg = img;
          const p = detail.purchases.find((x) => x.key === n);
          neutralInfo = { name: item.dname || n, time: p ? secondsToClock(Math.max(0, p.time)) : undefined, img };
        }
      }
      const coreKeys = ["black_king_bar", "blink", "radiance", "sange_and_yasha", "desolator", "manta"];
      const coreKey = coreKeys.find((k) => detail.items.includes(k));
      if (coreKey) {
        const c = constants.items[coreKey];
        if (c?.img) {
          const img = `${CDN}${c.img}`;
          artifactImg = img;
          const p = detail.purchases.find((x) => x.key === coreKey);
          artifactInfo = { name: c.dname || coreKey, time: p ? secondsToClock(Math.max(0, p.time)) : undefined, img };
        }
      }
    }
  }

  // Ability icons for the hero (first 4)
  const abilityImgs: string[] = [];
  const abilityInfos: Array<{ name: string; time?: string; img: string }> = [];
  try {
    const detailRes = await fetch(`${BASE}/matches/${match.match_id}`, { cache: "no-store" });
    if (detailRes.ok) {
      const matchData = await detailRes.json();
      const player = (matchData.players as any[]).find((p) => p.account_id === accountId);
      const abilityIds: number[] = player?.ability_upgrades_arr ?? [];
      // map id -> name
      const idsRes = await fetch(`${BASE}/constants/ability_ids`, { cache: "force-cache" });
      const idsMap = (await idsRes.json()) as Record<string, string>;
      const upgs: Array<{ ability?: number; time?: number }> = player?.ability_upgrades || [];
      const timesById = new Map<number, number>();
      for (const u of upgs) if (typeof u.ability === "number" && typeof u.time === "number") timesById.set(u.ability, u.time);
      for (const id of abilityIds.slice(0, 8)) {
        const name = idsMap[String(id)];
        if (name) {
          const img = `${CDN}/apps/dota2/images/dota_react/abilities/${name}.png`;
          abilityImgs.push(img);
          const t = timesById.get(id);
          abilityInfos.push({ name, img, time: typeof t === "number" ? secondsToClock(Math.max(0, t)) : undefined });
        }
      }
    }
  } catch {
    // ignore asset failure, fall back to placeholders
  }

  return { heroImg, heroName, itemImgs, neutralImg, artifactImg, abilityImgs, itemInfos, neutralInfo, artifactInfo, abilityInfos };
}

// Determine if the player won using player_slot and radiant_win
export function didPlayerWin(m: RecentMatch): boolean {
  if (typeof m.player_slot !== "number" || typeof m.radiant_win !== "boolean") return false;
  const isRadiant = m.player_slot < 128;
  return (m.radiant_win && isRadiant) || (!m.radiant_win && !isRadiant);
}


