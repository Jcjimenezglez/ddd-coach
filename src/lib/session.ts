import { cookies } from "next/headers";
import crypto from "node:crypto";
import { kv } from "@/lib/store";

export type SessionData = {
  steamId64: string;
  steamId32: number;
  personaName?: string;
  createdAt: number;
};

const SESSION_COOKIE = "session_id";
const SESSION_PREFIX = "session:";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export async function createSession(data: Omit<SessionData, "createdAt">) {
  const id = crypto.randomBytes(16).toString("hex");
  const session: SessionData = { ...data, createdAt: Date.now() };
  await kv.set(`${SESSION_PREFIX}${id}`, session, { ex: SESSION_TTL_SECONDS });
  const cookieStore: any = await (cookies as any)();
  cookieStore.set(SESSION_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return id;
}

export async function getSession(): Promise<SessionData | null> {
  const cookieStore: any = await (cookies as any)();
  const id = cookieStore.get(SESSION_COOKIE)?.value;
  if (!id) return null;
  const data = (await kv.get(`${SESSION_PREFIX}${id}`)) as SessionData | null;
  return data || null;
}

export async function destroySession() {
  const cookieStore: any = await (cookies as any)();
  const id = cookieStore.get(SESSION_COOKIE)?.value;
  if (id) {
    await kv.del(`${SESSION_PREFIX}${id}`);
  }
  cookieStore.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

export function steam64To32(steamId64: string): number {
  try {
    const n = BigInt(steamId64);
    const base = BigInt("76561197960265728");
    const account = n - base;
    const num = Number(account);
    return Number.isFinite(num) ? num : 0;
  } catch {
    return 0;
  }
}

