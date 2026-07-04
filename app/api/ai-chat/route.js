import { NextResponse } from "next/server";
import { aiParse, buildAiAnswer } from "@/lib/ai";
import { runScan } from "@/lib/scanner";

export async function POST(req) {
  try {
    const body = await req.json();
    const query = body.query || "";
    const tickers = body.tickers || [];

    const parsed = await aiParse(query, tickers);
    const scan = await runScan(parsed.filters);
    const answer = buildAiAnswer({ query, parsed, scan });

    return NextResponse.json({
      ok: true,
      answer,
      query,
      aiSource: parsed.source,
      aiExplanation: parsed.explanation || "",
      aiError: parsed.error || null,
      parsedFilters: parsed.filters,
      ...scan
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e.message || String(e) }, { status: 500 });
  }
}
