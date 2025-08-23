"use client";

import * as React from "react";

function getTodayKey() {
  const d = new Date();
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
}

export function ReparseControl({ matchId }: { matchId: number }) {
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<string>("");
  const [count, setCount] = React.useState<number>(0);
  const dailyLimit = 5;
  const [cooldownUntil, setCooldownUntil] = React.useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = React.useState<number>(0);

  React.useEffect(() => {
    const setKey = `reparse-matches:${getTodayKey()}`;
    const raw = localStorage.getItem(setKey) || "";
    const ids = new Set((raw ? raw.split(",") : []).filter(Boolean));
    setCount(ids.size);

    const cKey = `reparse-cooldown:${matchId}`;
    const ts = Number(localStorage.getItem(cKey) || "0");
    if (ts && ts > Date.now()) setCooldownUntil(ts);
  }, [matchId]);

  const addMatchLocal = () => {
    const setKey = `reparse-matches:${getTodayKey()}`;
    const raw = localStorage.getItem(setKey) || "";
    const ids = new Set((raw ? raw.split(",") : []).filter(Boolean));
    if (!ids.has(String(matchId))) {
      ids.add(String(matchId));
      localStorage.setItem(setKey, Array.from(ids).join(","));
      setCount(ids.size);
    }
  };

  React.useEffect(() => {
    if (!cooldownUntil) return;
    const id = setInterval(() => {
      const left = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left <= 0) {
        setCooldownUntil(null);
        localStorage.removeItem(`reparse-cooldown:${matchId}`);
        clearInterval(id);
      }
    }, 250);
    return () => clearInterval(id);
  }, [cooldownUntil, matchId]);

  async function trigger() {
    if (busy) return;
    if (count >= dailyLimit) {
      setMessage(`Límite diario (${dailyLimit}) alcanzado. Intenta mañana.`);
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(`/api/opendota/reparse?match=${matchId}`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || "No se pudo solicitar el parseo");
      if (json?.requested === false) {
        // No gastamos intento si ya estaba completo o ya fue solicitado hoy
        setMessage("Ya estaba solicitado/completo hoy. Refresca en 30–60s.");
      } else {
        setMessage("Parse solicitado. Refresca en 30–60s.");
        addMatchLocal();
      }
      // Activar cooldown de 60s
      const until = Date.now() + 60_000;
      setCooldownUntil(until);
      localStorage.setItem(`reparse-cooldown:${matchId}`, String(until));
    } catch (e: any) {
      setMessage(e?.message || "Fallo al solicitar parse.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={trigger}
        disabled={busy || count >= dailyLimit || !!cooldownUntil}
        className="rounded-[12px] border border-border px-3 py-1 text-xs hover:bg-muted disabled:opacity-50"
        aria-label="Refresh parse"
      >
        {cooldownUntil ? (
          <span className="inline-flex items-center gap-2">
            <span className="h-3 w-3 rounded-full border border-muted-foreground border-t-transparent animate-spin" />
            {secondsLeft}s
          </span>
        ) : (
          "Refresh"
        )}
      </button>
      {message ? <span className="text-xs text-muted-foreground">{message}</span> : null}
      <span className="text-[10px] text-muted-foreground">{count}/{dailyLimit} hoy</span>
    </div>
  );
}


