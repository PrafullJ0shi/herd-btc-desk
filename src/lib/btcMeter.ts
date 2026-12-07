import type { FeedEvent } from "./herd";
import { METER_BUY, METER_SELL, meterLabel, type MeterLabel } from "./herd";

/**
 * v1-30 formulas from herd-of-top-traders research/meter.py, frozen in that
 * project's docs/meter-prereg.md. An input with no data is left out. It is not
 * treated as zero. This module does not invent a holder census.
 */

export const V1_KEYS = [
  "persistent_count",
  "persistent_size",
  "verified_count",
  "verified_size",
  "live_count",
  "live_size",
  "fresh_60m",
  "large_60m",
  "herd_pnl",
  "stop_cluster",
  "funding",
  "oi_flow",
  "liq_skew",
  "trend_1h",
  "trend_4h",
  "public_wallets",
] as const;

export type V1Key = (typeof V1_KEYS)[number];

export const V1_NAMES: Record<V1Key, string> = {
  persistent_count: "Persistent traders, count",
  persistent_size: "Persistent traders, size",
  verified_count: "Verified traders, count",
  verified_size: "Verified traders, size",
  live_count: "Live herd, count",
  live_size: "Live herd, size",
  fresh_60m: "Fresh entries, last 60 min",
  large_60m: "Entries of $100k+, last 60 min",
  herd_pnl: "Herd entry vs mark",
  stop_cluster: "Stop cluster near the mark",
  funding: "Funding (contrarian)",
  oi_flow: "Open interest flow",
  liq_skew: "Liquidation skew (contrarian)",
  trend_1h: "Trend 1h",
  trend_4h: "Trend 4h",
  public_wallets: "Named public wallets",
};

export function clip(value: number, low = -1, high = 1): number {
  return Math.min(high, Math.max(low, value));
}

export function countInput(pLong: number | null, voters: number | null): number | null {
  if (pLong === null || !Number.isFinite(pLong) || (voters ?? 0) < 3) return null;
  return clip(2 * pLong - 1);
}

export function sizeInput(longUsd: number | null, shortUsd: number | null): number | null {
  const gross = (longUsd ?? 0) + (shortUsd ?? 0);
  if (gross < 50_000) return null;
  return clip(((longUsd ?? 0) - (shortUsd ?? 0)) / gross);
}

export function flowInput(entries: readonly { side: "long" | "short"; usd: number }[]): number | null {
  const gross = entries.reduce((sum, entry) => sum + entry.usd, 0);
  if (!(gross > 0)) return null;
  const signed = entries.reduce((sum, entry) => sum + (entry.side === "long" ? 1 : -1) * entry.usd, 0);
  return clip(signed / gross);
}

/** Contrarian funding. `rates` is chronological; the last print is the current one. Needs 168 earlier prints. */
export function fundingInput(rates: readonly number[]): number | null {
  if (rates.length < 169) return null;
  const current = rates[rates.length - 1];
  const window = rates.slice(rates.length - 169, rates.length - 1);
  if (!Number.isFinite(current) || window.some((rate) => !Number.isFinite(rate))) return null;
  let below = 0;
  let equal = 0;
  for (const rate of window) {
    if (rate < current) below += 1;
    else if (rate === current) equal += 1;
  }
  const percentile = (below + 0.5 * equal) / 168;
  return clip(-(2 * percentile - 1));
}

export function oiInput(oiNow: number | null, oiPrev: number | null, ret24: number | null): number | null {
  if (!oiNow || !oiPrev || oiPrev <= 0 || ret24 === null || ret24 === 0) return null;
  const sign = ret24 > 0 ? 1 : -1;
  return clip(sign * clip((oiNow / oiPrev - 1) / 0.05));
}

/** EMA seeded at the first value, matching the official meter, not the chart EMA. */
export function meterEma(values: readonly number[], span: number): number[] {
  if (!values.length) return [];
  const k = 2 / (span + 1);
  const out = [values[0]];
  for (let i = 1; i < values.length; i += 1) out.push(k * values[i] + (1 - k) * out[i - 1]);
  return out;
}

