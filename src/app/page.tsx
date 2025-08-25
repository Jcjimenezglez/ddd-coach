import Link from "next/link";

export default function Landing() {
	return (
		<main className="min-h-dvh bg-background text-foreground">
			<div className="mx-auto max-w-5xl px-6 py-16">
				<header className="flex items-center justify-between">
					<div className="text-xl font-semibold tracking-tight">ddd.coach</div>
					<a
						href="/api/auth/steam/sign-in"
						className="px-3 py-1.5 rounded border border-border bg-muted hover:bg-muted/70"
					>
						Sign in with Steam
					</a>
				</header>
				<section className="mt-20 grid gap-8 md:grid-cols-2 items-center">
					<div className="flex flex-col gap-4">
						<h1 className="text-3xl md:text-5xl font-semibold leading-tight">
							Dota coaching, without the fluff.
						</h1>
						<p className="text-sm text-muted-foreground leading-relaxed">
							Minimal, black & white UI—color only where it matters. Connect
							your Steam, we pull your last match and drill you with six brutal,
							actionable tips.
						</p>
						<div className="flex items-center gap-3">
							<a
								href="/api/auth/steam/sign-in"
								className="px-4 py-2 rounded border border-border bg-muted hover:bg-muted/80"
							>
								Sign in with Steam
							</a>
							<Link
								href="/dashboard"
								className="text-xs text-muted-foreground underline hover:text-foreground"
							>
								See dashboard
							</Link>
						</div>
					</div>
					<div className="rounded-xl border border-border p-4 bg-muted">
						<div className="h-64 rounded-lg border border-border bg-background" />
					</div>
				</section>
				<section className="mt-24 grid gap-4">
					<div className="text-sm uppercase tracking-wider text-muted-foreground">
						Features
					</div>
					<div className="grid gap-3 md:grid-cols-3">
						<div className="rounded-lg border border-border p-4">
							<div className="text-sm font-medium">Steam login</div>
							<div className="text-xs text-muted-foreground">
								OpenID auth, no friction.
							</div>
						</div>
						<div className="rounded-lg border border-border p-4">
							<div className="text-sm font-medium">OpenDota data</div>
							<div className="text-xs text-muted-foreground">
								Real match stats, zero guesses.
							</div>
						</div>
						<div className="rounded-lg border border-border p-4">
							<div className="text-sm font-medium">6 focused tips</div>
							<div className="text-xs text-muted-foreground">
								Bukowski tone, specific and timed.
							</div>
						</div>
					</div>
				</section>
			</div>
		</main>
	);
}
