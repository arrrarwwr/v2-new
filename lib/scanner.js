
import { fetchOptionsChain, num, clamp } from "./marketdata";

export function cleanFilters(filters = {}) {
  const out = { ...filters };
  [
    "maxPremium", "targetPremium", "premiumTolerance", "minPremium",
    "minDelta", "maxDelta", "minOpenInterest", "minVolume",
    "maxSpreadPct", "maxDays", "minDays", "strikeLimit",
    "targetMovePct", "limit", "relevantLimit"
  ].forEach((key) => {
    if (out[key] === "" || out[key] === null || out[key] === undefined) {
      delete out[key];
    } else {
      out[key] = Number(out[key]);
      if (Number.isNaN(out[key])) delete out[key];
    }
  });

  if (!out.optionType) delete out.optionType;
  return out;
}

export function rateContract(c, filters = {}) {
  const mid = num(c.mid);
  const spread = num(c.spreadPct, 999);
  const delta = Math.abs(num(c.delta));
  const volume = num(c.volume);
  const oi = num(c.openInterest);
  const iv = num(c.iv);
  const days = num(c.days);

  let bad = 0;
  if (spread > 15) bad += 25;
  if (volume < 50) bad += 15;
  if (oi < 100) bad += 15;
  if (delta < 0.15) bad += 25;
  if (days <= 2) bad += 15;
  if (iv > 1.5) bad += 10;

  let liquidity = 100 - clamp(spread * 2.5, 0, 55);
  liquidity += Math.min(15, Math.log10(volume + 1) * 5);
  liquidity += Math.min(15, Math.log10(oi + 1) * 4);
  liquidity = clamp(liquidity);

  let value = 55;
  if (delta > 0) value += clamp(35 - (mid / delta) * 3, -35, 35);
  value -= clamp(iv * 7, 0, 25);
  value = clamp(value);

  let fit = 50;
  if (filters.targetPremium != null) {
    const diff = Math.abs(mid - filters.targetPremium);
    fit += clamp(20 - (diff / Math.max(filters.targetPremium, 0.01)) * 25, -15, 20);
  }
  if (filters.targetMovePct) {
    const target = c.type === "call"
      ? c.underlyingPrice * (1 + filters.targetMovePct / 100)
      : c.underlyingPrice * (1 - filters.targetMovePct / 100);

    const intrinsic = c.type === "call"
      ? Math.max(0, target - c.strike)
      : Math.max(0, c.strike - target);

    const pnl = (intrinsic - mid) * 100;
    fit += pnl > 0 ? 15 : -15;
  }
  if (delta >= 0.25 && delta <= 0.75) fit += 10;
  fit = clamp(fit);

  const warnings = [];
  if (spread > 15) warnings.push("wide spread");
  if (volume < 50) warnings.push("low volume");
  if (oi < 100) warnings.push("low open interest");
  if (delta < 0.15) warnings.push("lotto delta");
  if (days <= 2) warnings.push("short DTE");
  if (iv > 1.5) warnings.push("high IV");

  const score = Number(clamp(liquidity * 0.30 + value * 0.25 + (100 - bad) * 0.25 + fit * 0.20).toFixed(1));

  return {
    ...c,
    dealScore: score,
    badContractScore: bad,
    warnings: warnings.join(", ") || "clean enough",
    ratingBreakdown: {
      liquidity: Math.round(liquidity),
      value: Math.round(value),
      fit: Math.round(fit),
      trapRisk: Math.round(bad)
    }
  };
}

function exactMatch(c, f) {
  return !(
    (f.optionType && c.type !== f.optionType) ||
    (f.maxPremium != null && c.mid > f.maxPremium) ||
    (f.minPremium != null && c.mid < f.minPremium) ||
    (f.targetPremium != null && Math.abs(c.mid - f.targetPremium) > (f.premiumTolerance ?? Math.max(0.03, f.targetPremium * 0.35))) ||
    (f.minDelta != null && Math.abs(c.delta) < f.minDelta) ||
    (f.maxDelta != null && Math.abs(c.delta) > f.maxDelta) ||
    (f.minOpenInterest != null && c.openInterest < f.minOpenInterest) ||
    (f.minVolume != null && c.volume < f.minVolume) ||
    (f.maxSpreadPct != null && c.spreadPct > f.maxSpreadPct) ||
    (f.itmOnly && !c.isItm) ||
    (f.maxDays != null && c.days > f.maxDays) ||
    (f.minDays != null && c.days < f.minDays)
  );
}

