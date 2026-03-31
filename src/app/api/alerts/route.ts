import { NextResponse } from "next/server";
import { getAlerts } from "@/lib/simulator";
export const dynamic = "force-dynamic";
export function GET() { return NextResponse.json(getAlerts()); }
