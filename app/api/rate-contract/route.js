import { NextResponse } from "next/server";
import { rateContract } from "@/lib/scanner";

export async function POST(req) {
  try {
    const body = await req.json();
    const rated = rateContract(body.contract || {}, body.filters || {});
    return NextResponse.json({ ok: true, rated });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e.message || String(e) }, { status: 500 });
  }
}
