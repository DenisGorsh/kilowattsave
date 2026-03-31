import { NextResponse } from "next/server";
import { getDashboard } from "@/lib/simulator";
export const dynamic = "force-dynamic";
export function GET() { return NextResponse.json(getDashboard()); }
