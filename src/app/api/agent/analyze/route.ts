// Analyzer disabled intentionally. Keep route for compatibility but return 410.
import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json({ error: "Analyzer disabled" }, { status: 410 });
}


