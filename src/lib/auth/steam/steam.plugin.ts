import type { BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { NextResponse } from "next/server";

const STEAM_API_KEY = "8FD87038858EADBBAEC4CBCD6FAF7BB0";
const STEAM_BASE_URL = "https://api.steampowered.com/";

const STEAM_LOGIN_URL = "https://steamcommunity.com/openid/login";
const STEAM_OPENID_URL = "http://specs.openid.net/auth/2.0";
const STEAM_OPENID_IDENTIFIER_URL = `${STEAM_OPENID_URL}/identifier_select`;

export const steamAuthPlugin = (): BetterAuthPlugin => ({
	id: "steamAuthPlugin",
	endpoints: {
		signInWithSteam: createAuthEndpoint(
			"/steam/sign-in",
			{ method: "GET" },
			async (ctx) => {
				const openIdUrl = new URL(STEAM_LOGIN_URL);

				openIdUrl.searchParams.set("openid.ns", STEAM_OPENID_URL);
				openIdUrl.searchParams.set("openid.mode", "checkid_setup");
				openIdUrl.searchParams.set(
					"openid.claimed_id",
					STEAM_OPENID_IDENTIFIER_URL,
				);
				openIdUrl.searchParams.set(
					"openid.identity",
					STEAM_OPENID_IDENTIFIER_URL,
				);
				openIdUrl.searchParams.set(
					"openid.return_to",
					`${ctx.context.baseURL}/steam/callback`,
				);
				openIdUrl.searchParams.set("openid.realm", "http://localhost:3001");

				return NextResponse.redirect(openIdUrl);
			},
		),
		steamCallback: createAuthEndpoint(
			"/steam/callback",
			{ method: "GET" },
			async (ctx) => {
				if (!ctx?.request?.url) {
					return Response.redirect(
						`${`${ctx.context.baseURL}/error`}?error=missing_request_url`,
					);
				}

				const callbackUrl = new URL(ctx?.request?.url);
				const params = Object.fromEntries(callbackUrl.searchParams.entries());

				const verifyRes = await fetch(
					"https://steamcommunity.com/openid/login",
					{
						method: "POST",
						body: new URLSearchParams({
							...Object.fromEntries(callbackUrl.searchParams.entries()),
							"openid.mode": "check_authentication",
						}),
						headers: {
							"Content-Type": "application/x-www-form-urlencoded",
						},
					},
				);

				const verifyText = await verifyRes.text();

				if (!verifyText.includes("is_valid:true")) {
					return Response.redirect(
						`${`${ctx.context.baseURL}/error`}?error=steam_openid_validation_failed`,
					);
				}

				const steamid = params["openid.claimed_id"]?.split("/").pop();
				if (!steamid) {
					return Response.redirect(
						`${`${ctx.context.baseURL}/error`}?error=steamid_missing`,
					);
				}

				const profileUrl = new URL(
					`${STEAM_BASE_URL}ISteamUser/GetPlayerSummaries/v0002/?key=${STEAM_API_KEY}&steamids=${steamid}`,
				);

				const profileRes = await fetch(profileUrl.toString());

				if (!profileRes.ok) {
					return Response.redirect(
						`${`${ctx.context.baseURL}/error`}?error=steam_profile_fetch_failed`,
					);
				}

				const profileJson = await profileRes.json();
				const profile = profileJson.response.players[0];

				if (!profileRes) {
					return Response.redirect(
						`${`${ctx.context.baseURL}/error`}?error=steam_profile_fetch_failed`,
					);
				}

				const account = await ctx.context.internalAdapter.findAccount(steamid);

				if (!account) {
					const user = await ctx.context.internalAdapter.createUser({
						name: profile.personaname || "Unknown",
						email: `${steamid}@placeholder.com`,
						emailVerified: false,
						image: profile.avatarfull || "",
						steamId: steamid,
						openDotaId: steam64To32(steamid),
					});
					await ctx.context.internalAdapter.createAccount({
						accountId: steamid,
						providerId: "steam",
						userId: user.id,
					});

					const session = await ctx.context.internalAdapter.createSession(
						user.id,
						ctx,
					);
					await setSessionCookie(ctx, {
						session,
						user,
					});

					throw ctx.redirect("http://localhost:3001/dashboard");
				}

				const user = await ctx.context.internalAdapter.findUserById(
					account.userId,
				);

				if (!user) {
					return Response.redirect(
						`${`${ctx.context.baseURL}/error`}?error=steam_no_user_found`,
					);
				}

				const session = await ctx.context.internalAdapter.createSession(
					user.id,
					ctx,
				);
				await setSessionCookie(ctx, {
					session,
					user,
				});

				throw ctx.redirect("http://localhost:3001/dashboard");
			},
		),
	},
});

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
