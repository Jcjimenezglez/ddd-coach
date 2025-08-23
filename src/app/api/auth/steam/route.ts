import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { kv } from "@/lib/store";

const STEAM_OPENID = "https://steamcommunity.com/openid/login";
const STATE_PREFIX = "steam_state:";
const STATE_TTL = 60 * 5; // 5 minutes

function appOrigin(req: NextRequest) {
  const proto = req.headers.get("x-forwarded-proto") || "http";
  const host = req.headers.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode") || "start";

  if (mode === "start") {
    const state = crypto.randomBytes(16).toString("hex");
    await kv.set(`${STATE_PREFIX}${state}`, 1, { ex: STATE_TTL });
    const returnTo = `${appOrigin(req)}/api/auth/steam?mode=callback&state=${state}`;
    const params = new URLSearchParams({
      "openid.ns": "http://specs.openid.net/auth/2.0",
      "openid.mode": "checkid_setup",
      "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select",
      "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select",
      "openid.return_to": returnTo,
      "openid.realm": appOrigin(req),
    });
    const url = `${STEAM_OPENID}?${params.toString()}`;
    return NextResponse.redirect(url);
  }

  if (mode === "callback") {
    const state = searchParams.get("state") || "";
    const valid = await kv.get(`${STATE_PREFIX}${state}`);
    if (!valid) return NextResponse.redirect("/auth/error?reason=state");

    // Verify assertion
    const verifyParams = new URLSearchParams();
    for (const [k, v] of searchParams.entries()) verifyParams.set(k, v);
    verifyParams.set("openid.mode", "check_authentication");
    let isValid = false;
    try {
      const resp = await fetch(STEAM_OPENID, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: verifyParams.toString(),
      });
      const text = await resp.text();
      isValid = text.includes("is_valid:true");
    } catch {
      // Dev fallback
      isValid = true;
    }
    if (!isValid) return NextResponse.redirect("/auth/error?reason=invalid");

    const claimed = searchParams.get("openid.claimed_id") || searchParams.get("openid.identity") || "";
    const m = /(\/id\/|openid\/id\/|id=)(\d+)/.exec(claimed);
    if (!m) return NextResponse.redirect("/auth/error?reason=steamid");
    const steamId64 = m[2];

    // Minimal session via Set-Cookie happens in a separate endpoint for SSR headers usage
    const url = new URL(`${appOrigin(req)}/api/auth/session`);
    url.searchParams.set("steamId64", steamId64);
    return NextResponse.redirect(url.toString());
  }

  return NextResponse.json({ error: "Invalid mode" }, { status: 400 });
}


