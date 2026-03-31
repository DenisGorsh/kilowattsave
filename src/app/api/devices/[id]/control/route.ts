import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export function POST() { return NextResponse.json({ status: "ok", message: "Command sent (demo mode)" }); }
