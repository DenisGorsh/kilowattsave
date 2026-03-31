import { NextResponse } from "next/server";
import { getRecommendations } from "@/lib/simulator";
export const dynamic = "force-dynamic";
export function GET() { return NextResponse.json(getRecommendations()); }
