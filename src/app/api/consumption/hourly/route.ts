import { NextResponse } from "next/server";
import { getHourlyConsumption } from "@/lib/simulator";
export const dynamic = "force-dynamic";
export function GET() { return NextResponse.json(getHourlyConsumption()); }
