export type Role = "carry" | "mid" | "offlane" | "soft" | "hard";

export type Advice = { title: string; description: string }[];

export function recommend(role: Role, ctx: {
  gpm?: number;
  xpm?: number;
  kills?: number;
  deaths?: number;
  assists?: number;
  lastHits?: number;
  denies?: number;
  duration?: number;
  purchases?: Array<{ key: string; time: number }>;
  abilities?: Array<{ name: string; time?: string }>;
  heroName?: string;
  enemyHeroes?: string[];
  laneOpponents?: string[];
  cs10?: number;
}) : Advice {
  const out: Advice = [];
  const minute = (ctx.duration ?? 0) / 60 || 1;
  const byKey = (key: string) => ctx.purchases?.filter(p => p.key === key) || [];
  const firstTime = (keys: string[]) => {
    const times = (ctx.purchases || [])
      .filter(p => keys.includes(p.key))
      .map(p => p.time)
      .sort((a,b)=>a-b);
    return times[0];
  };
  const sec = (m: number) => m * 60;
  const add = (cond: boolean, title: string, description: string) => { if (cond) out.push({ title, description }); };
  const abilityCount = (name: string) => (ctx.abilities || []).filter(a => a.name === name).length;
  const abilityFirstSec = (name: string) => {
    const times = (ctx.abilities || [])
      .filter(a => a.name === name && !!a.time)
      .map(a => {
        const [m, s] = (a.time || "0:00").split(":").map(Number); return m * 60 + s;
      })
      .sort((a,b)=>a-b);
    return times[0];
  };
  const abilityNames = new Set((ctx.abilities || []).map(a => a.name));
  const purchaseTimes = (ctx.purchases || []).map(p => p.time).sort((a,b)=>a-b);
  const largestGap = (() => {
    let gap = 0; let from = 0; let to = 0;
    for (let i = 1; i < purchaseTimes.length; i++) {
      const g = purchaseTimes[i] - purchaseTimes[i-1];
      if (g > gap) { gap = g; from = purchaseTimes[i-1]; to = purchaseTimes[i]; }
    }
    return { gap, from, to };
  })();

  // Helpers de formato de tiempo y delta
  const fmt = (s: number) => {
    const m = Math.max(0, Math.floor(s / 60));
    const ss = Math.max(0, Math.floor(s % 60)).toString().padStart(2, "0");
    return `${m}:${ss}`;
  };
  const delta = (actual: number, target: number) => {
    const d = Math.round(actual - target);
    const sign = d >= 0 ? "+" : "-";
    return `${sign}${fmt(Math.abs(d))}`;
  };

  if (role === "carry") {
    add((ctx.lastHits ?? 0) < 6 * minute * 10, "Hit 60 CS @10", "Prioriza pulls y asegura el creep rango en minuto 3/5.");
    add((ctx.gpm ?? 0) < 500, "Triángulo cuando mid está missing", "Farmea triángulo si no hay visión en río; evita muertes innecesarias.");
    const idxBkb = ctx.purchases?.findIndex(p => p.key === "black_king_bar");
    const idxBlink = ctx.purchases?.findIndex(p => p.key === "blink");
    add(typeof idxBkb === "number" && typeof idxBlink === "number" && idxBlink > -1 && idxBkb > -1 && idxBlink > idxBkb,
      "Reordena núcleo: BKB antes de Blink",
      "Sacaste Blink antes de BKB; invierte el orden para pelear minuto 18–22 con inmunidad.");
    const bkbTime = firstTime(["black_king_bar"]);
    add(typeof bkbTime === "number" && bkbTime > sec(22), "BKB demasiado tarde", "Apunta BKB < 22:00 para sobrevivir spells claves y tomar peleas tempranas.");
  }
  // General heurísticas aplicables a cualquier rol
  const bootsAny = firstTime(["boots", "power_treads", "phase_boots", "arcane_boots", "guardian_greaves", "tranquil_boots", "travel_boots", "travel_boots_2"]); 
  if (typeof bootsAny === "number" && bootsAny > sec(10)) {
    add(true, "Botas demasiado tarde", `Botas a ${fmt(bootsAny)} (${delta(bootsAny, sec(10))}). Objetivo < 10:00 para ganar tempo.`);
  }

  const wand = ctx.purchases?.some(p => p.key === "magic_wand" || p.key === "magic_stick");
  add(!wand, "Valor del Magic Wand", "Si el intercambio de hechizos fue alto, considera Stick/Wand antes de minuto 7.");

  const firstCore = firstTime(["black_king_bar","blink","manta","desolator","battle_fury","radiance","orchid","diffusal_blade","mekansm","pipe","guardian_greaves","force_staff","glimmer_cape"]);
  add(typeof firstCore === "number" && firstCore > sec(18), "Primer pico muy tardío", "Acelera stacking/rotaciones para conseguir tu primer core antes de 18'.");

  add(largestGap.gap > sec(6), "Ventana sin progresión", `Hubo una ventana de ${(largestGap.gap/60).toFixed(1)}' sin compras entre ${(largestGap.from/60).toFixed(1)}' y ${(largestGap.to/60).toFixed(1)}'. Aprovecha para rotar, stackear o tomar objetivo.`);

  if (role === "mid") {
    add((ctx.kills ?? 0) < 4, "Rota con runa de minuto 6", "Empuja wave, toma runa y busca pickoff en side lane.");
    const bottle = ctx.purchases?.some(p => p.key === "bottle");
    add(!bottle, "Compra Bottle temprano", "Sin Bottle pierdes control de runas y sustain; adquiérela antes de minuto 3.");
    const bootsTime = firstTime(["boots", "power_treads", "phase_boots", "travel_boots", "travel_boots_2"]);
    add(typeof bootsTime === "number" && bootsTime > sec(9), "Botas muy tarde", "Asegura botas < 9:00 para tempo de rotaciones y rune control.");
  }

  if (role === "offlane") {
    add((ctx.denies ?? 0) < 5, "Contesta pulls y niega rango", "Bloquea camp pequeño y juega por experiencia.");
    const vanguard = ctx.purchases?.find(p => p.key === "vanguard");
    add(!vanguard, "Sostén de línea", "Considera Vanguard temprano contra doble melee para mantener presión en offlane.");
    const pipe = ctx.purchases?.some(p => p.key === "pipe");
    const hood = ctx.purchases?.some(p => p.key === "hood_of_defiance");
    add(!pipe && !hood, "Resistencias mágicas", "Si rival tiene burst mágico, compra Hood/Path hacia Pipe antes de minuto 18.");

    // CS@10 específico para offlane (esperado ~35–45 según emparejamiento)
    if (typeof ctx.cs10 === "number") {
      add(ctx.cs10 < 35, "CS @10 bajo (offlane)", `CS@10: ${ctx.cs10} vs esperado 35–45 (offlane). Trabaja pulls/niegues y wave control.`);
    }
  }

  if (role === "soft") {
    add((ctx.assists ?? 0) < 10, "Wards de rotación", "Observer en rampa de río para ver cruces y proteger carry.");
    const smoke = ctx.purchases?.some(p => p.key === "smoke_of_deceit");
    add(!smoke, "Forzar jugadas con Smoke", "Usa Smoke tras minuto 12 con core fuerte para abrir el mapa y colocar visión profunda.");
    const wards = byKey("ward_observer").length;
    add(wards < 4 && minute > 20, "Bajo conteo de wards", "Coloca más Observers: uno defensivo y uno agresivo tras cada pelea ganada.");
  }

  if (role === "hard") {
    add((ctx.deaths ?? 0) > 8, "Evita muertes sin visión", "Usa smoke para colocar visión profunda y salir con TP listo.");
    const mech = ctx.purchases?.some(p => p.key === "mekansm");
    add(!mech, "Auras tempranas", "Considera Mek/Greaves o Pipe según daño rival para ganar peleas de minuto 15–25.");
    const sentries = byKey("ward_sentry").length;
    add(sentries < 3 && minute > 20, "Detección insuficiente", "Compra más Sentries para peleas y desward en triángulos/río.");
  }

  // Hero-specific heurísticas (NS, Hoodwink)
  const isNS = (ctx.heroName || "").toLowerCase().includes("night stalker");
  if (isNS) {
    // Night Stalker: no triangular early, prioriza botas + Wind Lace y Dark Ascension timings
    const wand = ctx.purchases?.some(p => p.key === "magic_wand" || p.key === "magic_stick");
    const spellLane = (ctx.laneOpponents || []).some(n => /zeus|skywrath|lina|leshrac|tinker|pugna|mirana|riki/i.test(n));
    add(spellLane && !wand, "NS: Wand temprano vs spam", "Compra Stick/Wand vs Mirana/Riki o lanes de spam para sobrevivir trades.");

    // Evitar consejo de triángulo para NS
    add(true, "NS: prioriza presión nocturna", "No farmees triángulo; empuja y cierra visión en noche con rotaciones al mid/safelane.");

    // Botas timing comparado con compra real
    const bootsTime = firstTime(["phase_boots","power_treads","boots"]);
    if (typeof bootsTime === "number" && bootsTime > sec(9)) {
      add(true, "NS: Botas tardías", `Botas a ${fmt(bootsTime)} (${delta(bootsTime, sec(9))}). Objetivo < 9:00 para rotar en primera noche.`);
    }

    // Shard/Ags/BKB timings orientativos
    const shardTime = firstTime(["aghanims_shard"]);
    if (typeof shardTime === "number" && shardTime > sec(20)) {
      add(true, "NS: Shard tardío", `Shard a ${fmt(shardTime)} (${delta(shardTime, sec(20))}). Ideal antes de 20' para controlar backline.`);
    }

    const bkbTimeNS = firstTime(["black_king_bar"]);
    if (typeof bkbTimeNS === "number" && bkbTimeNS > sec(23)) {
      add(true, "NS: BKB tardía", `BKB a ${fmt(bkbTimeNS)} (${delta(bkbTimeNS, sec(23))}). Objetivo < 23' para divear seguro en segunda noche.`);
    }
  }
  const isHoodwink = Array.from(abilityNames).some(n => n && n.startsWith("hoodwink_"));
  if (isHoodwink) {
    const bush = abilityCount("hoodwink_bushwhack");
    const bushFirst = abilityFirstSec("hoodwink_bushwhack");
    add(bush < 2 && (typeof bushFirst !== "number" || bushFirst > sec(6)),
      "Hoodwink: prioriza 2 puntos en Bushwhack",
      "Dos puntos antes de 8' garantizan setups + burst con Acorn/Sharpshooter.");

    const ultFirst = abilityFirstSec("hoodwink_sharpshooter");
    add(typeof ultFirst === "number" && ultFirst > sec(6),
      "Hoodwink: Sharpshooter muy tarde",
      "Toma la definitiva al 6' para asegurar kills en rotaciones o defensas de torre.");

    const acornFirst = abilityFirstSec("hoodwink_acorn_shot");
    add(typeof acornFirst === "number" && acornFirst > sec(2.5),
      "Hoodwink: Acorn Shot temprano",
      "Aprende Acorn en nivel 1–2 para zonear y asegurar last hits en la fase de líneas.");
  }

  // Pool genérico para rellenar hasta 6 tips
  const genericPool: Advice = [
    { title: "Control de visión", description: "Coloca/rompe wards tras cada pickoff u objetivo tomado." },
    { title: "Stackea campamentos", description: "Intenta 1–2 stacks por minuto 3–10 para acelerar picos." },
    { title: "Objetivos tras ganancia", description: "Tras ganar pelea, toma torre/Roshan o invade triángulo enemigo." },
    { title: "Rune/Power spikes", description: "Juega alrededor de runa 6/12 y timings de Shard/Aghs." },
    { title: "Upgrades de neutrales", description: "Cambia neutral item si aparece uno mejor para tu rol." },
    { title: "Tormentor/Outposts", description: "Toma Tormentor y asegura Outposts antes de minuto 20." },
    { title: "Economía de muertes", description: "Evita morir con streak/objetos caros en inventario sin BKB." },
  ];

  // Deduplicar por título y completar hasta 6
  const seen = new Set(out.map(t => t.title));
  for (const tip of genericPool) {
    if (out.length >= 6) break;
    if (seen.has(tip.title)) continue;
    out.push(tip);
    seen.add(tip.title);
  }

  return out.slice(0, 6);
}


