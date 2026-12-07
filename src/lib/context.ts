export interface VenueQuote {
  venue: string;
  price: number | null;
  funding: number | null;
  fundingLabel: string;
  oiUsd: number | null;
  basis: number | null;
  note: string;
}

export interface ContextReading {
  quotes: VenueQuote[];
  spot: number | null;
  dvol: number | null;
  putCall: number | null;
  maxPain: number | null;
  fear: number | null;
  fearLabel: string;
  dominance: number | null;
  marketCapUsd: number | null;
  stableUsd: number | null;
  feeFast: number | null;
  hashRate: number | null;
  difficulty: number | null;
  etfUsd: number | null;
  etfDay: string;
  etfSource: string;
  notes: string[];
}

function num(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

export function parseOkxTicker(raw: unknown): number | null {
  const row = (raw as { data?: { last?: string }[] } | null)?.data?.[0];
  return num(row?.last);
}

export function parseOkxFunding(raw: unknown): number | null {
  const row = (raw as { data?: { fundingRate?: string }[] } | null)?.data?.[0];
  return num(row?.fundingRate);
}

export function parseOkxOiUsd(raw: unknown): number | null {
  const row = (raw as { data?: { oiUsd?: string }[] } | null)?.data?.[0];
  return num(row?.oiUsd);
}

export function parseCoinbase(raw: unknown): number | null {
  return num((raw as { data?: { amount?: string } } | null)?.data?.amount);
}

export function parseKrakenSpot(raw: unknown): number | null {
  const result = (raw as { result?: Record<string, { c?: string[] }> } | null)?.result;
  const row = result ? Object.values(result)[0] : undefined;
  return num(row?.c?.[0]);
}

export function parseKrakenPerp(raw: unknown): { price: number | null; funding: number | null; oiUsd: number | null } {
  const tickers = (raw as { tickers?: Record<string, unknown>[] } | null)?.tickers ?? [];
  const row = tickers.find((ticker) => ticker.symbol === "PF_XBTUSD");
  if (!row) return { price: null, funding: null, oiUsd: null };
  const price = num(row.markPrice);
  const oi = num(row.openInterest);
  return { price, funding: num(row.relativeFundingRate), oiUsd: price !== null && oi !== null ? price * oi : null };
}

export function parseDeribitPerp(raw: unknown): { mark: number | null; index: number | null; funding8h: number | null; oiUsd: number | null } {
  const result = (raw as { result?: Record<string, unknown> } | null)?.result ?? {};
  return {
    mark: num(result.mark_price),
    index: num(result.index_price),
    funding8h: num(result.funding_8h),
    oiUsd: num(result.open_interest),
  };
}

export function parseDvol(raw: unknown): number | null {
  const data = (raw as { result?: { data?: number[][] } } | null)?.result?.data;
  const last = data?.at(-1);
  return last ? num(last[4] ?? last.at(-1)) : null;
}

export function parseFear(raw: unknown): { value: number | null; label: string } {
  const row = (raw as { data?: { value?: string; value_classification?: string }[] } | null)?.data?.[0];
  return { value: num(row?.value), label: row?.value_classification ?? "" };
}

export function parseGecko(raw: unknown): { dominance: number | null; marketCapUsd: number | null } {
  const data = (raw as { data?: { market_cap_percentage?: { btc?: number }; total_market_cap?: { usd?: number } } } | null)?.data;
  return { dominance: num(data?.market_cap_percentage?.btc), marketCapUsd: num(data?.total_market_cap?.usd) };
}

export function parseFees(raw: unknown): number | null {
  return num((raw as { fastestFee?: number } | null)?.fastestFee);
}

export function parseChainStats(raw: unknown): { hashRate: number | null; difficulty: number | null } {
  const row = raw && typeof raw === "object" ? (raw as { hash_rate?: number; difficulty?: number }) : {};
  return { hashRate: num(row.hash_rate), difficulty: num(row.difficulty) };
}

export function parseMempoolHash(raw: unknown): number | null {
  const rows = (raw as { hashrates?: { avgHashrate?: number }[] } | null)?.hashrates;
  return num(rows?.at(-1)?.avgHashrate);
}

export function parseStables(raw: unknown): number | null {
  if (Array.isArray(raw) && raw.length) {
    const last = raw[raw.length - 1] as { totalCirculatingUSD?: { peggedUSD?: number } };
    return num(last.totalCirculatingUSD?.peggedUSD);
  }
  const balances = (raw as { currentChainBalances?: Record<string, { peggedUSD?: number }> } | null)?.currentChainBalances;
  if (!balances) return null;
  let total = 0;
  for (const row of Object.values(balances)) total += Number(row?.peggedUSD) || 0;
  return total > 0 ? total : null;
}

export function parseEtf(raw: unknown): { usd: number | null; day: string; source: string } {
  const session = (raw as { latestSession?: { date?: string; netFlowUsd?: number }; attribution?: string } | null)?.latestSession;
  return {
    usd: num(session?.netFlowUsd),
    day: session?.date ?? "",
    source: "TFTC Commoner, CC BY 4.0",
  };
}

export function basis(perp: number | null, spot: number | null): number | null {
  if (perp === null || spot === null) return null;
  return perp - spot;
}

export function putCallRatio(putOi: number, callOi: number): number | null {
  if (!(callOi > 0)) return null;
  return putOi / callOi;
}

function urls(now = Date.now()): { key: string; url: string }[] {
  const dvol = `https://www.deribit.com/api/v2/public/get_volatility_index_data?currency=BTC&start_timestamp=${now - 3 * 86_400_000}&end_timestamp=${now}&resolution=3600`;
  return [
  { key: "okxTicker", url: "https://www.okx.com/api/v5/market/ticker?instId=BTC-USDT-SWAP" },
  { key: "okxFunding", url: "https://www.okx.com/api/v5/public/funding-rate?instId=BTC-USDT-SWAP" },
  { key: "okxOi", url: "https://www.okx.com/api/v5/public/open-interest?instId=BTC-USDT-SWAP" },
  { key: "coinbase", url: "https://api.coinbase.com/v2/prices/BTC-USD/spot" },
  { key: "kraken", url: "https://api.kraken.com/0/public/Ticker?pair=XBTUSD" },
  { key: "krakenPerp", url: "https://futures.kraken.com/derivatives/api/v3/tickers" },
  { key: "deribitPerp", url: "https://www.deribit.com/api/v2/public/ticker?instrument_name=BTC-PERPETUAL" },
  { key: "dvol", url: dvol },
  { key: "binance", url: "https://fapi.binance.com/fapi/v1/premiumIndex?symbol=BTCUSDT" },
  { key: "bybit", url: "https://api.bybit.com/v5/market/tickers?category=linear&symbol=BTCUSDT" },
  { key: "fear", url: "https://api.alternative.me/fng/?limit=1" },
  { key: "gecko", url: "https://api.coingecko.com/api/v3/global" },
  { key: "fees", url: "https://mempool.space/api/v1/fees/recommended" },
  { key: "hash", url: "https://mempool.space/api/v1/mining/hashrate/3d" },
  { key: "chain", url: "https://blockchain.info/stats?format=json" },
  { key: "stables", url: "https://stablecoins.llama.fi/stablecoin/1" },
  { key: "etf", url: "https://www.tftc.io/bitcoin-etf-flows/latest.json" },
  ];
}

export async function fetchBundle(fetcher: typeof fetch = fetch, now = Date.now()): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  await Promise.all(
    urls(now).map(async (item) => {
      try {
        const response = await fetcher(item.url);
        if (!response.ok) {
          out[item.key] = { error: response.status };
          return;
        }
        out[item.key] = await response.json();
      } catch (error) {
        out[item.key] = { error: error instanceof Error ? error.message : "fetch failed" };
      }
    }),
  );
  return out;
}

