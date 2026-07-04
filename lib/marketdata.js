
const MARKET_TOKEN = process.env.MARKETDATA_TOKEN || "";
const BASE = "https://api.marketdata.app/v1";

export function hasMarketData() {
  return Boolean(MARKET_TOKEN);
}

export function num(x, d = 0) {
  const v = Number(x);
  return Number.isFinite(v) ? v : d;
}

export function clamp(x, a = 0, b = 100) {
  return Math.max(a, Math.min(b, x));
}

function dateFromTs(x) {
  return x ? new Date(Number(x) * 1000).toISOString().slice(0, 10) : "";
}

async function market(path) {
  if (!MARKET_TOKEN) throw new Error("Missing MARKETDATA_TOKEN.");
  const r = await fetch(BASE + path, {
    headers: { Authorization: `Bearer ${MARKET_TOKEN}`, Accept: "application/json" },
    cache: "no-store"
  });
  const txt = await r.text();
  if (!r.ok) throw new Error(`MarketData ${r.status}: ${txt.slice(0, 500)}`);
  return txt ? JSON.parse(txt) : { s: "no_data" };
}

function arr(data, key, i, def = null) {
  const v = data?.[key];
  return Array.isArray(v) ? (v[i] ?? def) : def;
}

function normalizeChain(data, ticker) {
  const syms = data.optionSymbol || [];
  const rows = [];

  for (let i = 0; i < syms.length; i++) {
    const bid = num(arr(data, "bid", i));
    const ask = num(arr(data, "ask", i));
    const last = num(arr(data, "last", i));
    let mid = num(arr(data, "mid", i));
    if (mid <= 0) mid = bid > 0 && ask > 0 ? (bid + ask) / 2 : last;

    const type = String(arr(data, "side", i, "")).toLowerCase();
    const strike = num(arr(data, "strike", i));
    const underlyingPrice = num(arr(data, "underlyingPrice", i));

    rows.push({
      ticker: arr(data, "underlying", i, ticker) || ticker,
      symbol: arr(data, "optionSymbol", i, ""),
      expiration: dateFromTs(arr(data, "expiration", i)),
      days: num(arr(data, "dte", i)),
      type,
      strike,
      bid,
      ask,
      last,
      mid: Number(mid.toFixed(4)),
      spreadPct: mid > 0 && ask >= bid ? Number((((ask - bid) / mid) * 100).toFixed(2)) : 999,
      volume: Math.round(num(arr(data, "volume", i))),
      openInterest: Math.round(num(arr(data, "openInterest", i))),
      iv: num(arr(data, "iv", i)),
      delta: num(arr(data, "delta", i)),
      gamma: num(arr(data, "gamma", i)),
      theta: num(arr(data, "theta", i)),
      vega: num(arr(data, "vega", i)),
      underlyingPrice,
      isItm: Boolean(arr(data, "inTheMoney", i, false)),
      breakeven: Number((type === "call" ? strike + mid : strike - mid).toFixed(2))
    });
  }

  return rows;
}

export async function fetchOptionsChain(ticker) {
  const data = await market(`/options/chain/${encodeURIComponent(ticker)}/`);
  if (data.s === "error") throw new Error(data.errmsg || "MarketData error");
  if (data.s === "no_data") return [];
  return normalizeChain(data, ticker);
}
