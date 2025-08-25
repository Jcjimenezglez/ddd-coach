import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";

import { Pool } from "pg";
import { steamAuthPlugin } from "./steam/steam.plugin";

export const auth = betterAuth({
	database: new Pool({
		connectionString: process.env.DATABASE_URL,
	}),
	user: {
		additionalFields: {
			steamId: { type: "string" },
			openDotaId: { type: "number" },
		},
	},
	plugins: [nextCookies(), steamAuthPlugin()],
});
