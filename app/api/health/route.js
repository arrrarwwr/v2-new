import { NextResponse } from "next/server";
import { hasMarketData } from "@/lib/marketdata";
import { hasOpenAI } from "@/lib/ai";

export async function GET() {
  return NextResponse.json({
    ok: true,
    marketData: hasMarketData(),
    openAI: hasOpenAI(),
    version: "v10-app"
  });
}