function relevance(c, f) {
  let score = 0;
  const reasons = [];

  if (!f.optionType || c.type === f.optionType) {
    score += 25;
    reasons.push("same side");
  }

  if (f.targetPremium != null) {
    const diff = Math.abs(c.mid - f.targetPremium);
    const tol = Math.max(0.05, f.targetPremium * 0.85);
    if (diff <= tol) {
      score += 40;
      reasons.push(`premium near ${f.targetPremium}`);
    } else {
      score += Math.max(0, 25 - (diff / tol) * 10);
    }
  } else if (f.maxPremium != null && c.mid <= f.maxPremium * 1.75) {
    score += 25;
    reasons.push("near premium limit");
  }

  if (f.minDelta != null && Math.abs(Math.abs(c.delta) - f.minDelta) <= 0.2) {
    score += 15;
    reasons.push("delta close");
  }

  if (f.maxDays != null && c.days <= f.maxDays * 1.5) {
    score += 10;
    reasons.push("near DTE");
  }

  if (f.minOpenInterest != null && c.openInterest >= f.minOpenInterest * 0.4) {
    score += 10;
    reasons.push("some open interest");
  }

  return { score, reason: reasons.join(", ") || "similar contract" };
}

function limitNearestStrikes(rows, limit = 100) {
  if (!limit || limit <= 0) return rows;

  const groups = {};
  rows.forEach((r) => {
    const key = `${r.ticker}|${r.expiration}|${r.type}`;
    groups[key] ||= [];
    groups[key].push(r);
  });

  const out = [];
  Object.values(groups).forEach((group) => {
    group.sort((a, b) => Math.abs(a.strike - a.underlyingPrice) - Math.abs(b.strike - b.underlyingPrice));
    out.push(...group.slice(0, limit));
  });

  return out;
}

export async function runScan(filters = {}) {
  const f = cleanFilters(filters);
  const tickers = f.tickers?.length ? f.tickers : ["AAPL"];

  let raw = [];
  for (const ticker of tickers) {
    raw.push(...await fetchOptionsChain(ticker));
  }

  const limited = limitNearestStrikes(raw, f.strikeLimit || 100).map((c) => rateContract(c, f));
  const exactMatches = limited.filter((c) => exactMatch(c, f)).sort((a, b) => b.dealScore - a.dealScore);

  const seen = new Set(exactMatches.map((c) => c.symbol));
  const relevantContracts = limited
    .filter((c) => !seen.has(c.symbol))
    .map((c) => ({ c, rel: relevance(c, f) }))
    .filter((x) => x.rel.score >= 35)
    .sort((a, b) => b.rel.score - a.rel.score || b.c.dealScore - a.c.dealScore)
    .slice(0, f.relevantLimit || 25)
    .map((x) => ({
      ...x.c,
      relevanceScore: x.rel.score,
      relevanceReason: x.rel.reason
    }));

  return {
    rawCount: raw.length,
    limitedCount: limited.length,
    exactCount: exactMatches.length,
    relevantCount: relevantContracts.length,
    filtersUsed: f,
    exactMatches: exactMatches.slice(0, f.limit || 50),
    relevantContracts,
    results: exactMatches.slice(0, f.limit || 50)
  };
}

export function plCalculator({ type, strike, premium, currentPrice, targetPrice, contracts = 1 }) {
  const mult = 100 * Number(contracts || 1);
  const p = Number(premium || 0);
  const s = Number(strike || 0);
  const target = Number(targetPrice || currentPrice || 0);

  const intrinsic = type === "put"
    ? Math.max(0, s - target)
    : Math.max(0, target - s);

  const pnl = (intrinsic - p) * mult;
  const cost = p * mult;
  const breakeven = type === "put" ? s - p : s + p;

  return {
    cost: Number(cost.toFixed(2)),
    breakeven: Number(breakeven.toFixed(2)),
    estimatedValue: Number((intrinsic * mult).toFixed(2)),
    estimatedPnl: Number(pnl.toFixed(2)),
    returnPct: cost > 0 ? Number(((pnl / cost) * 100).toFixed(1)) : 0
  };
}