/** Rolling 14-bar mean of true range, the meter's ATR, not Wilder smoothing. */
export function meterAtr14(high: readonly number[], low: readonly number[], close: readonly number[]): number[] {
  const out = close.map(() => Number.NaN);
  const tr: number[] = [];
  for (let i = 0; i < close.length; i += 1) {
    const prev = i === 0 ? close[0] : close[i - 1];
    tr.push(Math.max(high[i] - low[i], Math.abs(high[i] - prev), Math.abs(low[i] - prev)));
  }
  const cum: number[] = [];
  let sum = 0;
  for (const value of tr) {
    sum += value;
    cum.push(sum);
  }
  for (let i = 13; i < close.length; i += 1) {
    const before = i >= 14 ? cum[i - 14] : 0;
    out[i] = (cum[i] - before) / 14;
  }
  return out;
}

export function percentileLinear(sorted: readonly number[], pct: number): number {
  if (!sorted.length) return Number.NaN;
  if (sorted.length === 1) return sorted[0];
  const rank = (pct / 100) * (sorted.length - 1);
  const lo = Math.floor(rank);
  const hi = Math.ceil(rank);
  if (lo === hi) return sorted[lo];
  const weight = rank - lo;
  return sorted[lo] * (1 - weight) + sorted[hi] * weight;
}

export interface OhlcBar {
  high: number;
  low: number;
  close: number;
}

export function trendValue(bars: readonly OhlcBar[]): number | null {
  if (bars.length < 61) return null;
  const high = bars.map((bar) => bar.high);
  const low = bars.map((bar) => bar.low);
  const close = bars.map((bar) => bar.close);
  const ema20 = meterEma(close, 20);
  const ema50 = meterEma(close, 50);
  const atr = meterAtr14(high, low, close);
  const i = bars.length - 1;
  if (!(atr[i] > 0)) return null;
  return clip((ema20[i] - ema50[i]) / atr[i] / 2);
}

export function highVolatility(bars: readonly OhlcBar[]): boolean {
  if (bars.length < 201) return false;
  const atr = meterAtr14(
    bars.map((bar) => bar.high),
    bars.map((bar) => bar.low),
    bars.map((bar) => bar.close),
  );
  const close = bars.map((bar) => bar.close);
  const pct = atr.map((value, i) => (value > 0 && close[i] > 0 ? value / close[i] : Number.NaN));
  const i = pct.length - 1;
  const window = pct.slice(Math.max(0, i - 720), i).filter((value) => Number.isFinite(value));
  if (window.length < 200 || !Number.isFinite(pct[i])) return false;
  const cutoff = percentileLinear([...window].sort((a, b) => a - b), 80);
  return pct[i] > cutoff;
}

export function combineScores(values: readonly (number | null)[], highVol: boolean): { score: number; used: number } {
  const have = values.filter((value): value is number => value !== null && Number.isFinite(value));
  if (!have.length) return { score: 0, used: 0 };
  const scale = (highVol ? 0.75 : 1) * (100 / have.length);
  const score = have.reduce((sum, value) => sum + value * scale, 0);
  return { score, used: have.length };
}

export interface MeterInputRow {
  key: V1Key;
  name: string;
  value: number | null;
  reason: string;
  used: boolean;
}

export interface DriverBook {
  verifiedLong: number;
  verifiedShort: number;
  goodLong: number;
  goodShort: number;
  netNotional: number;
  biggest: { wallet: string; short: string; side: string; notional: number } | null;
  rows: number;
}

export interface FreshEntry {
  side: "long" | "short";
  usd: number;
}

export interface HolderGroup {
  pLong: number | null;
  voters: number | null;
  long: number;
  short: number;
  longUsd: number | null;
  shortUsd: number | null;
}

export interface BtcMeterSources {
  signalCoins: string[];
  btcGroup: { persistent: HolderGroup | null; verified: HolderGroup | null; live: HolderGroup | null; fresh: FreshEntry[] } | null;
  herdAssetCoins: string[];
  feedEvents: readonly FeedEvent[];
  fundingRates: readonly number[] | null;
  hourly: readonly OhlcBar[] | null;
  fourHour: readonly OhlcBar[] | null;
  oiNow: number | null;
  oiPrev: number | null;
  publicPeople: readonly { side: "long" | "short"; usd: number }[] | null;
  publicRead: boolean;
}

