import { type NextRequest, NextResponse } from "next/server";

export const config = {
	matcher: ["/", "/dashboard"],
};

export default function middleware(req: NextRequest) {
	const url = req.nextUrl.clone();
	const sessionId = req.cookies.get("better-auth.session_token")?.value;
	const isAuthed = Boolean(sessionId);
	const onDashboard = url.pathname.startsWith("/dashboard");

	if (!isAuthed && onDashboard) {
		url.pathname = "/";
		return NextResponse.redirect(url);
	}

	if (isAuthed && url.pathname === "/") {
		url.pathname = "/dashboard";
		return NextResponse.redirect(url);
	}

	return NextResponse.next();
}
