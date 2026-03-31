import { NextResponse } from "next/server";
import { getTariff } from "@/lib/simulator";
export const dynamic = "force-dynamic";
export function GET() { return NextResponse.json(getTariff()); }