export interface BtcMeterReading {
  score: number;
  label: MeterLabel;
  highVol: boolean;
  inputs: MeterInputRow[];
  used: number;
  drivers: DriverBook;
  note: string;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function readGroup(value: unknown): HolderGroup | null {
  const rec = asRecord(value);
  if (!rec) return null;
  return {
    pLong: num(rec.p_long),
    voters: num(rec.voters),
    long: num(rec.long) ?? 0,
    short: num(rec.short) ?? 0,
    longUsd: num(rec.long_usd),
    shortUsd: num(rec.short_usd),
  };
}

export function readSignalCoin(data: unknown, coin: string): BtcMeterSources["btcGroup"] & { coins: string[] } {
  const root = asRecord(data);
  const coinsRoot = root ? asRecord(root.coins) : null;
  const coins = coinsRoot ? Object.keys(coinsRoot) : [];
  const entry = coinsRoot ? asRecord(coinsRoot[coin]) : null;
  if (!entry) return { coins, persistent: null, verified: null, live: null, fresh: [] };
  const freshRaw = Array.isArray(entry.fresh_entries_60m) ? entry.fresh_entries_60m : [];
  const fresh: FreshEntry[] = [];
  for (const row of freshRaw) {
    const rec = asRecord(row);
    if (!rec) continue;
    const side = rec.side === "LONG" ? "long" : rec.side === "SHORT" ? "short" : null;
    const usd = num(rec.usd);
    if (!side || usd === null || !(usd > 0)) continue;
    fresh.push({ side, usd });
  }
  return {
    coins,
    persistent: readGroup(entry.persistent),
    verified: readGroup(entry.verified),
    live: readGroup(entry.live_herd),
    fresh,
  };
}

export function herdAssetCoins(data: unknown): string[] {
  const root = asRecord(data);
  const assets = root ? asRecord(root.assets) : null;
  return assets ? Object.keys(assets) : [];
}

export function publicBtcPeople(data: unknown, coin = "BTC"): { people: { side: "long" | "short"; usd: number }[]; read: boolean } {
  const root = asRecord(data);
  if (!root || !Array.isArray(root.rows)) return { people: [], read: false };
  const people: { side: "long" | "short"; usd: number }[] = [];
  for (const row of root.rows) {
    const rec = asRecord(row);
    if (!rec || rec.kind !== "person") continue;
    const positions = asRecord(rec.positions);
    const position = positions ? asRecord(positions[coin]) : null;
    if (!position) continue;
    const side = position.side === "long" ? "long" : position.side === "short" ? "short" : null;
    const usd = num(position.position_value);
    if (!side || usd === null) continue;
    people.push({ side, usd: Math.abs(usd) });
  }
  return { people, read: true };
}

export function feedDrivers(events: readonly FeedEvent[]): DriverBook {
  const best = new Map<string, FeedEvent>();
  for (const event of events) {
    if (event.coin !== "BTC") continue;
    const prev = best.get(event.wallet);
    const better =
      !prev ||
      event.tsUnix > prev.tsUnix ||
      (event.tsUnix === prev.tsUnix && Math.abs(event.notional ?? 0) > Math.abs(prev.notional ?? 0));
    if (better) best.set(event.wallet, event);
  }
  let verifiedLong = 0;
  let verifiedShort = 0;
  let goodLong = 0;
  let goodShort = 0;
  let netNotional = 0;
  let biggest: DriverBook["biggest"] = null;
  for (const event of best.values()) {
    const notion = event.notional ?? 0;
    const abs = Math.abs(notion);
    if (event.side === "long") netNotional += abs;
    else if (event.side === "short") netNotional -= abs;
    if (event.tier === "verified" && event.side === "long") verifiedLong += 1;
    if (event.tier === "verified" && event.side === "short") verifiedShort += 1;
    if (event.tier === "good" && event.side === "long") goodLong += 1;
    if (event.tier === "good" && event.side === "short") goodShort += 1;
    if (!biggest || abs > Math.abs(biggest.notional)) {
      biggest = { wallet: event.wallet, short: event.short, side: event.side, notional: notion };
    }
  }
  return { verifiedLong, verifiedShort, goodLong, goodShort, netNotional, biggest, rows: best.size };
}

export function verifiedFeedEntries(events: readonly FeedEvent[], windowSec = 3600): FreshEntry[] {
  const btc = events.filter((event) => event.coin === "BTC");
  const latest = btc.reduce((max, event) => Math.max(max, event.tsUnix), 0);
  const out: FreshEntry[] = [];
  for (const event of btc) {
    if (event.tier !== "verified") continue;
    if (event.action !== "open" && event.action !== "flip") continue;
    if (latest && event.tsUnix < latest - windowSec) continue;
    if (event.side !== "long" && event.side !== "short") continue;
    if (event.notional === null) continue;
    out.push({ side: event.side, usd: Math.abs(event.notional) });
  }
  return out;
}

function countReason(group: HolderGroup | null, label: string, missing: string): { value: number | null; reason: string } {
  if (!group) return { value: null, reason: missing };
  const value = countInput(group.pLong, group.voters);
  if (value === null) return { value: null, reason: `fewer than 3 ${label} holders` };
  return { value, reason: `${group.long} long / ${group.short} short among holders` };
}

function sizeReason(group: HolderGroup | null, missing: string): { value: number | null; reason: string } {
  if (!group) return { value: null, reason: missing };
  const value = sizeInput(group.longUsd, group.shortUsd);
  if (value === null) return { value: null, reason: "under $50k held" };
  const net = (group.longUsd ?? 0) - (group.shortUsd ?? 0);
  const side = net >= 0 ? "long" : "short";
  return { value, reason: `net ${side} (${group.longUsd ?? 0} long vs ${group.shortUsd ?? 0} short)` };
}

export function computeBtcMeter(sources: BtcMeterSources): BtcMeterReading {
  const listed = sources.signalCoins.length ? sources.signalCoins.join(", ") : "none";
  const herdListed = sources.herdAssetCoins.length ? sources.herdAssetCoins.join(", ") : "none";
  const censusMissing = `No BTC holder census. signals_now.json coins: ${listed}. herd.json assets: ${herdListed}.`;
  const group = sources.btcGroup;
  const hasCoin = group !== null && (group.persistent !== null || group.verified !== null || group.live !== null || group.fresh.length > 0);

  const values: Record<V1Key, { value: number | null; reason: string }> = {
    persistent_count: countReason(group?.persistent ?? null, "persistent", censusMissing),
    persistent_size: sizeReason(group?.persistent ?? null, censusMissing),
    verified_count: countReason(group?.verified ?? null, "verified", censusMissing),
    verified_size: sizeReason(group?.verified ?? null, censusMissing),
    live_count: countReason(group?.live ?? null, "live-herd", censusMissing),
    live_size: sizeReason(group?.live ?? null, censusMissing),
    fresh_60m: { value: null, reason: "" },
    large_60m: { value: null, reason: "" },
    herd_pnl: { value: null, reason: "No BTC lean thesis is published, so average entry versus the mark is not computed." },
    stop_cluster: { value: null, reason: "No BTC stop cluster is published." },
    funding: { value: null, reason: "" },
    oi_flow: {
      value: null,
      reason: "No 24-hour open-interest pair is in the public files or the info API. Current open interest is shown in the header and is not turned into this input.",
    },
    liq_skew: { value: null, reason: "No live liquidation feed. The official meter leaves this input out for the same reason." },
    trend_1h: { value: null, reason: "" },
    trend_4h: { value: null, reason: "" },
    public_wallets: { value: null, reason: "" },
  };

  if (hasCoin && group && group.fresh.length) {
    values.fresh_60m = {
      value: flowInput(group.fresh),
      reason: `${group.fresh.length} fresh entries on the official list`,
    };
    const big = group.fresh.filter((entry) => entry.usd >= 100_000);
    values.large_60m = {
      value: flowInput(big),
      reason: big.length ? `${big.length} entries of $100k or more on the official list` : "no $100k+ entry on the official list",
    };
  } else {
    const entries = verifiedFeedEntries(sources.feedEvents);
    const big = entries.filter((entry) => entry.usd >= 100_000);
    values.fresh_60m = {
      value: flowInput(entries),
      reason: entries.length
        ? `${entries.length} verified opens or flips in live_feed.json. The official fresh-entry list has no BTC, and the feed has no persistent tag, so good and universe rows are left out.`
        : "No verified open or flip in live_feed.json. The official fresh-entry list has no BTC.",
    };
    values.large_60m = {
      value: flowInput(big),
      reason: big.length
        ? `${big.length} of those verified opens or flips are $100k or more in position notional.`
        : "No verified open or flip of $100k or more in live_feed.json.",
    };
  }

  if (sources.fundingRates === null) {
    values.funding.reason = "Funding history was not read.";
  } else {
    const value = fundingInput(sources.fundingRates);
    values.funding = {
      value,
      reason: value === null ? "Fewer than 168 earlier hourly funding prints." : "Contrarian percentile of the latest hourly funding against the previous 168.",
    };
  }

  if (!sources.hourly || sources.hourly.length < 61) {
    values.trend_1h.reason = "Fewer than 61 completed 1h bars, so EMA20, EMA50 and ATR(14) are not scored.";
  } else {
    const value = trendValue(sources.hourly);
    values.trend_1h = {
      value,
      reason: value === null ? "1h trend is undefined." : value > 0 ? "EMA20 above EMA50 on 1h" : "EMA20 below EMA50 on 1h",
    };
  }
  if (!sources.fourHour || sources.fourHour.length < 61) {
    values.trend_4h.reason = "Fewer than 61 completed 4h bars, so the 4h trend is not scored.";
  } else {
    const value = trendValue(sources.fourHour);
    values.trend_4h = {
      value,
      reason: value === null ? "4h trend is undefined." : value > 0 ? "EMA20 above EMA50 on 4h" : "EMA20 below EMA50 on 4h",
    };
  }

  if (!sources.publicRead || sources.publicPeople === null) {
    values.public_wallets.reason = "public_wallets.json was not read.";
  } else {
    const gross = sources.publicPeople.reduce((sum, person) => sum + person.usd, 0);
    if (gross < 10_000) {
      values.public_wallets.reason = sources.publicPeople.length
        ? "Named people hold under $10k of BTC."
        : "No named person in public_wallets.json holds BTC.";
    } else {
      const longUsd = sources.publicPeople.filter((person) => person.side === "long").reduce((sum, person) => sum + person.usd, 0);
      const shortUsd = gross - longUsd;
      values.public_wallets = {
        value: clip((longUsd - shortUsd) / gross),
        reason: `${sources.publicPeople.length} named people hold BTC.`,
      };
    }
  }

  const highVol = sources.hourly ? highVolatility(sources.hourly) : false;
  const ordered = V1_KEYS.map((key) => values[key].value);
  const combined = combineScores(ordered, highVol);
  const inputs: MeterInputRow[] = V1_KEYS.map((key) => ({
    key,
    name: V1_NAMES[key],
    value: values[key].value,
    reason: values[key].reason,
    used: values[key].value !== null,
  }));
  const score = Math.round(combined.score * 10) / 10;
  return {
    score,
    label: meterLabel(score),
    highVol,
    inputs,
    used: combined.used,
    drivers: feedDrivers(sources.feedEvents),
    note: highVol
      ? "Same v1-30 formula, computed on this page for BTC. Not an official Herd call. 1h volatility is in the top 20% of the last 30 days, so the score is multiplied by 0.75."
      : "Same v1-30 formula, computed on this page for BTC. Not an official Herd call. Inputs with no data are left out and are not counted as zero.",
  };
}

export { METER_BUY, METER_SELL };