export function readContext(
  bundle: Record<string, unknown>,
  hl: { mark: number | null; funding: number | null; oi: number | null } | null,
  walls: { putOi: number; callOi: number; maxPain: number } | null,
): ContextReading {
  const notes: string[] = [];
  const spot = parseCoinbase(bundle.coinbase) ?? parseKrakenSpot(bundle.kraken);
  const okx = parseOkxTicker(bundle.okxTicker);
  const okxFund = parseOkxFunding(bundle.okxFunding);
  const deribit = parseDeribitPerp(bundle.deribitPerp);
  const krakenPerp = parseKrakenPerp(bundle.krakenPerp);
  const hlPrice = hl?.mark ?? null;
  const hlOi = hl?.oi !== null && hl?.oi !== undefined && hlPrice !== null ? hl.oi * hlPrice : null;
  const quote = (
    venue: string,
    price: number | null,
    funding: number | null,
    fundingLabel: string,
    oiUsd: number | null,
    note: string,
  ): VenueQuote => ({ venue, price, funding, fundingLabel, oiUsd, basis: basis(price, spot), note });
  const binanceBlocked = Boolean((bundle.binance as { error?: unknown } | undefined)?.error);
  const bybitBlocked = Boolean((bundle.bybit as { error?: unknown } | undefined)?.error);
  if (binanceBlocked) notes.push("Binance did not answer from this network.");
  if (bybitBlocked) notes.push("Bybit did not answer from this network.");
  const fear = parseFear(bundle.fear);
  const gecko = parseGecko(bundle.gecko);
  const chain = parseChainStats(bundle.chain);
  const etf = parseEtf(bundle.etf);
  const hash = parseMempoolHash(bundle.hash) ?? chain.hashRate;
  return {
    quotes: [
      quote("Hyperliquid", hlPrice, hl?.funding ?? null, "1h", hlOi, "public info"),
      quote("OKX", okx, okxFund, "8h", parseOkxOiUsd(bundle.okxOi), "public swap"),
      quote("Deribit", deribit.mark, deribit.funding8h, "8h", deribit.oiUsd, "perpetual"),
      quote("Kraken perp", krakenPerp.price, krakenPerp.funding, "relative", krakenPerp.oiUsd, "PF_XBTUSD"),
      quote("Coinbase", parseCoinbase(bundle.coinbase), null, "", null, "spot"),
      quote("Kraken spot", parseKrakenSpot(bundle.kraken), null, "", null, "spot"),
      quote("Binance", null, null, "", null, binanceBlocked ? "unavailable here" : "no parse"),
      quote("Bybit", null, null, "", null, bybitBlocked ? "unavailable here" : "no parse"),
    ],
    spot,
    dvol: parseDvol(bundle.dvol),
    putCall: walls ? putCallRatio(walls.putOi, walls.callOi) : null,
    maxPain: walls?.maxPain ?? null,
    fear: fear.value,
    fearLabel: fear.label,
    dominance: gecko.dominance,
    marketCapUsd: gecko.marketCapUsd,
    stableUsd: parseStables(bundle.stables),
    feeFast: parseFees(bundle.fees),
    hashRate: hash,
    difficulty: chain.difficulty,
    etfUsd: etf.usd,
    etfDay: etf.day,
    etfSource: etf.source,
    notes,
  };
}
