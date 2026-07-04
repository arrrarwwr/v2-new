import { NextResponse } from "next/server";
import { runScan } from "@/lib/scanner";

export async function POST(req) {
  try {
    const body = await req.json();
    const scan = await runScan(body);
    return NextResponse.json({ ok: true, ...scan });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e.message || String(e) }, { status: 500 });
  }
}
