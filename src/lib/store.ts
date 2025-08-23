type Json = any;

class MemoryKV {
  private map = new Map<string, string>();
  async get<T = Json>(key: string): Promise<T | null> {
    const v = this.map.get(key);
    if (!v) return null;
    try { return JSON.parse(v); } catch { return null; }
  }
  async set<T = Json>(key: string, val: T): Promise<void> {
    this.map.set(key, JSON.stringify(val));
  }
}

let client: { get: <T=Json>(key: string)=>Promise<T|null>; set: <T=Json>(key:string,val:T)=>Promise<void> };

const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;

if (url && token) {
  client = {
    async get<T = Json>(key: string) {
      const r = await fetch(`${url}/get/${encodeURIComponent(key)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!r.ok) return null;
      const json = await r.json().catch(() => null) as any;
      const v = json?.result;
      if (!v) return null;
      try { return JSON.parse(v); } catch { return null; }
    },
    async set<T = Json>(key: string, val: T) {
      const body = typeof val === "string" ? val : JSON.stringify(val);
      await fetch(`${url}/set/${encodeURIComponent(key)}/${encodeURIComponent(body)}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    }
  };
} else {
  client = new MemoryKV() as any;
}

export const kv = client;


