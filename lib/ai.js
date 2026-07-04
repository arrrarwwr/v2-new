
import { cleanFilters } from "./scanner";

const OPENAI_KEY = process.env.OPENAI_API_KEY || "";
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-5.5";

export function hasOpenAI() {
  return Boolean(OPENAI_KEY);
}

function numAfter(q, regexes) {
  for (const re of regexes) {
    const m = q.match(re);
    if (m) return Number(m[1]);
  }
  return null;
}

function tickerFrom(q) {
  const known = ["PLTR", "AAPL", "TSLA", "NVDA", "MSTR", "SPY", "QQQ", "AMD", "META", "GOOGL", "AMZN", "MSFT", "COIN", "HOOD", "AVGO", "NFLX"];
  for (const t of known) {
    if (q.includes(t.toLowerCase())) return [t];
  }
  return null;
}

export function localParse(query, tickers = []) {
  const q = String(query || "").toLowerCase();
  const parsedTicker = tickerFrom(q);

  const filters = {
    tickers: tickers.length ? tickers : (parsedTicker || ["AAPL"]),
    strikeLimit: 100,
    limit: 50,
    relevantLimit: 25
  };

  if (q.includes("call")) filters.optionType = "call";
  if (q.includes("put")) filters.optionType = "put";
  if (q.includes("in the money") || q.includes("itm")) filters.itmOnly = true;

  let premium = numAfter(q, [
    /(?:premium|price|cost)\s*(?:of|around|near|at)?\s*\$?(\d+(?:\.\d+)?)/,
    /(?:under|below|less than|max|maximum)\s*\$?(\d+(?:\.\d+)?)/,
    /around\s*\$?(\d+(?:\.\d+)?)/,
    /\$?(\d+(?:\.\d+)?)\s*(?:premium|contract)/
  ]);

  if (q.includes("12 cent")) premium = 0.12;
  if (q.includes("20 cent")) premium = 0.20;

  if (premium != null) {
    filters.targetPremium = premium;
    filters.premiumTolerance = Math.max(0.03, premium * 0.35);
  }

  let delta = numAfter(q, [
    /delta\s*(?:above|over|greater than|min|minimum)?\s*(\d+(?:\.\d+)?)/,
    /(\d+(?:\.\d+)?)\s*delta/
  ]);
  if (delta != null) filters.minDelta = delta > 1 ? delta / 100 : delta;

  let oi = numAfter(q, [
    /(?:oi|open interest)\s*(?:above|over|greater than|min|minimum)?\s*(\d+)/,
    /(\d+)\s*(?:oi|open interest)/
  ]);
  if (oi != null) filters.minOpenInterest = oi;

  let days = numAfter(q, [
    /(?:dte|days?)\s*(?:under|below|less than|max|within)?\s*(\d+)/,
    /(?:next|within)\s*(\d+)\s*days?/
  ]);
  if (days != null) filters.maxDays = days;

  return {
    filters: cleanFilters(filters),
    source: "local fallback",
    explanation: "I used a local parser because the OpenAI key is missing or unavailable."
  };
}

export async function aiParse(query, tickers = []) {
  if (!OPENAI_KEY) return localParse(query, tickers);

  const schema = {
    type: "object",
    additionalProperties: false,
    properties: {
      tickers: { type: "array", items: { type: "string" } },
      optionType: { type: ["string", "null"], enum: ["call", "put", null] },
      targetPremium: { type: ["number", "null"] },
      maxPremium: { type: ["number", "null"] },
      minPremium: { type: ["number", "null"] },
      premiumTolerance: { type: ["number", "null"] },
      minDelta: { type: ["number", "null"] },
      maxDelta: { type: ["number", "null"] },
      minOpenInterest: { type: ["number", "null"] },
      minVolume: { type: ["number", "null"] },
      maxSpreadPct: { type: ["number", "null"] },
      maxDays: { type: ["number", "null"] },
      itmOnly: { type: "boolean" },
      strikeLimit: { type: "number" },
      limit: { type: "number" },
      relevantLimit: { type: "number" },
      explanation: { type: "string" }
    },
    required: [
      "tickers", "optionType", "targetPremium", "maxPremium", "minPremium",
      "premiumTolerance", "minDelta", "maxDelta", "minOpenInterest",
      "minVolume", "maxSpreadPct", "maxDays", "itmOnly", "strikeLimit",
      "limit", "relevantLimit", "explanation"
    ]
  };

  const prompt = `
You are the AI brain for an options scanner. Convert the user's request into JSON filters.

Rules:
- If user says "at", "around", "near", or "premium of", use targetPremium and premiumTolerance.
- If user says "under", "below", "less than", use maxPremium.
- Always include relevant alternatives by using strikeLimit 100 and relevantLimit 25.
- Be practical: don't over-filter unless the user explicitly gave constraints.
- If ticker is present in text, use it. Otherwise use fallback tickers.
- This is not financial advice. The downstream scanner will rate contracts.

User query: ${query}
Fallback tickers: ${(tickers || []).join(",")}
`;

  try {
    const r = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        input: prompt,
        text: {
          format: {
            type: "json_schema",
            name: "options_filters",
            schema,
            strict: true
          }
        }
      })
    });

    const txt = await r.text();
    if (!r.ok) throw new Error(txt.slice(0, 500));

    const data = JSON.parse(txt);
    const content = data.output_text || data.output?.flatMap((o) => o.content || []).map((c) => c.text).join("") || "{}";
    const parsed = JSON.parse(content);

    const explanation = parsed.explanation || "";
    delete parsed.explanation;

    parsed.tickers = parsed.tickers?.length ? parsed.tickers : (tickers.length ? tickers : ["AAPL"]);

    return {
      filters: cleanFilters(parsed),
      source: "openai",
      explanation
    };
  } catch (e) {
    const fallback = localParse(query, tickers);
    return {
      ...fallback,
      source: "local fallback after OpenAI error",
      error: e.message
    };
  }
}

export function buildAiAnswer({ query, parsed, scan }) {
  const exact = scan.exactMatches || [];
  const relevant = scan.relevantContracts || [];
  const best = exact[0] || relevant[0];

  if (!best) {
    return `I scanned the chain, but I didn't find a strong match.

What happened:
- Raw contracts pulled: ${scan.rawCount}
- Nearest strikes checked: ${scan.limitedCount}
- Exact matches: ${scan.exactCount}
- Relevant contracts: ${scan.relevantCount}

Try loosening one thing, like premium, delta, OI, or DTE.`;
  }

  const category = exact[0] ? "best exact match" : "best relevant alternative";

  return `I think this is the ${category} for what you asked:

${best.ticker} ${best.expiration} ${String(best.type).toUpperCase()} $${best.strike}

Why:
- Premium/mid: $${best.mid}
- Delta: ${best.delta}
- Open interest: ${best.openInterest}
- Volume: ${best.volume}
- Spread: ${best.spreadPct}%
- DTE: ${best.days}
- Contract rating: ${best.dealScore}/100
- Warning check: ${best.warnings}

${best.relevanceReason ? `Why it is relevant: ${best.relevanceReason}` : ""}

I also separated the rest into Exact Matches and Relevant Contracts so you can compare nearby premiums/strikes.`;
}
